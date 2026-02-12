import { describe, test, expect } from 'bun:test'
import { MockLLMProvider } from './fixtures/mock-provider'
import { ToolRegistry } from '../services/agent-runtime/src/tools/registry'
import { ToolExecutor } from '../services/agent-runtime/src/tools/executor'
import type { ToolDefinition, ChatChunk } from '../packages/shared/src'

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

describe('Recurrence', () => {
  const { calculateNextDueAt } = require('../skills/reminders/src/utils/recurrence')

  test('daily recurrence adds 1 day', () => {
    const from = new Date('2025-01-15T09:00:00Z')
    const next = calculateNextDueAt(from, { interval: 'daily' })
    expect(next?.toISOString()).toBe('2025-01-16T09:00:00.000Z')
  })

  test('weekly recurrence adds 7 days', () => {
    const from = new Date('2025-01-15T09:00:00Z')
    const next = calculateNextDueAt(from, { interval: 'weekly' })
    expect(next?.toISOString()).toBe('2025-01-22T09:00:00.000Z')
  })

  test('weekly with days_of_week finds next matching day', () => {
    // Jan 15 2025 is a Wednesday (day 3)
    const from = new Date('2025-01-15T09:00:00Z')
    const next = calculateNextDueAt(from, { interval: 'weekly', days_of_week: ['friday'] })
    // Should move to Friday = day 5, which is +2 days
    expect(next?.getDay()).toBe(5) // Friday
  })

  test('monthly recurrence adds 1 month', () => {
    const from = new Date('2025-01-15T09:00:00Z')
    const next = calculateNextDueAt(from, { interval: 'monthly' })
    expect(next?.toISOString()).toBe('2025-02-15T09:00:00.000Z')
  })

  test('unknown interval returns null', () => {
    const from = new Date('2025-01-15T09:00:00Z')
    const next = calculateNextDueAt(from, { interval: 'biweekly' })
    expect(next).toBeNull()
  })
})
