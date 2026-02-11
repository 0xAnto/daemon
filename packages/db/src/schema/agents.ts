import { pgTable, uuid, text, timestamp, jsonb } from 'drizzle-orm/pg-core'
import { users } from './users'

export const agents = pgTable('agents', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id).unique(),
  name: text('name').default('Assistant').notNull(),
  personality: jsonb('personality').default({}).notNull(),
  activeSkills: text('active_skills').array().default([]).notNull(),
  currentMode: text('current_mode').default('chat').notNull(),
  goals: jsonb('goals').default([]).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
})
