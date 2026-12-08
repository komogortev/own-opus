// @vitest-environment happy-dom
/** M4.5: the interact hint out of `StationModule`, same behaviour. */
import { describe, expect, it } from 'vitest'
import { hintText } from '@/episodes/interact'
import { mountInteractHint } from './interactHint'

describe('interact hint (M4.5)', () => {
  it('hidden without a target; shows hintText with the bound key; dispose removes it', () => {
    const host = document.createElement('div')
    const h = mountInteractHint(host)
    const el = host.querySelector<HTMLElement>('[data-testid=interact-hint]')!
    expect(el.style.display).toBe('none')
    const target = { kind: 'npc', id: 'doc', label: 'Doctor', d: 1, dialog: true } as const
    h.show(target)
    expect(el.style.display).toBe('block')
    expect(el.textContent).toBe(hintText(target, 'E'))
    h.show(undefined)
    expect(el.style.display).toBe('none')
    h.dispose()
    expect(host.querySelector('[data-testid=interact-hint]')).toBeNull()
  })
})

describe('interact hint as a button (mobile M0)', () => {
  const target = { kind: 'npc', id: 'doc', label: 'Doctor', d: 1, dialog: true } as const
  const setup = () => {
    const host = document.createElement('div')
    let taps = 0
    const h = mountInteractHint(host, () => taps++)
    const el = host.querySelector<HTMLElement>('[data-testid=interact-hint]')!
    return { h, el, taps: () => taps }
  }

  it('KNOWN POSITIVE: a tap on the shown hint fires the interact action, as E does', () => {
    const { h, el, taps } = setup()
    h.show(target)
    expect(el.style.pointerEvents).toBe('auto')
    el.click()
    expect(taps()).toBe(1)
  })

  it('a note without a target (the recorder hint) is not a button: a tap does nothing', () => {
    const { h, el, taps } = setup()
    h.show(undefined, 'P play the tape')
    expect(el.style.display).toBe('block')
    expect(el.style.pointerEvents).toBe('none')
    el.click()
    expect(taps()).toBe(0)
  })

  it('a tap after the target left reach does nothing', () => {
    const { h, el, taps } = setup()
    h.show(target)
    h.show(undefined)
    el.click()
    expect(taps()).toBe(0)
  })
})
