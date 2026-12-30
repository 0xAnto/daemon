import { useEffect, useMemo, useRef, useState } from 'react'
import { CircleAlert, CircleCheck, FileUp, Plus } from 'lucide-react'
import { cn } from 'cn'
import { ChoiceGroup } from '@/components/choice-group'
import { ErrorState } from '@/components/page'
import { TypeIcon } from '@/components/session-parts'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Spinner } from '@/components/ui/spinner'
import { api } from '@/lib/api'
import { capitalize, formatDay, formatHeartRate, formatMinutes, formatNumber, formatPace, formatTime } from '@/lib/format'
import { importActivities } from '@/lib/import-actions'
import { useReturnFocus } from '@/lib/use-return-focus'
import type { ImportAction, ImportActivity, ImportPreview } from '@/types'

const EXTENSIONS = ['.fit', '.gpx', '.tcx', '.gz', '.zip']
const MAX_FILES = 50

const help = [
  { name: 'Garmin Connect', text: 'On the website, open an activity. Select the gear, then "Export File".' },
  { name: 'Strava', text: 'On the website, open an activity. Select "…", then "Export Original".' },
  { name: 'Apple Watch', text: 'The Fitness app has no export. Use an app such as HealthFit or RunGap, and save a FIT file.' },
]

type Choice = ImportAction | 'skip'

const defaultChoice = ({ match }: ImportActivity): Choice =>
  match.status === 'imported' ? 'skip' : match.status === 'similar' ? 'update' : 'add'

/** Files that the server cannot read do not go there. */
function checkFiles(files: File[]) {
  const errors: ImportPreview['errors'] = []
  const accepted: File[] = []
  for (const file of files) {
    const name = file.name.toLowerCase()
    if (EXTENSIONS.some((extension) => name.endsWith(extension))) accepted.push(file)
    else errors.push({ fileName: file.name, error: 'This is not a FIT, GPX, or TCX file.' })
  }
  for (const { name } of accepted.splice(MAX_FILES)) {
    errors.push({ fileName: name, error: `One import can have ${MAX_FILES} files. Import this one after this.` })
  }
  return { accepted, errors }
}

interface ImportDialogProps {
  /** Empty: the user must choose files first. */
  files: File[]
  onAdd: (files: File[]) => void
  onClose: () => void
}

