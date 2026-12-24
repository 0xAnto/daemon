import type { ToolDefinition } from '@daemon/shared'
import { search, type SearchMode } from './search'

/** Vector search alone finds almost all relevant chunks. Reranking adds little and takes 1 s more; see `evals/results`. */
export const DEFAULT_MODE: SearchMode = 'vector'

export const searchKnowledge: ToolDefinition = {
  name: 'search_knowledge',
  description:
    'Search the fitness knowledge base (exercise technique, programming, recovery, nutrition, injuries). ' +
    'Use it before you answer a question about training facts or give training advice. ' +
    'Each result has an id. Cite a result as [[id]] directly after the sentence that it supports.',
  parameters: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        minLength: 1,
        description:
          'A search query that is clear without the conversation. Replace words such as "it" or "that exercise" with the real name.',
      },
      limit: { type: 'integer', minimum: 1, maximum: 8, description: 'The number of results. Default: 5.' },
    },
    required: ['query'],
  },
  skillId: '_shared',
  execute: async (params: unknown) => {
    const { query, limit } = params as { query: string; limit?: number | null }
    const { hits, degraded } = await search(query, { mode: DEFAULT_MODE, limit: limit ?? 5 })
    return { results: hits, ...(degraded && { degraded }) }
  },
}
