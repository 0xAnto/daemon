import { pgTable, uuid, text, real, timestamp, unique } from 'drizzle-orm/pg-core'
import { users } from './users'

export const profileMemory = pgTable('profile_memory', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id),
  category: text('category').notNull(),
  key: text('key').notNull(),
  value: text('value').notNull(),
  confidence: real('confidence').default(1.0).notNull(),
  source: text('source').notNull(), // 'user_stated' | 'agent_inferred' | 'integration'
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  unique('uq_profile_user_cat_key').on(t.userId, t.category, t.key),
])
