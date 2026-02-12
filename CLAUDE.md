# Daemon — Personal AI Operating System

## What This Is
A personal AI agent platform with lifelong memory, skill plugins, streaming chat, and a dynamic UI. The backend MVP proves the core loop: user message → context assembly → LLM with tools → streamed response → memory persistence. The web frontend provides a full chat interface, schema-driven dashboard, memory viewer, and a pluggable component system for different app types (fitness, notes, calendar, health, finance).

See `daemon.txt` for the full vision (swarm architecture, NATS messaging, Temporal workflows, Expo cross-platform client).

## Architecture

### Monorepo Layout
```
packages/shared/         — @daemon/shared: types (agent, memory, skill, llm) + utils (ulid, tokens)
packages/db/             — @daemon/db: Drizzle schema, PostgreSQL client, migrations, seed
services/gateway/        — @daemon/gateway: Hono API server (port 3000)
services/agent-runtime/  — @daemon/agent-runtime: AgentRuntime, LLM provider, tool system
services/memory-service/ — @daemon/memory-service: MemoryService (profile, episodic, conversation, structured)
skills/fitness/          — @daemon/skill-fitness: 3 tools (log_workout, get_progress, get_plan)
apps/web/                — @daemon/web: React + Vite frontend (port 5173)
```

### Backend Core Loop (runtime.ts)
1. **Context assembly** — parallel fetch of profile facts, episodic memories (pgvector), recent conversation, structured skill data
2. **System prompt build** — user profile + memories + skill instructions
3. **LLM call** — OpenRouter API (OpenAI-compatible), SSE streaming
4. **Tool loop** — if model calls tools, execute them, feed results back, re-call (max 5 iterations)
5. **Post-processing** — save messages to conversation log, create episodic memory with embedding (async)

### Frontend Architecture (apps/web/)
1. **App shell** — Sidebar (nav + profile facts + skills) + main content area with React Router
2. **Chat page** — SSE streaming chat with tool call visualization, typing indicators, auto-scroll
3. **Dashboard page** — Schema-driven layout using DynamicRenderer + real data from API
4. **Memory page** — Tabbed viewer for profile facts, episodic memories, and workout history
5. **Component registry** — 23 registered components rendered from JSON UISchema definitions
6. **Dynamic renderer** — Recursively renders UISchema JSON → React component tree (stack/row/grid/tabs/split layouts)

### Single Process (Backend)
Gateway imports runtime and memory directly — no microservices, no message bus. Clean interfaces (`MemoryService`, `AgentRuntime`, `ToolRegistry`) allow splitting into services later with zero contract changes.

## Tech Stack

### Backend
- **Runtime**: Bun
- **Web framework**: Hono (SSE streaming via `hono/streaming`)
- **Database**: PostgreSQL 16 + pgvector (Docker: `pgvector/pgvector:pg16`)
- **Database access**: Raw parameterized SQL via `postgres` tagged templates (single connection pool)
- **LLM**: OpenAI Responses API (`gpt-4.1-mini`) via `openai` npm package
- **Embeddings**: OpenAI `text-embedding-3-small` (1536d) via SDK — optional, falls back to zero vectors
- **Cache**: Redis 7 (Docker, not yet used in MVP)

### Frontend
- **Framework**: React 19 + Vite 6
- **Styling**: Tailwind CSS 3 (dark theme, daemon color scale)
- **Charts**: Recharts (line, bar, area, pie charts)
- **Icons**: Lucide React
- **Routing**: React Router 7
- **Utilities**: clsx for classnames

## Commands
```bash
docker compose up -d          # Start PostgreSQL + Redis
bun run db:migrate            # Create tables (raw SQL migrations)
bun run db:seed               # Seed demo user + workout history
bun run dev                   # Start backend with --watch (port 3000)
bun run dev:web               # Start frontend dev server (port 5173)
bun run dev:all               # Start both backend + frontend
bunx tsc --noEmit             # Type check backend
cd apps/web && npx tsc --noEmit  # Type check frontend
```

## Environment Variables (.env)
```
OPENAI_API_KEY=sk-...         # Required — LLM calls + embeddings (zero vector fallback for embeddings if missing)
DATABASE_URL=postgres://daemon:daemon@localhost:5432/daemon  # Default works with docker-compose
```

## API Endpoints

### Chat & Streaming
- `POST /v1/chat` — `{"message": "...", "sessionId?": "..."}` → SSE stream of `StreamChunk` events

### Memory
- `GET /v1/memory/profile` — User's profile facts
- `GET /v1/memory/episodes` — Episodic memories
- `GET /v1/memory/workouts` — Workout history from skill_data
- `GET /v1/memory/workouts/stats` — Aggregated workout statistics (totals, weekly/monthly counts)

### Sessions
- `GET /v1/sessions` — List all chat sessions (with first message, count, last activity)
- `GET /v1/sessions/:sessionId/messages` — Get messages for a session
- `POST /v1/sessions` — Create a new session ID

### UI Schema
- `GET /v1/ui/schema` — Current UI layout schema based on active skills
- `GET /v1/ui/components` — List available UI components

### System
- `GET /health` — `{"status": "ok"}`

## Database Schema (6 tables)
- `users` — email, name
- `agents` — per-user agent config (name, personality, active_skills)
- `profile_memory` — stable facts (category/key/value, unique per user+category+key)
- `episodes` — episodic memories with `vector(1536)` column for pgvector semantic search
- `messages` — conversation log (append-only, session-scoped)
- `skill_data` — structured data per skill (JSONB, e.g. workout records)

