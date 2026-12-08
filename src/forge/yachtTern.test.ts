/**
 * The hero yacht, stage 1 (Forge F0, owner L9/L11, 2026-12-06): sails folded, the owner's live draft (rev 3) tidied in
 * `build/tern.ts`. The committed def file is what the forge writes for that generator, it reloads with its lines, its
 * stage-2 hooks and its doors, and it passes every static check of the `[proposal]` gate
 * (the fleet fps check needs a measured bench in the page, `__forge.bench()`; see `docs/forge/F0.md`).
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Forge } from '@/forge/forge'
import { gateChecks } from '@/forge/gate'
import { assetFromModule } from '@/forge/source'
import { buildTern } from '@/forge/build/tern'
import * as mod from '@/entities/defs/yachtTern'

const saved = assetFromModule('YACHT_TERN', mod as unknown as Record<string, unknown>)
const body = (s: string) => s.slice(s.indexOf('import type')).replace(/\r\n/g, '\n')

describe('yacht.tern (forged)', () => {
  it('the saved file is what the forge writes for the generator (header aside)', () => {
    expect(body(new Forge().load(buildTern()).source())).toBe(body(readFileSync(new URL('../entities/defs/yachtTern.ts', import.meta.url), 'utf8')))
  })

  it('reloads whole: lines, hooks, doors and describe(); no family until the sails come (stage 2)', () => {
    expect(saved.family).toBeUndefined()
    expect(saved.lines?.length).toBe(3)
    expect(saved.hooks?.map((h) => h.name)).toEqual(['sailRootUpper', 'sailRootLower'])
    expect(saved.doors?.map((d) => d.name)).toEqual(['doorR', 'doorL'])
    expect(saved.lods[0]!.parts.some((p) => p.name.startsWith('sail'))).toBe(false)
    expect(new Forge().load(saved).describe()).toEqual(new Forge().load(buildTern()).describe())
  })

  it('passes every static gate check', () => {
    const failed = gateChecks(saved, null).filter((c) => !c.pass && c.id !== 'fleet.fps')
    expect(failed).toEqual([])
  })

  it('LOD0 collides by part (L11): mode parts, the hull shell, hall decks and gangways do, strips and door leaves do not', () => {
    const d = saved.lods[0]!
    expect(d.collider.mode).toBe('parts')
    const on = (n: string) => d.parts.find((p) => p.name === n)?.collide
    for (const n of ['deck1', 'rampR', 'p1_sideR', 'p2_sideRBelow', 'p2_top']) expect(on(n), n).toBe(true)
    for (const n of ['doorR', 'doorRRing', 'strip0', 'hallStripL']) expect(on(n), n).toBe(false)
  })

  it('draws as toon + unlit + lines in every LOD', () => {
    for (const d of new Forge().load(saved).describe().lods) {
      expect(d.groups.map((g) => g.key)).toEqual(['toon', 'unlit'])
      expect(d.lines.segments).toBeGreaterThan(0)
      expect(d.drawCalls).toBe(3)
    }
  })

  it('uses yacht palette slots only, no hex (P1)', () => {
    const slots = new Set([...saved.lods.flatMap((d) => d.parts.map((p) => p.slot)), ...(saved.lines ?? []).flat().map((l) => l.slot)])
    expect([...slots].every((s) => s.startsWith('yacht.'))).toBe(true)
    expect(readFileSync(new URL('../entities/defs/yachtTern.ts', import.meta.url), 'utf8')).not.toMatch(/0x[0-9a-f]{6}|#[0-9a-f]{6}/i)
  })
})
