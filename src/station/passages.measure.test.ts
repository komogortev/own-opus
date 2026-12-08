/**
 * Step 0 of station-passages (owner 2026-12-07: "The tunnels, passages through deck to a docking station and walking
 * around on the circle, technical circle for solar panels needs to be navigable"): the route measured from the built
 * shape before anything is proposed. Figures only; the walk tests hold the built passages to them.
 */
import { describe, expect, it } from 'vitest'
import { EXTERIOR, SEGMENT_LEN, SOLAR_MOUNT, solarSegments } from '@/entities/defs/stationExterior'
import { WALKER_PROFILE } from '@/player/KccWalker'
import { CLAD_T, DECK_DRUMS, HULL_T, RING } from '@/universe/stationShape'
import { abreastInTube, abreastInWidth } from '@/universe/stationFit'
import { DOCK_DOOR } from './stationProps'
import { SECTOR, deckFloorY } from './sectorLayout'


describe('passages: the route measured (step 0)', () => {
  it('prints the figures the proposal quotes', () => {
    const tubeR = RING.spokeTube / 2 - 0.3 // 0.3 m wall: 2.4 m clear (Q116)
    const hullIn = DECK_DRUMS[0].apothem
    const hullOut = hullIn + HULL_T + CLAD_T
    const ringIn = RING.r - RING.module[2] / 2
    const ringOut = RING.r + RING.module[2] / 2
    const [, hallH, hallD] = EXTERIOR.dock.hall
    const [armA, armB] = EXTERIOR.dock.armZ
    const collarFace = ringOut - armB + 2.6
    // a floor laid so the 2.0 m band (1.8 m walker + 0.2 headroom) is centred on the tube's axis (stationFit)
    const floorY = RING.y - 1.0
    const widthAtFloor = 2 * Math.sqrt(tubeR ** 2 - (floorY - RING.y) ** 2)
    const headroom = RING.y + tubeR - floorY
    const fig = {
      deck0Floor: deckFloorY(0),
      deck1SlabUnder: deckFloorY(1) - SECTOR.slab,
      spawnSouthWall: SECTOR.spawnRoom.z0,
      dockDoor: DOCK_DOOR,
      hullInner: hullIn,
      hullOuter: hullOut,
      tubeClearR: tubeR,
      tubeAxisY: RING.y,
      passageFloorY: floorY,
      riseFromDeck0: floorY - deckFloorY(0),
      widthAtFloor: +widthAtFloor.toFixed(2),
      headroomAtAxis: +headroom.toFixed(2),
      abreastTube: abreastInTube(tubeR),
      spokeRun: +(ringIn - hullIn).toFixed(1),
      moduleCrossing: RING.module[2],
      moduleY: [RING.y - RING.module[1] / 2, RING.y + RING.module[1] / 2],
      hallRun: hallD,
      hallClearAboveFloor: +(RING.y - RING.module[1] / 2 + hallH - floorY).toFixed(2),
      armRun: armA - armB,
      collarFace: +collarFace.toFixed(1),
      routeDoorToCollar: +(collarFace - Math.abs(SECTOR.spawnRoom.z0) + Math.abs(DOCK_DOOR.x)).toFixed(1),
      ringChord: +SEGMENT_LEN.toFixed(2),
      ringLoop: +(RING.segments * SEGMENT_LEN).toFixed(1),
      ringCorridor4Abreast: abreastInWidth(4.0),
      solarSegments: solarSegments(),
      solarMount: SOLAR_MOUNT,
      walkSpeed: 5,
      walker: WALKER_PROFILE,
    }
    const t = (m: number) => `${Math.round(m / 5)} s walking, ${Math.round(m / 12.5)} s sprinting`
    console.info('[passages]', JSON.stringify(fig), '| door→collar', t(fig.routeDoorToCollar), '| ring loop', t(fig.ringLoop))
    expect(fig.abreastTube).toBe(4)
  })
})
