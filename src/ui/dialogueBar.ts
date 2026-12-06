/**
 * The dialogue bar (dialogue pass 2026-12-05, Q63 taken as Recommended; owner: "Make it bigger, larger. Additional bar
 * at the bottom for the user UI instead of bubbles on top of NPCs"). One bar across the bottom of the screen carries
 * everything said to him: the open question (`ChoiceDialog.current`: speaker, the line, numbered options), else the
 * spoken line or passing bark (`DialogueLines`), and on a toggle the last few lines. It replaces the upper choice panel
 * and the bark toast.
 *
 * Kept from the choice panel: buttons never take focus (tabindex −1 + mousedown preventDefault: the station's keydown
 * handler ignores keys whose target is a button, so a focused button would swallow WASD after the dialog closed), and
 * the bar sits above the melody keyboard (z 5), so a question can open over it. Letterbox bars (`letterbox`) frame the
 * dialog camera's shots; the bar sits on the bottom one.
 */
import type { ChoiceDialog } from '@/episodes/choiceDialog'
import { keyBindings, keyLabel } from '@/input/keyBindings'
import type { DialogueLines } from './dialogueLines'

/** Type sizes, px (owner: "small text … make it bigger"; aimed at ~20–22 body, ~18 options, tuned by eye). */
export const BAR_TYPE = { speaker: 14, line: 22, option: 19, hint: 13, history: 15 } as const
/** Letterbox bar height, % of the view's height `[proposal]`. */
export const LETTERBOX_PCT = 8
/** Above the melody keyboard (5), the hint (14) and the clock (13); under the end card (20). */
export const BAR_Z = 16

/** Display name for a speaker id ('npc.handler' → 'handler'); a title passes through. */
const speakerName = (id: string) => id.replace(/^npc\./, '')

export interface DialogueBarMount {
  render(): void
  /** Shows or hides the history (the H key). */
  toggleHistory(): void
  readonly historyOpen: boolean
  /** The letterbox bars on or off (the dialog camera's shot). */
  letterbox(on: boolean): void
  dispose(): void
}

