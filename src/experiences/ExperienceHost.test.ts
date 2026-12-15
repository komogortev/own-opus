// @vitest-environment happy-dom
/**
 * The host's rules (H1 step 2): one experience at a time, the anchor locked for the entry, the two owner triggers
 * (an always-present dialog option; a one-time handover, then repeatable entry), the clock window, the result on the
 * save, the return to the base layer, and a failed enter that leaves nothing behind.
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { UniverseTime } from '@/universe/time'
import { resourceLedger } from '@/world/ledger'
import {
  MemoryWorldSave,
  PlaceLocks,
  offerFor,
  type DialogOptionTrigger,
  type Experience,
  type ExperienceEntry,
  type ExperienceWorld,
  type HandoverTrigger,
} from './contract'
import { ExperienceHost, type ReturnEvent } from './ExperienceHost'

const GIFT: DialogOptionTrigger = {
  kind: 'dialog-option',
  id: 'gift-genius',
  experience: 'genius',
  npc: 'seller',
  label: 'Buy the genius experience',
  place: 'gift',
  point: 'counter',
}
const DOCK: HandoverTrigger = {
  kind: 'handover',
  id: 'dock-yacht',
  experience: 'race',
  npc: 'courier',
  place: 'dock-1',
  point: 'berth',
  radius: 6,
  key: 'yacht-key',
  handoverLabel: 'Take the key ("Your yacht, sir, fresh from repair")',
  enterLabel: 'Board the yacht',
}

/** A scripted experience: records calls, may hold its own clock window, may fail. */
function scripted(id: string, o: { window?: boolean; failEnter?: boolean; exitOnEnter?: boolean; log?: string[] } = {}): ExperienceEntry<object> {
  return {
    id,
    title: id,
    load: async () => ({
      create(): Experience<object> {
        let w: ExperienceWorld | null = null
        return {
          id,
          clock: o.window ? { mode: 'window', start: 5, scale: 2 } : { mode: 'world' },
          enter(world) {
            w = world
            o.log?.push(`enter ${id} t=${world.clock.t}`)
            world.scope.track('thing', () => o.log?.push(`dispose ${id}`))
            if (o.exitOnEnter) world.requestExit('done')
            if (o.failEnter) throw new Error('enter failed')
          },
          exit(reason) {
            o.log?.push(`exit ${id} ${reason}`)
            return { localT: w?.clock.t ?? -1 }
          },
        }
      },
    }),
  }
}

function makeHost(entries: ExperienceEntry<object>[], clock = new UniverseTime(1)) {
  const roots: Record<string, object> = { gift: {}, 'dock-1': {}, deck: {} }
  return new ExperienceHost<object>({ clock, save: new MemoryWorldSave(), entries, triggers: [GIFT, DOCK], placeRoot: (p) => roots[p] })
}

describe('triggers (owner 2026-12-07)', () => {
  const save = new MemoryWorldSave()

  it('the gift shop option is offered on every talk with the seller, and only then', () => {
    const talking = { place: 'gift', talkingTo: 'seller' }
    expect(offerFor(GIFT, talking, save)).toMatchObject({ kind: 'option', experience: 'genius' })
    expect(offerFor(GIFT, { place: 'gift', talkingTo: null }, save)).toBeNull()
    expect(offerFor(GIFT, { place: 'gift', talkingTo: 'guard' }, save)).toBeNull()
    expect(offerFor(GIFT, { place: 'deck', talkingTo: 'seller' }, save)).toBeNull()
  })

  it('the dock offers the handover once in range; with the key held, entry', () => {
    const near = { place: 'dock-1', distanceTo: { berth: 4 } }
    expect(offerFor(DOCK, { place: 'dock-1', distanceTo: { berth: 9 } }, save)).toBeNull()
    expect(offerFor(DOCK, { place: 'dock-1' }, save)).toBeNull()
    expect(offerFor(DOCK, near, save)).toMatchObject({ kind: 'handover' })
    const keyed = new MemoryWorldSave()
    keyed.grantKey('yacht-key')
    expect(offerFor(DOCK, near, keyed)).toMatchObject({ kind: 'enter', label: 'Board the yacht' })
  })

  it('through the host: the option stays after each entry; the handover grants the key once, then entry repeats', async () => {
    const host = makeHost([scripted('genius'), scripted('race')])
    const talking = { place: 'gift', talkingTo: 'seller' }
    for (let i = 0; i < 3; i++) {
      const [offer] = host.offers(talking)
      expect(offer).toMatchObject({ kind: 'option', trigger: 'gift-genius' })
      expect(await host.accept(offer!)).toEqual({ ok: true })
      expect(host.offers(talking)).toEqual([]) // nothing offered while an experience is open
      await host.exit(i === 1 ? 'cancelled' : 'done')
    }
    expect(host.save.results('genius').map((r) => r.reason)).toEqual(['done', 'cancelled', 'done'])

    const near = { place: 'dock-1', distanceTo: { berth: 2 } }
    const kinds: string[] = []
    for (let i = 0; i < 3; i++) {
      const [offer] = host.offers(near)
      kinds.push(offer!.kind)
      await host.accept(offer!)
      await host.exit('done')
    }
    expect(kinds).toEqual(['handover', 'enter', 'enter'])
    expect(host.save.hasKey('yacht-key')).toBe(true)
    expect(host.save.results('race')).toHaveLength(3)
  })
})

