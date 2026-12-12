# Daemon — personal fitness-coaching assistant

## What This Is
A chat assistant that logs workouts and keeps a training plan. It has one user, one skill (`skills/fitness`), and one backend process. Read `README.md` for the request flow and the Limits section.

`WALKTHROUGH.md` and `daemon.txt` are historical design notes. They describe an older, wider design. Do not use them as a description of the code.

## Monorepo Layout
```
packages/shared/         — @daemon/shared: types (agent, memory, skill, llm) + utils (ids, tokens)
packages/db/             — @daemon/db: postgres client (getSql), raw SQL migrations, seed
services/gateway/        — @daemon/gateway: Hono API server (port 3000)
services/agent-runtime/  — @daemon/agent-runtime: AgentRuntime, OpenAIProvider, ToolRegistry, ToolExecutor, validateArgs
services/memory-service/ — @daemon/memory-service: MemoryService (profile, episodic, conversation, structured)
skills/fitness/          — @daemon/skill-fitness: manifest, prompt, 5 tools
skills/shared/           — update_profile, remove_profile
apps/web/                — @daemon/web: React + Vite web client (port 4173)
tests/                   — bun tests (registry, executor, agent loop, schemas) + MockLLMProvider fixture
```

The gateway imports the runtime and the memory service directly. There is no message bus.

## Tools
- Fitness (`skills/fitness/src/tools/`): `log_workout`, `get_progress`, `get_plan`, `save_training_plan`, `delete_training_plan`
- Shared (`skills/shared/`): `update_profile`, `remove_profile`
- System (`services/agent-runtime/src/tools/ui-tools.ts`): `update_ui`

`services/gateway/src/routes/chat.ts` registers all eight tools.

## Core Loop (`services/agent-runtime/src/runtime.ts`)
1. Context assembly — `MemoryService.assembleContext` reads profile facts, the top 5 episodes, the last 10 session messages, the last 5 workouts, and the training plan in parallel. It packs each group under a token budget (`context-assembler.ts`).
2. System prompt — rules + profile + episodes + workouts + plan + skill instructions.
3. Model call — `OpenAIProvider` calls the OpenAI Responses API (`gpt-4.1-mini`, fixed in code) with streaming.
4. Tool loop — `validateArgs` checks the arguments against the JSON Schema of the tool (top level only), then `ToolExecutor` runs the tool (10 s timeout). Max 5 rounds. If tools ran and the reply text is shorter than 10 characters, the runtime makes one more call without tools.
5. Cancellation — `AgentInput.signal` (the request signal from `chat.ts`) goes to the OpenAI call. The runtime checks it before each round.
6. Post-processing — save messages to `messages`, then create an episode with an embedding (async, not awaited).

## Tech Stack
- Backend: Bun, Hono (SSE via `hono/streaming`), `openai` npm package, `postgres` npm package (raw parameterized SQL)
- Database: PostgreSQL 16 + pgvector (Docker image `pgvector/pgvector:pg16`, the only service in `docker-compose.yml`)
- Embeddings: `text-embedding-3-small` (1536d). Zero vector if `OPENAI_API_KEY` is missing or the call fails.
- Frontend: React 19, Vite 6, Tailwind CSS 3, Recharts, Lucide React, React Router 7, react-resizable-panels, clsx

## Commands
```bash
docker compose up -d                 # Start PostgreSQL + pgvector
bun run db:migrate                   # Create tables (packages/db/src/migrate.ts)
bun run db:seed                      # Owner user, agent, profile facts, sample workouts
bun run dev                          # Backend with --watch (port 3000)
bun run dev:web                      # Web client (127.0.0.1:4173)
bun run dev:all                      # Docker + backend + web client
bun test tests/                      # Unit tests
bun services/agent-runtime/src/tools/validate.ts  # Validator self-check
bunx tsc --noEmit                    # Type check backend
cd apps/web && npx tsc --noEmit      # Type check frontend
```

