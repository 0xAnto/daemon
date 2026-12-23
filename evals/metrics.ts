/** Metrics for one question. `ranked` has the result ids, best first. `relevant` has the correct ids, best first. */

export function recallAt(k: number, ranked: string[], relevant: string[]): number {
  const top = ranked.slice(0, k)
  return relevant.filter((id) => top.includes(id)).length / relevant.length
}

/** 1 if the first k results have a relevant id, else 0. */
export function hitAt(k: number, ranked: string[], relevant: string[]): number {
  return ranked.slice(0, k).some((id) => relevant.includes(id)) ? 1 : 0
}

/** 1 / rank of the first relevant result in the top k, or 0. The mean over all questions is MRR@k. */
export function reciprocalRankAt(k: number, ranked: string[], relevant: string[]): number {
  const index = ranked.slice(0, k).findIndex((id) => relevant.includes(id))
  return index === -1 ? 0 : 1 / (index + 1)
}

/** Normalized discounted cumulative gain. The best relevant id has gain 2, each other relevant id has gain 1. */
export function ndcgAt(k: number, ranked: string[], relevant: string[]): number {
  const gain = (id: string) => (id === relevant[0] ? 2 : relevant.includes(id) ? 1 : 0)
  const dcg = (ids: string[]) => ids.slice(0, k).reduce((sum, id, i) => sum + gain(id) / Math.log2(i + 2), 0)
  return dcg(ranked) / dcg(relevant)
}

export function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

/** Nearest-rank percentile, p from 0 to 100. */
export function percentile(p: number, values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)]
}

/**
 * Mean of `values - baseline` with a 95% percentile bootstrap interval.
 * It resamples questions, so each pair of scores stays together. The seed makes the result repeatable.
 */
export function pairedBootstrap(values: number[], baseline: number[], seed = 42, samples = 10_000) {
  const diffs = values.map((value, i) => value - baseline[i])
  const random = mulberry32(seed)
  const means = Array.from({ length: samples }, () =>
    mean(diffs.map(() => diffs[Math.floor(random() * diffs.length)])),
  )
  return { diff: mean(diffs), low: percentile(2.5, means), high: percentile(97.5, means) }
}

/** Small seeded random number generator, 0 <= n < 1. */
function mulberry32(seed: number): () => number {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