export function mountDialogueBar(container: HTMLElement, dialog: ChoiceDialog, lines: DialogueLines, opts: { speakerOf?: (id: string) => string } = {}): DialogueBarMount {
  const name = opts.speakerOf ?? speakerName
  const boxes = (['top', 'bottom'] as const).map((side) => {
    const b = document.createElement('div')
    b.dataset.testid = `letterbox-${side}`
    b.style.cssText = `position:absolute;left:0;right:0;${side}:0;height:${LETTERBOX_PCT}%;background:#000;pointer-events:none;z-index:${BAR_Z - 1};transform:scaleY(0);transform-origin:${side};transition:transform .45s ease`
    container.appendChild(b)
    return b
  })
  const root = document.createElement('div')
  root.dataset.testid = 'dialogue-bar'
  root.style.cssText =
    'position:absolute;left:50%;bottom:14px;transform:translateX(-50%);width:min(980px,max(62%,calc(100% - 360px)));box-sizing:border-box;padding:16px 26px 14px;' +
    `border-radius:12px;font:${BAR_TYPE.line}px/1.45 system-ui,sans-serif;color:#f4f4f5;background:rgba(9,9,11,.9);` +
    `border:1px solid rgba(255,255,255,.16);box-shadow:0 10px 36px rgba(0,0,0,.55);display:none;z-index:${BAR_Z}`
  container.appendChild(root)
  let historyOpen = false

  const el = (tag: string, css: string, text?: string) => {
    const e = document.createElement(tag)
    e.style.cssText = css
    if (text !== undefined) e.textContent = text
    return e
  }
  const noFocus = (b: HTMLButtonElement) => ((b.type = 'button'), (b.tabIndex = -1), b.addEventListener('mousedown', (e) => e.preventDefault()), b)

  const render = () => {
    const c = dialog.current
    const l = c ? null : lines.current
    root.replaceChildren()
    if (!c && !l && !historyOpen) {
      root.style.display = 'none'
      return
    }
    root.style.display = 'block'
    root.style.pointerEvents = c || historyOpen ? 'auto' : 'none'
    root.style.opacity = l?.kind === 'bark' ? '0.88' : '1'
    if (historyOpen) {
      const h = el('div', `max-height:34vh;overflow:auto;margin-bottom:10px;padding-bottom:8px;border-bottom:1px solid rgba(255,255,255,.12);font-size:${BAR_TYPE.history}px;line-height:1.4`)
      h.dataset.testid = 'dialogue-history'
      if (!lines.history.length) h.append(el('div', 'color:#71717a', 'Nothing said yet.'))
      for (const e of lines.history) {
        const row = el('div', e.mine ? 'margin:2px 0;color:#fde68a' : 'margin:2px 0;color:#d4d4d8')
        row.append(el('span', 'color:#a1a1aa;margin-right:8px', e.mine ? 'You' : name(e.speaker)), e.text)
        h.append(row)
      }
      root.append(h)
    }
    const head = el('div', `display:flex;justify-content:space-between;align-items:baseline;font-size:${BAR_TYPE.speaker}px;letter-spacing:.07em;text-transform:uppercase;color:#fbbf24;margin-bottom:4px`)
    head.dataset.testid = 'dialogue-speaker'
    head.append(c ? name(c.speakerId) + (dialog.queued ? `  ·  ${dialog.queued} more waiting` : '') : l ? name(l.speaker) : 'History')
    const hb = noFocus(document.createElement('button'))
    hb.dataset.testid = 'dialogue-history-toggle'
    hb.textContent = `${historyOpen ? 'Hide' : 'History'} (${keyLabel(keyBindings.get('dialogHistory'))})`
    hb.style.cssText = 'pointer-events:auto;font:12px system-ui,sans-serif;letter-spacing:0;text-transform:none;color:#a1a1aa;background:none;border:0;cursor:pointer;padding:0 0 0 12px'
    hb.addEventListener('click', () => toggleHistory())
    head.append(hb)
    root.append(head)
    if (c) {
      // N2 (owner 2026-12-05): a line keeps its paragraphs (blank lines); the bar grows with the text.
      const prompt = el('div', 'margin-bottom:10px;white-space:pre-line', c.prompt)
      prompt.dataset.testid = 'dialogue-line'
      root.append(prompt)
      c.options.forEach((o, i) => {
        const b = noFocus(document.createElement('button'))
        b.dataset.testid = `choice-option-${i + 1}`
        b.style.cssText =
          `display:flex;gap:12px;align-items:baseline;width:100%;text-align:left;margin:5px 0;padding:8px 12px;border-radius:7px;font:${BAR_TYPE.option}px/1.4 system-ui,sans-serif;` +
          'color:inherit;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);cursor:pointer'
        b.append(el('span', `font:${BAR_TYPE.option - 3}px ui-monospace,monospace;color:#fbbf24`, String(i + 1)), el('span', 'flex:1', o.text))
        if (o.stance) {
          const tag = el('span', 'font-size:13px;color:#fbbf24', o.stance)
          tag.dataset.testid = 'choice-stance'
          b.append(tag)
        }
        b.addEventListener('click', () => dialog.answer(i))
        root.append(b)
      })
      root.append(el('div', `margin-top:6px;font-size:${BAR_TYPE.hint}px;color:#71717a`, c.options.length === 1 ? `press 1, ${keyLabel(keyBindings.get('interact'))}, Enter or click` : `press 1–${c.options.length} or click`))
    } else if (l) {
      const a = lines.aside
      if (a) {
        const row = el('div', `margin-bottom:6px;font-size:${BAR_TYPE.history}px;color:#a1a1aa`)
        row.dataset.testid = 'dialogue-aside'
        row.append(el('span', 'margin-right:8px;text-transform:uppercase;letter-spacing:.06em;font-size:12px', name(a.speaker)), a.text)
        root.append(row)
      }
      const t = el('div', 'white-space:pre-line', l.text)
      t.dataset.testid = 'dialogue-line'
      root.append(t)
      if (l.kind === 'line') root.append(el('div', `margin-top:6px;text-align:right;font-size:${BAR_TYPE.hint}px;color:#71717a`, `${keyLabel(keyBindings.get('interact'))} / Space / Enter ▸`))
    }
  }

  const toggleHistory = () => {
    historyOpen = !historyOpen
    render()
  }

  return {
    render,
    toggleHistory,
    get historyOpen() {
      return historyOpen
    },
    letterbox(on) {
      for (const b of boxes) b.style.transform = on ? 'scaleY(1)' : 'scaleY(0)'
    },
    dispose: () => (root.remove(), boxes.forEach((b) => b.remove())),
  }
}