Migrations are raw SQL in `packages/db/src/migrate.ts` (not Drizzle Kit).

## Frontend Component System

### Component Registry (23 components)
Components are registered by name and rendered from JSON UISchema definitions via `DynamicRenderer`.

**Dashboard**: `metric_card`, `line_chart`, `checklist`, `goal_tracker`, `data_table`, `stat_grid`, `activity_feed`
**Fitness**: `workout_log`, `progress_chart`, `workout_card`
**Notes**: `note_card`, `note_list`, `mood_tracker`, `journal_prompt`
**Calendar**: `day_timeline`, `week_view`, `upcoming_events`
**Health**: `vitals_card`, `sleep_chart`, `habit_grid`
**Finance**: `budget_overview`, `transaction_list`, `spending_chart`

### UI Schema Protocol
The agent can return a UISchema JSON to dynamically render the UI:
```json
{
  "version": "1.0",
  "mode": "fitness",
  "persistent_chat": true,
  "layout": {
    "type": "stack",
    "children": [
      { "type": "row", "children": [
        { "id": "stat1", "component": "metric_card", "props": { "title": "Steps", "value": 8432 } }
      ]}
    ]
  }
}
```

Layout types: `stack` (vertical), `row` (horizontal), `grid`, `tabs`, `split` (ratio-based two-column).

### Adding a New Component
1. Create component in `apps/web/src/components/` (accepts JSON-compatible props + `className`)
2. Register in `apps/web/src/components/registry/registry.ts`
3. Add to a default schema in `defaultSchemas.ts` or `apps/schemas.ts`

### Default Schemas
Pre-built schemas available in `apps/web/src/components/registry/defaultSchemas.ts`:
- `fitnessSchema`, `chatSchema`, `notesSchema`, `calendarSchema`, `dashboardSchema`

App-specific schemas with sample data in `apps/web/src/components/apps/schemas.ts`:
- `notesSchema`, `calendarSchema`, `healthSchema`, `financeSchema`

## Key Patterns

### Adding a New Skill
1. Create `skills/<name>/src/` with manifest, tools, prompts
2. Each tool implements `ToolDefinition` (name, parameters as JSON Schema, execute fn)
3. Register in gateway: `toolRegistry.registerSkill(manifest)` + `runtime.registerSkill(manifest)`
4. Add skill ID to the agent's `active_skills` array in DB
5. Create frontend components and register in the component registry
6. Add a default UISchema for the skill's dashboard view

### SSE Streaming (Frontend)
The `useChat()` hook in `apps/web/src/lib/use-chat.ts` handles the full SSE lifecycle:
- Uses `fetch` (not EventSource, since it's a POST request)
- Parses SSE format (`event: type\ndata: json\n\n`) via `parseSSEStream()`
- Handles all chunk types: `text_delta`, `tool_call_start/delta/end`, `tool_result`, `done`, `error`
- Tool call args are accumulated as deltas, parsed to JSON on completion

### Hono Typed Context
Auth middleware uses `createMiddleware<AuthEnv>` and routes use `new Hono<AuthEnv>()` so `c.get('userId')` is type-safe. See `services/gateway/src/middleware/auth.ts`.

### OpenAI Responses API Provider
`OpenAIProvider` in `services/agent-runtime/src/llm/provider.ts` handles:
- Converting internal `ChatMessage`/`ContentBlock` format to Responses API `input` items
- System prompt via `role: 'developer'` (Responses API equivalent of `system`)
- Tool definitions: `{ type: 'function', name, description, parameters }` (flat, not wrapped)
- Streaming events: `response.output_text.delta`, `response.output_item.added`, `response.function_call_arguments.delta/done`, `response.completed`
- Tool loop: function_call items + function_call_output items appended to input for re-call

### Memory Retrieval
Episodic search uses hybrid scoring: `semantic_similarity * 0.5 + recency_decay * 0.3 + importance * 0.2`. Falls back to recency+importance only when embeddings are missing.

### Vite Proxy
The web app at port 5173 proxies all `/v1/*` and `/health` requests to the backend at port 3000. Configured in `apps/web/vite.config.ts`.

## Gotchas
- Session IDs must be UUIDs (not ULIDs) — `messages.session_id` is `uuid` type in PostgreSQL
- JSONB spread in TypeScript needs explicit `Record<string, unknown>` type alias for property access
- Demo user ID: `00000000-0000-0000-0000-000000000001` (hardcoded in stub auth)
- Frontend `@import` must precede `@tailwind` directives in CSS
- CORS is configured for `localhost:5173` (Vite) and `localhost:3000` (API)
- Frontend uses path alias `@/` → `apps/web/src/` (configured in vite.config.ts + tsconfig.json)

## What's Deferred (see daemon.txt for full design)
- NATS JetStream inter-agent messaging
- Temporal durable workflows (daemon agents, memory compaction)
- Swarm topology (coordinator + skill agents + daemon agents)
- Auth/JWT, billing, BYOK key management
- Integration framework (Apple Health, Google Calendar, etc.)
- Semantic cache, memory compaction, tiered storage
- Expo cross-platform client (React Native + Web)
- Real-time data binding for UI components (currently static props)
- WebSocket support for push updates
