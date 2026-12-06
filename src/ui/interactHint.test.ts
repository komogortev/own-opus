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
