import { pgTable, uuid, text, timestamp, jsonb, boolean, index } from 'drizzle-orm/pg-core'
import { users } from './users'

export const reminders = pgTable('reminders', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id),
  title: text('title').notNull(),
  message: text('message'),
  dueAt: timestamp('due_at', { withTimezone: true }).notNull(),
  recurrence: jsonb('recurrence'),
  status: text('status').notNull().default('pending'),
  source: text('source').notNull().default('user'),
  metadata: jsonb('metadata').notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  index('idx_reminders_due').on(t.userId, t.dueAt),
  index('idx_reminders_user_status').on(t.userId, t.status),
])

export const notifications = pgTable('notifications', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id),
  reminderId: uuid('reminder_id').references(() => reminders.id),
  title: text('title').notNull(),
  body: text('body'),
  read: boolean('read').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  index('idx_notifications_user_time').on(t.userId, t.createdAt),
  index('idx_notifications_unread').on(t.userId, t.read),
])
