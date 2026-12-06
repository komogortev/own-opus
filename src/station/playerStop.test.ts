/**
 * Owner 2026-12-05: "Character should not abide by the movement patterns of NPC and only read the user input." His
 * body and the NPCs' are the same walker (`StationWalker`); the NPCs glide to a stop on `decel`, his body stops when the
 * keys are released. Known positive first: an NPC-style walker at a run still glides.
 */
import { describe, expect, it } from 'vitest'
import { StationPhysics } from './StationPhysics'
import { StationWalker } from './StationWalker'
import { SECTOR_BOXES, SECTOR_SPAWN } from './sectorLayout'
import { CharacterPawn } from '@/player/CharacterPawn'

const DT = 1 / 60

/** Runs `walker` forward at a run for 1 s, releases, and returns the plan distance it moved in the next 0.5 s. */
function glide(walker: StationWalker, step: (forward: number) => void): number {
  const [x, y, z] = SECTOR_SPAWN.feet
  const [hx, hy, hz] = SECTOR_SPAWN.heading
  walker.placeAt({ x, y, z }, { x: hx, y: hy, z: hz })
  for (let t = 0; t < 1; t += DT) step(1)
  const a = { x: walker.position.x, z: walker.position.z }
  for (let t = 0; t < 0.5; t += DT) step(0)
  return Math.hypot(walker.position.x - a.x, walker.position.z - a.z)
}

describe('his body reads only his input (no NPC glide)', () => {
  it('an NPC-style walker glides on after release (known positive); his body stops at once', async () => {
    const physics = await StationPhysics.create(SECTOR_BOXES)
    const npc = new StationWalker(physics, SECTOR_BOXES)
    const npcGlide = glide(npc, (f) => npc.step(DT, { forward: f, right: 0, jump: false, boost: 2.5 }))
    expect(npcGlide).toBeGreaterThan(1) // ~2.2 m at 12.5 m/s on decel 35

    const him = new StationWalker(physics, SECTOR_BOXES)
    const pawn = new CharacterPawn(him)
    expect(npc.stopOnRelease).toBe(false)
    expect(him.stopOnRelease).toBe(true)
    const hisGlide = glide(him, (f) => pawn.applyInput({ forward: f, right: 0, jump: false, run: true }, DT))
    expect(hisGlide).toBeLessThan(1e-3)
    expect(him.velocity.length()).toBe(0)
    npc.dispose()
    him.dispose()
    physics.dispose()
  }, 30_000)
})
