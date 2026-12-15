/**
 * The Tern's landing boards (owner 2026-12-08: "its landing board is only down when yacht state is grounded, aka on
 * surface of sorts by bottom"). Rev 47 carries `rampL` / `rampR` down in its def pose (the Forge yard's floor); any
 * other state stows them. Stowed = left out of the mount until the draft gains a ramp pose set (a Forge sculpt step).
 */
import type { Part } from '@/entities/types'

/** The landing boards' part names in rev 47. */
export const TERN_RAMPS: readonly string[] = ['rampL', 'rampR']

/** Down only when grounded (sitting on a surface by its bottom). */
export const rampsDown = (grounded: boolean): boolean => grounded

/** For `mountAsset`'s `omit`: the ramps, while they are stowed. */
export const stowedRamps = (grounded: boolean) => (p: Pick<Part, 'name'>): boolean => !rampsDown(grounded) && TERN_RAMPS.includes(p.name)
