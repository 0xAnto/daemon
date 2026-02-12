import { Hono } from 'hono'
import { getSql } from '@daemon/db'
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

    const sql = getSql()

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

    const sql = getSql()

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

// POST /v1/auth/google
auth.post('/v1/auth/google', async (c) => {
  try {
    const body = await c.req.json<{ credential?: string }>()

    if (!body.credential) {
      return c.json({ error: 'Google credential is required' }, 400)
    }

    // Verify the Google ID token
    const tokenInfoRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(body.credential)}`
    )

    if (!tokenInfoRes.ok) {
      return c.json({ error: 'Invalid Google credential' }, 401)
    }

    const tokenInfo = await tokenInfoRes.json() as {
      sub: string
      email: string
      name?: string
      picture?: string
      aud?: string
    }

    // Optionally verify audience matches our client ID
    const expectedClientId = process.env.GOOGLE_CLIENT_ID
    if (expectedClientId && tokenInfo.aud !== expectedClientId) {
      return c.json({ error: 'Token audience mismatch' }, 401)
    }

    const { sub: googleId, email, name, picture } = tokenInfo

    if (!email) {
      return c.json({ error: 'Google account has no email' }, 400)
    }

    const sql = getSql()

    // Look up user by google_id or email
    const [existingByGoogleId] = await sql`
      SELECT id, email, name, avatar_url FROM users WHERE google_id = ${googleId}
    `

    let userId: string
    let userName: string
    let userEmail: string
    let avatarUrl: string | null = null

    if (existingByGoogleId) {
      // Existing Google-linked user
      userId = existingByGoogleId.id
      userName = existingByGoogleId.name
      userEmail = existingByGoogleId.email
      avatarUrl = existingByGoogleId.avatar_url

      // Update avatar if changed
      if (picture && picture !== avatarUrl) {
        await sql`UPDATE users SET avatar_url = ${picture} WHERE id = ${userId}`
        avatarUrl = picture
      }
    } else {
      const [existingByEmail] = await sql`
        SELECT id, email, name, google_id FROM users WHERE email = ${email}
      `

      if (existingByEmail) {
        // Link Google account to existing email user
        userId = existingByEmail.id
        userName = existingByEmail.name
        userEmail = existingByEmail.email
        avatarUrl = picture ?? null
        await sql`
          UPDATE users SET google_id = ${googleId}, avatar_url = ${picture ?? null}
          WHERE id = ${userId}
        `
      } else {
        // Create new user
        const result = await sql.begin(async (tx: any) => {
          const [newUser] = await tx`
            INSERT INTO users (email, name, google_id, avatar_url)
            VALUES (${email}, ${name ?? email.split('@')[0]}, ${googleId}, ${picture ?? null})
            RETURNING id, email, name, avatar_url
          `

          await tx`
            INSERT INTO agents (user_id, name, active_skills, current_mode)
            VALUES (${newUser.id}, 'Daemon', ARRAY['fitness'], 'chat')
          `

          // Create free subscription
          await tx`
            INSERT INTO user_subscriptions (user_id, plan_id)
            VALUES (${newUser.id}, 'free')
            ON CONFLICT (user_id) DO NOTHING
          `

          return newUser
        })

        userId = result.id
        userName = result.name
        userEmail = result.email
        avatarUrl = result.avatar_url
      }
    }

    // Create session
    const token = generateToken()
    const expiresAt = getExpiry()
    await sql`
      INSERT INTO auth_sessions (user_id, token, expires_at)
      VALUES (${userId}, ${token}, ${expiresAt})
    `

    return c.json({
      token,
      user: { id: userId, email: userEmail, name: userName, avatarUrl },
    })
  } catch (err) {
    console.error('Google auth error:', err)
    return c.json({ error: 'Google authentication failed' }, 500)
  }
})

// GET /v1/auth/me
auth.get('/v1/auth/me', async (c) => {
  try {
    const userId = c.get('userId')
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401)
    }

    const sql = getSql()
    const [user] = await sql`SELECT id, email, name, avatar_url FROM users WHERE id = ${userId}`

    if (!user) {
      return c.json({ error: 'User not found' }, 404)
    }

    return c.json({ user: { id: user.id, email: user.email, name: user.name, avatarUrl: user.avatar_url } })
  } catch (err) {
    console.error('Auth me error:', err)
    return c.json({ error: 'Failed to fetch user' }, 500)
  }
})

// PATCH /v1/auth/me — update user name
auth.patch('/v1/auth/me', async (c) => {
  try {
    const userId = c.get('userId')
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401)
    }

    const body = await c.req.json<{ name?: string }>()
    if (!body.name || !body.name.trim()) {
      return c.json({ error: 'Name is required' }, 400)
    }

    const sql = getSql()
    const [user] = await sql`
      UPDATE users SET name = ${body.name.trim()}
      WHERE id = ${userId}
      RETURNING id, email, name, avatar_url
    `

    if (!user) {
      return c.json({ error: 'User not found' }, 404)
    }

    return c.json({ user: { id: user.id, email: user.email, name: user.name, avatarUrl: user.avatar_url } })
  } catch (err) {
    console.error('Update user error:', err)
    return c.json({ error: 'Failed to update user' }, 500)
  }
})

// POST /v1/auth/logout
auth.post('/v1/auth/logout', async (c) => {
  try {
    const authHeader = c.req.header('Authorization')
    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.slice(7)
      const sql = getSql()
      await sql`DELETE FROM auth_sessions WHERE token = ${token}`
    }

    return c.json({ ok: true })
  } catch (err) {
    console.error('Logout error:', err)
    return c.json({ error: 'Logout failed' }, 500)
  }
})

export { auth }
