import { Hono } from 'hono'
import { streamSSE } from 'hono/streaming'
import { getSql } from '@daemon/db'
import { MemoryService } from '@daemon/memory-service'
import { AgentRuntime, ToolRegistry } from '@daemon/agent-runtime'
import { fitnessManifest } from '@daemon/skill-fitness'
import type { AgentConfig, AgentInput } from '@daemon/shared'
import { updateUiTool } from '../../../agent-runtime/src/tools/ui-tools'
import { updateProfile } from '../../../../skills/shared/update-profile'
import { removeProfile } from '../../../../skills/shared/remove-profile'
import type { AuthEnv } from '../middleware/auth'

const chat = new Hono<AuthEnv>()

const toolRegistry = new ToolRegistry()
toolRegistry.registerSkill(fitnessManifest)
toolRegistry.registerTool(updateUiTool)
toolRegistry.registerTool(updateProfile)
toolRegistry.registerTool(removeProfile)

const memory = new MemoryService(getSql())

chat.post('/v1/chat', async (c) => {
  const userId = c.get('userId')
  const body = await c.req.json<{ message: string; sessionId: string }>()

  if (!body.message) {
    return c.json({ error: 'message is required' }, 400)
  }

  if (!body.sessionId) {
    return c.json({ error: 'sessionId is required' }, 400)
  }

  const sessionId = body.sessionId
  const sql = getSql()

  // Upsert session
  await sql`
    INSERT INTO sessions (id, user_id)
    VALUES (${sessionId}, ${userId})
    ON CONFLICT (id) DO UPDATE SET last_activity = now()
  `

  // Auto-title with first user message (first 60 chars)
  const title = body.message.slice(0, 60)
  await sql`
    UPDATE sessions SET title = ${title}
    WHERE id = ${sessionId} AND title IS NULL
  `

  const runtime = new AgentRuntime(memory, toolRegistry)
  runtime.registerSkill(fitnessManifest)

  // Load agent config from DB
  const [agentRow] = await sql`
    SELECT id, name, personality, active_skills, current_mode
    FROM agents
    WHERE user_id = ${userId}
    LIMIT 1
  `

  const config: AgentConfig = {
    agentId: agentRow?.id ?? 'default',
    userId,
    name: agentRow?.name ?? 'Daemon',
    personality: (agentRow?.personality ?? {}) as Record<string, unknown>,
    activeSkills: (agentRow?.active_skills ?? ['fitness']) as string[],
    modelTier: 'standard',
    currentMode: agentRow?.current_mode ?? 'chat',
  }

  const input: AgentInput = {
    userId,
    sessionId,
    message: body.message,
    skillId: 'fitness',
    signal: c.req.raw.signal,
  }

  return streamSSE(c, async (stream) => {
    try {
      for await (const chunk of runtime.execute(config, input)) {
        await stream.writeSSE({
          data: JSON.stringify(chunk),
          event: chunk.type,
        })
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
