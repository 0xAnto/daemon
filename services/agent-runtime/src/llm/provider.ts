import {
  getModelConfig,
  MissingApiKeyError,
  OpenRouterError,
  streamResponse,
  type ChatChunk,
  type ChatMessage,
  type ChatParams,
  type LLMProvider,
  type ModelUsage,
  type ResponseUsage,
} from '@daemon/shared'

// Reasoning tokens and text share this limit.
const MAX_OUTPUT_TOKENS = 25_000

/** A failed model call. `message` is safe to show to the user; `cause` has the details. */
export class ModelError extends Error {
  constructor(
    message: string,
    readonly details: { cause?: unknown; usage?: ModelUsage } = {},
  ) {
    super(message, { cause: details.cause })
    this.name = 'ModelError'
  }
}

export class OpenRouterProvider implements LLMProvider {
  async *chat(params: ChatParams): AsyncGenerator<ChatChunk> {
    try {
      yield* this.stream(params)
    } catch (err) {
      throw toModelError(err)
    }
  }

  private async *stream({ messages, tools, toolChoice, systemPrompt, signal }: ChatParams): AsyncGenerator<ChatChunk> {
    const { model, effort } = getModelConfig()
    const stream = streamResponse(
      {
        model,
        input: buildInput(messages, systemPrompt),
        reasoning: { effort },
        max_output_tokens: MAX_OUTPUT_TOKENS,
        ...(tools?.length && {
          tools: tools.map((t) => ({
            type: 'function',
            name: t.name,
            description: t.description,
            parameters: t.input_schema,
            strict: false, // strict mode makes each optional parameter required
          })),
          tool_choice: toolChoice ?? 'auto',
        }),
      },
      { signal },
    )

    const callIds = new Map<number, string>() // output index -> call id

    for await (const event of stream) {
      switch (event.type) {
        case 'response.output_text.delta':
          yield { type: 'text_delta', text: event.delta }
          break

        case 'response.output_item.added':
          if (event.item.type === 'function_call') {
            callIds.set(event.output_index, event.item.call_id)
            yield { type: 'tool_use_start', id: event.item.call_id, name: event.item.name }
          }
          break

        case 'response.function_call_arguments.delta': {
          const id = callIds.get(event.output_index)
          if (id) yield { type: 'tool_use_delta', id, partialJson: event.delta }
          break
        }

        case 'response.output_item.done':
          if (event.item.type === 'function_call') {
            const { call_id: id, name, arguments: args } = event.item
            yield { type: 'tool_use_end', id, name, arguments: args }
          }
          break

        case 'response.refusal.done':
          throw new ModelError(`The model did not accept this request: ${event.refusal}`)

        case 'response.completed':
          yield { type: 'message_stop', outputItems: event.response.output, usage: toUsage(event.response.usage) }
          return

        case 'response.incomplete': {
          const reason = event.response.incomplete_details?.reason
          throw new ModelError(
            reason === 'content_filter'
              ? 'The content filter of the model stopped the reply. Change your message and try again.'
              : 'The reply was too long, and the model stopped before the end. Ask for a shorter answer.',
            { cause: `response.incomplete: ${reason}`, usage: toUsage(event.response.usage) },
          )
        }

        case 'response.failed': {
          const { error, usage } = event.response
          throw failure(error?.code, error?.message, toUsage(usage))
        }

        case 'error':
          throw failure(event.code, event.message)
      }
    }
    throw new ModelError('The connection to the model closed before the end of the reply. Try again.')
  }
}

function buildInput(messages: ChatMessage[], systemPrompt?: string): unknown[] {
  const input: unknown[] = systemPrompt ? [{ role: 'developer', content: systemPrompt }] : []
  for (const m of messages) {
    if (m.role === 'output') input.push(...m.items)
    else if (m.role === 'tool') input.push({ type: 'function_call_output', call_id: m.toolCallId, output: m.content })
    else input.push({ role: m.role, content: m.content })
  }
  return input
}

function toUsage(usage: ResponseUsage | null | undefined): ModelUsage {
  return { inputTokens: usage?.input_tokens ?? 0, outputTokens: usage?.output_tokens ?? 0, costUsd: usage?.cost }
}

const RATE_LIMIT = 'OpenRouter refused the request because of a rate limit. Try again later.'
const NO_CREDITS = 'The OpenRouter account has no credits left. Add credits and try again.'
const UNAVAILABLE = 'The model is not available at the moment. Try again.'

function failure(code?: string | null, message?: string, usage?: ModelUsage) {
  return new ModelError(code === 'rate_limit_exceeded' ? RATE_LIMIT : UNAVAILABLE, { cause: `${code}: ${message}`, usage })
}

/** An abort error stays as it is. */
function toModelError(err: unknown): unknown {
  if (err instanceof MissingApiKeyError) {
    return new ModelError('The server has no API key. Set OPENROUTER_API_KEY and start the server again.', { cause: err })
  }
  if (!(err instanceof OpenRouterError)) return err
  switch (err.status) {
    case 401:
      return new ModelError('OpenRouter did not accept the API key of the server. Check OPENROUTER_API_KEY.', { cause: err })
    case 403:
      return new ModelError(
        'OpenRouter blocked this request. The cause can be a content filter, a guardrail, or a limit of the API key. Change your message, or check the OpenRouter account.',
        { cause: err },
      )
    case 402:
      return new ModelError(NO_CREDITS, { cause: err })
    case 429:
      return new ModelError(RATE_LIMIT, { cause: err })
    case 400:
      return new ModelError(
        'OpenRouter did not accept the request. The chat can be too long, or a model setting can be wrong. Start a new chat, or check OPENROUTER_MODEL and OPENROUTER_REASONING_EFFORT.',
        { cause: err },
      )
    case 404:
      return new ModelError('OpenRouter did not accept the request. Check OPENROUTER_MODEL and OPENROUTER_REASONING_EFFORT.', { cause: err })
    default:
      return new ModelError(UNAVAILABLE, { cause: err })
  }
}
