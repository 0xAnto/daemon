# Daemon

Single-user fitness coach: chat agent, tools, memory, and a cited knowledge base on Postgres + pgvector.
Bun, Hono, React. All model calls go to OpenRouter through `packages/shared/src/utils/openrouter.ts`, not an SDK. `docs/history/` describes an older design, not this code.

## Layout
```
apps/web/                    React + Vite client (port 4173)
services/gateway/            Hono API (port 3000); agent.ts registers the tools
services/agent-runtime/      agent loop, model client, approvals, run traces, citations
services/knowledge-service/  chunk, ingest, search, rerank, search_knowledge
services/memory-service/     profile, episodic, conversation memory
skills/fitness/ skills/shared/
packages/db/ packages/shared/
knowledge/docs/  evals/  tests/
```

## Commands
```bash
docker compose up -d
bun run db:migrate
bun run kb:ingest          # paid
bun run memory:embed       # paid; embeds memories without a current vector
bun run db:seed            # refuses existing data without --reset
bun run dev                # API
bun run dev:web
bun test tests/
bun run typecheck
bun run eval:retrieval     # paid; rewrites evals/results
```

## Conventions
- New tool: a `ToolDefinition` with `name`, `description`, `parameters` (JSON Schema), `skillId`, `execute(params, ctx)`. Add it to the skill manifest, or register it in `services/gateway/src/agent.ts`. `skillId` `_system` or `_shared` goes to every skill. A write returns `{ success, message }`.
- Approvals: `requiresApproval(params, ctx)` returns the card text, or null to run at once. The text must change when the effect of the call changes: approve compares it again. Return null for invalid input.
- Citations: the model writes `[[chunk-id]]`. The runtime keeps only ids that `search_knowledge` returned in that turn.
- `search_knowledge`: the mode is `DEFAULT_MODE` in `services/knowledge-service/src/tool.ts`. Change it only with evaluation data. A tool must finish in 10 s.
- Schema: all in `packages/db/src/migrate.ts`. Each statement must be safe to run again.
- A row that belongs to a chat: insert it in `withSession` (`packages/db`), so that a deleted chat stays empty.
- A plan session has the id `week-index`, from its position in the stored `sessions` array. Do not reorder or remove stored sessions; a move changes only `day`, and a skipped session becomes type `rest`. Write new session values with `applyChanges` (`domain/plan-change.ts`), on a row from `lockActivePlan`.
- Import: GPS positions stay in `skills/fitness/src/import/`. Do not store, return, or log them.
- Tests: `TEST_DATABASE_URL` (default `.../daemon_test`); the name must contain "test". Create it with `docker compose exec postgres createdb -U daemon daemon_test`. Use `testDb()` and `createTestUser()` from `tests/fixtures/db.ts`. No paid calls.

## Gotchas
- Do not replace the `fetch` client with the official SDK: it removes unknown fields from reasoning items, which must go back unchanged.
- Embeddings: `qwen/qwen3-embedding-8b`, 1536 dimensions. A query has an instruction prefix. After a model change, run `kb:ingest` and `memory:embed`, and check `MIN_SIMILARITY`.
- `sessionId` must be a UUID.
- Owner id `00000000-0000-0000-0000-000000000001` is in `middleware/auth.ts` and `packages/db/src/seed.ts`.
- Model requests must keep `data_collection: deny` (the prompts have health data).
- A missing embedding is NULL, never a zero vector: its cosine is NaN, which Postgres sorts first in DESC order.
- Old workout rows can have `exercises: string[]`. Readers must accept them.
- The Vite proxy reads `API_PORT`, not `PORT`.
