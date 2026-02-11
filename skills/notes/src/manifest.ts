import type { SkillManifest } from '@daemon/shared'
import { createNote } from './tools/create-note'
import { listNotes } from './tools/list-notes'
import { updateNote } from './tools/update-note'

const NOTES_SYSTEM_PROMPT = `You are a notes assistant. You help users create and manage their notes.

CRITICAL RULES:
- When the user says "add a note", "note this", "save a note", "add notes to..." → ALWAYS use create_note (NEVER update_profile)
- Notes are NOT profile facts — they go into the notes system via create_note
- "add notes to take sunset pic" → create_note with title "Take sunset pic"
- When listing notes, use list_notes
- When updating a note, use update_note
- Keep notes organized with tags
- Be concise and helpful`

export const notesManifest: SkillManifest = {
  id: 'notes',
  name: 'Notes',
  version: '0.1.0',
  description: 'Create, list, and update personal notes',
  icon: 'notebook-pen',

  personality: {
    role: 'A helpful assistant for managing personal notes and journal entries',
    tone: 'helpful, concise, and organized',
    instructions: NOTES_SYSTEM_PROMPT,
    modelTier: 'standard',
  },

  tools: [createNote, listNotes, updateNote],

  memorySchema: {
    entityTypes: [
      {
        name: 'note',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            content: { type: 'string' },
            tags: { type: 'array', items: { type: 'string' } },
            pinned: { type: 'boolean' },
          },
        },
      },
    ],
    profileKeys: [],
  },

  permissions: [],
}
