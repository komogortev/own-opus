/**
 * The player's clock (owner playthrough 2026-12-04: "the player UI needs a digital clock, bottom left or right, not too
 * small, game-sized, about 3 % of the screen"): the station time as the world keeps it (`episodes/stationClock.ts`),
 * so he can see how long he has roamed and when the shifts change. Look and corner `[proposal]`.
 */
/** His goal line (O96) is the HUD's other always-on corner; mounted beside the clock. */
export { mountGoalHint } from './goalHint'

const REFRESH_MS = 500

export function mountPlayerClock(container: HTMLElement, clock: { label(): string }): () => void {
  const el = document.createElement('div')
  el.dataset.testid = 'player-clock'
  el.style.cssText =
    'position:absolute;right:20px;bottom:18px;padding:6px 14px;border-radius:10px;pointer-events:none;z-index:13;' +
    'background:rgba(9,9,11,.6);border:1px solid rgba(255,255,255,.18);color:#f4f4f5;' +
    'font-family:ui-monospace,monospace;font-weight:600;letter-spacing:.04em'
  el.style.fontSize = '22px'
  const draw = () => {
    const text = clock.label()
    if (el.textContent !== text) el.textContent = text
  }
  draw()
  container.appendChild(el)
  const timer = setInterval(draw, REFRESH_MS)
  return () => {
    clearInterval(timer)
    el.remove()
  }
}
