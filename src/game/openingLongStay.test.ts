/**
 * The Opening on a long stay (INBOX a41c9e60 (c); research `docs/research/opening-long-stay-2026-12-04.md`).
 * Owner 2026-12-04: the staff keep their real shifts and he may stay in the Opening for days; the interview follows its
 * people to their new bodies (`LabInterview.rebind`).
 * With no skip at all, they also have to walk back in past the Opening's closed gates (`shiftGates.test.ts`).
 */
import { afterEach, describe, expect, it } from 'vitest'
import { labStay, type LabStay } from './openingLongStay.testkit'

let stay: LabStay | undefined
const start = async () => (stay = await labStay())
afterEach(() => {
  stay?.dispose()
  stay = undefined
})

const meditate = (t: LabStay, hours: number) => {
  for (let i = 0; i < hours; i++) t.meditate()
}
const completes = (t: LabStay) => {
  const r = t.sayYes()
  console.info('[long stay]', JSON.stringify({ ...r, ...t.snapshot() }))
  expect(r).toEqual({ done: true, yes: 1 }) // Q131: her greeting, answered OK
}

describe('Opening long stay: NEGATIVE CONTROLS (the interview completes)', () => {
  it('a short stay (2 station hours)', async () => {
    const t = await start()
    t.waitUntil(2)
    completes(t)
  }, 120_000)

  it('overnight once, no meditation (14 h: the historian has gone, the Doctor stays)', async () => {
    const t = await start()
    t.waitUntil(14)
    completes(t)
  }, 120_000)

  it('23 hours meditated (one short of the day 2 07:00 change)', async () => {
    const t = await start()
    meditate(t, 23)
    completes(t)
  }, 120_000)
})

describe('Opening long stay: time skipped across shift changes', () => {
  it('24 meditated hours (everyone respawned under new ids): the interview completes', async () => {
    const t = await start()
    const doctor = t.shifts.staff.get('director')!.id
    meditate(t, 24)
    expect(t.shifts.staff.get('director')!.id).not.toBe(doctor) // the respawn this is about did happen
    completes(t)
  }, 120_000)

  it('"Can I ask more?" on day 1, five days meditated: her detail still waits for him; its OK ends the Opening', async () => {
    const t = await start()
    const first = t.askable()[0]!
    expect(t.interview.approach(first.id)).toBe(true)
    t.interview.answer('lab:director', 1) // ask more: the detail is put at once
    expect(t.interview.busy).toBe(true)
    meditate(t, 5 * 24)
    expect(t.interview.done).toBe(false)
    expect(t.interview.heard(t.shifts.staff.get('director')!.id)).toHaveLength(1)
    t.interview.answer('lab:director', 0)
    expect({ done: t.interview.done, yes: t.interview.counts.yes }).toEqual({ done: true, yes: 2 })
  }, 120_000)

  it('at night the Doctor is away and her first line unanswered: nobody asks; the next day she is back and it completes', async () => {
    const t = await start()
    meditate(t, 36) // day 2 19:00: the technician's night
    expect(t.shifts.staff.has('director')).toBe(false)
    expect(t.askable()).toEqual([])
    meditate(t, 12) // day 3 07:00
    completes(t)
  }, 120_000)

  it('"Can I ask more?", then her night: nobody else asks (the Opening is hers alone, Q131); her detail\'s OK ends it once she is back', async () => {
    const t = await start()
    expect(t.interview.approach(t.shifts.staff.get('director')!.id)).toBe(true)
    t.interview.answer('lab:director', 1)
    meditate(t, 36) // day 2 19:00
    expect(t.shifts.staff.has('director')).toBe(false)
    expect(t.askable()).toEqual([])
    expect(t.interview.done).toBe(false)
    meditate(t, 12)
    t.interview.answer('lab:director', 0)
    expect(t.interview.done).toBe(true)
  }, 120_000)

  it('36 h waited, then skipped to the next morning: the interview completes', async () => {
    const t = await start()
    t.waitUntil(38.9)
    meditate(t, 10) // past day 3 07:00
    completes(t)
  }, 300_000)
})

describe('Opening long stay: waited, no skip at all', () => {
  it('day 3 morning, the Doctor has walked back into the lab: the interview completes', async () => {
    const t = await start()
    t.waitUntil(50.9)
    completes(t)
  }, 300_000)
})
