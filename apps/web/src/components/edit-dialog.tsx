import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useReturnFocus } from '@/lib/use-return-focus'

interface EditDialogProps {
  title: string
  description: string
  value: string
  onClose: () => void
  /** The dialog stays open when this rejects. */
  onSave: (value: string) => Promise<unknown>
}

/** Edits one line of text. Mount it to open it. */
export function EditDialog({ title, description, value, onClose, onSave }: EditDialogProps) {
  const returnFocus = useReturnFocus()
  const [draft, setDraft] = useState(value)
  const [error, setError] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    setIsSaving(true)
    setError('')
    try {
      await onSave(draft.trim())
      onClose()
    } catch (err) {
      setError((err as Error).message)
      setIsSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent {...returnFocus}>
        <form onSubmit={save} className="contents">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Input
              aria-label={title}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'edit-error' : undefined}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
            {error && (
              <p id="edit-error" role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving || !draft.trim()}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
