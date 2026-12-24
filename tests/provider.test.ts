import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { OpenRouterProvider } from '../services/agent-runtime/src/llm/provider'
import type { ChatChunk, ChatMessage } from '../packages/shared/src'
import { completed, functionCall, message, startModelApi } from './fixtures/model-api'

let api: ReturnType<typeof startModelApi>
beforeAll(() => { api = startModelApi() })
afterAll(() => api.stop())

async function chat(messages: ChatMessage[] = [{ role: 'user', content: 'hi' }], signal?: AbortSignal): Promise<ChatChunk[]> {
  return Array.fromAsync(new OpenRouterProvider().chat({ messages, signal }))
}

describe('OpenRouterProvider', () => {
  test('streams a tool call and sends the raw output items back unchanged in the next call', async () => {
    const output = [
      { type: 'reasoning', id: 'rs_1', summary: [], encrypted_content: 'opaque' },
      functionCall('echo', { text: 'hi' }),
    ]
    api.reply(completed(output), completed([message('Done.')]))

    const first = await chat()
    expect(first).toEqual([
      { type: 'tool_use_start', id: 'call_1', name: 'echo' },
      { type: 'tool_use_delta', id: 'call_1', partialJson: '{"text":"hi"}' },
      { type: 'tool_use_end', id: 'call_1', name: 'echo', arguments: '{"text":"hi"}' },
      { type: 'message_stop', outputItems: output, usage: { inputTokens: 100, outputTokens: 20, costUsd: 0.0005 } },
    ])

    const stop = first.at(-1) as Extract<ChatChunk, { type: 'message_stop' }>
    await chat([
      { role: 'user', content: 'hi' },
      { role: 'output', items: stop.outputItems },
      { role: 'tool', toolCallId: 'call_1', content: '{"echoed":"hi"}' },
    ])
    const request = api.requests.at(-1)!
    expect(request.provider.data_collection).toBe('deny')
    expect(request.input).toEqual([
      { role: 'user', content: 'hi' },
      ...output,
      { type: 'function_call_output', call_id: 'call_1', output: '{"echoed":"hi"}' },
    ])
  })

  test('reads a stream that arrives in small parts, with comments and CRLF line ends', async () => {
    const reply = message('Good job 💪')
    const text = completed([reply]).map((e) => `: keep-alive\r\n\r\ndata: ${JSON.stringify(e)}\r\n\r\n`).join('')
    const bytes = new TextEncoder().encode(`${text}data: [DONE]\r\n\r\n`)
    api.reply(new Response(new ReadableStream({
      async start(controller) {
        for (let i = 0; i < bytes.length; i += 7) {
          controller.enqueue(bytes.slice(i, i + 7))
          await Bun.sleep(0)
        }
        controller.close()
      },
    })))
    expect(await chat()).toMatchObject([{ type: 'text_delta', text: 'Good job 💪' }, { type: 'message_stop', outputItems: [reply] }])
  })

  test('without a key, tells the user what to set', async () => {
    const key = process.env.OPENROUTER_API_KEY
    delete process.env.OPENROUTER_API_KEY
    try {
      await expect(chat()).rejects.toThrow('Set OPENROUTER_API_KEY')
    } finally {
      process.env.OPENROUTER_API_KEY = key
    }
  })

  test('tries again after a 429 or a 5xx, but not after a stream has started', async () => {
    const busy = (status: number) => new Response('busy', { status, headers: { 'Retry-After': '0' } })
    api.reply(busy(429), busy(503), completed([message('Hello.')]))
    expect((await chat())[0]).toEqual({ type: 'text_delta', text: 'Hello.' })

    const before = api.requests.length
    api.reply([{ type: 'response.output_text.delta', output_index: 0, delta: 'Half of' }])
    await expect(chat()).rejects.toThrow('closed')
    expect(api.requests).toHaveLength(before + 1)
  })

  test('an abort ends an open stream, and it is not a model error', async () => {
    const controller = new AbortController()
    api.reply(new Response(new ReadableStream({
      start: (stream) => stream.enqueue(`data: ${JSON.stringify({ type: 'response.output_text.delta', delta: 'Half of' })}\n\n`),
    })))
    setTimeout(() => controller.abort(), 50)
    const error = await chat(undefined, controller.signal).then(() => null, (e: Error) => e)
    expect(error?.name).toBe('AbortError')
  })

  const failures: [string, Parameters<ReturnType<typeof startModelApi>['reply']>[0], RegExp][] = [
    ['failed', [{ type: 'response.failed', response: { error: { code: 'server_error', message: 'x' } } }], /not available/],
    [
      'incomplete',
      [
        { type: 'response.output_text.delta', output_index: 0, delta: 'Half of' },
        { type: 'response.incomplete', response: { incomplete_details: { reason: 'max_output_tokens' }, usage: null } },
      ],
      /too long/,
    ],
    ['refusal', [{ type: 'response.refusal.done', refusal: 'I cannot help with that.' }], /I cannot help with that/],
    ['error event', [{ type: 'error', code: 'rate_limit_exceeded', message: 'slow down' }], /rate limit/],
    ['closed stream', [{ type: 'response.output_text.delta', output_index: 0, delta: 'Half of' }], /closed/],
    ['no credits', Response.json({ error: { message: 'x' } }, { status: 402 }), /no credits/],
    ['wrong API key', Response.json({ error: { message: 'Incorrect API key: sk-123' } }, { status: 401 }), /did not accept the API key/],
    ['blocked request', Response.json({ error: { message: 'flagged' } }, { status: 403 }), /blocked this request.*content filter/],
    ['too long context', Response.json({ error: { message: 'maximum context length' } }, { status: 400 }), /chat can be too long/],
  ]
  test.each(failures)('%s: throws an error for the user', async (_name, reply, expected) => {
    api.reply(reply)
    const error = await chat().then(() => null, (e: Error) => e)
    expect(error?.name).toBe('ModelError')
    expect(error?.message).toMatch(expected)
    expect(error?.message).not.toContain('sk-123')
  })
})
