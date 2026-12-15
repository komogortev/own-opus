// Full-suite coverage guard (S4 H4.4, 2026-12-13): a vitest JSON report in which a test never ran.
//
// Seen 2026-12-12: inside a full `vitest run` the whole of `touchdown.exit.test.ts` came back with every test `pending`
// (start time = end time: never run), the run reported success, and the summary's counts left those tests out of both
// passed and pending, so "1948 passed, 0 failed" did not cover them. A skip the file asks for (`it.skip`, `it.runIf`) is
// `skipped`; `pending` / `todo` with no skip is a test that silently did not run. This fails on those.
//
// Usage: node scripts/suiteCoverage.mjs <report.json>   (`pnpm test:full` writes the report and runs this)
import { readFileSync } from 'node:fs'

/** The report's tests by status, and the ones that never ran (`pending` / `todo`), with their files. */
export function checkCoverage(report) {
  const counts = {}
  const notRun = []
  for (const file of report.testResults ?? []) {
    for (const a of file.assertionResults ?? []) {
      counts[a.status] = (counts[a.status] ?? 0) + 1
      if (a.status === 'pending' || a.status === 'todo') notRun.push({ file: file.name, title: a.fullName ?? a.title })
    }
  }
  const failed = counts.failed ?? 0
  return { ok: notRun.length === 0 && failed === 0, counts, notRun, total: Object.values(counts).reduce((s, n) => s + n, 0) }
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())
if (isMain) {
  const path = process.argv[2]
  if (!path) {
    console.error('usage: node scripts/suiteCoverage.mjs <vitest-json-report>')
    process.exit(2)
  }
  const r = checkCoverage(JSON.parse(readFileSync(path, 'utf8')))
  const line = Object.entries(r.counts).map(([k, n]) => `${k} ${n}`).join(', ')
  console.log(`[suite] ${r.total} tests: ${line}`)
  if (r.notRun.length) {
    const byFile = {}
    for (const t of r.notRun) byFile[t.file] = (byFile[t.file] ?? 0) + 1
    for (const [f, n] of Object.entries(byFile)) console.error(`[suite] NEVER RAN: ${n} tests in ${f}`)
  }
  if (!r.ok) process.exit(1)
}
