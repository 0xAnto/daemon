import { beforeAll, describe, expect, test } from 'bun:test'
import { MockLLMProvider } from './fixtures/mock-provider'
import { createTestSession, createTestUser, testDb } from './fixtures/db'
import { AgentRuntime, getRun, listRuns, ToolExecutor, ToolRegistry } from '../services/agent-runtime/src'
import { MemoryService } from '../services/memory-service/src'
import type { AgentConfig, AgentInput, SkillManifest, StreamChunk, ToolDefinition } from '../packages/shared/src'

const { text, toolCall } = MockLLMProvider

const echoTool: ToolDefinition = {
  name: 'echo',
  description: 'Echo input back',
  parameters: { type: 'object', properties: { text: { type: 'string' } } },
  skillId: 'test',
  execute: async (params) => ({ echoed: (params as { text: string }).text }),
}

const source = (id: string) => ({ id, title: 'Bench press', section: 'Progression', sourceName: 'ACSM', sourceUrl: 'https://example.org' })

function registryWith(...tools: ToolDefinition[]): ToolRegistry {
  const registry = new ToolRegistry()
  for (const tool of tools) registry.registerTool(tool)
  return registry
}

describe('ToolRegistry', () => {
  test('gives the model the tools of the active skills, and the system and shared tools', () => {
    const registry = registryWith(
      echoTool,
      { ...echoTool, name: 'system', skillId: '_system' },
      { ...echoTool, name: 'shared', skillId: '_shared' },
      { ...echoTool, name: 'other', skillId: 'other' },
    )
    expect(registry.getToolDefsForSkills(['test']).map((d) => d.name).sort()).toEqual(['echo', 'shared', 'system'])
  })
})

describe('ToolExecutor', () => {
  test('returns an error result for an unknown tool and for a tool that throws', async () => {
    const executor = new ToolExecutor(
      registryWith({ ...echoTool, name: 'broken', execute: async () => { throw new Error('Tool intentionally failed') } }),
    )
    const ctx = { userId: 'u1', timezone: 'UTC' }
    expect((await executor.execute('nonexistent', 'tc_1', {}, ctx)).error).toContain('nonexistent')
    expect((await executor.execute('broken', 'tc_1', {}, ctx)).error).toBe('Tool intentionally failed')
  })
})

