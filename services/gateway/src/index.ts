import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { logger } from 'hono/logger'
import { authMiddleware, type AuthEnv } from './middleware/auth'
import { health } from './routes/health'
import { chat } from './routes/chat'
import { memory } from './routes/memory'
import { sessions } from './routes/sessions'
import { skills } from './routes/skills'
import { ui } from './routes/ui'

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
app.route('/', chat)
app.route('/', memory)
app.route('/', sessions)
app.route('/', skills)
app.route('/', ui)

app.onError((err, c) => {
  console.error('Unhandled error:', err)
  return c.json({ error: 'Internal server error' }, 500)
})

app.get('/', (c) => c.json({ name: 'Daemon API', version: '0.1.0' }))

const port = Number(process.env.PORT ?? 3000)
console.log(`Daemon API starting on port ${port}...`)

export default {
  port,
  fetch: app.fetch,
  idleTimeout: 120, // seconds — prevent Bun from killing long SSE streams
}
