/**
 * Merges ranked id lists. Each list adds 1 / (k + rank) to the score of an id, so ranks count and raw scores,
 * which are not comparable between vector and keyword search, do not.
 * On a tie, the id that comes first in the earlier list wins: Map keeps insertion order and the sort is stable.
 */
export function reciprocalRankFusion(lists: string[][], k = 60): { id: string; score: number }[] {
  const scores = new Map<string, number>()
  for (const list of lists) {
    list.forEach((id, i) => scores.set(id, (scores.get(id) ?? 0) + 1 / (k + i + 1)))
  }
  return [...scores].map(([id, score]) => ({ id, score })).sort((a, b) => b.score - a.score)
}
