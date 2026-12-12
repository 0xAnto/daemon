import type {
  AgentConfig,
  AgentInput,
  StreamChunk,
  ChatMessage,
  ContentBlock,
  ChatChunk,
  ToolResult,
  SkillManifest,
} from '@daemon/shared'
import { LLMRouter } from './llm/router'
import { ContextAssembler } from './context-assembler'
import { ToolRegistry } from './tools/registry'
import { ToolExecutor } from './tools/executor'
import { MemoryService } from '@daemon/memory-service'

const MAX_TOOL_ITERATIONS = 5

type LLM = Pick<LLMRouter, 'chat'>

export class AgentRuntime {
  private contextAssembler: ContextAssembler
  private toolExecutor: ToolExecutor
  private skillManifests = new Map<string, SkillManifest>()

  constructor(
    private memory: MemoryService,
    private toolRegistry: ToolRegistry,
    private llm: LLM = new LLMRouter(),
  ) {
    this.contextAssembler = new ContextAssembler(memory)
    this.toolExecutor = new ToolExecutor(toolRegistry)
  }

  registerSkill(manifest: SkillManifest): void {
    this.skillManifests.set(manifest.id, manifest)
  }

  async *execute(config: AgentConfig, input: AgentInput): AsyncGenerator<StreamChunk> {
    // 1. Assemble context
    const context = await this.contextAssembler.assemble({
      userId: input.userId,
      sessionId: input.sessionId,
      skillId: input.skillId ?? config.activeSkills[0] ?? null,
      userMessage: input.message,
    })

    // 2. Build system prompt
    const systemPrompt = this.buildSystemPrompt(config, context)

    // 3. Build initial messages
    const messages: ChatMessage[] = [
      ...context.recentConversation.map((m) => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      })),
      { role: 'user', content: input.message },
    ]

    // 4. Get tool definitions
    const tools = this.toolRegistry.getToolDefsForSkills(config.activeSkills)

    // 5. Save user message to conversation log
    await this.memory.conversation.append(input.userId, input.sessionId, 'user', input.message)

    // 6. Execute with tool loop
    let iterations = 0
    const allToolResults: ToolResult[] = []
    let totalInputTokens = 0
    let totalOutputTokens = 0
    let fullAssistantText = ''

    while (iterations < MAX_TOOL_ITERATIONS) {
      if (input.signal?.aborted) return // client gone: stop before the next model call

      // Call LLM
      let stopReason: 'end_turn' | 'tool_use' = 'end_turn'
      let currentText = ''
      const toolCalls: { id: string; name: string; input: string }[] = []
      let currentToolCall: { id: string; name: string; input: string } | null = null

      for await (const chunk of this.llm.chat({
        model: { tier: config.modelTier },
        messages,
        tools: tools.length > 0 ? tools : undefined,
        maxTokens: 4096,
        systemPrompt,
        stream: true,
        signal: input.signal,
      })) {
        switch (chunk.type) {
          case 'text_delta':
            currentText += chunk.text
            yield { type: 'text_delta', text: chunk.text }
            break

          case 'tool_use_start':
            currentToolCall = { id: chunk.id, name: chunk.name, input: '' }
            yield { type: 'tool_call_start', toolName: chunk.name, toolCallId: chunk.id }
            break

          case 'tool_use_delta':
            if (currentToolCall) {
              currentToolCall.input += chunk.partialJson
              yield { type: 'tool_call_delta', toolCallId: currentToolCall.id, partialArgs: chunk.partialJson }
            }
            break

          case 'tool_use_end':
            if (currentToolCall) {
              toolCalls.push(currentToolCall)
              yield { type: 'tool_call_end', toolCallId: currentToolCall.id }
              currentToolCall = null
            }
            break

          case 'message_stop':
            stopReason = chunk.stopReason
            totalInputTokens += chunk.usage.inputTokens
            totalOutputTokens += chunk.usage.outputTokens
            break
        }
      }

      fullAssistantText += currentText

      // If no tool calls, we're done
      if (stopReason === 'end_turn' || toolCalls.length === 0) {
        break
      }

      // Build assistant message with content blocks
      const assistantContent: ContentBlock[] = []
      if (currentText) {
        assistantContent.push({ type: 'text', text: currentText })
      }
      for (const tc of toolCalls) {
        let parsedInput: unknown
        try {
          parsedInput = JSON.parse(tc.input)
        } catch {
          parsedInput = {}
        }
        assistantContent.push({
          type: 'tool_use',
          id: tc.id,
          name: tc.name,
          input: parsedInput,
        })
      }
      messages.push({ role: 'assistant', content: assistantContent })

      // Execute tools and build tool result message
      const toolResultBlocks: ContentBlock[] = []
      for (const tc of toolCalls) {
        let parsedInput: unknown
        try {
          parsedInput = JSON.parse(tc.input)
        } catch {
          parsedInput = {}
        }

        const result = await this.toolExecutor.execute(
          tc.name,
          tc.id,
          parsedInput,
          { userId: input.userId, db: null },
        )
        allToolResults.push(result)

        // Intercept UI mutation sentinel from update_ui tool
        const resultData = result.result as Record<string, unknown> | undefined
        if (resultData && resultData._ui_mutation === true) {
          yield {
            type: 'ui_mutation',
            mutation: resultData.mutation as import('@daemon/shared').UIMutation,
          }
        }

        yield {
          type: 'tool_result',
          toolCallId: tc.id,
          result: result.error ?? result.result,
        }

        toolResultBlocks.push({
          type: 'tool_result',
          tool_use_id: tc.id,
          content: JSON.stringify(result.error ?? result.result),
        })
      }

      messages.push({ role: 'user', content: toolResultBlocks })
      iterations++
    }

    // 6b. Force follow-up if tools ran but model produced no/minimal text
    if (input.signal?.aborted) return
    if (allToolResults.length > 0 && fullAssistantText.trim().length < 10) {
      messages.push({
        role: 'user',
        content: '[System: You just executed tools successfully. Now write a helpful response to the user summarizing what you did, what data you gathered or stored, and suggest clear next steps or provide guidance. Be specific and actionable. Do NOT call any more tools.]',
      })

      for await (const chunk of this.llm.chat({
        model: { tier: config.modelTier },
        messages,
        tools: undefined,
        maxTokens: 2048,
        systemPrompt,
        stream: true,
        signal: input.signal,
      })) {
        switch (chunk.type) {
          case 'text_delta':
            fullAssistantText += chunk.text
            yield { type: 'text_delta', text: chunk.text }
            break
          case 'message_stop':
            totalInputTokens += chunk.usage.inputTokens
            totalOutputTokens += chunk.usage.outputTokens
            break
        }
      }
    }

    // 7. Save assistant response
    if (fullAssistantText) {
      await this.memory.conversation.append(
        input.userId,
        input.sessionId,
        'assistant',
        fullAssistantText,
      )
    }

    // 8. Create episodic memory asynchronously (don't block response)
    if (fullAssistantText && input.message) {
      this.memory.createEpisodeWithEmbedding(
        input.userId,
        `User: ${input.message}\nAssistant: ${fullAssistantText.slice(0, 500)}`,
        { skillId: input.skillId ?? config.activeSkills[0], importance: 0.5 },
      ).catch((err) => console.error('Failed to create episodic memory:', err))
    }

    // 9. Yield done
    yield {
      type: 'done',
      usage: { inputTokens: totalInputTokens, outputTokens: totalOutputTokens },
    }
  }

  private buildSystemPrompt(config: AgentConfig, context: import('@daemon/shared').AssembledContext): string {
    const parts: string[] = []

    parts.push(`You are ${config.name}, the user's personal AI operating system — a long-term assistant that remembers them, not a stateless chatbot.`)
    parts.push(`Be warm, concise, and genuinely useful. Reference what you know about the user so they feel remembered.`)
    parts.push(`\nCurrent date and time: ${new Date().toLocaleString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })}`)

    parts.push(`\n## Memory`)
    parts.push(`- When the user shares a durable fact about themselves — a goal, preference, or personal/health detail — call update_profile to remember it.`)
    parts.push(`- When they want a fact forgotten, call remove_profile (never update_profile with an empty value).`)
    parts.push(`- Use update_profile ONLY for durable personal facts. Route concrete actions to their dedicated tool instead (e.g. logging exercise → log_workout). Don't store an activity as a "fact".`)

    parts.push(`\n## Be proactive`)
    parts.push(`- Don't wait to be asked. After the user shares a goal, propose a concrete plan; after saving data, give analysis and a clear next step.`)
    parts.push(`- Ground every suggestion in their actual goals and recent activity.`)

    parts.push(`\n## After calling tools — always reply in words`)
    parts.push(`- The user never sees raw tool output. Your written reply IS their entire experience of the turn.`)
    parts.push(`- After any tool call, write a substantive response (2–4 sentences): confirm what happened, then give analysis, encouragement, or the next step. Never end the turn silently.`)
    parts.push(`- If you called several tools, summarize all of them together, then guide.`)

    // Add profile context
    if (context.profile.length > 0) {
      parts.push('\n## What you know about this user:')
      for (const fact of context.profile) {
        parts.push(`- ${fact.category}/${fact.key}: ${fact.value}`)
      }
    }

    // Add episodic context
    if (context.episodic.length > 0) {
      parts.push('\n## Relevant memories:')
      for (const ep of context.episodic) {
        parts.push(`- [${ep.type}] ${ep.content}`)
      }
    }

    // Add structured data context (labeled by entity type)
    if (context.structured.length > 0) {
      const trainingPlans = context.structured.filter((i) => i.entityType === 'training_plan')
      const workouts = context.structured.filter((i) => i.entityType === 'workout')
      const other = context.structured.filter((i) => i.entityType !== 'training_plan' && i.entityType !== 'workout')

      if (trainingPlans.length > 0) {
        parts.push('\n## Active Training Plan:')
        for (const item of trainingPlans) {
          const d = item.data as Record<string, unknown>
          parts.push(`- Name: ${d.name ?? 'Unnamed'} | Goal: ${d.goal ?? 'N/A'} | Duration: ${d.weeks ?? '?'} weeks | Active: ${d.active ?? false}`)
          parts.push(`  Do NOT create a new plan without first calling get_plan and asking the user.`)
        }
      }

      if (workouts.length > 0) {
        parts.push('\n## Recent Workouts:')
        for (const item of workouts) {
          const d = item.data as Record<string, unknown>
          const bits = [
            d.type,
            d.duration_min != null ? `${d.duration_min}min` : null,
            d.distance_km != null ? `${d.distance_km}km` : null,
            d.pace_per_km ? `${d.pace_per_km}/km` : null,
            d.date ? `(${d.date})` : null,
          ].filter(Boolean)
          parts.push(`- ${bits.join(' · ')}`)
        }
      }

      if (other.length > 0) {
        parts.push('\n## Other Data:')
        for (const item of other) {
          parts.push(`- ${JSON.stringify(item.data)}`)
        }
      }
    }

    // Add skill system prompts
    for (const part of context.systemPromptParts) {
      parts.push(part)
    }

    // Add skill-specific instructions
    for (const skillId of config.activeSkills) {
      const manifest = this.skillManifests.get(skillId)
      if (manifest) {
        parts.push(`\n## Skill: ${manifest.name}`)
        parts.push(manifest.personality.instructions)
      }
    }

    return parts.join('\n')
  }
}
