type SseEvent = { type: string; [key: string]: unknown }

const MODEL_USAGE = { input_tokens: 100, output_tokens: 20, cost: 0.0005 }

/** The events of a complete reply. */
export function completed(output: Record<string, any>[]): SseEvent[] {
  const events = output.flatMap((item, output_index): SseEvent[] => {
    if (item.type === 'message') {
      return [{ type: 'response.output_text.delta', output_index, delta: item.content[0].text }]
    }
    if (item.type === 'function_call') {
      return [
        { type: 'response.output_item.added', output_index, item: { ...item, arguments: '' } },
        { type: 'response.function_call_arguments.delta', output_index, delta: item.arguments },
        { type: 'response.output_item.done', output_index, item },
      ]
    }
    return [{ type: 'response.output_item.done', output_index, item }]
  })
  return [...events, { type: 'response.completed', response: { status: 'completed', output, usage: MODEL_USAGE } }]
}

export const message = (text: string) => ({
  type: 'message',
  id: 'msg_1',
  role: 'assistant',
  status: 'completed',
  content: [{ type: 'output_text', text, annotations: [] }],
})

export const functionCall = (name: string, args: unknown) => ({
  type: 'function_call',
  id: 'fc_1',
  call_id: 'call_1',
  name,
  arguments: JSON.stringify(args),
  status: 'completed',
})

/** A local model API. It sets the client environment; `stop` restores it. `embedWith(null)` makes embeddings fail. */
export function startModelApi() {
  const replies: (SseEvent[] | Response)[] = []
  const requests: Record<string, any>[] = []
  let embed: ((text: string) => number[]) | null = () => [1, ...new Array(1535).fill(0)]

  const server = Bun.serve({
    port: 0,
    async fetch(req) {
      const body = (await req.json()) as Record<string, any>
      if (new URL(req.url).pathname.endsWith('/embeddings')) {
        if (!embed) return Response.json({ error: { message: 'no embeddings' } }, { status: 400 })
        const input = [body.input].flat() as string[]
        return Response.json({ data: input.map((text, index) => ({ index, embedding: embed!(text) })) })
      }
      requests.push(body)
      const reply = replies.shift()
      if (!reply) return Response.json({ error: { message: 'no reply queued' } }, { status: 400 })
      if (reply instanceof Response) return reply
      return new Response(reply.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(''), {
        headers: { 'Content-Type': 'text/event-stream' },
      })
    },
  })

  const saved = { key: process.env.OPENROUTER_API_KEY, url: process.env.OPENROUTER_BASE_URL }
  process.env.OPENROUTER_API_KEY = 'test-key'
  process.env.OPENROUTER_BASE_URL = `http://127.0.0.1:${server.port}`

  return {
    requests,
    reply: (...next: (SseEvent[] | Response)[]) => void replies.push(...next),
    embedWith: (fn: ((text: string) => number[]) | null) => void (embed = fn),
    async stop() {
      if (saved.key === undefined) delete process.env.OPENROUTER_API_KEY
      else process.env.OPENROUTER_API_KEY = saved.key
      if (saved.url === undefined) delete process.env.OPENROUTER_BASE_URL
      else process.env.OPENROUTER_BASE_URL = saved.url
      await server.stop(true)
    },
  }
}
