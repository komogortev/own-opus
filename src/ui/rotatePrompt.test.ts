// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { promptWanted, mountRotatePrompt, rotatePromptShowing } from './rotatePrompt'
import { canLockOrientation, isPortrait, lockLandscape } from '@/universe/device'

const base = { touch: true, onGame: true, portrait: true, dismissed: false }

describe('promptWanted', () => {
  it('shows only on a touch device, on the game view, upright, not dismissed', () => {
    expect(promptWanted(base)).toBe(true)
    expect(promptWanted({ ...base, touch: false })).toBe(false)
    expect(promptWanted({ ...base, onGame: false })).toBe(false)
    expect(promptWanted({ ...base, portrait: false })).toBe(false)
    expect(promptWanted({ ...base, dismissed: true })).toBe(false)
  })
})

describe('orientation helpers', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('isPortrait', () => {
    expect(isPortrait(375, 812)).toBe(true)
    expect(isPortrait(812, 375)).toBe(false)
    expect(isPortrait(500, 500)).toBe(false)
  })
  it('no lock API: no lock offered, lockLandscape resolves false', async () => {
    vi.stubGlobal('screen', { orientation: {} })
    expect(canLockOrientation()).toBe(false)
    expect(await lockLandscape()).toBe(false)
  })
  it('a refused lock resolves false', async () => {
    vi.stubGlobal('screen', { orientation: { lock: () => Promise.reject(new Error('NotSupportedError')) } })
    expect(canLockOrientation()).toBe(true)
    expect(await lockLandscape()).toBe(false)
  })
  it('a lock that never settles counts as refused after the timeout', async () => {
    vi.stubGlobal('screen', { orientation: { lock: () => new Promise<void>(() => undefined) } })
    expect(await lockLandscape(20)).toBe(false)
  })
  it('a fullscreen request that never settles still lets the lock be tried', async () => {
    const lock = vi.fn(() => Promise.resolve())
    vi.stubGlobal('screen', { orientation: { lock } })
    const root = document.documentElement as HTMLElement & { requestFullscreen: () => Promise<void> }
    const was = root.requestFullscreen
    root.requestFullscreen = () => new Promise<void>(() => undefined)
    try {
      expect(await lockLandscape(200, 20)).toBe(true)
      expect(lock).toHaveBeenCalledWith('landscape')
    } finally {
      root.requestFullscreen = was
    }
  })
  it('a lock that holds resolves true and asked for landscape', async () => {
    const lock = vi.fn(() => Promise.resolve())
    vi.stubGlobal('screen', { orientation: { lock } })
    expect(await lockLandscape()).toBe(true)
    expect(lock).toHaveBeenCalledWith('landscape')
  })
})

describe('mountRotatePrompt', () => {
  let off = () => undefined as void
  afterEach(() => {
    off()
    vi.unstubAllGlobals()
  })
  const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
  const host = (onGame: () => boolean) => {
    let cb = () => undefined as void
    return { onGame, onRouteChange: (f: () => void) => ((cb = f), () => undefined), fire: () => cb() }
  }

  it('covers the game view upright, hides on the landing, and "Stay upright" dismisses it', () => {
    vi.stubGlobal('innerWidth', 375)
    vi.stubGlobal('innerHeight', 812)
    let game = true
    const h = host(() => game)
    off = mountRotatePrompt(h, true)
    expect(q('rotate-prompt')!.style.display).toBe('flex')
    game = false
    h.fire()
    expect(q('rotate-prompt')!.style.display).toBe('none')
    game = true
    h.fire()
    expect(rotatePromptShowing()).toBe(true) // watch mode holds its run on this
    q('rotate-prompt-stay')!.click()
    expect(q('rotate-prompt')!.style.display).toBe('none')
    expect(rotatePromptShowing()).toBe(false)
  })
  it('hides when the phone turns', () => {
    vi.stubGlobal('innerWidth', 375)
    vi.stubGlobal('innerHeight', 812)
    off = mountRotatePrompt(host(() => true), true)
    expect(q('rotate-prompt')!.style.display).toBe('flex')
    vi.stubGlobal('innerWidth', 812)
    vi.stubGlobal('innerHeight', 375)
    dispatchEvent(new Event('resize'))
    expect(q('rotate-prompt')!.style.display).toBe('none')
    expect(rotatePromptShowing()).toBe(false)
  })
  it('offers "Rotate for me" only where a lock exists', () => {
    vi.stubGlobal('screen', { orientation: {} })
    off = mountRotatePrompt(host(() => true), true)
    expect(q('rotate-prompt-lock')).toBeNull()
    off()
    vi.stubGlobal('screen', { orientation: { lock: () => Promise.resolve() } })
    off = mountRotatePrompt(host(() => true), true)
    expect(q('rotate-prompt-lock')).not.toBeNull()
  })
  it('a desktop never mounts it', () => {
    off = mountRotatePrompt(host(() => true), false)
    expect(q('rotate-prompt')).toBeNull()
  })
})
