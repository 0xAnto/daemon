import { Dumbbell, Footprints, HeartPulse } from 'lucide-react'
import { AskButton } from '@/components/coach/ask'

const goals = [
  { Icon: Footprints, title: 'Run a first 10K', prompt: 'Make a plan for my first 10K. I can run 3 times a week.' },
  { Icon: Dumbbell, title: 'Get stronger', prompt: 'Make a strength plan for me. I can train 3 times a week.' },
  { Icon: HeartPulse, title: 'Get fit again', prompt: 'I want to get fit again. Make an easy plan with 3 short sessions a week.' },
]

/** Shown while there is no plan. */
export function FirstRun() {
  return (
    <section aria-labelledby="first-run" className="flex flex-col gap-5 rounded-xl bg-card p-5 shadow-xs ring-1 ring-foreground/10 sm:p-8">
      <div>
        <h2 id="first-run" className="text-2xl font-semibold text-balance">
          Start with a goal
        </h2>
        <p className="mt-1 max-w-prose text-muted-foreground text-pretty">
          The coach makes a plan for you. Then this page shows your session for today, your week, and what to change.
        </p>
      </div>
      <ul className="grid gap-3 md:grid-cols-3">
        {goals.map(({ Icon, title, prompt }) => (
          <li key={title}>
            <AskButton
              prompt={prompt}
              className="h-full w-full flex-col items-start justify-start gap-1 rounded-xl p-4 text-left whitespace-normal"
            >
              <Icon className="mb-2 size-5 text-done" />
              <span>{title}</span>
              <span className="font-normal text-muted-foreground">{prompt}</span>
            </AskButton>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        Is your goal different?
        <AskButton size="sm" prompt="Make a training plan for me. My goal is ">
          Tell the coach your goal
        </AskButton>
      </div>
    </section>
  )
}
