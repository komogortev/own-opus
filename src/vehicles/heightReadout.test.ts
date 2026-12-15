/**
 * PLAN S4 H4.4 height cues 1 and 3: the figure as the helm and the orbit view's tag show it.
 * Gates: metres below 1 km, tenths of a km to 100 km, whole km above; "Landed" when landed.
 */
import { describe, expect, it } from 'vitest'
import { formatHeight, heightLine } from './heightReadout'

describe('H4.4 height readout', () => {
  it('reads metres, then tenths of a km, then km', () => {
    expect(formatHeight(-3)).toBe('0 m')
    expect(formatHeight(12.4)).toBe('12 m')
    expect(formatHeight(999.4)).toBe('999 m')
    expect(formatHeight(1_234)).toBe('1.2 km')
    expect(formatHeight(99_940)).toBe('99.9 km')
    expect(formatHeight(408_000)).toBe('408 km')
    expect(heightLine(250, false)).toBe('Height 250 m over the ground')
    expect(heightLine(0, true)).toBe('Landed')
  })
})
