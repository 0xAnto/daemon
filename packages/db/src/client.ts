import postgres from 'postgres'

let _sql: ReturnType<typeof postgres> | null = null

export function getSql(url?: string) {
  if (!_sql) {
    _sql = postgres(url ?? process.env.DATABASE_URL ?? 'postgres://daemon:daemon@localhost:5432/daemon', { max: 10 })
  }
  return _sql
}

export type Sql = ReturnType<typeof postgres>
