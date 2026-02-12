import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Zap, Crown, Rocket, CreditCard, TrendingUp, Check } from 'lucide-react'
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer,
  type TooltipProps,
} from 'recharts'
import { api } from '@/lib/api'
import clsx from 'clsx'

interface Plan {
  id: string
  name: string
  priceCents: number
  dailyMessageLimit: number | null
  monthlyTokenLimit: number | null
  modelTier: string
  features: Record<string, unknown>
}

interface Subscription {
  id: string
  planId: string
  creditBalance: number
  status: string
  startedAt: string
  expiresAt: string | null
}

interface Usage {
  today: { messages: number; inputTokens: number; outputTokens: number }
  month: { messages: number; inputTokens: number; outputTokens: number }
  daily: { date: string; messages: number; tokens: number }[]
}

const planIcons: Record<string, typeof Zap> = {
  free: Zap,
  pro: Crown,
  power: Rocket,
}

const planColors: Record<string, string> = {
  free: 'text-zinc-400',
  pro: 'text-amber-400',
  power: 'text-violet-400',
}

const planAccents: Record<string, { border: string; ring: string; bg: string; btn: string; glow: string }> = {
  free: {
    border: 'border-zinc-700/60',
    ring: '',
    bg: '',
    btn: 'bg-zinc-800/80 text-zinc-300 hover:bg-zinc-700/80 border border-zinc-700/60',
    glow: '',
  },
  pro: {
    border: 'border-amber-500/25',
    ring: 'ring-1 ring-amber-500/15',
    bg: 'bg-gradient-to-b from-amber-500/[0.03] to-transparent',
    btn: 'bg-gradient-to-b from-amber-500/15 to-amber-500/5 text-amber-400 hover:from-amber-500/25 hover:to-amber-500/10 border border-amber-500/20',
    glow: 'shadow-amber-500/5',
  },
  power: {
    border: 'border-violet-500/25',
    ring: 'ring-1 ring-violet-500/15',
    bg: 'bg-gradient-to-b from-violet-500/[0.03] to-transparent',
    btn: 'bg-gradient-to-b from-violet-500/15 to-violet-500/5 text-violet-400 hover:from-violet-500/25 hover:to-violet-500/10 border border-violet-500/20',
    glow: 'shadow-violet-500/5',
  },
}

const planFeatures: Record<string, string[]> = {
  free: ['50 messages/day', 'Fast models', 'Up to 3 skills', 'Community support'],
  pro: ['Unlimited messages', 'Standard models', 'Unlimited skills', 'Priority support'],
  power: ['Unlimited messages', 'Most powerful models', 'Unlimited skills', 'Priority support', 'Advanced features'],
}

const creditPackages = [
  { amount: 10000, label: '10K', price: '$1' },
  { amount: 100000, label: '100K', price: '$8' },
  { amount: 1000000, label: '1M', price: '$50' },
]

function UsageTooltip({ active, payload }: TooltipProps<number, string>) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div className="rounded-lg border border-zinc-700/60 bg-zinc-800/90 backdrop-blur-sm px-3 py-2 text-xs shadow-xl">
      <p className="text-zinc-400 mb-1">{d.date}</p>
      <p className="text-zinc-200">{d.messages} messages</p>
      <p className="text-zinc-500">{(d.tokens ?? 0).toLocaleString()} tokens</p>
    </div>
  )
}

