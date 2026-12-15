import { describe, expect, it } from 'vitest'
// @ts-expect-error plain .mjs script, no types
import { checkCoverage } from './suiteCoverage.mjs'

const file = (name: string, statuses: string[]) => ({ name, assertionResults: statuses.map((status, i) => ({ status, title: `t${i}`, fullName: `${name} t${i}` })) })

describe('full-suite coverage guard', () => {
  // Planted failing case: the 2026-12-12 run (a whole file `pending`, the run reporting success).
  it('fails when a file never ran (every test pending)', () => {
    const r = checkCoverage({ testResults: [file('a.test.ts', ['passed', 'passed']), file('touchdown.exit.test.ts', ['pending', 'pending', 'pending'])] })
    expect(r.ok).toBe(false)
    expect(r.notRun).toHaveLength(3)
    expect(r.notRun[0].file).toBe('touchdown.exit.test.ts')
  })

  it('fails on a failed test, and on todo', () => {
    expect(checkCoverage({ testResults: [file('a', ['passed', 'failed'])] }).ok).toBe(false)
    expect(checkCoverage({ testResults: [file('a', ['todo'])] }).ok).toBe(false)
  })

  it('passes when every test ran or was skipped on purpose', () => {
    const r = checkCoverage({ testResults: [file('a', ['passed', 'skipped']), file('b', ['passed'])] })
    expect(r.ok).toBe(true)
    expect(r.total).toBe(3)
    expect(r.counts).toEqual({ passed: 2, skipped: 1 })
  })
})
