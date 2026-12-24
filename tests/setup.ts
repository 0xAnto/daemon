// Bun loads .env. Tests must not use the real database or the paid API.
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgres://daemon:daemon@localhost:5432/daemon_test'
delete process.env.OPENROUTER_API_KEY

const name = new URL(process.env.DATABASE_URL).pathname.slice(1)
if (!name.includes('test')) throw new Error(`Tests need a database with "test" in its name, not "${name}".`)

export {}
