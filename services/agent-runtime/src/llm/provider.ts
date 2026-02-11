import type { ChatParams, ChatChunk, ChatMessage, ContentBlock, LLMToolDef } from '@daemon/shared'

const OPENAI_URL = 'https://api.openai.com/v1/chat/completions'

export class OpenAIProvider {
  private apiKey: string

  constructor(apiKey?: string) {
    this.apiKey = apiKey ?? process.env.OPENAI_API_KEY ?? ''
  }

  async *chat(params: ChatParams): AsyncGenerator<ChatChunk> {
    const { messages, tools, maxTokens, temperature, systemPrompt } = params
    const model = (params.model as { model?: string }).model ?? 'gpt-4.1-mini'

    // Build OpenAI-format messages
    const oaiMessages = this.convertMessages(messages, systemPrompt)
    const oaiTools = tools?.map(this.convertTool)

    const body: Record<string, unknown> = {
      model,
      messages: oaiMessages,
      max_tokens: maxTokens,
      stream: true,
      ...(oaiTools && oaiTools.length > 0 ? { tools: oaiTools } : {}),
      ...(temperature !== undefined ? { temperature } : {}),
    }

    const response = await fetch(OPENAI_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })

    if (!response.ok) {
      const errText = await response.text()
      throw new Error(`OpenAI API error ${response.status}: ${errText}`)
    }

    if (!response.body) {
      throw new Error('No response body from OpenAI')
    }

    // Parse SSE stream
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let fullText = ''
    // Track tool calls by index: { id, name, arguments }
    const toolCallsMap = new Map<number, { id: string; name: string; arguments: string }>()
    let stopReason: 'end_turn' | 'tool_use' = 'end_turn'
    let inputTokens = 0
    let outputTokens = 0

    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''

      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed || !trimmed.startsWith('data: ')) continue
        const data = trimmed.slice(6)
        if (data === '[DONE]') continue

        let parsed: any
        try {
          parsed = JSON.parse(data)
        } catch {
          continue
        }

        // Handle usage info
        if (parsed.usage) {
          inputTokens = parsed.usage.prompt_tokens ?? 0
          outputTokens = parsed.usage.completion_tokens ?? 0
        }

        const choice = parsed.choices?.[0]
        if (!choice) continue

        const delta = choice.delta
        if (!delta) continue

        // Text content
        if (delta.content) {
          fullText += delta.content
          yield { type: 'text_delta', text: delta.content }
        }

        // Tool calls (OpenAI format)
        if (delta.tool_calls) {
          for (const tc of delta.tool_calls) {
            const idx = tc.index ?? 0
            if (tc.id) {
              // New tool call starting
              toolCallsMap.set(idx, { id: tc.id, name: tc.function?.name ?? '', arguments: '' })
              yield { type: 'tool_use_start', id: tc.id, name: tc.function?.name ?? '' }
            }
            if (tc.function?.arguments) {
              const existing = toolCallsMap.get(idx)
              if (existing) {
                existing.arguments += tc.function.arguments
                yield { type: 'tool_use_delta', partialJson: tc.function.arguments }
              }
            }
          }
        }

        // Check finish reason
        if (choice.finish_reason === 'tool_calls' || choice.finish_reason === 'function_call') {
          stopReason = 'tool_use'
        }
      }
    }

    // Close out any open tool calls
    for (const [, tc] of toolCallsMap) {
      yield { type: 'tool_use_end' }
      if (tc.id) stopReason = 'tool_use'
    }

    yield {
      type: 'message_stop',
      stopReason,
      usage: { inputTokens, outputTokens },
    }
  }

  private convertMessages(messages: ChatMessage[], systemPrompt?: string): Record<string, unknown>[] {
    const oaiMessages: Record<string, unknown>[] = []

    // System prompt as first message
    if (systemPrompt) {
      oaiMessages.push({ role: 'system', content: systemPrompt })
    }

    for (const msg of messages) {
      if (typeof msg.content === 'string') {
        oaiMessages.push({ role: msg.role, content: msg.content })
        continue
      }

      // Handle content blocks (tool_use results from previous iterations)
      const blocks = msg.content as ContentBlock[]

      if (msg.role === 'assistant') {
        // Convert assistant content blocks → OpenAI format with tool_calls
        let text = ''
        const toolCalls: Record<string, unknown>[] = []
        for (const block of blocks) {
          if (block.type === 'text') {
            text += block.text
          } else if (block.type === 'tool_use') {
            toolCalls.push({
              id: block.id,
              type: 'function',
              function: {
                name: block.name,
                arguments: typeof block.input === 'string' ? block.input : JSON.stringify(block.input),
              },
            })
          }
        }
        const assistantMsg: Record<string, unknown> = { role: 'assistant', content: text || '' }
        if (toolCalls.length > 0) assistantMsg.tool_calls = toolCalls
        oaiMessages.push(assistantMsg)
      } else if (msg.role === 'user') {
        // Convert tool_result blocks → separate tool role messages
        for (const block of blocks) {
          if (block.type === 'tool_result') {
            oaiMessages.push({
              role: 'tool',
              tool_call_id: block.tool_use_id,
              content: block.content,
            })
          } else if (block.type === 'text') {
            oaiMessages.push({ role: 'user', content: block.text })
          }
        }
      }
    }

    return oaiMessages
  }

  private convertTool(tool: LLMToolDef): Record<string, unknown> {
    return {
      type: 'function',
      function: {
        name: tool.name,
        description: tool.description,
        parameters: tool.input_schema,
      },
    }
  }
}
