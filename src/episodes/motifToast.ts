/**
 * N1.5 (docs/specs/narrative-release.md): a motif gained shows on the bark toast, so the player sees what the tape
 * will hold. Two sources feed it: the engine's `MOTIF_GRANTED` and `PhaseTalk`'s direct grants (`onMotif`).
 * Placeholder motifs (`ph.`, the sample pack) are never shown. Headless: the scene supplies `show`.
 */
import type { MotifDef, MotifRegistry } from '@/narrative/motifs'

/** The toast's speaker label. */
export const MOTIF_SPEAKER = 'Motif'

/** “The window helps” — lived, outside */
export function formatMotifGrant(def: Pick<MotifDef, 'title' | 'source' | 'tags'>): string {
  return `“${def.title}” — ${[def.source, ...def.tags].join(', ')}`
}

export const isPlaceholderMotif = (id: string): boolean => id.startsWith('ph.')

/**
 * @returns a handler for a granted motif id: shows it once (a second grant of the same id, from either source, is
 * silent); unknown and placeholder ids are skipped. True when it showed something.
 */
export function motifToaster(motifs: Pick<MotifRegistry, 'get'>, show: (speaker: string, text: string) => void): (id: string) => boolean {
  const seen = new Set<string>()
  return (id) => {
    if (isPlaceholderMotif(id) || seen.has(id)) return false
    const def = motifs.get(id)
    if (!def) return false
    seen.add(id)
    show(MOTIF_SPEAKER, formatMotifGrant(def))
    return true
  }
}
