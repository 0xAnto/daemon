# <img src="apps/web/public/favicon.svg" width="32" height="32" alt=""> Daemon

Daemon is a single-user fitness coach: a chat agent with tools, long-term memory, and a cited knowledge base.
It logs workouts, keeps a training plan, and asks for approval before it replaces or deletes a plan.
TypeScript, Bun, Hono, Postgres with pgvector, React. All model calls go to OpenRouter through a small `fetch` client ([`openrouter.ts`](packages/shared/src/utils/openrouter.ts)). The official SDK removes unknown fields from reasoning items, so they could not go back unchanged.

![Demo: a dragged session shows the warnings and the best day, the coach moves a session on the board, and a new plan waits for approval](docs/images/demo.gif)

The model waits in this recording are sped up.

| Today with the coach | Plan |
|---|---|
| ![Today page: the session for today, the coach notes, the week board, and a cited reply after the coach moved a session](docs/images/today.png) | ![Plan page: distance for each week, the week board, and a coach note that suggests a move](docs/images/plan.png) |

| Approval of a new plan | Run trace |
|---|---|
| ![Approval card: the current and the new plan side by side, the weekly distance, and the first week](docs/images/approval.png) | ![Run page: the model calls and the tools of one reply, with the time of each step](docs/images/run.png) |

## One chat turn

```mermaid
flowchart TD
  C[Web client] -->|POST /v1/chat| G[Gateway]
  G --> X[Context: profile facts, memories, history, plan, workouts]
  X --> M[Model]
  M -->|tool calls| T[Tools: search_knowledge, log_workout, get_plan, ...]
  T -->|results| M
  T -->|replace or delete a plan| A[Approval card: the user decides]
  M -->|final text| R[Check citations, store reply]
  R --> V[Run trace]
  G -.->|server-sent events: text, tools, approval, done| C
```

## Retrieval

The knowledge base is 20 Markdown documents in [`knowledge/docs`](knowledge/README.md). Each has a named source.

1. **Chunks.** One chunk for each `##` section. A section over about 400 tokens splits between paragraphs ([`chunk.ts`](services/knowledge-service/src/chunk.ts)).
2. **Ingest.** `kb:ingest` embeds only new and changed chunks, with `qwen/qwen3-embedding-8b` at 1536 dimensions ([`ingest.ts`](services/knowledge-service/src/ingest.ts)).
3. **Vector search.** Exact cosine distance in pgvector. The query has a task instruction before it; a document does not. There is no vector index.
4. **Keyword search.** Postgres full-text search: a chunk matches one or more query words, and `ts_rank_cd` ranks it. Title and section have more weight. This rank is not BM25.
5. **Hybrid.** Reciprocal Rank Fusion (k = 60) merges the top 20 of each list ([`fuse.ts`](services/knowledge-service/src/fuse.ts)).
6. **Reranker.** In the `+rerank` modes, the chat model orders 20 candidates, without reasoning. On an error or after 5 s, the input order stays ([`rerank.ts`](services/knowledge-service/src/rerank.ts)).
7. **Citations.** The model writes `[[chunk-id]]`. The runtime removes each id that this turn did not retrieve ([`citations.ts`](services/agent-runtime/src/citations.ts)). This check does not prove that the chunk supports the sentence.

The `search_knowledge` tool uses `vector` mode. If the query embedding fails, the search falls back to keyword candidates and reports `degraded`.

## Evaluation

[`evals/retrieval.ts`](evals/retrieval.ts) compares five modes: vector, keyword, hybrid, vector+rerank, hybrid+rerank.

- 60 questions, 20 of each type: paraphrase, keyword, scenario. Each lists its relevant chunk ids.
- Metrics: recall@5, hit@1, MRR@10, nDCG@5, and latency.
- A paired bootstrap over the questions gives a 95% interval for each difference from vector search.

