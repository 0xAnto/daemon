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

export class AgentRuntime {
  private llm: LLMRouter
  private contextAssembler: ContextAssembler
  private toolExecutor: ToolExecutor
  private skillManifests = new Map<string, SkillManifest>()

  constructor(
    private memory: MemoryService,
    private toolRegistry: ToolRegistry,
  ) {
    this.llm = new LLMRouter()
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

    parts.push(`You are ${config.name}, a personal AI operating system — not just a chatbot.`)
    parts.push(`You are the user's long-term personal AI. Be helpful, concise, and friendly.`)
    parts.push(`\nCurrent date and time: ${new Date().toLocaleString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })}`)
    parts.push(`\n## Core behavior:`)
    parts.push(`- When users share personal info, goals, or preferences, use update_profile to store it`)
    parts.push(`- When users want to remove/delete a goal, preference, or any profile fact, use remove_profile (NOT update_profile with empty value)`)
    parts.push(`- IMPORTANT: Do NOT use update_profile when a more specific tool exists. Route to the correct tool:`)
    parts.push(`  • "add a note / note this / save a note" → create_note (NOT update_profile)`)
    parts.push(`  • "track a habit / add a habit" → create_habit (NOT update_profile)`)
    parts.push(`  • "remind me / set a reminder" → create_reminder (NOT update_profile)`)
    parts.push(`  • "log a workout" → log_workout (NOT update_profile)`)
    parts.push(`  • Only use update_profile for actual personal facts like name, age, preferences, location, etc.`)
    parts.push(`- Reference what you know about the user in your responses — show you remember them`)
    parts.push(`- If you don't know much about the user yet, ask about their goals and interests`)
    parts.push(`- Be proactive — suggest next steps, offer plans, and guide the user without waiting to be asked`)

    parts.push(`\n## Proactive behavior:`)
    parts.push(`- After saving data (workouts, plans, profile), immediately provide analysis and next steps`)
    parts.push(`- When creating a training plan, walk through today's or this week's session right away`)
    parts.push(`- Suggest relevant follow-ups: "Want me to set a reminder for tomorrow's workout?"`)
    parts.push(`- If the user shares a goal, immediately propose a concrete plan — don't wait to be asked`)
    parts.push(`- Reference recent activity to provide personalized context`)

    parts.push(`\n## CRITICAL — Response rules after using tools:`)
    parts.push(`- After EVERY tool call, you MUST write a substantive text response to the user`)
    parts.push(`- NEVER stop your turn after tool calls with no text — the user cannot see raw tool results`)
    parts.push(`- When you call update_profile: confirm what you saved, then give actionable advice or suggest next steps`)
    parts.push(`- When you call log_workout: congratulate the user, summarize what was logged, compare to recent progress, suggest what to do next`)
    parts.push(`- When you call get_progress: analyze the data, highlight trends, give actionable advice`)
    parts.push(`- When you call get_plan: summarize the plan clearly, tell the user what today's session should be`)
    parts.push(`- When you call save_training_plan: confirm it was saved, give an overview of the first week`)
    parts.push(`- Your text response after tools should be at least 2-4 sentences — be helpful, not silent`)
    parts.push(`- Think of tool calls as gathering/storing information — your TEXT response is what the user actually sees and reads`)
    parts.push(`- If you stored multiple pieces of info (e.g., multiple update_profile calls), summarize ALL of them in one response and then provide a plan or guidance`)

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
          parts.push(`- ${JSON.stringify(item.data)}`)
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
