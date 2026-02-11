import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import * as schema from './schema/index'

let _db: ReturnType<typeof createDb> | null = null
let _sql: ReturnType<typeof postgres> | null = null

function createDb(url: string) {
  const sql = postgres(url, { max: 10 })
  _sql = sql
  return drizzle(sql, { schema })
}

export function getDb(url?: string) {
  if (!_db) {
    const dbUrl = url ?? process.env.DATABASE_URL ?? 'postgres://daemon:daemon@localhost:5432/daemon'
    _db = createDb(dbUrl)
  }
  return _db
}

export function getRawSql() {
  if (!_sql) {
    const dbUrl = process.env.DATABASE_URL ?? 'postgres://daemon:daemon@localhost:5432/daemon'
    _sql = postgres(dbUrl, { max: 10 })
  }
  return _sql
}

export type Db = ReturnType<typeof getDb>
