import type { Source, ToolResult } from '@daemon/shared'

const MARKER = / ?\[\[([^[\]]+)\]\]/g
// The model sometimes writes [id]. Other text in single brackets, for example a link, stays as it is.
const MARKER_OR_SINGLE = / ?\[\[([^[\]]+)\]\]|\[([^[\]]+)\](?!\()/g

/** The sources that a `search_knowledge` call returned. */
export function sourcesOf(result: ToolResult): Source[] {
  if (result.toolName !== 'search_knowledge') return []
  const { results } = (result.result ?? {}) as { results?: Source[] }
  return (results ?? []).map(({ id, title, section, sourceName, sourceUrl }) => ({ id, title, section, sourceName, sourceUrl }))
}

/** Removes each [[id]] that was not retrieved, and lists the sources that the text cites. */
export function resolveCitations(text: string, retrieved: Map<string, Source>): { text: string; sources: Source[] } {
  const cited = new Set<Source>()
  const clean = text.replace(MARKER_OR_SINGLE, (marker, id: string | undefined, singleId: string) => {
    const source = retrieved.get((id ?? singleId).trim())
    if (source) cited.add(source)
    if (id !== undefined) return source ? marker : ''
    return source ? `[[${source.id}]]` : marker
  })
  return { text: clean, sources: [...cited] }
}

export function removeCitations(text: string): string {
  return text.replace(MARKER, '')
}
