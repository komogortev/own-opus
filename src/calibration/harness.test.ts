import { describe, expect, it } from 'vitest'
import { judge } from './harness'
import { TARGETS, targetById } from './targets'

describe('calibration verdicts', () => {
  const row = targetById('char.run')
  it('in band passes, out of band fails (both edges inclusive)', () => {
    expect(judge(row, { id: row.id, value: row.target }).verdict).toBe('pass')
    expect(judge(row, { id: row.id, value: row.min }).verdict).toBe('pass')
    expect(judge(row, { id: row.id, value: row.max }).verdict).toBe('pass')
    expect(judge(row, { id: row.id, value: row.max + 1e-6 }).verdict).toBe('fail')
    expect(judge(row, { id: row.id, value: row.min - 1e-6 }).verdict).toBe('fail')
  })
  it('a missing or null measurement is unmeasured, never a pass', () => {
    expect(judge(row, undefined).verdict).toBe('unmeasured')
    expect(judge(row, { id: row.id, value: null }).verdict).toBe('unmeasured')
    expect(judge(row, { id: row.id, value: NaN }).verdict).toBe('unmeasured')
  })
  it('infinity is judged, not hidden', () => {
    expect(judge(row, { id: row.id, value: Infinity }).verdict).toBe('fail')
  })
  it('an out-of-band row that waits on the owner reads owner?, in band it still passes', () => {
    const q = targetById('char.jumpH')
    expect(q.ownerQuestion).toBeTruthy()
    expect(judge(q, { id: q.id, value: q.max + 1 }).verdict).toBe('owner?')
    expect(judge(q, { id: q.id, value: q.target }).verdict).toBe('pass')
  })
  it('S4 rows are n/a', () => {
    expect(judge(targetById('tr.land'), { id: 'tr.land', value: 0 }).verdict).toBe('n/a')
  })
  it('row ids are unique and every band contains its target', () => {
    expect(new Set(TARGETS.map((r) => r.id)).size).toBe(TARGETS.length)
    for (const r of TARGETS) expect(r.min <= r.target && r.target <= r.max, r.id).toBe(true)
  })
})
