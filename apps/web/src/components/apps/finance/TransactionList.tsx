import clsx from 'clsx'
import {
  Receipt,
  ArrowUpRight,
  ArrowDownLeft,
  ShoppingCart,
  Home,
  Car,
  UtensilsCrossed,
  Zap,
  Gamepad2,
  Heart,
  GraduationCap,
  Plane,
  Briefcase,
  Gift,
  type LucideIcon,
} from 'lucide-react'

interface Transaction {
  id: string
  description: string
  amount: number
  category?: string
  date: string
  type: 'income' | 'expense'
  icon?: string
}

interface TransactionListProps {
  title?: string
  transactions: Transaction[]
  currency?: string
  max_items?: number
  className?: string
}

const iconMap: Record<string, LucideIcon> = {
  shopping: ShoppingCart,
  home: Home,
  car: Car,
  food: UtensilsCrossed,
  utilities: Zap,
  entertainment: Gamepad2,
  health: Heart,
  education: GraduationCap,
  travel: Plane,
  work: Briefcase,
  gift: Gift,
  receipt: Receipt,
}

function formatCurrency(amount: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)
}

function formatDate(dateStr: string): string {
  const date = new Date(dateStr)
  const now = new Date()
  const diff = now.getTime() - date.getTime()
  const diffDays = Math.floor(diff / (1000 * 60 * 60 * 24))

  if (diffDays === 0) return 'Today'
  if (diffDays === 1) return 'Yesterday'
  if (diffDays < 7) return `${diffDays}d ago`
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export function TransactionList({
  title = 'Transactions',
  transactions,
  currency = 'USD',
  max_items,
  className,
}: TransactionListProps) {
  const isEmpty = !transactions || transactions.length === 0
  const displayItems = max_items ? transactions.slice(0, max_items) : transactions

  const totalIncome = transactions.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0)
  const totalExpense = transactions.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0)

  return (
    <div
      className={clsx(
        'bg-zinc-900 border border-zinc-800 rounded-xl p-5',
        className,
      )}
    >
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-medium text-zinc-300">{title}</h3>
        {!isEmpty && (
          <div className="flex items-center gap-3">
            {totalIncome > 0 && (
              <span className="text-[10px] text-emerald-400 font-medium">
                +{formatCurrency(totalIncome, currency)}
              </span>
            )}
            {totalExpense > 0 && (
              <span className="text-[10px] text-red-400 font-medium">
                -{formatCurrency(totalExpense, currency)}
              </span>
            )}
          </div>
        )}
      </div>

      {isEmpty ? (
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <Receipt size={28} className="text-zinc-600 mb-3" />
          <p className="text-sm text-zinc-400">No transactions</p>
          <p className="text-xs text-zinc-500 mt-1">
            Transactions will appear here once recorded.
          </p>
        </div>
      ) : (
        <div className="flex flex-col">
          {displayItems.map((tx, i) => {
            const Icon = tx.icon ? (iconMap[tx.icon] ?? Receipt) : Receipt
            const isIncome = tx.type === 'income'

            return (
              <div
                key={tx.id}
                className={clsx(
                  'flex items-center gap-3 py-2.5 px-1',
                  i < displayItems.length - 1 && 'border-b border-zinc-800/50',
                )}
              >
                <div
                  className={clsx(
                    'rounded-lg p-2 shrink-0',
                    isIncome ? 'bg-emerald-500/10' : 'bg-zinc-800',
                  )}
                >
                  <Icon
                    size={14}
                    className={isIncome ? 'text-emerald-400' : 'text-zinc-400'}
                  />
                </div>

                <div className="flex flex-col gap-0.5 flex-1 min-w-0">
                  <span className="text-xs font-medium text-zinc-200 truncate">
                    {tx.description}
                  </span>
                  <div className="flex items-center gap-2 text-[10px] text-zinc-500">
                    <span>{formatDate(tx.date)}</span>
                    {tx.category && (
                      <>
                        <span>·</span>
                        <span className="capitalize">{tx.category}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {isIncome ? (
                    <ArrowDownLeft size={12} className="text-emerald-400" />
                  ) : (
                    <ArrowUpRight size={12} className="text-red-400" />
                  )}
                  <span
                    className={clsx(
                      'text-xs font-semibold tabular-nums',
                      isIncome ? 'text-emerald-400' : 'text-zinc-200',
                    )}
                  >
                    {isIncome ? '+' : '-'}
                    {formatCurrency(tx.amount, currency)}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
