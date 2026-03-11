# Daemon

Daemon is a personal AI operating system built as a monorepo. It includes a Bun/Hono API, a React/Vite web app, shared packages, and skill modules for app-specific workflows like reminders, habits, notes, fitness, and learning.

For deeper implementation details, see [CLAUDE.md](./CLAUDE.md) and [WALKTHROUGH.md](./WALKTHROUGH.md).

## Repo Layout

```text
apps/web/                React + Vite frontend
services/gateway/        Hono API server
services/agent-runtime/  LLM/tool execution runtime
services/memory-service/ Memory and compaction services
packages/db/             Database access and scripts
packages/shared/         Shared types and utilities
skills/*/                Skill-specific logic
```

## Requirements

- Bun
- Node.js / npm
- Docker Desktop

## Environment

Create `.env` from `.env.example` and fill in real values before starting the stack.

Important variables:

- `DATABASE_URL`
- `OPENAI_API_KEY` or `OPENROUTER_API_KEY`
- `PORT` for the API, default `3000`
- `FRONTEND_PORT` for Vite, default `4173`
- `FRONTEND_ORIGIN`, default `http://localhost:4173`

## Development

Install dependencies:

```bash
bun install
```

Start the API only:

```bash
bun run dev
```

Start the web app only:

```bash
npm run dev:web
```

Start Postgres, the API, and the web app together:

```bash
npm run dev:all
```

Default local URLs:

- Web app: `http://127.0.0.1:4173`
- API: `http://localhost:3000`
- Postgres: `localhost:5432`

`dev:all` runs `docker compose up -d`, so Docker must be running first.

## Database

Run migrations:

```bash
bun run db:migrate
```

Seed data:

```bash
bun run db:seed
```

## Tests

```bash
bun test tests/
```

## Notes

- The frontend proxies `/v1` and `/health` to the API server.
- The frontend uses `strictPort`, so it fails immediately if `FRONTEND_PORT` is already in use.
- If another project is already using `4173`, set `FRONTEND_PORT` and `FRONTEND_ORIGIN` to a free port before starting the stack.
