import { describe, it, expect } from 'vitest'
// @ts-expect-error plain .mjs script, no types
import { checkBudget, precacheUrls, mustPrecache } from './buildBudget.mjs'
import budget from '../build-budget.json'

const LIMIT = budget.maximumFileSizeToCacheInBytes
const sw = (urls: string[]) => `s.precacheAndRoute([${urls.map((u) => `{url:"${u}",revision:null}`).join(',')}],{})`

describe('build budget guard', () => {
  it('reads the precache list out of a generated sw.js', () => {
    expect(precacheUrls(sw(['index.html', 'assets/a.js']))).toEqual(['index.html', 'assets/a.js'])
  })

  // Planted failing case: the state R5 found (Workbox skipped a file over the limit → not in the list).
  it('fails when a built asset is missing from the precache (silently skipped by Workbox)', () => {
    const files = [{ path: 'assets/rapier.js', bytes: LIMIT + 1 }, { path: 'index.html', bytes: 100 }]
    const r = checkBudget({ files, precached: ['index.html'], budget })
    expect(r.ok).toBe(false)
    expect(r.errors.join()).toMatch(/not precached: assets\/rapier\.js/)
  })

  it('fails when the largest precached file passes the headroom share', () => {
    const big = Math.floor(LIMIT * budget.maxShareOfLimit) + 1
    const r = checkBudget({ files: [{ path: 'assets/r.js', bytes: big }], precached: ['assets/r.js'], budget })
    expect(r.ok).toBe(false)
    expect(r.errors.join()).toMatch(/largest precached file/)
  })

  it('fails when the precache total passes its cap', () => {
    const files = Array.from({ length: 4 }, (_, i) => ({ path: `assets/${i}.js`, bytes: budget.maxPrecacheTotalBytes / 3 }))
    const r = checkBudget({ files, precached: files.map((f) => f.path), budget: { ...budget, maxShareOfLimit: 1, maximumFileSizeToCacheInBytes: 1e9 } })
    expect(r.ok).toBe(false)
    expect(r.errors.join()).toMatch(/precache total/)
  })

  it('passes the R5 build: Rapier 2,056,492 B under the raised limit', () => {
    const files = [{ path: 'assets/rapier.es.js', bytes: 2_056_492 }, { path: 'index.html', bytes: 1000 }]
    const r = checkBudget({ files, precached: files.map((f) => f.path), budget })
    expect(r.errors).toEqual([])
  })

  it('selects code, styles and index.html as must-precache, not icons', () => {
    const sel = mustPrecache([
      { path: 'index.html', bytes: 1 }, { path: 'assets/a.js', bytes: 1 }, { path: 'assets/b.css', bytes: 1 },
      { path: 'pwa-512x512.png', bytes: 1 }, { path: 'sw.js', bytes: 1 },
    ]).map((f: { path: string }) => f.path)
    expect(sel).toEqual(['index.html', 'assets/a.js', 'assets/b.css'])
  })
})
