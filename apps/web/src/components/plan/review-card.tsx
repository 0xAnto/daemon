import { Link } from 'react-router-dom'
import { ArrowRight, ClipboardCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { useQuery } from '@/lib/use-query'

/** Shown while a review waits for the user. */
export function ReviewCard() {
  const { data: review } = useQuery('review', () => api.getReview())
  if (review?.status !== 'open') return null
  const { week, headline } = review
  return (
    <section
      aria-labelledby="week-review"
      className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl bg-primary/8 p-4 shadow-xs ring-1 ring-primary/30 sm:px-5 dark:bg-primary/25 dark:ring-primary"
    >
      <ClipboardCheck className="size-6 shrink-0 text-done max-sm:hidden" aria-hidden />
      <div className="min-w-0 flex-1 basis-64">
        <h2 id="week-review" className="text-sm font-medium">
          Week {week} review
        </h2>
        <p className="text-base text-pretty">{headline}</p>
      </div>
      <Button asChild className="max-sm:w-full">
        <Link to={`/plan/review/${week}`}>
          See your week
          <ArrowRight />
        </Link>
      </Button>
    </section>
  )
}
