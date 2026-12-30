import { Hono } from 'hono'
import { ImportError, MAX_FILES, deleteImport, previewImport, safeTimezone, saveImport } from '@daemon/skill-fitness'
import type { AuthEnv } from '../middleware/auth'
import { isUuid, readJson } from '../request'

const imports = new Hono<AuthEnv>()
const MAX_ACTIVITIES = 1000

imports.post('/v1/fitness/import/preview', async (c) => {
  const form = await c.req.formData().catch(() => null)
  const files = (form?.getAll('files') ?? []).filter((file): file is File => typeof file !== 'string')
  if (!files.length) return c.json({ error: 'Select one file or more.' }, 400)
  if (files.length > MAX_FILES) return c.json({ error: `Select a maximum of ${MAX_FILES} files at a time.` }, 400)
  const timezone = form?.get('timezone')
  return c.json(await previewImport(c.get('userId'), safeTimezone(typeof timezone === 'string' ? timezone : null), files))
})

imports.post('/v1/fitness/import', async (c) => {
  const body = await readJson(c)
  const activities = body?.activities
  if (!Array.isArray(activities) || !activities.length) return c.json({ error: 'Select one activity or more.' }, 400)
  if (activities.length > MAX_ACTIVITIES) return c.json({ error: `Import a maximum of ${MAX_ACTIVITIES} activities at a time.` }, 400)
  try {
    const timezone = safeTimezone(typeof body?.timezone === 'string' ? body.timezone : null)
    return c.json(await saveImport(c.get('userId'), timezone, activities))
  } catch (err) {
    if (err instanceof ImportError) return c.json({ error: err.message }, 400)
    throw err
  }
})

imports.delete('/v1/fitness/import/:importId', async (c) => {
  const importId = c.req.param('importId')
  if (!isUuid(importId)) return c.json({ error: 'Import not found' }, 404)
  return c.json({ success: true, deleted: await deleteImport(c.get('userId'), importId) })
})

export { imports }
