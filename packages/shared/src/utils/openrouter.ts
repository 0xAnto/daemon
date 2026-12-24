import { setTimeout as sleep } from 'node:timers/promises'

/** Use only hosts that do not keep the prompts (health data) and that support each parameter of the request. */
const PROVIDER = { data_collection: 'deny', require_parameters: true }
const MAX_RETRIES = 2
const MAX_RETRY_DELAY_MS = 8_000

/** The chat model and its reasoning effort. */
export function getModelConfig(): { model: string; effort: string } {
  return {
    model: process.env.OPENROUTER_MODEL || 'deepseek/deepseek-v4.1-flash-1214',
    effort: process.env.OPENROUTER_REASONING_EFFORT || 'low',
  }
}

export class MissingApiKeyError extends Error {
  constructor() {
    super('OPENROUTER_API_KEY is not set')
  }
}

/** A request that failed. `status` is the HTTP status, if there is one. The message can contain private data. */
export class OpenRouterError extends Error {
  constructor(message: string, readonly status?: number, options?: ErrorOptions) {
    super(status ? `${status}: ${message}` : message, options)
    this.name = 'OpenRouterError'
  }
}

export interface RequestOptions {
  signal?: AbortSignal
  maxRetries?: number
}

export type OutputItem =
  | { type: 'function_call'; call_id: string; name: string; arguments: string }
  | { type: 'message'; content: { type: string; text?: string }[] }
  | { type: 'reasoning' }

export interface ResponseUsage {
  input_tokens: number
  output_tokens: number
  /** USD */
  cost?: number
}

interface ModelResponse {
  status: string
  output: OutputItem[]
  usage?: ResponseUsage | null
  error?: { code?: string; message?: string } | null
  incomplete_details?: { reason?: string } | null
}

/** The events that the app uses. The API also sends other types. */
export type ResponseEvent =
  | { type: 'response.output_text.delta'; output_index: number; delta: string }
  | { type: 'response.output_item.added' | 'response.output_item.done'; output_index: number; item: OutputItem }
  | { type: 'response.function_call_arguments.delta'; output_index: number; delta: string }
  | { type: 'response.refusal.done'; refusal: string }
  | { type: 'response.completed' | 'response.incomplete' | 'response.failed'; response: ModelResponse }
  | { type: 'error'; code?: string | null; message?: string }

/** Streams one model response. Retries only before the stream starts. */
export async function* streamResponse(
  body: Record<string, unknown>,
  options: RequestOptions = {},
): AsyncGenerator<ResponseEvent> {
  const response = await post('/responses', { ...body, store: false, stream: true }, options)
  // The web client also type-checks this file, and the DOM types have no async iterator for a stream.
  const stream = response.body as unknown as AsyncIterable<Uint8Array>
  try {
    for await (const data of readEvents(stream)) yield JSON.parse(data)
  } catch (err) {
    if (options.signal?.aborted) throw err
    throw new OpenRouterError('The stream broke', undefined, { cause: err })
  }
}

/** Makes one model call that answers with JSON in the given schema. Throws if the answer is not complete. */
export async function generateJson<T>(
  { name, schema, instructions, input, effort }: {
    name: string
    schema: Record<string, unknown>
    instructions: string
    input: string
    effort: string
  },
  options?: RequestOptions,
): Promise<T> {
  const response = await postJson<ModelResponse>(
    '/responses',
    {
      model: getModelConfig().model,
      reasoning: { effort },
      instructions,
      input,
      text: { format: { type: 'json_schema', name, strict: true, schema } },
      store: false,
    },
    options,
  )
  const text = response.output
    .flatMap((item) => (item.type === 'message' ? item.content : []))
    .map((part) => part.text ?? '')
    .join('')
  if (response.status !== 'completed' || !text) throw new OpenRouterError(`No complete answer (status: ${response.status})`)
  return JSON.parse(text) as T
}

/** One vector for each input text, in order. */
export async function createEmbeddings(
  body: { model: string; input: string[]; dimensions: number },
  options?: RequestOptions,
): Promise<number[][]> {
  // A chat turn waits for this call, and some hosts are often slow.
  const request = { ...body, provider: { ...PROVIDER, sort: 'latency' } }
  const { data } = await postJson<{ data: { index: number; embedding: number[] }[] }>('/embeddings', request, options)
  return data.sort((a, b) => a.index - b.index).map((d) => d.embedding)
}

async function postJson<T>(path: string, body: object, options?: RequestOptions): Promise<T> {
  const json = (await (await post(path, body, options)).json()) as T & { error?: { code?: unknown; message?: string } | null }
  // OpenRouter can answer 200 and then report an error of the model host in the body.
  if (json.error) {
    const { code, message } = json.error
    throw new OpenRouterError(message ?? 'Unknown error', typeof code === 'number' ? code : undefined)
  }
  return json
}

/** Retries a connection failure, 408, 429, and 5xx. */
async function post(path: string, body: object, { signal, maxRetries = MAX_RETRIES }: RequestOptions = {}): Promise<Response> {
  const apiKey = process.env.OPENROUTER_API_KEY
  if (!apiKey) throw new MissingApiKeyError()
  const url = `${process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1'}${path}`
  const init = {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ provider: PROVIDER, ...body }),
    signal,
  }

  for (let attempt = 0; ; attempt++) {
    let error: OpenRouterError
    let delayMs = 500 * 2 ** attempt * (1 + Math.random() / 4)
    try {
      const response = await fetch(url, init)
      if (response.ok) return response
      const retryAfter = response.headers.get('Retry-After')
      if (retryAfter && Number(retryAfter) >= 0) delayMs = Number(retryAfter) * 1000
      error = new OpenRouterError((await response.text()).slice(0, 1000), response.status)
    } catch (err) {
      if (signal?.aborted) throw err
      error = new OpenRouterError('No connection', undefined, { cause: err })
    }
    const { status } = error
    const canRetry = status === undefined || status === 408 || status === 429 || status >= 500
    if (!canRetry || attempt >= maxRetries || delayMs > MAX_RETRY_DELAY_MS) throw error
    await sleep(delayMs, undefined, { signal })
  }
}

/** The `data` of each server-sent event. An empty line ends an event, so an event that is cut off is not returned. */
async function* readEvents(body: AsyncIterable<Uint8Array>): AsyncGenerator<string> {
  const decoder = new TextDecoder()
  let rest = ''
  let data: string[] = []
  for await (const bytes of body) {
    const lines = (rest + decoder.decode(bytes, { stream: true })).split('\n')
    rest = lines.pop()!
    for (const line of lines.map((l) => l.replace(/\r$/, ''))) {
      if (line.startsWith('data:')) data.push(line.slice(5).trim())
      if (line !== '' || data.length === 0) continue
      const event = data.join('\n')
      data = []
      if (event !== '[DONE]') yield event
    }
  }
}
