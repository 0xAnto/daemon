import { describe, test, expect } from 'bun:test'
import { MockLLMProvider } from './fixtures/mock-provider'
import { ToolRegistry } from '../services/agent-runtime/src/tools/registry'
import { ToolExecutor } from '../services/agent-runtime/src/tools/executor'
import { validateArgs } from '../services/agent-runtime/src/tools/validate'
import { logWorkout } from '../skills/fitness/src/tools/log-workout'
import { getProgress } from '../skills/fitness/src/tools/get-progress'
import { AgentRuntime } from '../services/agent-runtime/src/runtime'
import type { MemoryService } from '../services/memory-service/src/service'
import type { ToolDefinition, ChatChunk, ChatParams, AgentConfig, StreamChunk } from '../packages/shared/src'

// Simple test tool
const echoTool: ToolDefinition = {
  name: 'echo',
  description: 'Echo input back',
  parameters: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] },
  skillId: 'test',
  riskLevel: 'safe',
  execute: async (params: unknown) => {
    const { text } = params as { text: string }
    return { echoed: text }
  },
}

const errorTool: ToolDefinition = {
  name: 'fail_tool',
  description: 'Always errors',
  parameters: { type: 'object', properties: {} },
  skillId: 'test',
  riskLevel: 'safe',
  execute: async () => {
    throw new Error('Tool intentionally failed')
  },
}

describe('MockLLMProvider', () => {
  test('streams text response', async () => {
    const provider = new MockLLMProvider()
    provider.addResponse(MockLLMProvider.textResponse('Hello world'))

    const chunks: ChatChunk[] = []
    for await (const chunk of provider.chat({ model: { tier: 'standard' }, messages: [], stream: true })) {
      chunks.push(chunk)
    }

    expect(chunks).toHaveLength(2)
    expect(chunks[0]).toEqual({ type: 'text_delta', text: 'Hello world' })
    expect(chunks[1].type).toBe('message_stop')
  })

  test('streams tool call response', async () => {
    const provider = new MockLLMProvider()
    provider.addResponse(MockLLMProvider.toolCallResponse('tc_1', 'echo', { text: 'hi' }))

    const chunks: ChatChunk[] = []
    for await (const chunk of provider.chat({ model: { tier: 'standard' }, messages: [], stream: true })) {
      chunks.push(chunk)
    }

    expect(chunks).toHaveLength(4)
    expect(chunks[0]).toEqual({ type: 'tool_use_start', id: 'tc_1', name: 'echo' })
    expect(chunks[1]).toEqual({ type: 'tool_use_delta', partialJson: '{"text":"hi"}' })
    expect(chunks[2]).toEqual({ type: 'tool_use_end' })
    expect(chunks[3].type).toBe('message_stop')
  })

  test('sequences multiple responses', async () => {
    const provider = new MockLLMProvider()
    provider.addResponse(MockLLMProvider.toolCallResponse('tc_1', 'echo', { text: 'first' }))
    provider.addResponse(MockLLMProvider.textResponse('Done'))

    // First call
    const chunks1: ChatChunk[] = []
    for await (const chunk of provider.chat({ model: { tier: 'standard' }, messages: [], stream: true })) {
      chunks1.push(chunk)
    }
    expect(chunks1[0].type).toBe('tool_use_start')

    // Second call
    const chunks2: ChatChunk[] = []
    for await (const chunk of provider.chat({ model: { tier: 'standard' }, messages: [], stream: true })) {
      chunks2.push(chunk)
    }
    expect(chunks2[0]).toEqual({ type: 'text_delta', text: 'Done' })
    expect(provider.callCount).toBe(2)
  })
})

describe('ToolRegistry', () => {
  test('registers and retrieves tools', () => {
    const registry = new ToolRegistry()
    registry.registerTool(echoTool)

    expect(registry.getTool('echo')).toBeDefined()
    expect(registry.getTool('nonexistent')).toBeUndefined()
  })

  test('getToolDefsForSkills includes _system and _shared', () => {
    const registry = new ToolRegistry()
    registry.registerTool(echoTool) // skillId: 'test'

    const systemTool: ToolDefinition = {
      ...echoTool,
      name: 'sys_tool',
      skillId: '_system',
    }
    registry.registerTool(systemTool)

    const sharedTool: ToolDefinition = {
      ...echoTool,
      name: 'shared_tool',
      skillId: '_shared',
    }
    registry.registerTool(sharedTool)

    const defs = registry.getToolDefsForSkills(['test'])
    const names = defs.map(d => d.name)

    expect(names).toContain('echo')
    expect(names).toContain('sys_tool')
    expect(names).toContain('shared_tool')
  })
})

