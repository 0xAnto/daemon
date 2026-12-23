import {
  estimateTokens,
  getModelConfig,
  type AgentConfig,
  type AgentInput,
  type Approval,
  type AssembledContext,
  type ChatMessage,
  type ChatParams,
  type LLMProvider,
  type MessageMetadata,
  type ModelUsage,
  type SkillManifest,
  type Source,
  type StreamChunk,
  type ToolContext,
  type ToolResult,
  type UIMutation,
} from '@daemon/shared'
import type { MemoryService } from '@daemon/memory-service'
import { createApproval } from './approvals'
import { removeCitations, resolveCitations, sourcesOf } from './citations'
import { ModelError, OpenRouterProvider } from './llm/provider'
import { KeyedLock } from './lock'
import { clip, RunTrace } from './runs'
import { failureMessage, ToolExecutor, toolError } from './tools/executor'
import type { ToolRegistry } from './tools/registry'

const MAX_TOOL_ROUNDS = 5
const SKILL_CONTEXT_TOKENS = 2000
const MAX_TRACED_PROMPT_CHARS = 20_000

interface ToolCall {
  id: string
  name: string
  arguments: string
}

export class AgentRuntime {
  private toolExecutor: ToolExecutor
  private skillManifests = new Map<string, SkillManifest>()
  private sessionLock = new KeyedLock()

  constructor(
    private memory: MemoryService,
    private toolRegistry: ToolRegistry,
    private llm: LLMProvider = new OpenRouterProvider(),
  ) {
    this.toolExecutor = new ToolExecutor(toolRegistry)
  }

  registerSkill(manifest: SkillManifest): void {
    this.skillManifests.set(manifest.id, manifest)
  }

  /** Runs one chat turn. Throws if the turn fails. A cancelled turn ends without a `done` chunk. */
  async *execute(config: AgentConfig, input: AgentInput): AsyncGenerator<StreamChunk> {
    const trace = new RunTrace(getModelConfig().model)
    await trace.start(input.userId, input.sessionId, input.message)

    // The consumer can stop at any `yield`. Then only `finally` runs, and the turn counts as cancelled.
    let status: 'completed' | 'failed' | 'cancelled' = 'cancelled'
    let error: string | null = null
    try {
      // A retry after a stop must see the actions of the stopped turn, so it waits until that turn has stored them.
      const release = await this.sessionLock.acquire(input.sessionId, input.signal)
      try {
        yield* this.runTurn(config, input, trace)
      } finally {
        release()
      }
      status = 'completed'
    } catch (err) {
      if (!input.signal?.aborted) {
        status = 'failed'
        error = describeError(err)
        throw err
      }
    } finally {
      await trace.finish(status, error)
    }

    if (status === 'completed') yield { type: 'done', runId: trace.id, usage: trace.usage }
  }

  private async *runTurn(config: AgentConfig, input: AgentInput, trace: RunTrace): AsyncGenerator<StreamChunk> {
    const { userId, sessionId, signal } = input
    const ctx: ToolContext = { userId, timezone: input.timezone ?? 'UTC' }

    const { systemPrompt, history } = await this.buildContext(config, input, ctx, trace)
    // After a failed or cancelled turn, the last stored message has no reply. A retry must not store it twice.
    const last = history.at(-1)
    const isRetry = last?.role === 'user' && last.content === input.message
    if (!isRetry) await this.memory.conversation.append(userId, sessionId, 'user', input.message)
    const messages: ChatMessage[] = isRetry ? history : [...history, { role: 'user', content: input.message }]

    const tools = this.toolRegistry.getToolDefsForSkills(config.activeSkills)
    const retrieved = new Map<string, Source>()
    const toolCalls: NonNullable<MessageMetadata['toolCalls']> = []
    const actions: string[] = []
    let text = ''
    let isStored = false

    try {
      for (let round = 0; ; round++) {
        signal?.throwIfAborted()

        // After the last tool round the model must answer in text.
        const toolChoice = round < MAX_TOOL_ROUNDS ? 'auto' : 'none'
        const reply = yield* this.callModel({ messages, tools, toolChoice, systemPrompt, signal }, text !== '', trace)
        text += reply.text
        if (reply.toolCalls.length === 0 || toolChoice === 'none') break

        messages.push({ role: 'output', items: reply.outputItems })
        for (const call of reply.toolCalls) {
          signal?.throwIfAborted()
          const result = yield* this.callTool(call, input, ctx, trace, actions)
          const waits = (result.result as { status?: unknown } | null)?.status === 'waiting_for_approval'
          toolCalls.push({ id: call.id, name: call.name, status: waits ? 'waiting' : toolError(result) ? 'failed' : 'done' })
          for (const source of sourcesOf(result)) retrieved.set(source.id, source)
          messages.push({
            role: 'tool',
            toolCallId: call.id,
            content: JSON.stringify(result.error ? { error: result.error } : (result.result ?? null)),
          })
        }
      }

      if (!text.trim()) throw new ModelError('The model gave an empty reply. Try again.')

      const reply = resolveCitations(text, retrieved)
      await this.memory.conversation.append(userId, sessionId, 'assistant', reply.text, {
        runId: trace.id,
        toolCalls,
        sources: reply.sources,
      })
      isStored = true

      // Not awaited: the user does not wait for the embedding.
      this.memory
        .createEpisodeWithEmbedding(
          userId,
          `User: ${input.message}\nAssistant: ${removeCitations(reply.text).slice(0, 500)}`,
          { sessionId, skillId: input.skillId ?? config.activeSkills[0] },
        )
        .catch((err) => console.error('Failed to create episodic memory:', err))
    } finally {
      // Without this record, a retry repeats the actions, for example it logs a workout twice.
      if (!isStored && actions.length > 0) {
        const note = `My reply stopped before its end. The result of each action so far: ${actions.join(' ')}`
        const partial = resolveCitations(text, retrieved)
        await this.memory.conversation
          .append(userId, sessionId, 'assistant', `${partial.text}\n\n${note}`.trim(), {
            runId: trace.id,
            toolCalls,
            sources: partial.sources,
          })
          .catch((err) => console.error('Failed to store the stopped reply:', err))
      }
    }
  }

