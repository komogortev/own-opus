/** What the status reads from the episode director (`src/station/venueDirector.ts`). */
export interface DirectorView {
  current?: { episode?: string } | null
  between?: unknown
  done?: boolean
}

/**
 * The short label shown beside the game menu (INBOX c7e2a913): the current episode, "Roam" in a break, "The end" once
 * the sequence is over, else `fallback` (the scene's title, before the director starts).
 */
export function episodeStatus(d: DirectorView, fallback: string): string {
  if (d.done) return 'The end'
  if (d.between) return 'Roam'
  return d.current?.episode ?? fallback
}