export default function BillingPage() {
  const navigate = useNavigate()
  const [plans, setPlans] = useState<Plan[]>([])
  const [subscription, setSubscription] = useState<Subscription | null>(null)
  const [currentPlan, setCurrentPlan] = useState<Plan | null>(null)
  const [usage, setUsage] = useState<Usage | null>(null)
  const [credits, setCredits] = useState<{ balance: number; ledger: { id: string; amount: number; type: string; description: string; createdAt: string }[] }>({ balance: 0, ledger: [] })
  const [upgrading, setUpgrading] = useState<string | null>(null)
  const [purchasing, setPurchasing] = useState(false)

  useEffect(() => {
    api.getPlans().then((p) => {
      setPlans(p.map((raw: any) => ({
        id: raw.id,
        name: raw.name,
        priceCents: raw.price_cents ?? raw.priceCents ?? 0,
        dailyMessageLimit: raw.daily_message_limit ?? raw.dailyMessageLimit ?? null,
        monthlyTokenLimit: raw.monthly_token_limit ?? raw.monthlyTokenLimit ?? null,
        modelTier: raw.model_tier ?? raw.modelTier ?? 'fast',
        features: raw.features ?? {},
      })))
    }).catch(() => {})
    api.getSubscription().then(({ subscription: sub, plan }) => {
      setSubscription(sub)
      if (plan) {
        setCurrentPlan({
          ...plan,
          monthlyTokenLimit: (plan as any).monthlyTokenLimit ?? (plan as any).monthly_token_limit ?? null,
        })
      }
    }).catch(() => {})
    api.getUsage().then(setUsage).catch(() => {})
    api.getCredits().then(setCredits).catch(() => {})
  }, [])

  const handleUpgrade = async (planId: string) => {
    setUpgrading(planId)
    try {
      await api.upgradePlan(planId)
      const { subscription: sub, plan } = await api.getSubscription()
      setSubscription(sub)
      if (plan) {
        setCurrentPlan({
          ...plan,
          monthlyTokenLimit: (plan as any).monthlyTokenLimit ?? (plan as any).monthly_token_limit ?? null,
        })
      }
    } catch {
      // ignore
    }
    setUpgrading(null)
  }

  const handlePurchase = async (amount: number) => {
    setPurchasing(true)
    try {
      const result = await api.purchaseCredits(amount)
      setCredits((prev) => ({ ...prev, balance: result.balance }))
      // Refresh ledger
      api.getCredits().then(setCredits).catch(() => {})
    } catch {
      // ignore
    }
    setPurchasing(false)
  }

  return (
    <div className="flex h-full flex-col bg-zinc-950">
      {/* Header */}
      <header className="flex items-center gap-3 border-b border-zinc-800/50 bg-zinc-950/90 backdrop-blur-md px-5 py-3 shrink-0">
        <button
          onClick={() => navigate('/')}
          className="flex items-center gap-1.5 text-sm text-zinc-500 hover:text-zinc-200 transition-all duration-200 rounded-lg px-2 py-1.5 hover:bg-zinc-800/50"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>
        <div className="h-4 w-px bg-zinc-800/60" />
        <span className="text-sm font-medium text-zinc-200 tracking-wide">Billing & Usage</span>
      </header>

      <div className="flex-1 overflow-y-auto p-6 space-y-8 max-w-5xl mx-auto w-full page-enter">
        {/* Current plan + usage stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-zinc-800/60 bg-zinc-900/70 backdrop-blur-sm p-5 shadow-lg shadow-black/20">
            <div className="flex items-center gap-2 mb-3">
              <CreditCard className="h-4 w-4 text-zinc-500" />
              <span className="text-[11px] font-medium text-zinc-500 uppercase tracking-widest">Current Plan</span>
            </div>
            <p className={clsx('text-2xl font-bold', planColors[currentPlan?.id ?? 'free'])}>
              {currentPlan?.name ?? 'Free'}
            </p>
            <p className="text-xs text-zinc-600 mt-1">
              {currentPlan?.priceCents ? `$${(currentPlan.priceCents / 100).toFixed(0)}/mo` : 'No charge'}
            </p>
          </div>

          <div className="rounded-xl border border-zinc-800/60 bg-zinc-900/70 backdrop-blur-sm p-5 shadow-lg shadow-black/20">
            <div className="flex items-center gap-2 mb-3">
              <TrendingUp className="h-4 w-4 text-zinc-500" />
              <span className="text-[11px] font-medium text-zinc-500 uppercase tracking-widest">Today's Usage</span>
            </div>
            <p className="text-2xl font-bold text-zinc-100">
              {usage?.today.messages ?? 0}
            </p>
            <p className="text-xs text-zinc-600 mt-1">
              messages{currentPlan?.dailyMessageLimit ? ` / ${currentPlan.dailyMessageLimit} limit` : ''}
            </p>
          </div>

          <div className="rounded-xl border border-zinc-800/60 bg-zinc-900/70 backdrop-blur-sm p-5 shadow-lg shadow-black/20">
            <div className="flex items-center gap-2 mb-3">
              <Zap className="h-4 w-4 text-daemon-500" />
              <span className="text-[11px] font-medium text-zinc-500 uppercase tracking-widest">Credit Balance</span>
            </div>
            <p className="text-2xl font-bold text-zinc-100">
              {credits.balance.toLocaleString()}
            </p>
            <p className="text-xs text-zinc-600 mt-1">tokens available</p>
          </div>
        </div>

        {/* Usage chart */}
        {usage && usage.daily.length > 0 && (
          <div className="rounded-xl border border-zinc-800/60 bg-zinc-900/70 backdrop-blur-sm p-5 shadow-lg shadow-black/20">
            <h3 className="text-sm font-medium text-zinc-300 mb-4">Usage (Last 30 Days)</h3>
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={usage.daily}>
                  <defs>
                    <linearGradient id="usageGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#de9329" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#de9329" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="date"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#52525b', fontSize: 10 }}
                    tickFormatter={(v) => new Date(v).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#52525b', fontSize: 10 }}
                    width={30}
                  />
                  <Tooltip content={<UsageTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="messages"
                    stroke="#de9329"
                    strokeWidth={2}
                    fill="url(#usageGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Plan comparison */}
        <div>
          <h3 className="text-sm font-medium text-zinc-300 mb-4">Plans</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {plans.map((plan) => {
              const Icon = planIcons[plan.id] ?? Zap
              const isCurrent = plan.id === subscription?.planId
              const features = planFeatures[plan.id] ?? []
              const accent = planAccents[plan.id] ?? planAccents.free

              return (
                <div
                  key={plan.id}
                  className={clsx(
                    'rounded-xl border bg-zinc-900/70 backdrop-blur-sm p-5 flex flex-col shadow-lg transition-all duration-300',
                    isCurrent ? accent.border : 'border-zinc-800/60',
                    isCurrent && accent.ring,
                    isCurrent && accent.glow,
                    accent.bg,
                  )}
                >
                  <div className="flex items-center gap-2 mb-2">
                    <Icon className={clsx('h-5 w-5', planColors[plan.id])} />
                    <span className="text-base font-semibold text-zinc-200">{plan.name}</span>
                    {isCurrent && (
                      <span className="text-[10px] font-medium text-daemon-400 bg-daemon-500/10 px-2 py-0.5 rounded-full ml-auto border border-daemon-500/15">
                        Current
                      </span>
                    )}
                  </div>

                  <p className="text-2xl font-bold text-zinc-100 mb-4">
                    {plan.priceCents > 0 ? `$${(plan.priceCents / 100).toFixed(0)}` : 'Free'}
                    {plan.priceCents > 0 && <span className="text-sm text-zinc-600 font-normal">/mo</span>}
                  </p>

                  <div className="space-y-2.5 flex-1 mb-5">
                    {features.map((feature) => (
                      <div key={feature} className="flex items-center gap-2 text-xs text-zinc-400">
                        <Check className="h-3.5 w-3.5 text-emerald-500/70 shrink-0" />
                        {feature}
                      </div>
                    ))}
                  </div>

                  {!isCurrent && (
                    <button
                      onClick={() => handleUpgrade(plan.id)}
                      disabled={upgrading === plan.id}
                      className={clsx(
                        'w-full rounded-lg px-4 py-2.5 text-sm font-medium transition-all duration-200',
                        accent.btn,
                        upgrading === plan.id && 'opacity-40 cursor-not-allowed',
                      )}
                    >
                      {upgrading === plan.id ? 'Switching...' : plan.priceCents > (currentPlan?.priceCents ?? 0) ? 'Upgrade' : 'Switch'}
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        {/* Credit purchase */}
        <div className="rounded-xl border border-zinc-800/60 bg-zinc-900/70 backdrop-blur-sm p-5 shadow-lg shadow-black/20">
          <h3 className="text-sm font-medium text-zinc-300 mb-1">Buy Credits</h3>
          <p className="text-xs text-zinc-600 mb-4">Credits let you use the AI beyond plan limits. 1 token = 1 credit.</p>
          <div className="grid grid-cols-3 gap-3">
            {creditPackages.map((pkg) => (
              <button
                key={pkg.amount}
                onClick={() => handlePurchase(pkg.amount)}
                disabled={purchasing}
                className="rounded-xl border border-zinc-700/50 bg-zinc-800/40 p-5 text-center hover:border-daemon-500/30 hover:bg-zinc-800/60 transition-all duration-200 disabled:opacity-40 group"
              >
                <p className="text-xl font-bold text-zinc-200 group-hover:text-zinc-100">{pkg.label}</p>
                <p className="text-[11px] text-zinc-600 uppercase tracking-wider mt-0.5">credits</p>
                <p className="text-sm font-semibold text-daemon-400 mt-3">{pkg.price}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Recent credit activity */}
        {credits.ledger.length > 0 && (
          <div className="rounded-xl border border-zinc-800/60 bg-zinc-900/70 backdrop-blur-sm p-5 shadow-lg shadow-black/20">
            <h3 className="text-sm font-medium text-zinc-300 mb-4">Credit History</h3>
            <div className="space-y-2.5">
              {credits.ledger.slice(0, 20).map((entry) => (
                <div key={entry.id} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={clsx(
                      'font-medium tabular-nums',
                      entry.amount > 0 ? 'text-emerald-400' : 'text-zinc-500'
                    )}>
                      {entry.amount > 0 ? '+' : ''}{entry.amount.toLocaleString()}
                    </span>
                    <span className="text-zinc-500 truncate">{entry.description}</span>
                  </div>
                  <span className="text-zinc-700 shrink-0 ml-2">
                    {new Date(entry.createdAt).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Month stats summary */}
        {usage && (
          <div className="rounded-xl border border-zinc-800/60 bg-zinc-900/70 backdrop-blur-sm p-5 shadow-lg shadow-black/20">
            <h3 className="text-sm font-medium text-zinc-300 mb-3">This Month</h3>
            <div className="grid grid-cols-3 gap-4 text-center">
              <div>
                <p className="text-xl font-bold text-zinc-200 tabular-nums">{usage.month.messages}</p>
                <p className="text-[11px] text-zinc-600 uppercase tracking-wider mt-0.5">Messages</p>
              </div>
              <div>
                <p className="text-xl font-bold text-zinc-200 tabular-nums">{usage.month.inputTokens.toLocaleString()}</p>
                <p className="text-[11px] text-zinc-600 uppercase tracking-wider mt-0.5">Input Tokens</p>
              </div>
              <div>
                <p className="text-xl font-bold text-zinc-200 tabular-nums">{usage.month.outputTokens.toLocaleString()}</p>
                <p className="text-[11px] text-zinc-600 uppercase tracking-wider mt-0.5">Output Tokens</p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
