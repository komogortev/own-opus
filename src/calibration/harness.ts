/**
 * Verdicts: measured value vs target row. A row without a measurement is `unmeasured` (never a
 * silent pass); an `S4` row is `n/a`. `formatReport` prints the markdown table the CALIBRATION
 * doc copies.
 */
import { TARGETS, type TargetRow } from './targets'

export interface Measurement {
  id: string
  /** null = could not be measured (reason in `note`). */
  value: number | null
  note?: string
}

/** `owner?` = out of band, but the target waits on an owner decision (row.ownerQuestion). */
export type Verdict = 'pass' | 'fail' | 'owner?' | 'unmeasured' | 'n/a'

export interface RowResult {
  row: TargetRow
  value: number | null
  verdict: Verdict
  note?: string
}

export function judge(row: TargetRow, m: Measurement | undefined): RowResult {
  if (row.scale === 'S4') return { row, value: null, verdict: 'n/a', note: m?.note ?? 'not built (S4)' }
  if (!m || m.value === null || !Number.isFinite(m.value)) {
    // ∞ is a real reading (e.g. an unbounded turn rate): judge it, do not hide it.
    if (m && m.value !== null && Math.abs(m.value) === Infinity) {
      const ok = m.value >= row.min && m.value <= row.max
      return { row, value: m.value, verdict: ok ? 'pass' : 'fail', note: m.note }
    }
    return { row, value: null, verdict: 'unmeasured', note: m?.note ?? 'no measurement' }
  }
  const ok = m.value >= row.min && m.value <= row.max
  if (!ok && row.ownerQuestion) return { row, value: m.value, verdict: 'owner?', note: row.ownerQuestion }
  return { row, value: m.value, verdict: ok ? 'pass' : 'fail', note: m.note }
}

export function judgeAll(ms: readonly Measurement[], rows: readonly TargetRow[] = TARGETS): RowResult[] {
  const by = new Map(ms.map((m) => [m.id, m]))
  return rows.map((r) => judge(r, by.get(r.id)))
}

const fmt = (v: number | null): string => {
  if (v === null) return '—'
  if (!Number.isFinite(v)) return v > 0 ? '∞' : '−∞'
  const a = Math.abs(v)
  if (a !== 0 && (a >= 1e5 || a < 1e-3)) return v.toExponential(2)
  if (a >= 100) return v.toFixed(0)
  if (a >= 10) return v.toFixed(1)
  return v.toFixed(a < 0.1 ? 4 : 2)
}

export function formatReport(results: readonly RowResult[]): string {
  const lines = ['| Row | Scale | Target | Band | Measured | Verdict | Note |', '|---|---|---|---|---|---|---|']
  for (const r of results) {
    const t = r.row
    lines.push(
      `| ${t.id} ${t.label} (${t.unit}) | ${t.scale} | ${fmt(t.target)} | ${fmt(t.min)}–${fmt(t.max)} | ${fmt(r.value)} | ${r.verdict} | ${r.note ?? ''} |`,
    )
  }
  const count = (v: Verdict) => results.filter((r) => r.verdict === v).length
  lines.push('', `pass ${count('pass')} · fail ${count('fail')} · owner? ${count('owner?')} · unmeasured ${count('unmeasured')} · n/a ${count('n/a')}`)
  return lines.join('\n')
}
