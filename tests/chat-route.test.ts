import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { withSession } from '../packages/db/src'
import { createTestSession, createTestUser, testDb } from './fixtures/db'
import gateway from '../services/gateway/src/index'
import { OWNER_ID } from '../services/gateway/src/middleware/auth'
import { createOwner, request, sendChat } from './fixtures/gateway'
import { completed, message, startModelApi } from './fixtures/model-api'

describe('chat routes', () => {
  let api: ReturnType<typeof startModelApi>
  beforeAll(async () => {
    api = startModelApi()
    await createOwner()
  })
  afterAll(() => api.stop())

  test('a turn is stored as messages and a run, and a deleted session leaves nothing', async () => {
    const sql = await testDb()
    const sessionId = crypto.randomUUID()
    api.reply(completed([message('Rest today.')]))
    await sql`
      INSERT INTO episodes (user_id, type, content, metadata)
      VALUES (${OWNER_ID}, 'conversation', 'x', ${sql.json({ session_id: sessionId })})
    `
    const done = (await sendChat(sessionId, 'What next?')).at(-1)
    if (done?.type !== 'done') throw new Error(`Unexpected end: ${JSON.stringify(done)}`)

    const { messages } = await (await request('GET', `/v1/sessions/${sessionId}/messages`)).json()
    expect(messages).toMatchObject([
      { role: 'user', content: 'What next?', metadata: {} },
      { role: 'assistant', content: 'Rest today.', metadata: { runId: done.runId } },
    ])
    expect(Date.parse(messages[0].createdAt)).not.toBeNaN()

    const { run } = await (await request('GET', `/v1/runs/${done.runId}`)).json()
    expect(run).toMatchObject({ sessionId, status: 'completed', message: 'What next?', inputTokens: 100, outputTokens: 20, costUsd: 0.0005 })

    await request('DELETE', `/v1/sessions/${sessionId}`)
    for (const table of ['messages', 'agent_runs']) {
      expect(await sql`SELECT id FROM ${sql(table)} WHERE session_id = ${sessionId}`).toHaveLength(0)
    }
    expect(await sql`SELECT id FROM episodes WHERE metadata->>'session_id' = ${sessionId}`).toHaveLength(0)
  })

  test('a chat that is deleted during its reply stays empty', async () => {
    const sql = await testDb()
    const sessionId = crypto.randomUUID()
    const [first, ...rest] = completed([message('Too late.')]).map((e) => `data: ${JSON.stringify(e)}\n\n`)
    const deleted = Promise.withResolvers<void>()
    api.reply(new Response(new ReadableStream({
      async start(stream) {
        stream.enqueue(first)
        await deleted.promise
        stream.enqueue(rest.join(''))
        stream.close()
      },
    })))

    const res = await request('POST', '/v1/chat', { sessionId, message: 'Hello' })
    const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader()
    expect((await reader.read()).value).toContain('Too late.')
    await request('DELETE', `/v1/sessions/${sessionId}`)
    deleted.resolve()
    let output = ''
    for (let part = await reader.read(); !part.done; part = await reader.read()) output += part.value
    expect(output).toContain('event: done')
    expect(await sql`SELECT role FROM messages WHERE session_id = ${sessionId}`).toHaveLength(0)
  })

  test('a delete waits for a write in progress and also deletes its rows', async () => {
    const sql = await testDb()
    const sessionId = await createTestSession(OWNER_ID)
    const written = Promise.withResolvers<void>()
    const commit = Promise.withResolvers<void>()
    const write = withSession(sql, OWNER_ID, sessionId, async (tx) => {
      await tx`INSERT INTO messages (user_id, session_id, role, content) VALUES (${OWNER_ID}, ${sessionId}, 'user', 'x')`
      written.resolve()
      await commit.promise
    })
    await written.promise
    const deletion = request('DELETE', `/v1/sessions/${sessionId}`)
    await Bun.sleep(50) // the delete reaches the lock
    commit.resolve()
    await Promise.all([write, deletion])
    expect(await sql`SELECT id FROM messages WHERE session_id = ${sessionId}`).toHaveLength(0)
  })

  test('a turn without output sends a comment before the idle limit of the server, and stops it at the end', async () => {
    const realSetInterval = globalThis.setInterval
    let ticks = 0
    // Makes each interval that is shorter than the limit fast.
    globalThis.setInterval = ((run: () => void, ms: number) =>
      realSetInterval(() => { ticks++; run() }, ms < gateway.idleTimeout * 1000 ? 1 : ms)) as typeof setInterval
    try {
      const silent = Promise.withResolvers<void>()
      api.reply(new Response(new ReadableStream({
        async start(stream) {
          await silent.promise
          stream.enqueue(completed([message('Done.')]).map((e) => `data: ${JSON.stringify(e)}\n\n`).join(''))
          stream.close()
        },
      })))
      const res = await request('POST', '/v1/chat', { sessionId: crypto.randomUUID(), message: 'Hello' })
      const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader()
      const output = await Promise.race([reader.read().then((r) => r.value), Bun.sleep(1000)])
      expect(output).toMatch(/^:.*\n\n$/)

      silent.resolve()
      while (!(await reader.read()).done);
      const ticksAtEnd = ticks
      await Bun.sleep(20)
      expect(ticks).toBe(ticksAtEnd)
    } finally {
      globalThis.setInterval = realSetInterval
    }
  })

  test('a failed model call ends with a safe error for the client', async () => {
    api.reply(Response.json({ error: { message: 'Incorrect API key: sk-123' } }, { status: 401 }))
    const chunks = await sendChat(crypto.randomUUID(), 'Hello')
    expect(chunks).toEqual([{ type: 'error', error: expect.stringContaining('API key') }])
    expect(JSON.stringify(chunks)).not.toContain('sk-123')
  })

  test('a retry after a failed turn stores and sends the message one time', async () => {
    const sessionId = crypto.randomUUID()
    const question = `Question ${sessionId}`
    api.reply(Response.json({ error: { message: 'down' } }, { status: 400 }))
    await sendChat(sessionId, question)
    api.reply(completed([message('Rest today.')]))
    await sendChat(sessionId, question)

    const { messages } = await (await request('GET', `/v1/sessions/${sessionId}/messages`)).json()
    expect(messages.map((m: { content: string }) => m.content)).toEqual([question, 'Rest today.'])
    expect(JSON.stringify(api.requests.at(-1)).split(question)).toHaveLength(2)
  })

  const sessionId = crypto.randomUUID()
  test.each<[string, unknown]>([
    ['invalid JSON', '{"message":'],
    ['null body', 'null'],
    ['empty message', { sessionId, message: '  ' }],
    ['message that is not a string', { sessionId, message: 5 }],
    ['message over the limit', { sessionId, message: 'a'.repeat(8001) }],
    ['session id that is not a UUID', { sessionId: 'abc', message: 'Hello' }],
  ])('%s gives 400', async (_name, body) => {
    const res = await request('POST', '/v1/chat', body)
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBeString()
  })

  test('the session of another user is not usable', async () => {
    const sql = await testDb()
    const otherId = crypto.randomUUID()
    await sql`INSERT INTO sessions (id, user_id) VALUES (${otherId}, ${await createTestUser()})`
    expect((await request('POST', '/v1/chat', { sessionId: otherId, message: 'Hello' })).status).toBe(404)
  })
})
