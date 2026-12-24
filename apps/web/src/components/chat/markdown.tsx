import { useMemo } from 'react'
import { ExternalLink } from 'lucide-react'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { Source } from '@/types'

const plugins = [remarkGfm]

function SourceLink({ source }: { source: Source }) {
  if (!/^https?:\/\//.test(source.sourceUrl)) return <span>{source.sourceName}</span>
  return (
    <a
      href={source.sourceUrl}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 font-medium underline underline-offset-4"
    >
      {source.sourceName}
      <ExternalLink className="size-3" />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  )
}

function CitationChip({ number, source }: { number: number; source: Source }) {
  return (
    <Popover>
      <PopoverTrigger
        aria-label={`Source ${number}: ${source.title}`}
        className="relative mx-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full border bg-secondary px-1.5 align-text-top text-xs font-medium text-secondary-foreground no-underline after:absolute after:-inset-1.5 hover:border-foreground"
      >
        {number}
      </PopoverTrigger>
      <PopoverContent aria-label={`Source ${number}`} className="grid w-72 gap-1 text-sm">
        <span className="font-medium">{source.title}</span>
        <span className="text-muted-foreground">{source.section}</span>
        <SourceLink source={source} />
      </PopoverContent>
    </Popover>
  )
}

/** Shows Markdown without raw HTML and without images. `cited` holds the targets of the `#cite-n` links. */
export function Markdown({ text, cited }: { text: string; cited: Source[] }) {
  const components = useMemo<Components>(
    () => ({
      a: ({ href, children }) => {
        const number = Number(/^#cite-(\d+)$/.exec(href ?? '')?.[1])
        if (cited[number - 1]) return <CitationChip number={number} source={cited[number - 1]} />
        return (
          <a href={href} target="_blank" rel="noreferrer">
            {children}
          </a>
        )
      },
      h1: 'h3',
      h2: 'h3',
      h5: 'h4',
      h6: 'h4',
      pre: ({ children }) => (
        <pre tabIndex={0} role="region" aria-label="Code">
          {children}
        </pre>
      ),
      table: ({ children }) => (
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Table">
          <table>{children}</table>
        </div>
      ),
    }),
    // A new object remounts the chips, so change it only when a source is added.
    [cited.map((s) => s.id).join()],
  )

  return (
    <div className="markdown">
      <ReactMarkdown remarkPlugins={plugins} disallowedElements={['img']} components={components}>
        {text}
      </ReactMarkdown>
    </div>
  )
}

export function SourceList({ cited }: { cited: Source[] }) {
  if (cited.length === 0) return null
  return (
    <div className="border-t pt-3 text-sm">
      <h3 className="mb-1.5 font-medium">Sources</h3>
      <ol className="grid gap-1.5">
        {cited.map((source, i) => (
          <li key={source.id} className="flex gap-2">
            <span className="w-4 shrink-0 text-right text-muted-foreground tabular-nums">{i + 1}</span>
            <span className="min-w-0">
              {source.title}, {source.section}. <SourceLink source={source} />
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}
