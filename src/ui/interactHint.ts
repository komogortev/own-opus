/**
 * The interact hint (M4.5, moved out of `StationModule`): what the interact key would act on, with the key's live
 * binding; hidden when nothing is in reach.
 */
import { hintText, type Target } from '@/episodes/interact'
import { keyBindings, keyLabel } from '@/input/keyBindings'

export function mountInteractHint(container: HTMLElement): { show(target: Target | undefined, note?: string): void; dispose(): void } {
  const hint = document.createElement('div')
  hint.dataset.testid = 'interact-hint'
  hint.style.cssText =
    'position:absolute;left:50%;bottom:30%;transform:translateX(-50%);padding:6px 12px;border-radius:8px;' +
    'background:rgba(9,9,11,.72);border:1px solid rgba(245,158,11,.55);color:#fde68a;font:600 13px/1.3 system-ui,sans-serif;' +
    'pointer-events:none;z-index:14;display:none;white-space:pre'
  container.appendChild(hint)
  return {
    show(target, note) {
      const text = target ? hintText(target, keyLabel(keyBindings.get('interact'))) : note
      hint.style.display = text ? 'block' : 'none'
      if (text) hint.textContent = text
    },
    dispose: () => hint.remove(),
  }
}
