import { toast } from 'sonner'
import { api } from '@/lib/api'
import { plural } from '@/lib/format'
import { showChange, syncPlan } from '@/lib/plan-actions'
import { refresh } from '@/lib/use-query'
import type { ImportAction, ImportActivity } from '@/types'

const activities = (count: number) => (count === 1 ? '1 activity' : `${count} activities`)

/** Rejects if the server refuses it. */
export async function importActivities(items: (ImportActivity & { action: ImportAction })[]) {
  const { importId, added, updated, skipped, sessionsDone } = await api.importActivities(items)
  const undo = async () => {
    try {
      await api.undoImport(importId)
      showChange(null)
      toast.success(`${activities(added)} removed.`, {
        description: updated > 0 ? `The details that you added to ${plural(updated, 'workout')} stay.` : undefined,
      })
    } catch (err) {
      toast.error('Undo did not work.', { description: (err as Error).message })
    }
    refresh()
  }
  const details = [
    updated > 0 && `${plural(updated, 'workout')} updated.`,
    skipped > 0 && `${activities(skipped)} skipped.`,
    sessionsDone > 0 && `${plural(sessionsDone, 'planned session')} ${sessionsDone === 1 ? 'is' : 'are'} done.`,
  ].filter(Boolean)
  toast.success(added > 0 ? `${activities(added)} imported.` : 'Import complete.', {
    description: details.join(' ') || undefined,
    action: added > 0 ? { label: 'Undo', onClick: () => void undo() } : undefined,
  })
  await syncPlan('Your import changed this.')
  refresh()
}
