import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  schema: './packages/db/src/schema/index.ts',
  out: './packages/db/drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? 'postgres://daemon:daemon@localhost:5432/daemon',
  },
})
