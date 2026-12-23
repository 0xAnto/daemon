import gateway from '../../services/gateway/src/index'
import { OWNER_ID } from '../../services/gateway/src/middleware/auth'
import type { StreamChunk } from '../../packages/shared/src'
import { testDb } from './db'

/** Makes sure that the user of the gateway exists. */
export async function createOwner(): Promise<string> {
  const sql = await testDb()
  await sql`INSERT INTO users (id, email, name) VALUES (${OWNER_ID}, 'owner@test.local', 'Owner') ON CONFLICT DO NOTHING`
  return OWNER_ID
}

export async function request(method: string, path: string, body?: unknown): Promise<Response> {
  return gateway.fetch(
    new Request(`http://localhost${path}`, {
      method,
      body: typeof body === 'string' ? body : JSON.stringify(body),
      headers: { 'Content-Type': 'application/json' },
    }),
  )
}

export async function sendChat(sessionId: string, message: string): Promise<StreamChunk[]> {
  const res = await request('POST', '/v1/chat', { sessionId, message, timezone: 'Europe/Berlin' })
  return [...(await res.text()).matchAll(/^data: (.*)$/gm)].map(([, json]) => JSON.parse(json))
}
