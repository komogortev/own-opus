/**
 * "Turn your phone" (mobile M0, owner 2026-12-07 option A). The game is laid out for landscape: about 98° across at
 * 16:9 against 65° upright, the dialogue shots are framed for 16:9, and touch play wants two thumbs. On a touch device
 * held upright on the game view, this covers the screen with a prompt to turn the phone. Where the browser can lock
 * orientation (Android Chrome), "Rotate for me" goes fullscreen and locks landscape; Safari on iPhone has no lock, so
 * there the button is absent. "Stay upright" dismisses it for the session (the portrait fov fit, `fovByAspect.ts`,
 * then carries the view). Turning the phone hides it at once. The landing and menus stay portrait-friendly.
 *
 * Mounted once from `main.ts`; the route test and its change hook come in, so this file needs no router.
 */
import { canLockOrientation, isPortrait, isTouchDevice, lockLandscape } from '@/universe/device'

export interface PromptState {
  touch: boolean
  onGame: boolean
  portrait: boolean
  dismissed: boolean
}

/** Whether the prompt shows. */
export const promptWanted = (s: PromptState): boolean => s.touch && s.onGame && s.portrait && !s.dismissed

let showing = false
/** Whether the prompt covers the screen now (watch mode holds its run while it does, owner 2026-12-07). */
export const rotatePromptShowing = (): boolean => showing

export interface RotatePromptHost {
  /** Whether the game view is the current route. */
  onGame: () => boolean
  /** Calls back after every route change; returns its unhook. */
  onRouteChange: (cb: () => void) => () => void
}

export function mountRotatePrompt(host: RotatePromptHost, touch = isTouchDevice()): () => void {
  if (typeof document === 'undefined' || !touch) return () => undefined
  let dismissed = false

  const el = document.createElement('div')
  el.dataset.testid = 'rotate-prompt'
  el.style.cssText =
    'position:fixed;inset:0;z-index:9000;display:none;flex-direction:column;align-items:center;justify-content:center;' +
    'gap:14px;padding:24px;background:rgba(9,9,11,.88);color:#e4e4e7;font:14px/1.45 system-ui,sans-serif;text-align:center'
  const icon = document.createElement('div')
  icon.textContent = '⟳'
  icon.style.cssText = 'font-size:44px;line-height:1;color:#a5b4fc'
  const title = document.createElement('div')
  title.textContent = 'Turn your phone sideways'
  title.style.cssText = 'font-size:18px;font-weight:600'
  const body = document.createElement('div')
  body.textContent = 'Own Opus is laid out for landscape: a wider view of the station and the Earth.'
  body.style.cssText = 'max-width:280px;color:#a1a1aa'
  const button = (label: string, primary: boolean) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = label
    b.style.cssText =
      'min-width:180px;padding:10px 16px;border-radius:10px;font:600 14px system-ui,sans-serif;cursor:pointer;' +
      (primary ? 'background:#6366f1;color:#fff;border:0' : 'background:transparent;color:#d4d4d8;border:1px solid rgba(255,255,255,.2)')
    return b
  }
  const rotate = button('Rotate for me', true)
  rotate.dataset.testid = 'rotate-prompt-lock'
  const stay = button('Stay upright', false)
  stay.dataset.testid = 'rotate-prompt-stay'
  el.append(icon, title, body)
  if (canLockOrientation()) el.append(rotate)
  el.append(stay)
  document.body.appendChild(el)

  const update = () => {
    const show = promptWanted({ touch, onGame: host.onGame(), portrait: isPortrait(innerWidth, innerHeight), dismissed })
    showing = show
    el.style.display = show ? 'flex' : 'none'
  }
  rotate.addEventListener('click', () => {
    void lockLandscape().then((ok) => {
      if (!ok) {
        rotate.remove()
        body.textContent = 'This browser cannot turn the page. Turn the phone sideways, or stay upright.'
      }
      update()
    })
  })
  stay.addEventListener('click', () => {
    dismissed = true
    update()
  })
  addEventListener('resize', update)
  addEventListener('orientationchange', update)
  const offRoute = host.onRouteChange(update)
  update()
  return () => {
    removeEventListener('resize', update)
    removeEventListener('orientationchange', update)
    offRoute()
    showing = false
    el.remove()
  }
}
