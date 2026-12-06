/**
 * Every speaker the narrative content names, checked against the cast contract (`castEntry` throws on strangers).
 * Content adds one rule of its own: it speaks through named people, never an anonymous crowd body (`visitor.N`).
 */
import { castEntry, type CastEntry, type CastId } from '@/characters/cast'
import { ARCHIVE_MOTIFS, LAB_CHEER, MAKERS_BOW } from './playbackContent'
import { STAFF_LINES } from './staffLines'
import { CONCERT_CHOICE, CONCERT_REACTIONS, RECEPTION_CHOICES, VISIT_MOTIFS } from './visitContent'

/** The cast entry for a speaker `id` the content names, or an error naming the id. */
export function resolveCastRef(id: string): CastEntry {
  if (id.startsWith('visitor.')) throw new Error(`content names "${id}": recurring visitors have their own CastIds`)
  return castEntry(id as CastId)
}

/** Every CastId the content refers to, with where. */
export function contentCastRefs(): { id: string; where: string }[] {
  const out: { id: string; where: string }[] = []
  for (const [phase, byId] of Object.entries(STAFF_LINES)) for (const id of Object.keys(byId)) out.push({ id, where: `STAFF_LINES.${phase}` })
  for (const c of [...RECEPTION_CHOICES, CONCERT_CHOICE]) out.push({ id: c.speaker, where: c.id })
  for (const [v, lines] of Object.entries(CONCERT_REACTIONS)) for (const l of lines) out.push({ id: l.speaker, where: `CONCERT_REACTIONS.${v}` })
  for (const l of [...MAKERS_BOW, LAB_CHEER]) out.push({ id: l.speaker, where: 'MAKERS_BOW' })
  for (const m of [...VISIT_MOTIFS, ...ARCHIVE_MOTIFS]) if (m.from) out.push({ id: m.from, where: `motif ${m.id}` })
  return out
}
