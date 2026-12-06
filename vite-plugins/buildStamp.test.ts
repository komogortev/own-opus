/**
 * Build id stamped at build time (A4). Known positive: a run where git is missing must still give a stamp, and the
 * real repo must give its HEAD sha (checked against git itself, not a copy of the code under test).
 */
import { execSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { buildStamp } from './buildStamp'

describe('buildStamp', () => {
  it('in this repo: HEAD sha and an ISO date', () => {
    const s = buildStamp()
    expect(s.sha).toBe(execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim())
    expect(s.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('planted: git unavailable gives an empty sha, not a throw', () => {
    const s = buildStamp(() => { throw new Error('git: not found') }, new Date('2026-12-06T23:30:00Z'))
    expect(s).toEqual({ sha: '', date: '2026-12-06', dirty: false })
  })

  it('a dirty tree is flagged', () => {
    const run = (cmd: string) => (cmd.includes('status') ? ' M src/x.ts\n' : 'abc123\n')
    expect(buildStamp(run, new Date('2026-12-06T00:00:00Z')).dirty).toBe(true)
  })
})
