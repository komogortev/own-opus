/**
 * The interact hint (M4.5, moved out of `StationModule`): what the interact key would act on, with the key's live
 * binding; hidden when nothing is in reach. Mobile M0: while it names a target it is a button, and a tap does what the
 * interact key does (`onTap`), so a phone can talk; a bare note (the recorder's) stays text.
 */
import { hintText, type Target } from '@/episodes/interact'
import { keyBindings, keyLabel } from '@/input/keyBindings'

export function mountInteractHint(container: HTMLElement, onTap?: () => void): { show(target: Target | undefined, note?: string): void; dispose(): void } {
  const hint = document.createElement('div')
  hint.dataset.testid = 'interact-hint'
  hint.style.cssText =
    'position:absolute;left:50%;bottom:30%;transform:translateX(-50%);padding:6px 12px;border-radius:8px;' +
    'background:rgba(9,9,11,.72);border:1px solid rgba(245,158,11,.55);color:#fde68a;font:600 13px/1.3 system-ui,sans-serif;' +
    'pointer-events:none;z-index:14;display:none;white-space:pre;touch-action:manipulation;user-select:none'
  let target: Target | undefined
  const tap = (e: Event) => {
    e.stopPropagation()
    if (target && onTap) onTap()
  }
  hint.addEventListener('click', tap)
  container.appendChild(hint)
  return {
    show(t, note) {
      target = t
      const text = t ? hintText(t, keyLabel(keyBindings.get('interact'))) : note
      hint.style.display = text ? 'block' : 'none'
      if (text) hint.textContent = text
      const button = !!t && !!onTap
      hint.style.pointerEvents = button ? 'auto' : 'none'
      hint.style.cursor = button ? 'pointer' : ''
      if (button) hint.setAttribute('role', 'button')
      else hint.removeAttribute('role')
    },
    dispose: () => (hint.removeEventListener('click', tap), hint.remove()),
  }
}
