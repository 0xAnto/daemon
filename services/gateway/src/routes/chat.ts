import { Hono } from 'hono'
import { streamSSE } from 'hono/streaming'
import { getDb, agents } from '@daemon/db'
import { eq } from 'drizzle-orm'
import { MemoryService } from '@daemon/memory-service'
import { AgentRuntime, ToolRegistry } from '@daemon/agent-runtime'
import { fitnessManifest } from '@daemon/skill-fitness'
import { remindersManifest } from '@daemon/skill-reminders'
import { learningManifest } from '@daemon/skill-learning'
import { notesManifest } from '@daemon/skill-notes'
import { habitsManifest } from '@daemon/skill-habits'
import type { AgentConfig, AgentInput } from '@daemon/shared'
import { randomUUID } from 'crypto'
import type { AuthEnv } from '../middleware/auth'

const chat = new Hono<AuthEnv>()

// Initialize tool registry with skills
const toolRegistry = new ToolRegistry()
toolRegistry.registerSkill(fitnessManifest)
toolRegistry.registerSkill(remindersManifest)
toolRegistry.registerSkill(learningManifest)
toolRegistry.registerSkill(notesManifest)
toolRegistry.registerSkill(habitsManifest)

// Session tracking (in-memory for MVP, would be Redis in production)
const sessions = new Map<string, string>() // userId -> sessionId

chat.post('/v1/chat', async (c) => {
  const userId = c.get('userId')
  const body = await c.req.json<{ message: string; sessionId?: string }>()

  if (!body.message) {
    return c.json({ error: 'message is required' }, 400)
  }

  // Get or create session
  let sessionId = body.sessionId ?? sessions.get(userId)
  if (!sessionId) {
    sessionId = randomUUID()
    sessions.set(userId, sessionId)
  }

  const db = getDb()
  const memory = new MemoryService(db)
  const runtime = new AgentRuntime(memory, toolRegistry)
  runtime.registerSkill(fitnessManifest)
  runtime.registerSkill(remindersManifest)
  runtime.registerSkill(learningManifest)
  runtime.registerSkill(notesManifest)
  runtime.registerSkill(habitsManifest)

  // Load agent config from DB
  const [agentRow] = await db
    .select()
    .from(agents)
    .where(eq(agents.userId, userId))
    .limit(1)

  const config: AgentConfig = {
    agentId: agentRow?.id ?? 'default',
    userId,
    name: agentRow?.name ?? 'Daemon',
    personality: (agentRow?.personality ?? {}) as Record<string, unknown>,
    activeSkills: (agentRow?.activeSkills ?? ['fitness']) as string[],
    modelTier: 'standard',
    currentMode: agentRow?.currentMode ?? 'chat',
  }

  const input: AgentInput = {
    userId,
    sessionId,
    message: body.message,
    skillId: 'fitness',
  }

  return streamSSE(c, async (stream) => {
    try {
      for await (const chunk of runtime.execute(config, input)) {
        // Inject sessionId into the done event so the frontend can persist it
        if (chunk.type === 'done') {
          await stream.writeSSE({
            data: JSON.stringify({ ...chunk, sessionId }),
            event: chunk.type,
          })
        } else {
          await stream.writeSSE({
            data: JSON.stringify(chunk),
            event: chunk.type,
          })
        }
      }
    } catch (err) {
      console.error('Stream error:', err)
      await stream.writeSSE({
        data: JSON.stringify({ type: 'error', error: String(err) }),
        event: 'error',
      })
    }
  })
})

export { chat }