## Environment Variables
- `OPENAI_API_KEY` — required for model calls; embeddings fall back to zero vectors without it
- `DATABASE_URL` — default `postgres://daemon:daemon@localhost:5432/daemon`
- `PORT` (API, default 3000), `FRONTEND_PORT` (Vite, default 4173), `FRONTEND_HOST` (default 127.0.0.1), `FRONTEND_ORIGIN` (CORS, default `http://localhost:<FRONTEND_PORT>`)

## API Endpoints
- `POST /v1/chat` — `{ message, sessionId }` (both required) → SSE stream of `StreamChunk` events
- `GET /v1/memory/profile`, `PATCH /v1/memory/profile/:id`, `DELETE /v1/memory/profile/:id`
- `GET /v1/memory/episodes`, `GET /v1/memory/workouts`, `GET /v1/memory/workouts/stats`, `GET /v1/memory/training-plans`
- `GET /v1/sessions`, `GET /v1/sessions/active`, `GET /v1/sessions/:sessionId/messages`, `POST /v1/sessions`, `PATCH /v1/sessions/:id`, `DELETE /v1/sessions/:id`
- `GET /v1/skills`, `GET /v1/skills/:skillId/summary`
- `GET /v1/ui/schema`, `GET /v1/ui/components`, `GET /v1/ui/initial-data`
- `GET /health`

## Database (7 tables, `packages/db/src/migrate.ts`)
`users`, `agents`, `profile_memory`, `episodes` (with `vector(1536)`), `messages`, `skill_data` (JSONB), `sessions`. The `episodes` table has no vector index.

## Episodic Retrieval (`services/memory-service/src/episodic.ts`)
Score = `cosine_similarity * 0.5 + recency * 0.3 + importance * 0.2 + type_bonus`. Without a query embedding: `recency * 0.6 + importance * 0.4 + type_bonus`. `MemoryCompactionService` exists but has no caller.

## Frontend (`apps/web/`)
- Routes: `/` (`pages/Workspace.tsx`) and `/memory` (`pages/Memory.tsx`).
- `lib/api.ts` sends the chat request with `fetch` and parses the SSE stream (`parseSSEStream`). `lib/use-chat.ts` handles each chunk type.
- Registered components (`components/registry/registry.ts`): `metric_card`, `line_chart`, `workout_log`, `progress_chart`, `workout_card`, `training_plan_view`.
- `DynamicRenderer` renders a UISchema. Layout types: `stack`, `row`, `grid`, `tabs`, `split`. Default schemas: `fitnessSchema`, `chatSchema` in `components/registry/defaultSchemas.ts`.
- The Vite dev server proxies `/v1` and `/health` to `localhost:3000`.

## Key Patterns
- Hono typed context: the auth middleware uses `createMiddleware<AuthEnv>` and routes use `new Hono<AuthEnv>()`, so `c.get('userId')` is typed. See `services/gateway/src/middleware/auth.ts`.
- New tool: implement `ToolDefinition` (name, description, JSON Schema `parameters`, `skillId`, `execute`). Register it in `services/gateway/src/routes/chat.ts`. Tools with `skillId` `_system` or `_shared` go to the model for every skill.
- `riskLevel` is a required field on `ToolDefinition`, but no code reads it.

## Gotchas
- Session IDs must be UUIDs — `messages.session_id` and `sessions.id` are `uuid` columns.
- Owner user ID: `00000000-0000-0000-0000-000000000001` (`OWNER_ID` in `services/gateway/src/middleware/auth.ts`, and the same value in `packages/db/src/seed.ts`).
- In `apps/web/src/index.css`, the `@import` must come before the `@tailwind` directives.
- CORS allows `FRONTEND_ORIGIN` and `http://localhost:3000`.
- Path alias `@/` → `apps/web/src/` (in `vite.config.ts` and `tsconfig.json`).
