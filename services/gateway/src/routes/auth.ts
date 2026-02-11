import { Hono } from 'hono'
import { getRawSql } from '@daemon/db/src/client'
import type { AuthEnv } from '../middleware/auth'

const auth = new Hono<AuthEnv>()

// Generate a simple session token
function generateToken(): string {
  return crypto.randomUUID() + crypto.randomUUID()
}

// Session expiry: 30 days from now
function getExpiry(): string {
  const d = new Date()
  d.setDate(d.getDate() + 30)
  return d.toISOString()
}

// POST /v1/auth/register
auth.post('/v1/auth/register', async (c) => {
  try {
    const body = await c.req.json<{ email?: string; password?: string; name?: string }>()

    if (!body.email || !body.password || !body.name) {
      return c.json({ error: 'Email, password, and name are required' }, 400)
    }

    if (body.password.length < 6) {
      return c.json({ error: 'Password must be at least 6 characters' }, 400)
    }

    const sql = getRawSql()

    // Check if email already exists
    const existing = await sql`SELECT id FROM users WHERE email = ${body.email}`
    if (existing.length > 0) {
      // Ghost user recovery: if user exists but has no agent, delete the orphan and allow re-registration
      const hasAgent = await sql`SELECT id FROM agents WHERE user_id = ${existing[0].id}`
      if (hasAgent.length === 0) {
        console.warn(`Cleaning up ghost user ${existing[0].id} (${body.email}) — no agent row`)
        await sql`DELETE FROM auth_sessions WHERE user_id = ${existing[0].id}`
        await sql`DELETE FROM users WHERE id = ${existing[0].id}`
      } else {
        return c.json({ error: 'Email already registered' }, 409)
      }
    }

    // Hash password
    const passwordHash = await Bun.password.hash(body.password)

    // Wrap all inserts in a transaction so a partial failure doesn't leave ghost users
    const result = await sql.begin(async (tx: any) => {
      const [user] = await tx`
        INSERT INTO users (email, name, password_hash)
        VALUES (${body.email}, ${body.name}, ${passwordHash})
        RETURNING id, email, name
      `

      await tx`
        INSERT INTO agents (user_id, name, active_skills, current_mode)
        VALUES (${user.id}, 'Daemon', ARRAY['fitness'], 'chat')
      `

      const token = generateToken()
      const expiresAt = getExpiry()
      await tx`
        INSERT INTO auth_sessions (user_id, token, expires_at)
        VALUES (${user.id}, ${token}, ${expiresAt})
      `

      return { token, user: { id: user.id, email: user.email, name: user.name } }
    })

    return c.json(result)
  } catch (err) {
    console.error('Register error:', err)
    return c.json({ error: 'Registration failed — please try again' }, 500)
  }
})

// POST /v1/auth/login
auth.post('/v1/auth/login', async (c) => {
  try {
    const body = await c.req.json<{ email?: string; password?: string }>()

    if (!body.email || !body.password) {
      return c.json({ error: 'Email and password are required' }, 400)
    }

    const sql = getRawSql()

    // Find user
    const [user] = await sql`
      SELECT id, email, name, password_hash FROM users WHERE email = ${body.email}
    `

    if (!user) {
      return c.json({ error: 'Invalid email or password' }, 401)
    }

    if (!user.password_hash) {
      console.warn(`User ${user.id} (${user.email}) exists but has no password_hash — re-run 'bun run db:seed' to fix`)
      return c.json({ error: 'Account not set up. Please re-run database seed or register again.' }, 401)
    }

    // Verify password
    const valid = await Bun.password.verify(body.password, user.password_hash)
    if (!valid) {
      return c.json({ error: 'Invalid email or password' }, 401)
    }

    // Create session
    const token = generateToken()
    const expiresAt = getExpiry()
    await sql`
      INSERT INTO auth_sessions (user_id, token, expires_at)
      VALUES (${user.id}, ${token}, ${expiresAt})
    `

    return c.json({
      token,
      user: { id: user.id, email: user.email, name: user.name },
    })
  } catch (err) {
    console.error('Login error:', err)
    return c.json({ error: 'Login failed — check server logs' }, 500)
  }
})

// GET /v1/auth/me
auth.get('/v1/auth/me', async (c) => {
  try {
    const userId = c.get('userId')
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401)
    }

    const sql = getRawSql()
    const [user] = await sql`SELECT id, email, name FROM users WHERE id = ${userId}`

    if (!user) {
      return c.json({ error: 'User not found' }, 404)
    }

    return c.json({ user: { id: user.id, email: user.email, name: user.name } })
  } catch (err) {
    console.error('Auth me error:', err)
    return c.json({ error: 'Failed to fetch user' }, 500)
  }
})

// POST /v1/auth/logout
auth.post('/v1/auth/logout', async (c) => {
  try {
    const authHeader = c.req.header('Authorization')
    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.slice(7)
      const sql = getRawSql()
      await sql`DELETE FROM auth_sessions WHERE token = ${token}`
    }

    return c.json({ ok: true })
  } catch (err) {
    console.error('Logout error:', err)
    return c.json({ error: 'Logout failed' }, 500)
  }
})

export { auth }