| Mode | recall@5 (higher is better) | MRR@10 (higher is better) | p50 latency, ms (lower is better) |
|---|---|---|---|
| vector | 0.962 | 0.975 | 555 |
| keyword | 0.628 | 0.532 | 2 |
| hybrid | 0.771 | 0.830 | 548 |
| vector+rerank | 0.994 | 1.000 | 1587 |
| hybrid+rerank | 0.990 | 1.000 | 1832 |

`vector` is the default. Hybrid with equal-weight RRF was worse than vector search (recall@5 -0.192, 95% interval -0.278 to -0.111; MRR@10 -0.145, -0.227 to -0.070): on this small, clean corpus, common words give weak keyword candidates, and BM25 weights did not close the gap. The reranker adds a little recall (+0.032, 0.008 to 0.063; MRR@10 +0.025, 0.000 to 0.058) for about 1 s more, and after it the keyword candidates added nothing (recall@5 -0.004, -0.013 to 0.000).

Full report: [`evals/results/retrieval.md`](evals/results/retrieval.md).

Limits of these numbers:

- There are only 60 questions, and the corpus is small.
- An LLM wrote the questions and the labels from the same documents. Real user questions can be harder.
- The scores are near the maximum, so the set cannot show small differences between the good modes.
- The query instruction was chosen on these same questions, so the vector scores can be optimistic.
- It measures retrieval only, not the quality of the answers.

## Design

**Agent loop.** [`runtime.ts`](services/agent-runtime/src/runtime.ts) streams the model reply and runs the tool calls, for a maximum of 5 tool rounds. After the last round, the model must answer in text. Arguments are checked against the JSON Schema of the tool, and each tool has a 10 s limit. A tool error goes back to the model as a result. If the client disconnects, the turn stops. If a turn stops after an action, the runtime stores what was done. The next turn of the same chat waits for that, so that the model knows what is done. `log_workout` also refuses a workout that is already in the log of that day, unless the user says that they did it two times.

**Approvals.** A tool can ask for approval. Today, `save_training_plan` (when a plan is active), `adjust_week`, and `delete_training_plan` do. The call is stored and does not run ([`approvals.ts`](services/agent-runtime/src/approvals.ts)). On approve, the server makes the summary again. If it does not match the card, nothing runs. Approvals run one after the other.

**Schedule.** The plan page and the coach use the same rules ([`plan-view.ts`](skills/fitness/src/domain/plan-view.ts), [`insights.ts`](skills/fitness/src/domain/insights.ts)). They find the days that a session can move to, the best day, and problems such as a missed session or two hard days in a row. No model call is necessary. The user can drag a session, or ask the coach, which calls `move_session`. A new plan shows a preview against the current plan before the user approves it.

**Import.** The user can add FIT, GPX, and TCX files from a watch or an app, also with gzip or in a ZIP file such as the Garmin Connect export ([`import/`](skills/fitness/src/import)). The server reads the files and shows a preview. It finds activities that are already in the log, and saves only what the user confirms. An update of a logged workout fills only the empty fields. The totals of the file come first; the points give the splits, and a total that the file does not have. GPS positions are used only for this calculation: they are not stored, not returned, and not sent to the model. FIT files need Garmin's [`@garmin/fitsdk`](https://www.npmjs.com/package/@garmin/fitsdk), which has its own license.

**Weekly review.** At the end of a plan week, fixed rules compare the planned with the real training and suggest changes for the next week ([`review.ts`](skills/fitness/src/domain/review.ts)). No model call is necessary. The rules never add distance or intensity, and "keep the plan" is a usual result. The user says how the week felt, applies all or some changes, and can undo them. The coach explains the review with `get_week_review`. It can propose other changes with `adjust_week`, which waits for approval and shows a preview.

**Run traces.** Each turn makes one `agent_runs` row with its context, model calls, tool calls, tokens, cost, and latency ([`runs.ts`](services/agent-runtime/src/runs.ts)). The Runs page shows them. The totals do not include embedding and reranker calls.

