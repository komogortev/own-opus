/**
 * The deck 2 rooms keep the staff's office spots clear (`station/rooms/deck2.ts` `DECK2_SPOTS`, scene detail grade
 * slice 4). Station sits below episodes (import direction M0), so the spots are copied there as numbers; this test,
 * from the episodes side, keeps the copy in step with where the staff stand in the Roam.
 */
import { describe, expect, it } from 'vitest'
import { placements } from './personnel'
import { DECK2_SPOTS } from '@/station/rooms/deck2'

const roamXZ = () => {
  const roam = placements('Roam')
  return Object.fromEntries((['director', 'pr', 'historian'] as const).map((id) => [id, [roam[id].at[0], roam[id].at[2]]]))
}

describe('deck 2 office spots match the personnel placements', () => {
  it('the Doctor, the PR and the historian stand where the rooms keep clear (Roam)', () => {
    const at = roamXZ()
    for (const id of ['director', 'pr', 'historian'] as const) expect(at[id], id).toEqual([DECK2_SPOTS[id].x, DECK2_SPOTS[id].z])
  })
  it('KNOWN POSITIVE: a spot 1 m off is caught', () => {
    const at = roamXZ()
    expect([at.pr[0] + 1, at.pr[1]]).not.toEqual([DECK2_SPOTS.pr.x, DECK2_SPOTS.pr.z])
  })
})
