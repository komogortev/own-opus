/**
 * R2 gate (docs/ROADMAP.md): every end card is reachable through play, across mode (easy, normal) × draw (clone, AI) ×
 * verdict (confirm, defy) × disclosure (clone: n/a; AI: hidden, known). Each cell needs a playthrough whose tape is
 * a recorded melody (a silent recording is judged by liking alone and a tape never recorded on always defies, F2), plus
 * the silent concert's two verdicts in each mode. Runs the real content and routing headlessly (`playthrough.testkit.ts`).
 * Known positive (R2): the matrix fails on a card that cannot be reached, below as a kept negative control.
 */
import { describe, expect, it } from 'vitest'
import type { Mode, Substrate } from '@/narrative/engine/types'
import type { Outcome } from '@/narrative/store'
import { playthrough, strategies, type Run, type Strategy } from './playthrough.testkit'

type Cell = { mode: Mode; substrate: Substrate; verdict: Outcome['verdict']; disclosure: Outcome['disclosure'] }
const MODES: Mode[] = ['easy', 'normal']
const DISCLOSURES: Record<Substrate, Outcome['disclosure'][]> = { clone: ['n/a'], ai: ['hidden', 'known'] }

const cells = (disclosures: Record<Substrate, Outcome['disclosure'][]>): Cell[] =>
  MODES.flatMap((mode) =>
    (['clone', 'ai'] as const).flatMap((substrate) =>
      (['confirm', 'defy'] as const).flatMap((verdict) => disclosures[substrate].map((disclosure) => ({ mode, substrate, verdict, disclosure }))),
    ),
  )
/**
 * The required cells: 2 modes × (clone 2 + AI 4) = 12. Planted first (2026-12-04, before the first real run): the
 * list also held clone × known, which no draw can produce, and the test was red naming exactly those 4 cells.
 */
const CELLS = cells(DISCLOSURES)

const runs = new Map<string, { st: Strategy; run: Run }[]>()
function all(mode: Mode, substrate: Substrate, grid: Strategy[] = strategies()) {
  const key = `${mode}:${substrate}:${grid.length}`
  if (!runs.has(key)) runs.set(key, grid.map((st) => ({ st, run: playthrough(mode, substrate, st) })))
  return runs.get(key)!
}
/** Cells no run in `grid` reaches with a recorded melody on the tape. */
function missing(cells: Cell[], grid?: Strategy[]): string[] {
  return cells
    .filter((c) => !all(c.mode, c.substrate, grid).some(({ run: { outcome: o } }) => o && !o.silent && !o.empty && o.verdict === c.verdict && o.disclosure === c.disclosure))
    .map((c) => `${c.mode} × ${c.substrate} × ${c.verdict} × ${c.disclosure}`)
}

describe('R2 outcome matrix: every end card reachable through play', () => {
  it(`all ${CELLS.length} mode × draw × verdict × disclosure cards, each with a non-empty tape`, () => {
    expect(CELLS).toHaveLength(12)
    expect(missing(CELLS)).toEqual([])
  })

  it('KNOWN NEGATIVE (kept plant): a card no draw can produce is reported missing', () => {
    expect(missing(cells({ clone: ['known'], ai: [] }))).toEqual([
      'easy × clone × confirm × known', 'easy × clone × defy × known', 'normal × clone × confirm × known', 'normal × clone × defy × known',
    ])
  })

  it('KNOWN NEGATIVE: without the disclosure break in play, both known cards go missing in each mode', () => {
    const quiet = strategies().filter((s) => !s.breakDisclosure)
    expect(missing(CELLS, quiet).sort()).toEqual(['easy × ai × confirm × known', 'easy × ai × defy × known', 'normal × ai × confirm × known', 'normal × ai × defy × known'])
  })

  it('the silent concert reaches both verdicts in each mode and draw', () => {
    for (const mode of MODES) for (const substrate of ['clone', 'ai'] as const) {
      const verdicts = new Set(all(mode, substrate).filter(({ run }) => run.outcome?.silent).map(({ run }) => run.outcome!.verdict))
      expect(verdicts, `${mode} × ${substrate}`).toEqual(new Set(['confirm', 'defy']))
    }
  })

  it('no run reaches NO_OUTCOME: every playthrough declares a verdict at the end of the tape', () => {
    for (const mode of MODES) for (const substrate of ['clone', 'ai'] as const) expect(all(mode, substrate).every(({ run }) => run.outcome !== null)).toBe(true)
  })

  it('no run of the grid is lost: the deny check bites only on a no to her warning (Q131: in the first roam)', () => {
    for (const mode of MODES) for (const substrate of ['clone', 'ai'] as const) expect(all(mode, substrate).filter(({ run }) => run.outcome?.ending).length, `${mode} × ${substrate}`).toBe(0)
  })
})

/**
 * Deny slice 1 (Q64, Q65): the losing cells. Each mode × draw is lost in the Opening by a no to every one of the
 * Doctor's lines after her warning: `ending: 'disabled'`, the cause named, nothing after the Opening played.
 */
describe('deny slice 1: the game is lost at the Doctor\'s check (Q131: in the first roam)', () => {
  const DENY: Strategy = { stance: 'expected', breakDisclosure: false, melody: true, zooDwell: false, threads: true, deny: true }
  /** Mode × draw cells no strategy in `grid` loses. */
  const unlost = (grid: Strategy[]) =>
    MODES.flatMap((mode) => (['clone', 'ai'] as const).map((substrate) => ({ mode, substrate })))
      .filter(({ mode, substrate }) => !grid.some((st) => playthrough(mode, substrate, st).outcome?.ending === 'disabled'))
      .map(({ mode, substrate }) => `${mode} × ${substrate}`)

  it('all 4 mode × draw losing cells are reached by the denying run, in the first roam, with the cause', () => {
    expect(unlost([DENY])).toEqual([])
    const run = playthrough('normal', 'ai', DENY)
    expect(run.outcome).toMatchObject({ ending: 'disabled', screen: 'disabled', substrate: 'ai', disclosure: 'hidden', cause: { episode: 'Roam' } })
    expect(run.outcome!.cause!.line).toMatch(/stayed up here/)
    expect(run.state.log.filter((e) => e.kind === 'visit').map((e) => e.episode).filter((e) => e !== 'opening')).toEqual([]) // nothing after the first roam
    expect(run.prompts.filter((p) => /once more/.test(p))).toHaveLength(1) // one warning
    expect(run.lostBy).toBe('b-dir') // the Doctor's body: the capture beat holds the camera on her
    expect(playthrough('normal', 'ai', { ...DENY, deny: false, hesitate: true }).lostBy).toBeUndefined()
  })

  it('KNOWN NEGATIVE: without the denying run no cell is lost (a hesitant player heeds the warning)', () => {
    expect(unlost([{ ...DENY, deny: false, hesitate: true }])).toEqual(['easy × clone', 'easy × ai', 'normal × clone', 'normal × ai'])
  })
})
