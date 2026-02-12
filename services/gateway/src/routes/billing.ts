import { Hono } from 'hono'
import { getSql } from '@daemon/db'
import type { AuthEnv } from '../middleware/auth'

const billing = new Hono<AuthEnv>()

// GET /v1/billing/plans — List all billing plans
billing.get('/v1/billing/plans', async (c) => {
  const sql = getSql()
  const plans = await sql`
    SELECT id, name, price_cents, daily_message_limit, monthly_token_limit, model_tier, features
    FROM billing_plans
    ORDER BY price_cents ASC
  `
  return c.json({ plans })
})

// GET /v1/billing/subscription — Current user's subscription + plan details
billing.get('/v1/billing/subscription', async (c) => {
  const userId = c.get('userId')
  const sql = getSql()

  const [sub] = await sql`
    SELECT
      us.id, us.plan_id, us.credit_balance, us.status, us.started_at, us.expires_at,
      bp.name as plan_name, bp.price_cents, bp.daily_message_limit, bp.monthly_token_limit, bp.model_tier, bp.features
    FROM user_subscriptions us
    JOIN billing_plans bp ON bp.id = us.plan_id
    WHERE us.user_id = ${userId}
  `

  if (!sub) {
    return c.json({ subscription: null, plan: null })
  }

  return c.json({
    subscription: {
      id: sub.id,
      planId: sub.plan_id,
      creditBalance: Number(sub.credit_balance),
      status: sub.status,
      startedAt: sub.started_at,
      expiresAt: sub.expires_at,
    },
    plan: {
      id: sub.plan_id,
      name: sub.plan_name,
      priceCents: sub.price_cents,
      dailyMessageLimit: sub.daily_message_limit,
      monthlyTokenLimit: sub.monthly_token_limit,
      modelTier: sub.model_tier,
      features: sub.features,
    },
  })
})

// GET /v1/billing/usage — Usage stats
billing.get('/v1/billing/usage', async (c) => {
  const userId = c.get('userId')
  const sql = getSql()

  // Today's message count
  const [todayStats] = await sql`
    SELECT
      COUNT(*)::int as message_count,
      COALESCE(SUM(input_tokens), 0)::int as input_tokens,
      COALESCE(SUM(output_tokens), 0)::int as output_tokens
    FROM usage_log
    WHERE user_id = ${userId}
      AND created_at > date_trunc('day', now())
  `

  // This month's totals
  const [monthStats] = await sql`
    SELECT
      COUNT(*)::int as message_count,
      COALESCE(SUM(input_tokens), 0)::bigint as input_tokens,
      COALESCE(SUM(output_tokens), 0)::bigint as output_tokens
    FROM usage_log
    WHERE user_id = ${userId}
      AND created_at > date_trunc('month', now())
  `

  // Daily usage for the last 30 days
  const dailyUsage = await sql`
    SELECT
      date_trunc('day', created_at)::date as date,
      COUNT(*)::int as messages,
      COALESCE(SUM(input_tokens + output_tokens), 0)::int as tokens
    FROM usage_log
    WHERE user_id = ${userId}
      AND created_at > now() - interval '30 days'
    GROUP BY date_trunc('day', created_at)
    ORDER BY date ASC
  `

  return c.json({
    today: {
      messages: todayStats.message_count,
      inputTokens: Number(todayStats.input_tokens),
      outputTokens: Number(todayStats.output_tokens),
    },
    month: {
      messages: monthStats.message_count,
      inputTokens: Number(monthStats.input_tokens),
      outputTokens: Number(monthStats.output_tokens),
    },
    daily: dailyUsage.map((d) => ({
      date: d.date,
      messages: d.messages,
      tokens: d.tokens,
    })),
  })
})

// GET /v1/billing/credits — Credit balance + recent ledger entries
billing.get('/v1/billing/credits', async (c) => {
  const userId = c.get('userId')
  const sql = getSql()

  const [sub] = await sql`
    SELECT credit_balance FROM user_subscriptions WHERE user_id = ${userId}
  `

  const ledger = await sql`
    SELECT id, amount, type, description, reference_id, created_at
    FROM credit_ledger
    WHERE user_id = ${userId}
    ORDER BY created_at DESC
    LIMIT 50
  `

  return c.json({
    balance: sub ? Number(sub.credit_balance) : 0,
    ledger: ledger.map((e) => ({
      id: e.id,
      amount: Number(e.amount),
      type: e.type,
      description: e.description,
      referenceId: e.reference_id,
      createdAt: e.created_at,
    })),
  })
})

// POST /v1/billing/credits/purchase — Mock credit purchase
billing.post('/v1/billing/credits/purchase', async (c) => {
  const userId = c.get('userId')
  const body = await c.req.json<{ amount?: number }>()
  const amount = body.amount ?? 10000

  if (amount <= 0 || amount > 10000000) {
    return c.json({ error: 'Invalid amount' }, 400)
  }

  const sql = getSql()

  await sql.begin(async (tx: any) => {
    await tx`
      UPDATE user_subscriptions
      SET credit_balance = credit_balance + ${amount}
      WHERE user_id = ${userId}
    `
    await tx`
      INSERT INTO credit_ledger (user_id, amount, type, description)
      VALUES (${userId}, ${amount}, 'purchase', ${`Purchased ${amount.toLocaleString()} credits`})
    `
  })

  const [sub] = await sql`
    SELECT credit_balance FROM user_subscriptions WHERE user_id = ${userId}
  `

  return c.json({
    balance: sub ? Number(sub.credit_balance) : amount,
    purchased: amount,
  })
})

// POST /v1/billing/subscription/upgrade — Change plan
billing.post('/v1/billing/subscription/upgrade', async (c) => {
  const userId = c.get('userId')
  const body = await c.req.json<{ planId?: string }>()

  if (!body.planId) {
    return c.json({ error: 'planId is required' }, 400)
  }

  const sql = getSql()

  // Verify plan exists
  const [plan] = await sql`SELECT id FROM billing_plans WHERE id = ${body.planId}`
  if (!plan) {
    return c.json({ error: 'Invalid plan' }, 400)
  }

  await sql`
    UPDATE user_subscriptions
    SET plan_id = ${body.planId}, started_at = now()
    WHERE user_id = ${userId}
  `

  return c.json({ ok: true, planId: body.planId })
})

export { billing }