  /** Makes one model call. `continues` puts a paragraph break before text that follows text of an earlier round. */
  private async *callModel(
    params: ChatParams,
    continues: boolean,
    trace: RunTrace,
  ): AsyncGenerator<StreamChunk, { text: string; toolCalls: ToolCall[]; outputItems: unknown[] }> {
    const startedAt = performance.now()
    let text = ''
    const toolCalls: ToolCall[] = []
    let outputItems: unknown[] | undefined
    let usage: ModelUsage = { inputTokens: 0, outputTokens: 0 }
    let error: string | undefined

    try {
      for await (const chunk of this.llm.chat(params)) {
        switch (chunk.type) {
          case 'text_delta': {
            const delta = continues && !text ? `\n\n${chunk.text}` : chunk.text
            text += delta
            yield { type: 'text_delta', text: delta }
            break
          }
          case 'tool_use_start':
            yield { type: 'tool_call_start', toolName: chunk.name, toolCallId: chunk.id }
            break
          case 'tool_use_delta':
            yield { type: 'tool_call_delta', toolCallId: chunk.id, partialArgs: chunk.partialJson }
            break
          case 'tool_use_end':
            toolCalls.push({ id: chunk.id, name: chunk.name, arguments: chunk.arguments })
            yield { type: 'tool_call_end', toolCallId: chunk.id }
            break
          case 'message_stop':
            outputItems = chunk.outputItems
            usage = chunk.usage
            break
        }
      }
      if (!outputItems) throw new Error('The model call ended without a result')
      return { text, toolCalls, outputItems }
    } catch (err) {
      error = params.signal?.aborted ? 'The client cancelled the turn' : describeError(err)
      if (err instanceof ModelError && err.details.usage) usage = err.details.usage
      throw err
    } finally {
      trace.add(startedAt, {
        kind: 'llm',
        name: getModelConfig().model,
        input: { messages: params.messages.length, toolChoice: params.toolChoice },
        output: clip({ text, toolCalls: toolCalls.map(({ name, arguments: args }) => ({ name, arguments: args })) }),
        ...usage,
        error: error ?? (outputItems ? undefined : 'Stopped before the end of the reply'),
      })
    }
  }

  private async *callTool(
    call: ToolCall,
    input: AgentInput,
    ctx: ToolContext,
    trace: RunTrace,
    actions: string[],
  ): AsyncGenerator<StreamChunk, ToolResult> {
    const startedAt = performance.now()
    let args: unknown
    let result: ToolResult
    let approval: Approval | undefined
    try {
      args = parseArguments(call.arguments)
      const summary = await this.toolExecutor.approvalSummary(call.name, args, ctx)
      if (summary) {
        approval = await createApproval(ctx, { sessionId: input.sessionId, toolName: call.name, args, summary })
        result = {
          toolCallId: call.id,
          toolName: call.name,
          result: {
            status: 'waiting_for_approval',
            message: `This action has NOT run. It waits for approval: "${summary}" The app shows the user a card to approve or reject it. Do not call this tool again for the same action.`,
          },
        }
      } else {
        result = await this.toolExecutor.execute(call.name, call.id, args, ctx)
      }
    } catch (err) {
      result = {
        toolCallId: call.id,
        toolName: call.name,
        result: null,
        error: failureMessage(err),
      }
    }

    const error = toolError(result)
    trace.add(startedAt, {
      kind: 'tool',
      name: call.name,
      input: clip(args ?? call.arguments),
      output: clip(result.result),
      error,
    })

    // Before the first `yield`, because the client can stop there.
    const action = actionMessage(result)
    if (action) actions.push(action)

    if (approval) yield { type: 'approval_required', approval }

    // update_ui returns its change as data for the client.
    const ui = result.result as { _ui_mutation?: boolean; mutation?: UIMutation } | null | undefined
    if (ui?._ui_mutation && ui.mutation) yield { type: 'ui_mutation', mutation: ui.mutation }

    yield { type: 'tool_result', toolCallId: call.id, result: error ? { error } : result.result }
    return result
  }