describe('host', () => {
  it('one experience at a time: a second enter is refused while one is open, and after exit it mounts', async () => {
    const log: string[] = []
    const host = makeHost([scripted('genius', { log }), scripted('race', { log })])
    expect(await host.enter('genius', 'gift', 'counter')).toEqual({ ok: true })
    expect(await host.enter('race', 'dock-1', 'berth')).toEqual({ ok: false, why: 'busy' })
    expect(host.current).toBe('genius')
    await host.exit('done')
    expect(await host.enter('race', 'dock-1', 'berth')).toEqual({ ok: true })
    await host.exit('cancelled')
    expect(log).toEqual(['enter genius t=0', 'exit genius done', 'dispose genius', 'enter race t=0', 'exit race cancelled', 'dispose race'])
  })

  it('locks the anchor for the entry; a place locked by another holder refuses; unknown ids and absent places refuse', async () => {
    const locks = new PlaceLocks()
    const host = new ExperienceHost<object>({ clock: new UniverseTime(), save: new MemoryWorldSave(), entries: [scripted('genius')], locks, placeRoot: (p) => (p === 'gift' ? {} : undefined) })
    await host.enter('genius', 'gift', 'counter')
    expect(locks.holder('gift')).toBe('genius')
    await host.exit('done')
    expect(locks.isLocked('gift')).toBe(false)
    locks.lock('gift', 'concert-crowd')
    expect(await host.enter('genius', 'gift', 'counter')).toEqual({ ok: false, why: 'locked' })
    expect(() => locks.unlock('gift', 'genius')).toThrow(/locked by "concert-crowd"/)
    expect(await host.enter('nope', 'gift', 'counter')).toEqual({ ok: false, why: 'unknown-experience' })
    expect(await host.enter('genius', 'void', 'x')).toEqual({ ok: false, why: 'unknown-place' })
    expect(host.liveChunks).toBe(0)
  })

  it('a clock window holds the world clock and resumes it on exit; a world-mode experience runs on it', async () => {
    const clock = new UniverseTime(3)
    clock.t = 500
    const host = makeHost([scripted('genius', { window: true }), scripted('race')], clock)
    await host.enter('genius', 'gift', 'counter')
    expect(clock.scale).toBe(0)
    clock.step(10) // the world's view keeps stepping: held, nothing moves
    expect(clock.t).toBe(500)
    const r = await host.exit('done')
    expect(r).toMatchObject({ at: 500, outcome: { localT: 5 } }) // the window started at its own 5
    expect(clock.scale).toBe(3)
    clock.step(1)
    expect(clock.t).toBe(503)

    await host.enter('race', 'dock-1', 'berth')
    expect(clock.scale).toBe(3)
    clock.step(1)
    expect((await host.exit('done'))?.at).toBe(506)
  })

  it('returns the player to the base layer at the anchor, with the result', async () => {
    const host = makeHost([scripted('genius')])
    const heard: ReturnEvent[] = []
    host.onReturn((e) => heard.push(e))
    await host.enter('genius', 'gift', 'counter')
    await host.exit('cancelled')
    expect(heard).toEqual([{ experience: 'genius', place: 'gift', point: 'counter', result: { experience: 'genius', reason: 'cancelled', at: 0, outcome: { localT: 0 } } }])
    expect(host.state).toBe('base')
  })

  it('an exit asked for from inside during enter runs once enter completes; a second exit call shares the first', async () => {
    const host = makeHost([scripted('genius', { exitOnEnter: true }), scripted('race')])
    await host.enter('genius', 'gift', 'counter')
    await new Promise((r) => setTimeout(r, 0))
    expect(host.state).toBe('base')
    expect(host.save.results('genius')).toHaveLength(1)

    await host.enter('race', 'dock-1', 'berth')
    const [a, b] = await Promise.all([host.exit('done'), host.exit('cancelled')])
    expect(a).toBe(b)
    expect(host.save.results('race')).toHaveLength(1)
    expect(await host.exit('done')).toBeNull() // nothing open
  })

  it('a failed enter rolls back: nothing recorded, nothing held, the clock and the anchor given back', async () => {
    const log: string[] = []
    const clock = new UniverseTime(2)
    const before = resourceLedger.liveKinds()
    const host = makeHost([scripted('genius', { window: true, failEnter: true, log })], clock)
    const out = await host.enter('genius', 'gift', 'counter')
    expect(out).toMatchObject({ ok: false, why: 'failed' })
    expect(log).toEqual(['enter genius t=5', 'exit genius cancelled', 'dispose genius'])
    expect(host.save.results('genius')).toEqual([])
    expect(host).toMatchObject({ state: 'base', liveChunks: 0, current: null })
    expect(host.locks.count).toBe(0)
    expect(clock.scale).toBe(2)
    expect(resourceLedger.liveKinds()).toEqual(before)
  })
})

