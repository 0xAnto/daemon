import { createMiddleware } from 'hono/factory'
import { getSql } from '@daemon/db'
import type { AuthEnv } from './auth'

export type BillingEnv = AuthEnv & {
  Variables: AuthEnv['Variables'] & {
    subscription: { planId: string; creditBalance: number; status: string }
    plan: { id: string; dailyMessageLimit: number | null; monthlyTokenLimit: number | null; modelTier: string }
  }
}

/** Billing middleware: checks usage limits before chat requests */
export const billingMiddleware = createMiddleware<BillingEnv>(async (c, next) => {
  const userId = c.get('userId')
  const sql = getSql()

  // Load subscription + plan
  const [row] = await sql`
    SELECT
      us.plan_id,
      us.credit_balance,
      us.status,
      bp.daily_message_limit,
      bp.monthly_token_limit,
      bp.model_tier
    FROM user_subscriptions us
    JOIN billing_plans bp ON bp.id = us.plan_id
    WHERE us.user_id = ${userId}
  `

  if (!row) {
    // No subscription — create a free one on the fly
    await sql`
      INSERT INTO user_subscriptions (user_id, plan_id)
      VALUES (${userId}, 'free')
      ON CONFLICT (user_id) DO NOTHING
    `
    c.set('subscription', { planId: 'free', creditBalance: 0, status: 'active' })
    c.set('plan', { id: 'free', dailyMessageLimit: 50, monthlyTokenLimit: null, modelTier: 'fast' })
    return next()
  }

  const subscription = {
    planId: row.plan_id as string,
    creditBalance: Number(row.credit_balance),
    status: row.status as string,
  }
  const plan = {
    id: row.plan_id as string,
    dailyMessageLimit: row.daily_message_limit as number | null,
    monthlyTokenLimit: row.monthly_token_limit as number | null,
    modelTier: row.model_tier as string,
  }

  // Check daily message limit (free tier)
  if (plan.dailyMessageLimit !== null) {
    const [{ count }] = await sql`
      SELECT COUNT(*)::int as count FROM usage_log
      WHERE user_id = ${userId}
        AND created_at > date_trunc('day', now())
    `
    if (count >= plan.dailyMessageLimit) {
      return c.json({
        error: 'Daily message limit reached',
        limit: plan.dailyMessageLimit,
        upgrade: true,
      }, 429)
    }
  }

  c.set('subscription', subscription)
  c.set('plan', plan)
  await next()
})
