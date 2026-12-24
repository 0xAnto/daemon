import type { Source } from '@/types'

/**
 * Changes each [[id]] marker, and [id] with a known id, to a numbered Markdown link `[n](#cite-n)`.
 * Removes markers with an unknown id and a marker that is not complete yet.
 */
export function linkCitations(text: string, sources: Source[]): { markdown: string; cited: Source[] } {
  const cited: Source[] = []
  const markdown = text
    .replace(/\[(\[[^\]]*\]?)?$/, '')
    .replace(/[ \t]*(?:\[\[([^\[\]]+)\]\]|\[([^\[\]]+)\](?!\())/g, (marker, id: string | undefined, singleId: string, offset: number, all: string) => {
      const source = sources.find((s) => s.id === (id ?? singleId).trim())
      if (!source) return id === undefined ? marker : ''
      if (!cited.some((s) => s.id === source.id)) cited.push(source)
      const n = cited.findIndex((s) => s.id === source.id) + 1
      // "![n]" is the start of an image in Markdown.
      return `${all[offset - 1] === '!' ? ' ' : ''}[${n}](#cite-${n})`
    })
  return { markdown, cited }
}
