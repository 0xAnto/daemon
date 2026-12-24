# Retrieval evaluation

2026-12-23. 60 questions, 116 chunks. Embeddings: `qwen/qwen3-embedding-8b`. Reranker: `deepseek/deepseek-v4.1-flash-1214`, without reasoning.

Calls that used a fallback: 1 of 300 in ranking, 0 of 60 in the latency test. A reranker fallback keeps the order of its candidates.

## Overall

| Mode | recall@5 (higher is better) | hit@1 (higher is better) | MRR@10 (higher is better) | nDCG@5 (higher is better) |
| --- | --- | --- | --- | --- |
| vector | 0.962 | 0.950 | 0.975 | 0.951 |
| keyword | 0.628 | 0.367 | 0.532 | 0.518 |
| hybrid | 0.771 | 0.767 | 0.830 | 0.758 |
| vector+rerank | 0.994 | 1.000 | 1.000 | 0.991 |
| hybrid+rerank | 0.990 | 1.000 | 1.000 | 0.990 |

nDCG@5 uses gain 2 for the best chunk of a question and gain 1 for each other relevant chunk.

## Differences between modes

Mean difference for each question, with a 95% paired bootstrap interval (10,000 samples, fixed seed). If the interval contains 0, the data does not show a difference. The last two rows show if keyword candidates help the reranker.

| Mode | Baseline | Metric | Difference (higher is better) | 95% interval |
| --- | --- | --- | --- | --- |
| keyword | vector | MRR@10 | -0.443 | -0.535 to -0.350 |
| keyword | vector | recall@5 | -0.335 | -0.447 to -0.228 |
| hybrid | vector | MRR@10 | -0.145 | -0.227 to -0.070 |
| hybrid | vector | recall@5 | -0.192 | -0.278 to -0.111 |
| vector+rerank | vector | MRR@10 | +0.025 | +0.000 to +0.058 |
| vector+rerank | vector | recall@5 | +0.032 | +0.008 to +0.063 |
| hybrid+rerank | vector | MRR@10 | +0.025 | +0.000 to +0.058 |
| hybrid+rerank | vector | recall@5 | +0.028 | +0.006 to +0.058 |
| hybrid+rerank | vector+rerank | MRR@10 | +0.000 | +0.000 to +0.000 |
| hybrid+rerank | vector+rerank | recall@5 | -0.004 | -0.013 to +0.000 |

## By question type

### paraphrase (20 questions)

| Mode | recall@5 (higher is better) | hit@1 (higher is better) | MRR@10 (higher is better) | nDCG@5 (higher is better) |
| --- | --- | --- | --- | --- |
| vector | 0.988 | 0.850 | 0.925 | 0.924 |
| keyword | 0.342 | 0.150 | 0.291 | 0.239 |
| hybrid | 0.646 | 0.550 | 0.681 | 0.583 |
| vector+rerank | 1.000 | 1.000 | 1.000 | 0.994 |
| hybrid+rerank | 0.988 | 1.000 | 1.000 | 0.986 |

### keyword (20 questions)

| Mode | recall@5 (higher is better) | hit@1 (higher is better) | MRR@10 (higher is better) | nDCG@5 (higher is better) |
| --- | --- | --- | --- | --- |
| vector | 0.975 | 1.000 | 1.000 | 0.988 |
| keyword | 0.825 | 0.600 | 0.715 | 0.721 |
| hybrid | 0.925 | 0.850 | 0.883 | 0.888 |
| vector+rerank | 1.000 | 1.000 | 1.000 | 1.000 |
| hybrid+rerank | 1.000 | 1.000 | 1.000 | 1.000 |

### scenario (20 questions)

| Mode | recall@5 (higher is better) | hit@1 (higher is better) | MRR@10 (higher is better) | nDCG@5 (higher is better) |
| --- | --- | --- | --- | --- |
| vector | 0.925 | 1.000 | 1.000 | 0.941 |
| keyword | 0.717 | 0.350 | 0.591 | 0.594 |
| hybrid | 0.742 | 0.900 | 0.925 | 0.802 |
| vector+rerank | 0.983 | 1.000 | 1.000 | 0.981 |
| hybrid+rerank | 0.983 | 1.000 | 1.000 | 0.983 |

## Latency

Time of one full `search` call: query embedding API call (not for keyword), database queries, and reranker API call (only for the rerank modes). 12 questions for each mode, after one warm-up call. The 5 modes run at the same time, each with one call at a time. With a sample this small, p95 is almost the maximum.

| Mode | p50 ms (lower is better) | p95 ms (lower is better) |
| --- | --- | --- |
| vector | 555 | 1814 |
| keyword | 2 | 5 |
| hybrid | 548 | 1345 |
| vector+rerank | 1587 | 2402 |
| hybrid+rerank | 1832 | 2476 |