**Memory.** The prompt gets profile facts, the recent messages of the session, and up to 5 memories. A memory comes from another session, or from a part of this session that is older than these messages. A memory needs a cosine similarity of 0.45 or more. The score is `0.5 similarity + 0.3 recency + 0.2 importance`, plus a type bonus ([`episodic.ts`](services/memory-service/src/episodic.ts)). Each group has a token budget. The user can edit and delete facts on the Memory page.

## Setup

You need Bun, Node.js (the web script uses `npx vite`), Docker, and an [OpenRouter](https://openrouter.ai) API key.

```bash
docker compose up -d      # Postgres 16 with pgvector on port 5432
bun install
cp .env.example .env      # set OPENROUTER_API_KEY
bun run db:migrate
bun run kb:ingest         # paid embedding calls
bun run db:seed           # demo data
bun run dev               # API on http://localhost:3000
bun run dev:web           # second terminal: http://127.0.0.1:4173
```

To upgrade an older database, run these commands after `git pull`. The search finds only memories that have a vector of the current model, and `memory:embed` makes the vectors that are not there. It is safe to run again, for example after an embedding call failed.

```bash
bun install
bun run db:migrate
bun run kb:ingest         # paid embedding calls
bun run memory:embed      # paid embedding calls
```

`db:seed` refuses to run if the owner has data. `bun run db:seed --reset` deletes that data and loads the demo data.

Tests use a separate database with "test" in its name, and no API key. Create it one time:

```bash
docker compose exec postgres createdb -U daemon daemon_test
bun test tests/
bun run typecheck
bun run eval:retrieval    # paid; needs the ingested knowledge base; rewrites evals/results
```

Set `TEST_DATABASE_URL` to use a different test database.

### Environment variables

| Name | Default | Use |
|---|---|---|
| `OPENROUTER_API_KEY` | none (required) | Chat, reranker, embeddings |
| `OPENROUTER_MODEL` | `deepseek/deepseek-v4.1-flash-1214` | Chat and reranker model |
| `OPENROUTER_REASONING_EFFORT` | `low` | Reasoning effort of the chat model |
| `OPENROUTER_BASE_URL` | `https://openrouter.ai/api/v1` | API address |
| `DATABASE_URL` | `postgres://daemon:daemon@localhost:5432/daemon` | Database |
| `PORT` | `3000` | API port |
| `API_PORT` | `3000` | API port that the Vite proxy calls. Set it if you change `PORT`. |
| `FRONTEND_PORT` | `4173` | Web port. It must be free. |
| `FRONTEND_HOST` | `127.0.0.1` | Web host |
| `FRONTEND_ORIGIN` | `http://localhost:<FRONTEND_PORT>` | CORS origin of the API |

## Repository layout

```text
apps/web/                   React client: today, plan, progress, memory, runs, and the coach panel
services/gateway/           Hono API and routes
services/agent-runtime/     Agent loop, model client, tools, approvals, traces, citations
services/knowledge-service/ Chunking, ingest, search, reranker, search_knowledge
services/memory-service/    Profile, episodic, and conversation memory
skills/fitness/             Fitness tools, prompt, plan and strength logic, file import
skills/shared/              update_profile, remove_profile
packages/db/                Database client, migration, seed
packages/shared/            Shared types and utilities
knowledge/docs/             Knowledge base
evals/                      Retrieval evaluation
tests/                      Bun tests
docs/history/               Notes on an older, wider design
```

## Known limits

- **One user, no login.** The server sets a fixed owner id. Do not expose it to a network.
- **One server process.** The turn order of a chat and the approval order are in memory.
- **Model hosts.** Requests go only to OpenRouter hosts with `data_collection: deny`. Health data still leaves your machine. This rule can reduce the number of hosts.
- **No automatic evaluation of answers** or of tool choice. The tests use a fake model.
- **Some writes need no approval.** Workout logs and profile changes run at once.
- **Compaction has no caller** (`services/memory-service/src/compaction.ts`).
- **No vector index.** Each search reads all rows.
- **The knowledge base is small and is not medical advice.**
