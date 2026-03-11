import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { logger } from 'hono/logger'
import { authMiddleware, type AuthEnv } from './middleware/auth'
import { billingMiddleware } from './middleware/billing'
import { health } from './routes/health'
import { auth } from './routes/auth'
import { chat } from './routes/chat'
import { memory } from './routes/memory'
import { sessions } from './routes/sessions'
import { skills } from './routes/skills'
import { ui } from './routes/ui'
import { remindersRoutes } from './routes/reminders'
import { notificationsRoutes } from './routes/notifications'
import { notesRoutes } from './routes/notes'
import { habitsRoutes } from './routes/habits'
import { billing } from './routes/billing'
import { startReminderScheduler } from './scheduler'
import { getSql } from '@daemon/db'
import { MemoryCompactionService } from '@daemon/memory-service'

const app = new Hono<AuthEnv>()
const frontendOrigin = process.env.FRONTEND_ORIGIN ?? `http://localhost:${process.env.FRONTEND_PORT ?? 4173}`

// Global middleware
app.use('*', cors({
  origin: [frontendOrigin, 'http://localhost:3000'],
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization'],
  exposeHeaders: ['Content-Type'],
  credentials: true,
}))
app.use('*', logger())

// Auth middleware — applied to all /v1/* routes except public auth endpoints
const publicPaths = new Set(['/v1/auth/login', '/v1/auth/register', '/v1/auth/google'])
app.use('/v1/*', async (c, next) => {
  const path = new URL(c.req.url).pathname
  if (publicPaths.has(path)) {
    return next()
  }
  return authMiddleware(c, next)
})

// Billing middleware — applied only to chat endpoint
app.use('/v1/chat', billingMiddleware)

// Routes
app.route('/', health)
app.route('/', auth)
app.route('/', chat)
app.route('/', memory)
app.route('/', sessions)
app.route('/', skills)
app.route('/', ui)
app.route('/', remindersRoutes)
app.route('/', notificationsRoutes)
app.route('/', notesRoutes)
app.route('/', habitsRoutes)
app.route('/', billing)

// Global error handler
app.onError((err, c) => {
  console.error('Unhandled error:', err)
  return c.json({ error: 'Internal server error' }, 500)
})

// Root
app.get('/', (c) => c.json({ name: 'Daemon API', version: '0.1.0' }))

// Start reminder scheduler
startReminderScheduler()

// Start memory compaction (runs hourly)
const compaction = new MemoryCompactionService(getSql())
setInterval(() => {
  const hour = new Date().getHours()
  if (hour === 3) {
    compaction.runCompaction().catch(err => console.error('Compaction error:', err))
  }
}, 60 * 60 * 1000)

const port = Number(process.env.PORT ?? 3000)
console.log(`Daemon API starting on port ${port}...`)

export default {
  port,
  fetch: app.fetch,
  idleTimeout: 120, // seconds — prevent Bun from killing long SSE streams
}
