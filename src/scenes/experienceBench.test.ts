// @vitest-environment happy-dom
/**
 * The experience bench (H1 step 2): the toy entered and exited repeatedly at a place, through both trigger kinds and
 * the bench's own buttons, with the exit harness green on every entry; then the whole bench mounted and unmounted
 * leaves the probes and the ledger at baseline (an entry left open at unmount is cancelled and disposed).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EventBus } from '@/vendor/engine-core/EventBus'
import type { ShellContext } from '@/vendor/engine-core'
import { resourceLedger } from '@/world/ledger'
import { closeWorldSession, openWorldSession } from '@/world/session'
import { fakeBuilders } from '@/world/world.testkit'
import type { WorldRuntime } from '@/world/WorldRuntime'
import { installProbes, runExitTest, type Probes } from '@/experiences/exit.testkit'
import { ExperienceBench } from './ExperienceBench'

const ctx = (): ShellContext => ({ eventBus: new EventBus(), locale: 'en', navigate: vi.fn() })
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms))

let probes: Probes
let world: WorldRuntime
let container: HTMLElement

beforeEach(() => {
  probes = installProbes()
  world = openWorldSession(fakeBuilders())
  container = document.createElement('div')
  document.body.appendChild(container)
})
afterEach(() => {
  closeWorldSession(world)
  container.remove()
  probes.dispose()
})

function click(testid: string): void {
  const el = container.querySelector<HTMLElement>(`[data-testid="${testid}"]`)
  if (!el) throw new Error(`no [data-testid="${testid}"]; panel: ${container.textContent}`)
  el.click()
}

async function untilBase(bench: ExperienceBench): Promise<void> {
  for (let i = 0; i < 300 && bench.host.state !== 'base'; i++) await tick(5)
}

/** The chunk loads behind a dynamic import: wait for the entry to open. */
async function untilIn(bench: ExperienceBench): Promise<void> {
  for (let i = 0; i < 300 && bench.host.state !== 'in'; i++) await tick(2)
}

describe('experience bench', () => {
  it('both triggers through the panel, 3 entries each: the visitor is back at the anchor, the key granted once', async () => {
    const bench = new ExperienceBench({ seconds: 0.1, tickMs: 10 })
    await bench.mount(container, ctx())

    for (let i = 0; i < 3; i++) {
      click('walk-deck')
      click('talk-guide')
      click('offer-deck-observe') // always present: every talk offers it
      await untilIn(bench)
      expect(bench.host.current).toBe('observe')
      expect(container.querySelector('[data-testid="walk-dock"]')).toBeNull() // the base layer's panel is closed inside
      await untilBase(bench)
      expect(container.textContent).toContain('Base layer: visitor at deck')
    }

    const labels: string[] = []
    for (let i = 0; i < 3; i++) {
      click('walk-dock')
      labels.push(container.querySelector('[data-testid="offer-dock-observe"]')!.textContent!)
      click('offer-dock-observe')
      await untilIn(bench)
      expect(bench.host.current).toBe('observe-dock')
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' })) // cancel from inside
      await tick()
      expect(bench.host.state).toBe('base')
      expect(container.textContent).toContain('Base layer: visitor at dock')
    }
    expect(labels[0]).toContain('Take the key')
    expect(labels.slice(1).every((l) => l.includes('Board'))).toBe(true)
    expect(bench.host.save.results('observe').map((r) => r.reason)).toEqual(['done', 'done', 'done'])
    expect(bench.host.save.results('observe-dock').map((r) => r.reason)).toEqual(['cancelled', 'cancelled', 'cancelled'])
    expect(container.textContent).toContain('key held')
    await bench.unmount()
  })

  it('the exit harness on the bench host, 6 entries at the deck: green every time', async () => {
    const bench = new ExperienceBench({ seconds: 0.1, tickMs: 10 })
    await bench.mount(container, ctx())
    const report = await runExitTest({
      host: bench.host,
      probes,
      clock: world.clock,
      experience: 'observe',
      place: 'deck',
      point: 'window',
      play: async (_c, reason) => (reason === 'done' ? untilBase(bench) : undefined),
    })
    console.info('[bench exit test]', JSON.stringify(report.cycles.map((c) => ({ r: c.reason, leaked: c.leaked, held: Object.keys(c.heldWhileOpen).length, u: c.anchorUnlocked, rec: c.resultRecorded, clk: c.worldClockHeld }))))
    expect(report.pass).toBe(true)
    expect(report.cycles.every((c) => c.heldWhileOpen.geometries === 1 && c.heldWhileOpen.listeners === 1)).toBe(true)
    await bench.unmount()
  })

  it('mount, enter, unmount mid-entry: the entry is cancelled and recorded; probes and ledger back to baseline', async () => {
    world.renderer('interior') // the world's renderer lives with the session, not the bench: made before the baseline
    await tick()
    const before = { g: probes.geometries(), m: probes.materials(), l: probes.listeners(), t: probes.timers(), ledger: resourceLedger.liveKinds() }
    const bench = new ExperienceBench({ seconds: 60, tickMs: 10 })
    await bench.mount(container, ctx())
    const host = bench.host
    bench.walk('deck')
    bench.talk('guide')
    expect(await bench.take(0)).toBe(true)
    expect(probes.geometries() - before.g).toBe(1)
    await bench.unmount()
    await tick()
    expect(host.save.results('observe')).toMatchObject([{ reason: 'cancelled' }])
    expect({ g: probes.geometries(), m: probes.materials(), l: probes.listeners(), t: probes.timers(), ledger: resourceLedger.liveKinds() }).toEqual(before)
    expect(container.children.length).toBe(0)
  })
})
