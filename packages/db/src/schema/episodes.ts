import { pgTable, uuid, text, real, timestamp, jsonb, index, customType } from 'drizzle-orm/pg-core'
import { users } from './users'

// Custom type for pgvector
const vector = customType<{ data: number[]; driverParam: string }>({
  dataType() {
    return 'vector(1536)'
  },
  toDriver(value: number[]) {
    return `[${value.join(',')}]`
  },
  fromDriver(value: unknown) {
    const str = String(value)
    return str.replace(/[\[\]]/g, '').split(',').map(Number)
  },
})

export const episodes = pgTable('episodes', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id),
  skillId: text('skill_id'),
  type: text('type').notNull(), // 'conversation' | 'action' | 'observation' | 'reflection'
  content: text('content').notNull(),
  summary: text('summary'),
  embedding: vector('embedding'),
  importance: real('importance').default(0.5).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  accessedAt: timestamp('accessed_at', { withTimezone: true }).defaultNow().notNull(),
  metadata: jsonb('metadata').default({}).notNull(),
}, (t) => [
  index('idx_episodes_user_time').on(t.userId, t.createdAt),
])
