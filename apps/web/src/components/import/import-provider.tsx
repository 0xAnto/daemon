import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { FileUp } from 'lucide-react'
import { ImportDialog } from '@/components/import/import-dialog'
import { Button } from '@/components/ui/button'

const ImportContext = createContext<(() => void) | null>(null)

const id = ({ name, size, lastModified }: File) => `${name}:${size}:${lastModified}`

/** Holds the import dialog. The button and a drop on the window open it. */
export function ImportProvider({ children }: { children: ReactNode }) {
  const [files, setFiles] = useState<File[]>()

  const add = (more: File[]) =>
    setFiles((old = []) => [...new Map([...old, ...more].map((file) => [id(file), file])).values()])
  const isDragging = useFileDrop(add)

  return (
    <ImportContext value={() => setFiles([])}>
      {children}
      {files && <ImportDialog files={files} onAdd={add} onClose={() => setFiles(undefined)} />}
      {isDragging && (
        <div className="pointer-events-none fixed inset-0 z-60 flex items-center justify-center bg-background/80 p-4" aria-hidden>
          <div className="flex size-full flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-foreground text-lg font-medium">
            <FileUp className="size-8 text-done" />
            Drop your activity files
          </div>
        </div>
      )}
    </ImportContext>
  )
}

/** Files that are dropped anywhere on the window. A session that moves on the board is not a file. */
function useFileDrop(onDrop: (files: File[]) => void): boolean {
  const [isDragging, setIsDragging] = useState(false)
  useEffect(() => {
    const listeners = new AbortController()
    const listen = (type: 'dragenter' | 'dragover' | 'dragleave' | 'drop', run: (event: DragEvent) => void) =>
      window.addEventListener(type, (e) => e.dataTransfer?.types.includes('Files') && run(e), { signal: listeners.signal })

    listen('dragenter', () => setIsDragging(true))
    listen('dragover', (e) => e.preventDefault())
    // Without a related target, the pointer left the window.
    listen('dragleave', (e) => !e.relatedTarget && setIsDragging(false))
    listen('drop', (e) => {
      e.preventDefault()
      setIsDragging(false)
      onDrop([...e.dataTransfer!.files])
    })
    return () => listeners.abort()
  }, [])
  return isDragging
}

export function ImportButton() {
  const open = useContext(ImportContext)
  return (
    <Button variant="outline" size="sm" onClick={() => open?.()}>
      <FileUp />
      Import
    </Button>
  )
}
