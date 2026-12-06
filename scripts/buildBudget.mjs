// Build-size guard (R5). Pure check + CLI. Run after `vite build` (wired as the tail of `pnpm build`).
// Fails when: a built asset is not in the service worker's precache list (Workbox drops files over the
// limit with only a warning), the largest precached file exceeds maxShareOfLimit of the limit, or the
// precache total exceeds maxPrecacheTotalBytes.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Precache URLs listed in a generated sw.js (precacheAndRoute([{url:"..."}])). */
export function precacheUrls(swSource) {
  const out = []
  const re = /\{url:"([^"]+)",revision:/g
  let m
  while ((m = re.exec(swSource))) out.push(m[1])
  return out
}

/**
 * files: [{ path: 'assets/x.js', bytes }] — every file under dist that must be precached.
 * precached: string[] of precache URLs.
 * Returns { ok, errors: string[], largest, total }.
 */
export function checkBudget({ files, precached, budget }) {
  const errors = []
  const limit = budget.maximumFileSizeToCacheInBytes
  const set = new Set(precached)
  for (const f of files) if (!set.has(f.path)) errors.push(`not precached: ${f.path} (${f.bytes} B)`)
  const pre = files.filter((f) => set.has(f.path))
  const largest = pre.reduce((a, f) => (f.bytes > (a?.bytes ?? -1) ? f : a), null)
  const total = pre.reduce((s, f) => s + f.bytes, 0)
  const cap = Math.floor(limit * budget.maxShareOfLimit)
  if (largest && largest.bytes > cap)
    errors.push(`largest precached file ${largest.path} = ${largest.bytes} B > ${cap} B (${budget.maxShareOfLimit * 100} % of ${limit})`)
  if (total > budget.maxPrecacheTotalBytes)
    errors.push(`precache total ${total} B > ${budget.maxPrecacheTotalBytes} B`)
  return { ok: errors.length === 0, errors, largest, total }
}

function walk(dir, root = dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? walk(p, root) : [{ path: relative(root, p).split(sep).join('/'), bytes: statSync(p).size }]
  })
}

// Files the PWA must hold offline: the code and styles under assets/, plus index.html.
export function mustPrecache(all) {
  return all.filter((f) => f.path === 'index.html' || (/^assets\//.test(f.path) && /\.(js|css|wasm|html)$/.test(f.path)))
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = join(fileURLToPath(new URL('..', import.meta.url)))
  const dist = process.argv[2] ?? join(root, 'dist')
  const budget = JSON.parse(readFileSync(join(root, 'build-budget.json'), 'utf8'))
  const sw = join(dist, 'sw.js')
  if (!existsSync(sw)) { console.error(`build budget: no ${sw}`); process.exit(1) }
  const files = mustPrecache(walk(dist))
  const r = checkBudget({ files, precached: precacheUrls(readFileSync(sw, 'utf8')), budget })
  const lim = budget.maximumFileSizeToCacheInBytes
  console.log(`build budget: ${files.length} files checked, largest ${r.largest?.path} ${r.largest?.bytes} B = ${((r.largest?.bytes ?? 0) / lim * 100).toFixed(1)} % of ${lim} B, precache total ${r.total} B`)
  if (!r.ok) { for (const e of r.errors) console.error(`build budget FAIL: ${e}`); process.exit(1) }
}
