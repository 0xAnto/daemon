import { toast } from 'sonner'
import { api } from '@/lib/api'
import { plural } from '@/lib/format'
import { showChange } from '@/lib/plan-actions'
import { refresh, setData } from '@/lib/use-query'
import type { Feel, WeekReview } from '@/types'

/** The page can undo the decision too. Then this toast must go away. */
const TOAST = 'review'

/** Saves the decision. Without session ids, the plan stays as it is. Rejects if the server refuses it. */
export async function decideReview({ planId, week, version, nextWeek }: WeekReview, feel?: Feel, sessionIds?: string[]) {
  const { review, plan } = await api.decideReview({
    planId,
    week,
    version,
    feel,
    decision: sessionIds ? 'apply' : 'keep',
    sessionIds,
  })
  setData('plan', plan)
  refresh()
  if (sessionIds && nextWeek) {
    showChange({
      lead: `Your week ${week} review changed this.`,
      text: `${plural(sessionIds.length, 'session')} changed in week ${nextWeek.week}.`,
      week: nextWeek.week,
      sessionIds,
    })
  }
  const kept = nextWeek ? 'The plan stays as it is.' : `Your week ${week} review is closed.`
  toast.success(sessionIds ? `${plural(sessionIds.length, 'change')} applied.` : kept, {
    id: TOAST,
    action: review.canUndo ? { label: 'Undo', onClick: () => void undoReview(review) } : undefined,
  })
}

export async function undoReview({ planId, week }: WeekReview) {
  toast.dismiss(TOAST)
  try {
    const { plan } = await api.undoReview({ planId, week })
    showChange(null)
    setData('plan', plan)
    toast.success(`Your week ${week} review is open again.`)
  } catch (err) {
    toast.error('Undo did not work.', { description: (err as Error).message })
  }
  refresh()
}