export function ImportDialog({ files, onAdd, onClose }: ImportDialogProps) {
  const returnFocus = useReturnFocus()
  const content = useRef<HTMLDivElement>(null)
  const { accepted, errors } = useMemo(() => checkFiles(files), [files])
  const [attempt, setAttempt] = useState(0)
  const [preview, setPreview] = useState<ImportPreview>()
  const [readError, setReadError] = useState<Error>()
  const [choices, setChoices] = useState<Record<string, Choice>>({})
  const [saveError, setSaveError] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    setPreview(undefined)
    setReadError(undefined)
    setSaveError('')
    if (accepted.length === 0) return setPreview({ activities: [], errors: [] })
    const controller = new AbortController()
    api.previewImport(accepted, controller.signal).then(setPreview, (err) => !controller.signal.aborted && setReadError(err))
    return () => controller.abort()
  }, [accepted, attempt])

  const activities = preview?.activities ?? []
  const choiceOf = (activity: ImportActivity) => choices[activity.key] ?? defaultChoice(activity)
  const selected = activities.flatMap((activity) => {
    const action = choiceOf(activity)
    return action === 'skip' ? [] : [{ ...activity, action }]
  })
  const problems = [...errors, ...(preview?.errors ?? [])]
  const step = files.length === 0 ? 'choose' : readError ? 'error' : preview ? 'list' : 'reading'

  const save = async () => {
    setIsSaving(true)
    setSaveError('')
    try {
      await importActivities(selected)
      onClose()
    } catch (err) {
      setSaveError((err as Error).message)
      setIsSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !isSaving && onClose()}>
      <DialogContent
        {...returnFocus}
        ref={content}
        onOpenAutoFocus={(e) => {
          returnFocus.onOpenAutoFocus()
          // Without this, the button to close has the focus while the files load.
          e.preventDefault()
          content.current?.focus()
        }}
        className={cn(
          'flex max-h-[calc(100dvh-2rem)] flex-col gap-5 p-0 pt-6 max-sm:max-w-[calc(100%-1rem)] [&>:not(button)]:px-4 sm:[&>:not(button)]:px-6',
          step === 'choose' ? 'sm:max-w-lg' : 'sm:max-w-3xl',
        )}
      >
        <DialogHeader>
          <DialogTitle className="pr-10 text-lg leading-tight font-semibold">Import activities</DialogTitle>
          <DialogDescription>FIT, GPX, or TCX files from your watch or app. Locations are not saved.</DialogDescription>
        </DialogHeader>

        <div role="status" className="sr-only">
          {step === 'reading' && 'Reading your files.'}
          {step === 'list' && `${count(activities.length)} found. ${problems.length > 0 ? `${problems.length} files not read.` : ''}`}
        </div>

        {step === 'choose' && <ChooseFiles onAdd={onAdd} />}
        {step === 'reading' && (
          <p className="flex min-h-40 items-center justify-center gap-2 pb-6 text-muted-foreground">
            <Spinner /> Reading {accepted.length === 1 ? '1 file' : `${accepted.length} files`}
          </p>
        )}
        {step === 'error' && (
          <div className="pb-6">
            <ErrorState title="Could not read the files" error={readError} onRetry={() => setAttempt(attempt + 1)} />
          </div>
        )}
        {step === 'list' && (
          <>
            <div className="flex min-h-0 flex-col gap-4 overflow-y-auto">
              {activities.length > 0 && (
                <ActivityList activities={activities} choiceOf={choiceOf} onChoose={(changes) => setChoices({ ...choices, ...changes })} />
              )}
              {problems.length > 0 && <Problems problems={problems} />}
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t py-4 max-sm:*:data-primary:order-first max-sm:*:data-primary:basis-full">
              <FileButton variant="outline" onAdd={onAdd} disabled={isSaving}>
                <Plus />
                Add files
              </FileButton>
              <p role="alert" className="min-w-0 flex-1 text-destructive">
                {saveError}
              </p>
              {activities.every((a) => a.match.status === 'imported') ? (
                <Button data-primary onClick={onClose}>
                  Close
                </Button>
              ) : (
                <Button data-primary disabled={isSaving || selected.length === 0} onClick={save}>
                  {isSaving && <Spinner />}
                  Import {count(selected.length)}
                </Button>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

const count = (n: number) => (n === 1 ? '1 activity' : `${n} activities`)

function FileButton({ onAdd, ...props }: { onAdd: (files: File[]) => void } & React.ComponentProps<typeof Button>) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <Button {...props} onClick={() => input.current?.click()} />
      <input
        ref={input}
        type="file"
        multiple
        hidden
        accept={EXTENSIONS.join(',')}
        aria-label="Activity files"
        onChange={(e) => {
          onAdd([...(e.target.files ?? [])])
          // The same file can be chosen again.
          e.target.value = ''
        }}
      />
    </>
  )
}

function ChooseFiles({ onAdd }: { onAdd: (files: File[]) => void }) {
  return (
    <div className="grid gap-5 overflow-y-auto pb-6">
      <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed px-4 py-8 text-center">
        <FileUp className="size-7 text-done" aria-hidden />
        <FileButton onAdd={onAdd}>Choose files</FileButton>
        <p className="text-muted-foreground pointer-coarse:hidden">or drop up to {MAX_FILES} files here</p>
      </div>
      <section className="grid gap-2">
        <h3 className="font-medium">Where to get the files</h3>
        <dl className="grid gap-2.5 sm:grid-cols-[auto_1fr] sm:gap-x-4">
          {help.map(({ name, text }) => (
            <div key={name} className="grid gap-0.5 sm:contents">
              <dt className="font-medium">{name}</dt>
              <dd className="text-pretty text-muted-foreground">{text}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  )
}

function Problems({ problems }: { problems: ImportPreview['errors'] }) {
  return (
    <section className="grid gap-1.5 pb-4">
      <h3 className="font-medium">{problems.length === 1 ? '1 file was not read' : `${problems.length} files were not read`}</h3>
      <ul className="divide-y rounded-lg border">
        {problems.map(({ fileName, error }, i) => (
          <li key={i} className="flex gap-2.5 px-3 py-2">
            <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
            <p className="min-w-0">
              <span className="font-medium wrap-anywhere">{fileName}</span>
              <span className="block text-pretty text-muted-foreground">{error}</span>
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}

const COLUMNS = 'sm:grid sm:grid-cols-[minmax(0,1fr)_4.5rem_5rem_5rem_4.5rem] sm:items-center sm:gap-x-3'

interface ActivityListProps {
  activities: ImportActivity[]
  choiceOf: (activity: ImportActivity) => Choice
  onChoose: (changes: Record<string, Choice>) => void
}

function ActivityList({ activities, choiceOf, onChoose }: ActivityListProps) {
  const open = activities.filter((a) => a.match.status !== 'imported')
  const selected = open.filter((a) => choiceOf(a) !== 'skip').length
  const chooseAll = (isSelected: boolean) =>
    onChoose(Object.fromEntries(open.map((a) => [a.key, isSelected ? defaultChoice(a) : 'skip'])))

  return (
    <div>
      <div className={cn(COLUMNS, 'border-b pb-2 text-muted-foreground sm:text-right')}>
        {open.length > 0 ? (
          <label className="flex min-h-5 items-center gap-3 text-left pointer-coarse:min-h-11">
            <Checkbox
              checked={selected === open.length ? true : selected > 0 && 'indeterminate'}
              onCheckedChange={(checked) => chooseAll(checked === true)}
              aria-label="Select all new activities"
            />
            {selected} of {open.length} selected
          </label>
        ) : (
          <span className="text-left">Nothing new</span>
        )}
        {['Distance', 'Time', 'Pace', 'Heart rate'].map((label) => (
          <span key={label} className="text-xs max-sm:hidden" aria-hidden>
            {label}
          </span>
        ))}
      </div>
      <ul className="divide-y">
        {activities.map((activity) => (
          <ActivityRow
            key={activity.key}
            activity={activity}
            choice={choiceOf(activity)}
            onChoose={(choice) => onChoose({ [activity.key]: choice })}
          />
        ))}
      </ul>
    </div>
  )
}

interface ActivityRowProps {
  activity: ImportActivity
  choice: Choice
  onChoose: (choice: Choice) => void
}

function ActivityRow({ activity, choice, onChoose }: ActivityRowProps) {
  const { type, title, date, startedAt, distanceKm, durationMin, pacePerKm, avgHr, match, planSession } = activity
  const isImported = match.status === 'imported'
  const isSelected = choice !== 'skip'
  const numbers = [
    { label: 'Distance', value: distanceKm && `${formatNumber(distanceKm, 2)} km` },
    { label: 'Time', value: formatMinutes(durationMin) },
    { label: 'Pace', value: pacePerKm && formatPace(pacePerKm, type) },
    { label: 'Heart rate', value: avgHr && formatHeartRate(avgHr) },
  ]

  return (
    <li className="py-3">
      <div className={COLUMNS}>
        <label className={cn('flex min-w-0 items-center gap-3 pointer-coarse:min-h-11', !isImported && 'cursor-pointer')}>
          <Checkbox
            checked={isSelected}
            disabled={isImported}
            onCheckedChange={(checked) => onChoose(checked === true ? defaultChoice(activity) : 'skip')}
          />
          <TypeIcon type={type} className={cn(!isSelected && 'opacity-60')} />
          <span className={cn('grid min-w-0', !isSelected && 'text-muted-foreground')}>
            <span className="font-medium wrap-anywhere">{title || capitalize(type)}</span>
            <span className="text-muted-foreground">
              {formatDay(date, { weekday: 'short' })}, {formatTime(startedAt)}
            </span>
          </span>
        </label>
        <dl className={cn('flex flex-wrap gap-x-3 tabular-nums max-sm:mt-1 max-sm:pl-20 sm:contents', !isSelected && 'text-muted-foreground')}>
          {numbers.map(({ label, value }) => (
            <div key={label} className={cn('sm:text-right', !value && 'max-sm:hidden')}>
              <dt className="sr-only">{label}</dt>
              <dd className="whitespace-nowrap">{value || '–'}</dd>
            </div>
          ))}
        </dl>
      </div>
      {(isImported || planSession || match.status === 'similar') && (
        <div className="mt-1.5 grid gap-2 pl-20">
          {isImported && <p className="wrap-anywhere text-muted-foreground">{match.workoutId ? 'Already imported' : match.label}</p>}
          {!isImported && planSession && (
            <p className={cn('flex items-start gap-1.5', !isSelected && 'text-muted-foreground')}>
              <CircleCheck className={cn('mt-0.5 size-4 shrink-0', isSelected && 'text-done')} aria-hidden />
              <span>
                Completes {planSession.day}: {planSession.title}
              </span>
            </p>
          )}
          {match.status === 'similar' && (
            <>
              <p className="text-pretty text-muted-foreground">
                This looks like a workout that you have{match.label && <span className="text-foreground">: {match.label}</span>}
              </p>
              {isSelected && (
                <ChoiceGroup
                  legend={`What to do with ${title || type}`}
                  isLegendHidden
                  className="sm:grid-cols-2"
                  options={[
                    { value: 'update', label: 'Add details to your workout' },
                    { value: 'add', label: 'Add as a new workout' },
                  ]}
                  value={choice}
                  onChange={onChoose}
                />
              )}
            </>
          )}
        </div>
      )}
    </li>
  )
}
