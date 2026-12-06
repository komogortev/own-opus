/**
 * His bed and the cassette table as drawn boxes: drawn at the prototype grade only; at the base grade the room dresser
 * draws its skins over them (scene detail grade slice 2). The boxes are the station's (`station/quarters.ts`) and the
 * bed's prompt keeps its reach.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { QUARTERS_BED as STATION_BED, QUARTERS_BED_REACH, QUARTERS_TABLE as STATION_TABLE } from '@/station/quarters'
import { PROMPT_POINTS, QUARTERS_BED } from './dayCycle'
import { QUARTERS_TABLE, buildQuartersTable } from './cassetteDevice'
import { buildQuartersBed } from './quartersBed'

const setSearch = (q: string) => {
  ;(globalThis as { location?: unknown }).location = { href: 'http://localhost/game' + q } as never
}

describe('his quarters\' boxes by grade', () => {
  afterEach(() => {
    delete (globalThis as { location?: unknown }).location
  })
  it('the episodes re-export the station\'s boxes; the bed prompt sits on the bed with its reach', () => {
    expect(QUARTERS_BED).toBe(STATION_BED)
    expect(QUARTERS_TABLE).toBe(STATION_TABLE)
    expect([PROMPT_POINTS.bed.x, PROMPT_POINTS.bed.z, PROMPT_POINTS.bed.r]).toEqual([QUARTERS_BED.center[0], QUARTERS_BED.center[2], QUARTERS_BED_REACH])
  })
  it('base grade (no flag): the boxes are not drawn', () => {
    const g = null as never
    expect(buildQuartersBed(g).visible).toBe(false)
    expect(buildQuartersTable(g).visible).toBe(false)
  })
  it('KNOWN POSITIVE: ?detail=prototype draws them', () => {
    setSearch('?detail=prototype')
    const g = null as never
    expect(buildQuartersBed(g).visible).toBe(true)
    expect(buildQuartersTable(g).visible).toBe(true)
  })
})
