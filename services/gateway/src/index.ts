import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { logger } from 'hono/logger'
import { failStaleRuns } from '@daemon/agent-runtime'
import { authMiddleware, type AuthEnv } from './middleware/auth'
import { approvals } from './routes/approvals'
import { chat } from './routes/chat'
import { fitness } from './routes/fitness'
import { health } from './routes/health'
import { imports } from './routes/import'
import { memory } from './routes/memory'
import { runs } from './routes/runs'
import { sessions } from './routes/sessions'

const app = new Hono<AuthEnv>()
const frontendOrigin = process.env.FRONTEND_ORIGIN ?? `http://localhost:${process.env.FRONTEND_PORT ?? 4173}`

app.use('*', cors({
  origin: [frontendOrigin, 'http://localhost:3000'],
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
}))
app.use('*', logger())

// Single-user: inject the owner id on every /v1/* request
app.use('/v1/*', authMiddleware)

app.route('/', health)
app.route('/', imports)
app.route('/', approvals)
app.route('/', chat)
app.route('/', fitness)
app.route('/', memory)
app.route('/', runs)
app.route('/', sessions)

app.onError((err, c) => {
  console.error('Unhandled error:', err)
  return c.json({ error: 'Internal server error' }, 500)
})

app.get('/', (c) => c.json({ name: 'Daemon API', version: '0.1.0' }))

const port = Number(process.env.PORT ?? 3000)

if (import.meta.main) {
  await failStaleRuns().catch((err) => console.error('Failed to close the stale runs:', err))
  console.log(`Daemon API starting on port ${port}...`)
}

export default {
  port,
  fetch: app.fetch,
  maxRequestBodySize: 512 * 1024 * 1024, // an import of many files
  idleTimeout: 120, // seconds; the chat route writes more often than this
}
