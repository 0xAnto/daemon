import { createMiddleware } from 'hono/factory'

export type AuthEnv = {
  Variables: {
    userId: string
  }
}

// ponytail: single-user personal OS — no login. Owner id is the seeded demo user.
// Swap this middleware for real auth when multi-user is needed.
export const OWNER_ID = '00000000-0000-0000-0000-000000000001'

export const authMiddleware = createMiddleware<AuthEnv>(async (c, next) => {
  c.set('userId', OWNER_ID)
  await next()
})
