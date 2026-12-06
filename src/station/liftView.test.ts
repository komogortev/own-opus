/** F11 (playtest C7): boarding the lift looked through a red slab left over from before the lift had doors of its own. */
import { describe, expect, it } from 'vitest'
import { LIFT_DOOR_Z } from './Lift'
import { SECTOR_BOXES } from './sectorLayout'

describe('the lift boarding view', () => {
  it('nothing drawn as a gate hangs in front of the lift door: its own doors are the lift’s', () => {
    const inFront = SECTOR_BOXES.filter((b) => b.kind === 'gate' && Math.abs(b.center[0]) < 2 && Math.abs(b.center[2] - LIFT_DOOR_Z) < 1)
    expect(inFront).toEqual([])
  })
})
