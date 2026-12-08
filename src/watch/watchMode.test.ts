/** Mobile M0: watch mode's switch and its control over the scene store. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { lockForWatch, runHeld, startWatch, storeControl, watching } from './watchMode'

const store = () => {
  const s = {
    activeId: 'station-orbit',
    module: null as unknown,
    selected: [] as string[],
    select(id: string) {
      s.selected.push(id)
      s.activeId = id
    },
  }
  return s
}

describe('watch mode', () => {
  it('KNOWN POSITIVE: Watch turns watch mode on, picks the orbit scene, then opens /game', () => {
    const order: string[] = []
    watching.value = false
    startWatch((id) => order.push(`select ${id}`), () => order.push('go'), () => order.push('lock'))
    expect(watching.value).toBe(true)
    expect(order).toEqual(['lock', 'select station-orbit', 'go']) // the lock starts inside the tap, before the route
    watching.value = false
  })

  it('select skips the scene already shown (a leg never remounts its own scene), else picks it', () => {
    const s = store()
    s.module = {}
    const c = storeControl(s)
    c.select('station-orbit')
    expect(s.selected).toEqual([])
    c.select('station')
    expect(s.selected).toEqual(['station'])
  })

  it('run fires the mounted scene’s menu action; touring reads the tour action’s label; episode reads the director', () => {
    const s = store()
    let tour = false
    s.module = {
      director: { current: { episode: 'Concert' } },
      actions: () => [
        { id: 'tour', label: tour ? 'Stop scripted tour (T)' : 'Scripted tour, all decks (T)', run: () => (tour = !tour) },
        { id: 'tour-run', label: 'Scripted tour at a sprint', run: () => (tour = true) },
      ],
    }
    const c = storeControl(s)
    expect(c.mounted()).toBe(true)
    expect(c.episode()).toBe('Concert')
    expect(c.touring()).toBe(false)
    expect(c.run('tour-run')).toBe(true)
    expect(c.touring()).toBe(true)
    expect(c.run('no-such')).toBe(false)
  })

  it('nothing mounted: not ready, no action', () => {
    const c = storeControl(store())
    expect(c.mounted()).toBe(false)
    expect(c.run('tour-run')).toBe(false)
    expect(c.touring()).toBe(false)
  })
})

describe('landscape lock for the run (option A)', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('KNOWN POSITIVE: on a touch device Watch asks for the landscape lock', () => {
    const lock = vi.fn(() => Promise.resolve())
    vi.stubGlobal('screen', { orientation: { lock } })
    lockForWatch(true)
    expect(lock).toHaveBeenCalledWith('landscape')
  })
  it('a desktop (?watch for testing) never locks or goes fullscreen', () => {
    const lock = vi.fn(() => Promise.resolve())
    vi.stubGlobal('screen', { orientation: { lock } })
    lockForWatch(false)
    expect(lock).not.toHaveBeenCalled()
  })
})

describe('the run holds while the turn-your-phone prompt shows (owner 2026-12-07)', () => {
  it('KNOWN POSITIVE: the prompt alone holds the run', () => expect(runHeld(false, true)).toBe(true))
  it('the menu alone still holds it; neither lets it run', () => {
    expect(runHeld(true, false)).toBe(true)
    expect(runHeld(false, false)).toBe(false)
  })
  it('with no prompt mounted (a desktop), only the menu holds', () => expect(runHeld(false)).toBe(false))
})
