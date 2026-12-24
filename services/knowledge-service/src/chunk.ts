import { estimateTokens } from '@daemon/shared'

export interface Chunk {
  id: string
  docSlug: string
  title: string
  section: string
  topic: string
  content: string
  sourceName: string
  sourceUrl: string
}

const MAX_CHUNK_TOKENS = 400

/** Splits one knowledge document into chunks: one for each `##` section, or more if the section is long. */
export function parseDoc(slug: string, markdown: string): Chunk[] {
  const fail = (message: string): never => {
    throw new Error(`${slug}.md: ${message}`)
  }

  if (slug !== slugify(slug)) fail('the file name can contain only a-z, 0-9, and "-"')

  const file = markdown.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/)
  if (!file) return fail('no frontmatter block at the start of the file')
  const [, frontmatter, body] = file

  const field = (name: string): string =>
    frontmatter
      .match(new RegExp(`^${name}:(.*)$`, 'm'))?.[1]
      .trim()
      .replace(/^(["'])(.*)\1$/, '$2') || fail(`frontmatter field "${name}" is missing or empty`)
  const checkUrl = (url: string): string => (/^https?:\/\/\S+$/.test(url) ? url : fail(`invalid source URL "${url}"`))

  const doc = { docSlug: slug, title: field('title'), topic: field('topic') }
  const docSource = { sourceName: field('source_name'), sourceUrl: checkUrl(field('source_url')) }

  const [intro, ...sections] = body.split(/^## +/m)
  if (intro.trim()) fail('there is text before the first "##" section')
  if (sections.length === 0) fail('no "##" sections')

  const chunks = sections.flatMap((text) => {
    const [heading, ...lines] = text.split('\n')
    const section = heading.trim()
    let content = lines.join('\n').trim()
    let source = docSource

    if (content.startsWith('<!-- source:')) {
      const override = content.match(/^<!-- source: *(.+?) *\| *(\S+) *-->/)
      if (!override) return fail(`section "${section}" needs <!-- source: NAME | URL -->`)
      source = { sourceName: override[1], sourceUrl: checkUrl(override[2]) }
      content = content.slice(override[0].length).trim()
    }
    if (!slugify(section)) fail('a section has no title')
    if (!content) fail(`section "${section}" is empty`)

    return splitLong(content).map((part, i) => ({
      ...doc,
      ...source,
      id: `${slug}#${slugify(section)}${i === 0 ? '' : `-${i + 1}`}`,
      section,
      content: part,
    }))
  })

  const ids = new Set<string>()
  for (const { id } of chunks) {
    if (ids.has(id)) fail(`duplicate chunk id "${id}"`)
    ids.add(id)
  }
  return chunks
}

/** Fills each part with full paragraphs. One paragraph over the limit stays whole. */
function splitLong(text: string): string[] {
  const parts: string[] = []
  let current = ''
  for (const paragraph of text.split(/\n\s*\n/)) {
    const next = current ? `${current}\n\n${paragraph}` : paragraph
    if (current && estimateTokens(next) > MAX_CHUNK_TOKENS) {
      parts.push(current)
      current = paragraph
    } else {
      current = next
    }
  }
  return [...parts, current]
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}
