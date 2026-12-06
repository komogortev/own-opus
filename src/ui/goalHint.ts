/**
 * His current goal, one line at the top left, under the menu bar (owner playthrough 2026-12-05, O96; ledger Q53 `[assumed]`): the game
 * shows goals nowhere else. Hidden while he has none. Look and corner `[proposal]`.
 */
const REFRESH_MS = 500

export function mountGoalHint(container: HTMLElement, goal: () => string | null | undefined): () => void {
  const el = document.createElement('div')
  el.dataset.testid = 'goal-hint'
  el.style.cssText =
    'position:absolute;left:12px;top:48px;max-width:46vw;padding:5px 12px;border-radius:8px;pointer-events:none;z-index:13;' +
    'background:rgba(9,9,11,.55);border:1px solid rgba(251,191,36,.35);color:#f4f4f5;font:500 15px system-ui,sans-serif'
  const draw = () => {
    const g = goal()
    el.style.display = g ? '' : 'none'
    const text = g ? `Goal: ${g}` : ''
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
