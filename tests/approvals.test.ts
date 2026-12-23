import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { testDb } from './fixtures/db'
import { createOwner, request, sendChat } from './fixtures/gateway'
import { completed, functionCall, message, startModelApi } from './fixtures/model-api'

const plan = (name: string) => ({
  name,
  goal: 'Run 5 km',
  weeks: 1,
  sessions_per_week: 1,
  schedule: [{ week: 1, focus: 'Base', sessions: [{ day: 'Monday', type: 'run', description: 'Easy run' }] }],
})

describe('approvals', () => {
  let api: ReturnType<typeof startModelApi>
  let sql: Awaited<ReturnType<typeof testDb>>
  let ownerId: string
  let sessionId: string
  beforeAll(async () => {
    api = startModelApi()
    sql = await testDb()
    ownerId = await createOwner()
  })
  beforeEach(async () => {
    sessionId = crypto.randomUUID()
    await sql`DELETE FROM skill_data WHERE user_id = ${ownerId}`
    await sql`
      INSERT INTO skill_data (user_id, skill_id, entity_type, data)
      VALUES (${ownerId}, 'fitness', 'training_plan', ${sql.json({ ...plan('Old plan'), active: true })})
    `
  })
  afterAll(() => api.stop())

  const planNames = async () =>
    (await sql`SELECT data->>'name' AS name FROM skill_data WHERE user_id = ${ownerId} ORDER BY created_at`).map((r) => r.name)
  const pending = async () => (await (await request('GET', `/v1/approvals?sessionId=${sessionId}`)).json()).approvals
  const decide = (id: string, decision: string) => request('POST', `/v1/approvals/${id}`, { decision })

  const getPlan = async () => (await (await request('GET', '/v1/fitness/plan?timezone=Europe/Berlin')).json()).plan

  /** The model asks for a tool call that needs approval. Returns the approval. */
  async function propose(tool: string, args: unknown) {
    api.reply(completed([functionCall(tool, args)]), completed([message('Please approve it.')]))
    const chunks = await sendChat(sessionId, 'Change my plan')
    const chunk = chunks.find((c) => c.type === 'approval_required')
    if (chunk?.type !== 'approval_required') throw new Error(`No approval: ${JSON.stringify(chunks)}`)
    return chunk.approval
  }

  test('the tool does not run before the approval, and two parallel approvals run it once', async () => {
    const approval = await propose('save_training_plan', plan('New plan'))
    expect(await planNames()).toEqual(['Old plan'])
    expect(await pending()).toEqual([approval])
    const toolOutput = api.requests.at(-1)!.input.at(-1)
    expect(toolOutput).toMatchObject({ type: 'function_call_output', output: expect.stringContaining('NOT run') })

    const responses = await Promise.all([decide(approval.id, 'approve'), decide(approval.id, 'approve')])
    expect(responses.map((r) => r.status).sort()).toEqual([200, 409])
    expect(await planNames()).toEqual(['Old plan', 'New plan'])
    expect(await pending()).toEqual([])

    const resolved = await responses.find((r) => r.ok)!.json()
    expect(resolved.approval.status).toBe('approved')

    // The next turn must know the outcome.
    api.reply(completed([message('Good luck.')]))
    await sendChat(sessionId, 'Thanks')
    expect(api.requests.at(-1)!.input).toContainEqual({ role: 'assistant', content: resolved.message })
  })

  test('a rejection does not run the tool', async () => {
    const approval = await propose('save_training_plan', plan('New plan'))
    const res = await decide(approval.id, 'reject')
    expect((await res.json()).approval.status).toBe('rejected')
    expect(await planNames()).toEqual(['Old plan'])
    expect((await decide(approval.id, 'approve')).status).toBe(409)
  })

  test('a tool result with success: false makes the approval failed', async () => {
    const [{ id }] = await sql`SELECT id FROM skill_data WHERE user_id = ${ownerId}`
    const approval = await propose('delete_training_plan', { plan_id: id })
    await sql`DELETE FROM skill_data WHERE id = ${id}` // the plan disappears before the approval
    const { approval: resolved } = await (await decide(approval.id, 'approve')).json()
    expect(resolved.status).toBe('failed')
  })

  test('the same call again replaces the pending one, and a different call waits next to it', async () => {
    await propose('save_training_plan', plan('First'))
    const again = await propose('save_training_plan', plan('First'))
    const other = await propose('save_training_plan', plan('Second'))
    expect((await pending()).map((a: { id: string }) => a.id)).toEqual([again.id, other.id])
  })

  test('of two different approvals in parallel, the second one sees the change of the first one and does not run', async () => {
    const approvals = [await propose('save_training_plan', plan('First')), await propose('save_training_plan', plan('Second'))]
    const responses = await Promise.all(approvals.map(({ id }) => decide(id, 'approve')))
    const resolved = await Promise.all(responses.map((r) => r.json()))
    expect(resolved.map((r) => r.approval.status).sort()).toEqual(['approved', 'failed'])
    expect(await planNames()).toHaveLength(2)
  })

  test('an approval does not run if the data changed and the call now means something else', async () => {
    const first = await propose('save_training_plan', plan('First'))
    const second = await propose('save_training_plan', plan('Second'))
    await decide(first.id, 'approve')
    // The card says that it replaces "Old plan", but "First" is active now.
    const { approval, message } = await (await decide(second.id, 'approve')).json()
    expect(approval.status).toBe('failed')
    expect(message).toContain('data changed')
    expect(await planNames()).toEqual(['Old plan', 'First'])
  })

  test('the preview of a plan is equal to the plan that the approval saves', async () => {
    const active = await getPlan()
    const { id, summary } = await propose('save_training_plan', plan('New'))
    const preview = await request('GET', `/v1/approvals/${id}/plan?timezone=Europe/Berlin`)
    const { current, proposed } = await preview.json()
    expect(current).toMatchObject({ id: active.id, name: 'Old plan', moves: {} })
    expect(summary).toContain(proposed.startDate)

    await decide(id, 'approve')
    const { id: _id, moves: _moves, insights: _insights, ...saved } = await getPlan()
    expect(proposed).toMatchObject({ ...saved, moves: {} })
    expect((await request('GET', `/v1/approvals/${id}/plan`)).status).toBe(404)
  })

  test('only a request to save a plan has a preview', async () => {
    const { id: planId } = await getPlan()
    const { id } = await propose('delete_training_plan', { plan_id: planId })
    expect((await request('GET', `/v1/approvals/${id}/plan`)).status).toBe(404)
  })
})
