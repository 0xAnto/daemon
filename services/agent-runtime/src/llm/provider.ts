import OpenAI from 'openai'
import type { ChatParams, ChatChunk, ChatMessage, ContentBlock, LLMToolDef } from '@daemon/shared'

export class OpenAIProvider {
  private client: OpenAI

  constructor() {
    this.client = new OpenAI()
  }

  async *chat(params: ChatParams): AsyncGenerator<ChatChunk> {
    const { messages, tools, maxTokens, systemPrompt, signal } = params
    const input = this.buildInput(messages, systemPrompt)
    const toolDefs = tools?.map(this.convertTool).filter(Boolean)

    const stream = await this.client.responses.create({
      model: 'gpt-4.1-mini',
      input: input as any,
      tools: toolDefs?.length ? toolDefs as any : undefined,
      stream: true,
      ...(maxTokens ? { max_output_tokens: maxTokens } : {}),
    }, { signal })

    let stopReason: 'end_turn' | 'tool_use' = 'end_turn'
    let inputTokens = 0
    let outputTokens = 0

    for await (const event of stream) {
      switch (event.type) {
        case 'response.output_text.delta':
          yield { type: 'text_delta', text: event.delta }
          break

        case 'response.output_item.added':
          if (event.item.type === 'function_call') {
            yield { type: 'tool_use_start', id: event.item.call_id, name: event.item.name }
            stopReason = 'tool_use'
          }
          break

        case 'response.function_call_arguments.delta':
          yield { type: 'tool_use_delta', partialJson: event.delta }
          break

        case 'response.function_call_arguments.done':
          yield { type: 'tool_use_end' }
          break

        case 'response.completed':
          inputTokens = event.response.usage?.input_tokens ?? 0
          outputTokens = event.response.usage?.output_tokens ?? 0
          break
      }
    }

    yield { type: 'message_stop', stopReason, usage: { inputTokens, outputTokens } }
  }

  private buildInput(messages: ChatMessage[], systemPrompt?: string): unknown[] {
    const input: unknown[] = []
    if (systemPrompt) input.push({ role: 'developer', content: systemPrompt })

    for (const msg of messages) {
      if (typeof msg.content === 'string') {
        input.push({ role: msg.role, content: msg.content })
        continue
      }

      const blocks = msg.content as ContentBlock[]
      if (msg.role === 'assistant') {
        for (const block of blocks) {
          if (block.type === 'text' && block.text) {
            input.push({ role: 'assistant', content: block.text })
          } else if (block.type === 'tool_use') {
            input.push({
              type: 'function_call',
              call_id: block.id,
              name: block.name,
              arguments: typeof block.input === 'string' ? block.input : JSON.stringify(block.input),
            })
          }
        }
      } else if (msg.role === 'user') {
        for (const block of blocks) {
          if (block.type === 'tool_result') {
            input.push({ type: 'function_call_output', call_id: block.tool_use_id, output: block.content })
          } else if (block.type === 'text') {
            input.push({ role: 'user', content: block.text })
          }
        }
      }
    }
    return input
  }

  private convertTool(tool: LLMToolDef) {
    return { type: 'function' as const, name: tool.name, description: tool.description, parameters: tool.input_schema }
  }
}