describe('host — review findings (2026-12-07), each failed before its fix', () => {
  /** An experience whose `exit` and late callbacks are scripted per test. */
  function custom(id: string, impl: Partial<Experience<object>> & { load?: () => Promise<void> }): ExperienceEntry<object> {
    return {
      id,
      title: id,
      load: async () => {
        await impl.load?.()
        return { create: () => ({ id, enter: () => undefined, exit: () => undefined, ...impl }) }
      },
    }
  }

  it('a scope opened after exit began starts nothing: no listener or interval is left live', async () => {
    let scope: ExperienceWorld['scope'] | null = null
    const added: string[] = []
    const target = new EventTarget()
    const add = target.addEventListener.bind(target)
    target.addEventListener = (type: string, ...rest: unknown[]) => (added.push(type), add(type, ...(rest as [EventListener])))
    const host = makeHost([custom('genius', { enter: (w) => void (scope = w.scope) })])
    await host.enter('genius', 'gift', 'counter')
    await host.exit('done')
    // a late callback of the closed entry (an async continuation) tries to open more
    const live = resourceLedger.live
    expect(() => scope!.listen(target, 'late', () => undefined)).toThrow(/opened after exit began/)
    expect(() => scope!.interval(() => undefined, 10)).toThrow(/opened after exit began/)
    expect(added).toEqual([]) // refused before addEventListener ran
    expect(resourceLedger.live).toBe(live)
  })

  it('exit while the chunk is still loading waits for the entry and closes it (the bench unmounted mid-load)', async () => {
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    const log: string[] = []
    const host = makeHost([custom('genius', { load: () => gate, enter: (w) => void w.scope.track('thing', () => log.push('disposed')), exit: (r) => (log.push(`exit ${r}`), undefined) })])
    const entering = host.enter('genius', 'gift', 'counter')
    expect(host.state).toBe('entering')
    const exiting = host.exit('cancelled')
    release()
    expect(await entering).toEqual({ ok: true })
    expect(await exiting).toMatchObject({ reason: 'cancelled' })
    expect(log).toEqual(['exit cancelled', 'disposed'])
    expect(host).toMatchObject({ state: 'base', liveChunks: 0 })
    expect(host.locks.count).toBe(0)
  })

  it('a save or a return listener that throws still leaves the host on the base layer, every listener told', async () => {
    const host = makeHost([scripted('genius')])
    host.save.record = () => {
      throw new Error('disk full')
    }
    const heard: string[] = []
    host.onReturn(() => {
      heard.push('first')
      throw new Error('listener')
    })
    host.onReturn(() => void heard.push('second'))
    await host.enter('genius', 'gift', 'counter')
    await expect(host.exit('done')).rejects.toThrow('disk full')
    expect(heard).toEqual(['first', 'second'])
    expect(host).toMatchObject({ state: 'base', liveChunks: 0 })
    expect(host.locks.count).toBe(0)
    expect(await host.enter('genius', 'gift', 'counter')).toEqual({ ok: true }) // not stuck
  })

  it('a handover whose entry is refused grants no key', async () => {
    const host = makeHost([scripted('race', { failEnter: true })])
    const [offer] = host.offers({ place: 'dock-1', distanceTo: { berth: 1 } })
    expect(offer?.kind).toBe('handover')
    expect(await host.accept(offer!)).toMatchObject({ ok: false, why: 'failed' })
    expect(host.save.hasKey('yacht-key')).toBe(false)
  })
})

describe('the contract module is dependency-free', () => {
  it('contract.ts imports only the item core, which imports nothing (no three, no world, no game): anything can name an experience without loading one', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const src = readFileSync(join(here, 'contract.ts'), 'utf8')
    // inventory I2 (2026-12-08): the save carries items; their types and `moveItem` are the one import
    expect(ts.preProcessFile(src, true, true).importedFiles.map((f) => f.fileName)).toEqual(['@/inventory/items'])
    const items = readFileSync(join(here, '..', 'inventory', 'items.ts'), 'utf8')
    expect(ts.preProcessFile(items, true, true).importedFiles.map((f) => f.fileName)).toEqual([])
  })

  it('known positive: the same read names an import when there is one', () => {
    expect(ts.preProcessFile(`import { Mesh } from 'three'\nexport type X = 1`, true, true).importedFiles.map((f) => f.fileName)).toEqual(['three'])
  })
})
