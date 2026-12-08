/**
 * YACHT_TERN_DRAFT (L66, 2026-12-07): the owner's current hero draft (`docs/forge-drafts/yacht-draft-rev<N>.json`,
 * sculpted live, never saved to src) as a def file the game can import. The draft holds LOD0 only (its parts, doors,
 * cues, poses, seat); the def head (id, collider, instancing) is the saved Tern's LOD0. No LODs and no lines: the
 * draft has none of its own, and the saved Tern's LOD1/LOD2 and stays are the rev-3 hull, not this one.
 * The game reads the `.ts`; the JSON stays history (plan `world-hub-experiences.md` §addon).
 */
import type { EntityDef } from '@/entities/types'
import type { ForgeAsset } from '../source'

export interface TernDraft {
  parts: EntityDef['parts']
  doors?: ForgeAsset['doors']
  cues?: ForgeAsset['cues']
  poses?: ForgeAsset['poses']
  seats?: ForgeAsset['seats']
}

/** The current hero draft's revision (STATE.md Forge line, 2026-12-07). */
export const TERN_DRAFT_REV = 47

export function buildTernDraft(draft: TernDraft, saved: ForgeAsset, rev = TERN_DRAFT_REV): ForgeAsset {
  const head = saved.lods[0]!
  return {
    name: 'YACHT_TERN_DRAFT',
    lods: [{ def: head.def, collider: head.collider, instancing: head.instancing, note: `[proposal] owner live draft rev ${rev} (docs/forge-drafts), LOD0 only; mounted by the game through mountAsset (L66)`, parts: structuredClone(draft.parts) }],
    lodDistances: [],
    ...(draft.doors ? { doors: structuredClone(draft.doors) } : {}),
    ...(draft.cues ? { cues: structuredClone(draft.cues) } : {}),
    ...(draft.poses ? { poses: structuredClone(draft.poses) } : {}),
    ...(draft.seats ? { seats: structuredClone(draft.seats) } : {}),
  }
}
