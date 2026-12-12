# Daemon

Daemon is a personal fitness-coaching assistant. It is a chat assistant that logs my workouts and keeps my training plan. It is a solo side project (February 2026 – June 2026).

- A tool-calling agent loop on the OpenAI Responses API, with a step limit, JSON Schema checks of the tool arguments, and replies streamed as server-sent events.
- Memory in Postgres with pgvector. It ranks past conversations by embedding similarity, recency, and importance, and packs them into the prompt under a token budget.
- TypeScript, Bun, Hono, Postgres, pgvector, React.

## How one request flows

1. **Route.** The web client sends `POST /v1/chat` with `{ message, sessionId }` (`services/gateway/src/routes/chat.ts`). The auth middleware sets a fixed owner id. The route creates or updates the session row and reads the agent config from the `agents` table.
2. **Memory load.** `MemoryService.assembleContext` (`services/memory-service/src/service.ts`) reads these in parallel:
   - all profile facts,
   - the 5 best episodes from the episodic search,
   - the last 10 messages of the session,
   - the last 5 workouts and the active training plan.

   It then packs each group under a token budget (profile 500, episodes 1000, structured data 1500, conversation 800). It estimates tokens as characters ÷ 4.
3. **Prompt.** `AgentRuntime.buildSystemPrompt` (`services/agent-runtime/src/runtime.ts`) writes the system prompt from the rules, the profile facts, the episodes, the workouts, the training plan, and the fitness skill instructions.
4. **Model call.** `OpenAIProvider` (`services/agent-runtime/src/llm/provider.ts`) calls the OpenAI Responses API with streaming. The model is `gpt-4.1-mini`.
5. **Tool loop.** If the model calls tools, the runtime parses the arguments. `validateArgs` (`services/agent-runtime/src/tools/validate.ts`) checks them against the JSON Schema of the tool. The check covers only the top level: required keys, enums, types, number bounds, and string lengths. `ToolExecutor` runs the tool with a 10-second timeout. The runtime sends the results back to the model and calls it again. The loop stops after 5 rounds. If tools ran but the model wrote almost no text, the runtime makes one more call without tools to get a reply.
6. **Stream.** The route writes each chunk as a server-sent event: `text_delta`, `tool_call_start`, `tool_call_delta`, `tool_call_end`, `tool_result`, `ui_mutation`, `done`, or `error`. The client reads the stream with `fetch` in `apps/web/src/lib/use-chat.ts`.
7. **Save.** The runtime saves the user message and the assistant reply to the `messages` table. After the reply, it stores the exchange as a new episode with an embedding. This step does not block the response.

### Episodic search

`EpisodicMemoryStore.search` (`services/memory-service/src/episodic.ts`) scores each episode in SQL:

```
score = cosine_similarity * 0.5 + recency * 0.3 + importance * 0.2 + type_bonus
recency = 1 / (1 + age_in_days)
```

The type bonus is 0.15 for `semantic` episodes and 0.10 for `episodic` episodes. New episodes are `working`, so they get no bonus. Embeddings come from `text-embedding-3-small` (1536 dimensions). If there is no API key or the embedding call fails, the search uses recency and importance only.

## Tools

| Tool | File | What it does |
|---|---|---|
| `log_workout` | `skills/fitness/src/tools/log-workout.ts` | Saves a workout. |
| `get_progress` | `skills/fitness/src/tools/get-progress.ts` | Returns recent workouts and totals. |
| `get_plan` | `skills/fitness/src/tools/get-plan.ts` | Returns the training plan for today, this week, or the goals. |
| `save_training_plan` | `skills/fitness/src/tools/save-training-plan.ts` | Saves a training plan. |
| `delete_training_plan` | `skills/fitness/src/tools/delete-training-plan.ts` | Deletes a training plan. |
| `update_profile` | `skills/shared/update-profile.ts` | Saves a durable fact about the user. |
| `remove_profile` | `skills/shared/remove-profile.ts` | Removes a profile fact. |
| `update_ui` | `services/agent-runtime/src/tools/ui-tools.ts` | Sends a UI change to the web client. |

## Repository layout

```text
apps/web/                React + Vite web client (chat workspace and memory page)
services/gateway/        Hono API server, routes, single-user auth middleware
services/agent-runtime/  Agent loop, OpenAI provider, tool registry, executor, validator
services/memory-service/ Profile, episodic, conversation, and structured-data stores
packages/db/             Postgres client, raw SQL migrations, seed script
packages/shared/         Shared types and utilities
skills/fitness/          The fitness skill: manifest, prompt, five tools
skills/shared/           update_profile and remove_profile
tests/                   Unit tests and a mock LLM provider
```

`WALKTHROUGH.md` and `daemon.txt` are historical design notes. They describe the first, wider design, not this code.

## How to run it

You need Bun, Node.js (the web script uses `npx vite`), and Docker.

```bash
bun install
cp .env.example .env      # then set OPENAI_API_KEY
docker compose up -d      # Postgres 16 with pgvector on localhost:5432
bun run db:migrate        # create the tables
bun run db:seed           # add the owner user, profile facts, and sample workouts
bun run dev               # API on http://localhost:3000
bun run dev:web           # web client on http://127.0.0.1:4173
```

`bun run dev:all` starts Docker, the API, and the web client together.

The Vite dev server sends `/v1` and `/health` requests to the API on port 3000.

### Environment variables

| Name | Default | Used by |
|---|---|---|
| `OPENAI_API_KEY` | none | Model calls (required) and embeddings (optional, see above) |
| `DATABASE_URL` | `postgres://daemon:daemon@localhost:5432/daemon` | `packages/db` |
| `PORT` | `3000` | API server |
| `FRONTEND_PORT` | `4173` | Vite dev server and the API CORS origin |
| `FRONTEND_HOST` | `127.0.0.1` | Vite dev server |
| `FRONTEND_ORIGIN` | `http://localhost:<FRONTEND_PORT>` | API CORS origin |

The Vite server uses `strictPort`. If port 4173 is in use, it stops with an error. Set `FRONTEND_PORT` and `FRONTEND_ORIGIN` to a free port.

### Checks

```bash
bun test tests/                                # unit tests
bun services/agent-runtime/src/tools/validate.ts   # validator self-check
bunx tsc --noEmit                              # type check, backend
cd apps/web && npx tsc --noEmit                # type check, web client
```

## Limits

- **One user, no login.** The auth middleware sets a fixed owner id on each request (`services/gateway/src/middleware/auth.ts`).
- **No evaluation set.** No test measures the quality of the model replies or of the tool choices.
- **No test of the agent loop.** The tests cover the mock provider, the tool registry, and the tool executor. They do not run `AgentRuntime`.
- **Compaction is not connected.** `MemoryCompactionService` (`services/memory-service/src/compaction.ts`) has no caller.
- **No vector index.** The `episodes` table has B-tree indexes only. Each search scores all episodes of the user.
- **No cancellation.** When the browser tab closes, the model call and the tool loop continue to the end.
- **Fixed model.** The model name `gpt-4.1-mini` is in the code (`services/agent-runtime/src/llm/provider.ts`). No setting changes it.
- **`riskLevel` has no effect.** Each tool declares a `riskLevel`, but no code reads it.