describe('AgentRuntime', () => {
  let memory: MemoryService
  beforeAll(async () => { memory = new MemoryService(await testDb()) })

  const configFor = (userId: string): AgentConfig => ({
    agentId: 'a1', userId, name: 'Test', personality: {},
    activeSkills: ['test'], currentMode: 'chat',
  })

  /** One chat turn of a new user. */
  async function turn(
    responses: ConstructorParameters<typeof MockLLMProvider>[0],
    opts: { tools?: ToolDefinition[]; skill?: Partial<SkillManifest>; input?: Partial<AgentInput>; stopAt?: StreamChunk['type'] } = {},
  ) {
    const userId = await createTestUser()
    const sessionId = await createTestSession(userId)
    const llm = new MockLLMProvider(responses)
    const runtime = new AgentRuntime(memory, registryWith(...(opts.tools ?? [echoTool])), llm)
    if (opts.skill) {
      runtime.registerSkill({ id: 'test', name: 'Test', personality: { instructions: '' }, tools: [], ...opts.skill } as unknown as SkillManifest)
    }
    const chunks: StreamChunk[] = []
    let error: Error | null = null
    try {
      for await (const chunk of runtime.execute(configFor(userId), { userId, sessionId, message: 'echo hi', ...opts.input })) {
        chunks.push(chunk)
        if (chunk.type === opts.stopAt) break
      }
    } catch (err) {
      error = err as Error
    }
    const sql = await testDb()
    const [reply] = await sql`SELECT content, metadata FROM messages WHERE session_id = ${sessionId} AND role = 'assistant'`
    const [{ id: runId }] = await listRuns(userId, 1)
    return { llm, chunks, error, reply, run: (await getRun(userId, runId))! }
  }

  test('sends the output items back unchanged with the tool result, then stores the reply and its trace', async () => {
    const { llm, chunks, reply, run } = await turn([toolCall('tc_1', 'echo', '{"text":"hi"}'), text('The tool echoed hi.')])

    expect(llm.calls[1].messages).toEqual([
      ...llm.calls[0].messages,
      {
        role: 'output',
        items: [
          { type: 'reasoning', id: 'rs_tc_1', encrypted_content: 'secret-tc_1' },
          { type: 'function_call', call_id: 'tc_1', name: 'echo', arguments: '{"text":"hi"}' },
        ],
      },
      { role: 'tool', toolCallId: 'tc_1', content: '{"echoed":"hi"}' },
    ])
    expect(chunks).toContainEqual({ type: 'tool_result', toolCallId: 'tc_1', result: { echoed: 'hi' } })
    expect(chunks.at(-1)).toEqual({ type: 'done', runId: run.id, usage: { inputTokens: 20, outputTokens: 10 } })

    expect(reply.content).toBe('The tool echoed hi.')
    expect(reply.metadata).toEqual({ runId: run.id, toolCalls: [{ id: 'tc_1', name: 'echo', status: 'done' }], sources: [] })
    expect(run).toMatchObject({ status: 'completed', inputTokens: 20, outputTokens: 10, error: null })
    expect(run.steps.map((s) => s.kind)).toEqual(['context', 'llm', 'tool', 'llm'])
  })

  test('reports invalid JSON arguments to the model and does not run the tool', async () => {
    let ran = false
    const tool = { ...echoTool, execute: async () => { ran = true } }
    const { llm, chunks, reply } = await turn([toolCall('tc_1', 'echo', '{"text":'), text('Sorry.')], { tools: [tool] })

    expect(ran).toBe(false)
    expect(llm.calls[1].messages.at(-1)).toMatchObject({ role: 'tool', content: expect.stringContaining('not valid JSON') })
    expect(chunks).toContainEqual({ type: 'tool_result', toolCallId: 'tc_1', result: { error: expect.stringContaining('not valid JSON') } })
    expect(reply.metadata.toolCalls).toEqual([{ id: 'tc_1', name: 'echo', status: 'failed' }])
  })

  test('after the last tool round, asks for a text answer without tools', async () => {
    const rounds = Array.from({ length: 5 }, (_, i) => toolCall(`tc_${i}`, 'echo', '{}'))
    const { llm, reply } = await turn([...rounds, text('Here is what I found.')])

    expect(llm.calls.map((c) => c.toolChoice)).toEqual(['auto', 'auto', 'auto', 'auto', 'auto', 'none'])
    expect(reply.content).toBe('Here is what I found.')
  })

  test('stores only the citations that the turn retrieved', async () => {
    const search = { ...echoTool, name: 'search_knowledge', execute: async () => ({ results: [{ ...source('bench#1'), content: '…' }, source('bench#2')] }) }
    const { reply } = await turn(
      [toolCall('tc_1', 'search_knowledge', '{}'), text('Add 2.5 kg. [[bench#1]] Rest more. [[invented#9]] Sleep. [bench#1] See [a](https://a.example) [note].')],
      { tools: [search] },
    )
    expect(reply.content).toBe('Add 2.5 kg. [[bench#1]] Rest more. Sleep. [[bench#1]] See [a](https://a.example) [note].')
    expect(reply.metadata.sources).toEqual([source('bench#1')])
  })

  test('caps long skill data at a line border, and tells the model', async () => {
    const lines = Array.from({ length: 2000 }, (_, i) => `workout number ${i};`)
    const { llm } = await turn([text('ok')], { skill: { buildContext: async () => lines.join('\n') } })

    const prompt = llm.calls[0].systemPrompt!
    const kept = prompt.split('\n').filter((l) => l.startsWith('workout number'))
    expect(kept.length).toBeGreaterThan(100)
    expect(kept).toEqual(lines.slice(0, kept.length))
    expect(prompt).toContain('cut this data')
  })

  test('a failed model call throws and leaves a failed trace', async () => {
    const { error, chunks, run } = await turn([toolCall('tc_1', 'echo', '{}')])
    expect(error?.message).toContain('no reply')
    expect(chunks.some((c) => c.type === 'done')).toBe(false)
    expect(run).toMatchObject({ status: 'failed', error: expect.stringContaining('no reply') })
    expect(run.steps.at(-1)).toMatchObject({ kind: 'llm', error: expect.stringContaining('no reply') })
  })

  test.each([['fails after', undefined], ['is stopped right after', 'tool_result' as const]])(
    'a turn that %s an action stores that action, so that a retry knows about it',
    async (_name, stopAt) => {
      const tool = { ...echoTool, execute: async () => ({ success: true, message: 'Logged run.' }) }
      const { run, reply } = await turn([toolCall('tc_1', 'echo', '{}')], { tools: [tool], stopAt })
      expect(run.status).not.toBe('completed')
      expect(reply.content).toContain('Logged run.')
    },
  )

  test('a retry waits for the stopped turn, so that it knows about each action of that turn', async () => {
    const slowToolRuns = Promise.withResolvers<void>()
    const slowTool = Promise.withResolvers<void>()
    const tools = [
      { ...echoTool, name: 'log', execute: async () => ({ success: true, message: 'Logged run.' }) },
      { ...echoTool, name: 'slow', execute: async () => { slowToolRuns.resolve(); await slowTool.promise } },
    ]
    const userId = await createTestUser()
    const sessionId = await createTestSession(userId)
    const llm = new MockLLMProvider([[...toolCall('tc_1', 'log', '{}').slice(0, -1), ...toolCall('tc_2', 'slow', '{}')], text('Already logged.')])
    const runtime = new AgentRuntime(memory, registryWith(...tools), llm)
    const send = (signal?: AbortSignal) => Array.fromAsync(runtime.execute(configFor(userId), { userId, sessionId, message: 'I ran', signal }))

    const stop = new AbortController()
    const stopped = send(stop.signal)
    await slowToolRuns.promise
    stop.abort()
    // The stop of a waiting turn ends that turn at once, and the next turn still waits for the first one.
    const stopWaiting = new AbortController()
    const waiting = send(stopWaiting.signal)
    setTimeout(() => stopWaiting.abort(), 20)
    expect(await waiting).toEqual([])

    const retry = send()
    await Bun.sleep(50) // enough for a turn that does not wait to call the model
    slowTool.resolve()
    await Promise.all([stopped, retry])
    expect(llm.calls).toHaveLength(2)
    expect(JSON.stringify(llm.calls[1].messages)).toContain('Logged run.')
  })

  test('text that JSONB refuses does not lose the trace', async () => {
    const tool = { ...echoTool, execute: async () => ({ note: `half ${'💪'.slice(0, 1)} and nul \0` }) }
    const { run } = await turn([toolCall('tc_1', 'echo', '{}'), text('ok')], { tools: [tool] })
    expect(run.status).toBe('completed')
    expect(run.steps).toHaveLength(4)
  })

  test('an abort stops the turn before the next model call and leaves a cancelled trace', async () => {
    const controller = new AbortController()
    const tool = { ...echoTool, execute: async () => controller.abort() }
    const { llm, error, chunks, run } = await turn(
      [toolCall('tc_1', 'echo', '{}'), text('Nobody reads this.')],
      { tools: [tool], input: { signal: controller.signal } },
    )
    expect(llm.calls).toHaveLength(1)
    expect(error).toBeNull()
    expect(chunks.some((c) => c.type === 'done')).toBe(false)
    expect(run.status).toBe('cancelled')
  })

  test('a consumer that stops early leaves a cancelled trace with the open model call', async () => {
    const { run } = await turn([text('Half of the reply')], { stopAt: 'text_delta' })
    expect(run.status).toBe('cancelled')
    expect(run.steps.at(-1)).toMatchObject({ kind: 'llm', output: { text: 'Half of the reply' } })
  })
})
