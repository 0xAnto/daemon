import { Hono } from 'hono'
import { getRun, listRuns } from '@daemon/agent-runtime'
import type { AuthEnv } from '../middleware/auth'
import { isUuid } from '../request'

const runs = new Hono<AuthEnv>()

runs.get('/v1/runs', async (c) => {
  const limit = Math.trunc(Number(c.req.query('limit') ?? 50))
  if (!(limit >= 1 && limit <= 200)) return c.json({ error: 'limit must be a number from 1 to 200' }, 400)
  return c.json({ runs: await listRuns(c.get('userId'), limit) })
})

runs.get('/v1/runs/:id', async (c) => {
  const id = c.req.param('id')
  const run = isUuid(id) ? await getRun(c.get('userId'), id) : null
  return run ? c.json({ run }) : c.json({ error: 'Run not found' }, 404)
})

export { runs }