  private async buildContext(config: AgentConfig, input: AgentInput, ctx: ToolContext, trace: RunTrace) {
    const startedAt = performance.now()
    const [memory, skillContexts] = await Promise.all([
      this.memory.assembleContext({ userId: input.userId, sessionId: input.sessionId, query: input.message }),
      Promise.all(config.activeSkills.map((id) => this.buildSkillContext(id, ctx))),
    ])
    const systemPrompt = this.buildSystemPrompt(config, ctx, memory, skillContexts)
    trace.add(startedAt, {
      kind: 'context',
      name: 'context',
      input: {
        profileFacts: memory.profile.length,
        memories: memory.episodic.length,
        historyMessages: memory.recentConversation.length,
      },
      output: clip(systemPrompt, MAX_TRACED_PROMPT_CHARS),
    })
    return { systemPrompt, history: memory.recentConversation }
  }

  private async buildSkillContext(skillId: string, ctx: ToolContext): Promise<string> {
    const manifest = this.skillManifests.get(skillId)
    if (!manifest?.buildContext) return ''
    try {
      return capLines(await manifest.buildContext(ctx), SKILL_CONTEXT_TOKENS)
    } catch (err) {
      console.error(`Failed to build the context of skill ${skillId}:`, err)
      return `The app could not load the current ${manifest.name} data. Use the tools to get it.`
    }
  }

  private buildSystemPrompt(
    config: AgentConfig,
    ctx: ToolContext,
    memory: AssembledContext,
    skillContexts: string[],
  ): string {
    const now = new Date().toLocaleString('en-US', { timeZone: ctx.timezone, dateStyle: 'full', timeStyle: 'short' })
    const parts = [
      `You are ${config.name}, the personal fitness coach of the user. You remember the user between conversations.
Be warm, concise, and useful. Use what you know about the user.

Current date and time: ${now} (${ctx.timezone})

## Memory
- When the user tells you a durable fact about themselves (a goal, a preference, a personal or health detail), call update_profile.
- When the user wants you to forget a fact, call remove_profile. Do not call update_profile with an empty value.
- Do not store an activity as a fact. Use the tool for that action, for example log_workout for exercise.

## Be proactive
- After the user gives a goal, propose a concrete plan. After you save data, give an analysis and a clear next step.
- Base each suggestion on the goals and the recent activity of the user.

## After a tool call
- The user does not read raw tool output. Always write a reply: say what happened, then give an analysis or the next step.
- If you called more than one tool, write about all of them in one reply.
- Never say that something is saved, logged, or changed if no tool did it in this turn.

## Length
- Write 60 to 150 words. Put the answer first. Write more only for a plan, or if the user asks for details.
- Give one next step or one question at the end, not a list of offers.`,
    ]

    for (const skillId of config.activeSkills) {
      const manifest = this.skillManifests.get(skillId)
      if (manifest) parts.push(`## Skill: ${manifest.name}\n${manifest.personality.instructions}`)
    }
    if (memory.profile.length > 0) {
      parts.push(`## What you know about the user\n${memory.profile.map((f) => `- ${f.category}/${f.key}: ${f.value}`).join('\n')}`)
    }
    if (memory.episodic.length > 0) {
      parts.push(`## Memories of earlier chats and of earlier parts of this chat\n${memory.episodic.map((e) => `- [${e.type}] ${e.content}`).join('\n')}`)
    }
    parts.push(...skillContexts.filter(Boolean))
    return parts.join('\n\n')
  }
}

/** The outcome of a call that changed data or waits for approval. Tools that only read have no `success` field. */
function actionMessage({ result }: ToolResult): string | null {
  const r = result as { success?: unknown; status?: unknown; message?: unknown } | null | undefined
  if (r?.success !== true && r?.status !== 'waiting_for_approval') return null
  return typeof r.message === 'string' ? r.message : null
}

function parseArguments(json: string): unknown {
  try {
    return JSON.parse(json || '{}')
  } catch (err) {
    throw new Error(`The tool did not run, because its arguments are not valid JSON (${(err as Error).message}). Call it again with valid JSON.`)
  }
}

/** Cuts a text at a line border when it is over the token limit. */
function capLines(text: string, maxTokens: number): string {
  if (estimateTokens(text) <= maxTokens) return text
  const kept: string[] = []
  let tokens = 0
  for (const line of text.split('\n')) {
    tokens += estimateTokens(`${line}\n`)
    if (tokens > maxTokens) break
    kept.push(line)
  }
  return `${kept.join('\n')}\n(The app cut this data here because of its length. Use the tools to get the rest.)`
}

function describeError(err: unknown): string {
  if (!(err instanceof Error)) return String(err)
  const cause = err.cause instanceof Error ? err.cause.message : err.cause
  return cause ? `${err.message} (${cause})` : err.message
}