describe('ToolExecutor', () => {
  test('executes tool successfully', async () => {
    const registry = new ToolRegistry()
    registry.registerTool(echoTool)
    const executor = new ToolExecutor(registry)

    const result = await executor.execute('echo', 'tc_1', { text: 'hello' }, { userId: 'u1', db: null })

    expect(result.toolCallId).toBe('tc_1')
    expect(result.toolName).toBe('echo')
    expect(result.result).toEqual({ echoed: 'hello' })
    expect(result.error).toBeUndefined()
  })

  test('returns error for unknown tool', async () => {
    const registry = new ToolRegistry()
    const executor = new ToolExecutor(registry)

    const result = await executor.execute('nonexistent', 'tc_1', {}, { userId: 'u1', db: null })

    expect(result.error).toBeDefined()
  })

  test('catches tool execution errors', async () => {
    const registry = new ToolRegistry()
    registry.registerTool(errorTool)
    const executor = new ToolExecutor(registry)

    const result = await executor.execute('fail_tool', 'tc_1', {}, { userId: 'u1', db: null })

    expect(result.error).toBeDefined()
    expect(result.error).toContain('intentionally failed')
  })
})

describe('AgentRuntime tool loop', () => {
  // In-memory stand-in for MemoryService: empty context, no-op writes.
  const fakeMemory = {
    assembleContext: async () => ({ profile: [], episodic: [], structured: [], recentConversation: [], systemPromptParts: [] }),
    conversation: { append: async () => {} },
    createEpisodeWithEmbedding: async () => {},
  } as unknown as MemoryService

  const config: AgentConfig = {
    agentId: 'a1', userId: 'u1', name: 'Test', personality: {},
    activeSkills: ['test'], modelTier: 'standard', currentMode: 'chat',
  }
  const input = { userId: 'u1', sessionId: 's1', message: 'echo hi' }

  test('runs one tool call, feeds the result back, then streams the text answer', async () => {
    const registry = new ToolRegistry()
    registry.registerTool(echoTool)
    const provider = new MockLLMProvider()
    provider.addResponse(MockLLMProvider.toolCallResponse('tc_1', 'echo', { text: 'hi' }))
    provider.addResponse(MockLLMProvider.textResponse('The tool echoed hi.'))
    const seen: ChatParams[] = []
    const llm = { chat: (p: ChatParams) => { seen.push(structuredClone(p)); return provider.chat(p) } }

    const chunks: StreamChunk[] = []
    for await (const c of new AgentRuntime(fakeMemory, registry, llm).execute(config, input)) chunks.push(c)

    expect(provider.callCount).toBe(2)
    expect(chunks.find((c) => c.type === 'tool_result')).toEqual({ type: 'tool_result', toolCallId: 'tc_1', result: { echoed: 'hi' } })
    expect(chunks.filter((c) => c.type === 'text_delta')).toEqual([{ type: 'text_delta', text: 'The tool echoed hi.' }])
    expect(chunks.at(-1)?.type).toBe('done')

    // The second model call must carry the tool result.
    const last = seen[1].messages.at(-1)!
    expect(last.content).toEqual([{ type: 'tool_result', tool_use_id: 'tc_1', content: '{"echoed":"hi"}' }])
  })

  test('stops before the next model call when the signal aborts', async () => {
    const controller = new AbortController()
    const registry = new ToolRegistry()
    registry.registerTool({ ...echoTool, execute: async () => { controller.abort(); return {} } })
    const provider = new MockLLMProvider()
    provider.addResponse(MockLLMProvider.toolCallResponse('tc_1', 'echo', { text: 'hi' }))
    provider.addResponse(MockLLMProvider.textResponse('This reply must not be requested.'))

    const chunks: StreamChunk[] = []
    const run = new AgentRuntime(fakeMemory, registry, provider).execute(config, { ...input, signal: controller.signal })
    for await (const c of run) chunks.push(c)

    expect(provider.callCount).toBe(1)
    expect(chunks.some((c) => c.type === 'done')).toBe(false)
  })
})

describe('fitness tool schemas', () => {
  test('get_progress accepts every workout type that log_workout accepts', () => {
    const logged = (logWorkout.parameters as any).properties.type.enum as string[]
    for (const type of logged) {
      expect(validateArgs(getProgress.parameters, { workout_type: type })).toBeNull()
    }
  })
})
