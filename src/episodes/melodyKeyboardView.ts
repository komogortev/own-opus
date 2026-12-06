/**
 * Melody keyboard screen: a plain-DOM overlay (the Station scene's HUD pattern) over `MelodyKeyboard`. Two octaves
 * drawn as a piano, lower row (C4) left of the upper row (C5), each key labelled with its QWERTY key and note name;
 * held keys light up. Hidden while closed.
 */
import type { NarrativeState } from '@/narrative/store'
import { MelodyKeyboard } from './melodyKeyboard'
import { keyLabel } from '@/input/keyBindings'

const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
export const noteName = (p: number) => `${NAMES[p % 12]}${Math.floor(p / 12) - 1}`

/** One octave as [white keys, black keys with the white index they sit after]. */
const OCTAVES: { whites: string; blacks: [string, number][] }[] = [
  { whites: 'zxcvbnm', blacks: [['s', 0], ['d', 1], ['g', 3], ['h', 4], ['j', 5]] },
  { whites: 'qwertyu', blacks: [['2', 0], ['3', 1], ['5', 3], ['6', 4], ['7', 5]] },
]

/** Shown after an Enter that would replace a saved melody with silence `[proposal]`. */
export const CONFIRM_SILENCE_LINE = 'This take is empty. Enter again: replace your melody with silence · Backspace: keep the melody'

const W = 34
const H = 120

export interface MelodyKeyboardMount {
  keyboard: MelodyKeyboard
  dispose(): void
}

export function mountMelodyKeyboard(
  container: HTMLElement,
  opts: { state: () => NarrativeState | undefined; onOpen?: () => void; onNote?: (pitch: number, on: boolean) => void; outranked?: () => boolean },
): MelodyKeyboardMount {
  const panel = document.createElement('div')
  panel.dataset.testid = 'melody-keyboard'
  panel.style.cssText =
    'position:absolute;left:50%;top:52px;transform:translateX(-50%);padding:12px 14px;border-radius:10px;display:none;' +
    'font:11px/1.45 ui-monospace,monospace;color:#e4e4e7;background:rgba(9,9,11,.82);border:1px solid rgba(255,255,255,.15);' +
    'pointer-events:none;user-select:none;z-index:5'
  const title = document.createElement('div')
  title.style.cssText = 'margin-bottom:8px;font-size:12px;color:#fafafa;display:flex;justify-content:space-between;align-items:center'
  title.append('Melody keyboard')
  // Owner playthrough 2026-12-04 ("how do I get out?", twice): a button he can click; the pointer may be locked and the
  // browser takes the first Escape to release it, so a key alone is not enough. `[proposal]` wording.
  const closeBtn = document.createElement('button')
  closeBtn.dataset.testid = 'melody-close'
  closeBtn.textContent = '✕ Close'
  closeBtn.style.cssText =
    'pointer-events:auto;cursor:pointer;margin-left:16px;padding:2px 10px;border-radius:6px;font:600 12px system-ui,sans-serif;' +
    'color:#09090b;background:#f59e0b;border:0'
  title.append(closeBtn)
  const piano = document.createElement('div')
  piano.style.cssText = `position:relative;height:${H}px;width:${W * 14}px`
  const status = document.createElement('div')
  status.style.cssText = 'margin-top:8px;white-space:pre'
  const legend = document.createElement('div')
  legend.dataset.testid = 'melody-legend'
  legend.style.cssText = 'margin-top:4px;white-space:pre;opacity:.8'
  panel.append(title, piano, status, legend)
  container.appendChild(panel)

  const els = new Map<string, HTMLDivElement>()
  const keyEl = (k: string, pitch: number, black: boolean, left: number) => {
    const el = document.createElement('div')
    el.dataset.key = k
    el.style.cssText =
      `position:absolute;left:${left}px;top:0;box-sizing:border-box;display:flex;flex-direction:column;justify-content:flex-end;` +
      `align-items:center;padding-bottom:4px;border-radius:0 0 4px 4px;transition:background .04s;` +
      (black
        ? `width:${W * 0.62}px;height:${H * 0.6}px;z-index:2;border:1px solid #000;font-size:10px`
        : `width:${W}px;height:${H}px;z-index:1;border:1px solid #52525b`)
    el.innerHTML = `<b style="font-size:13px">${k.toUpperCase()}</b><span style="opacity:.7">${noteName(pitch)}</span>`
    piano.appendChild(el)
    els.set(k, el)
  }

  const keyboard = new MelodyKeyboard({
    state: opts.state,
    onOpen: opts.onOpen,
    onNote: opts.onNote,
    outranked: opts.outranked,
    onChange: () => draw(),
  })
  closeBtn.addEventListener('click', () => keyboard.close())
  OCTAVES.forEach((o, oi) => {
    o.whites.split('').forEach((k, i) => keyEl(k, keyboard.keymap[k], false, (oi * 7 + i) * W))
    for (const [k, after] of o.blacks) keyEl(k, keyboard.keymap[k], true, (oi * 7 + after + 1) * W - W * 0.31)
  })

  function draw(): void {
    panel.style.display = keyboard.isOpen ? 'block' : 'none'
    const held = new Set(keyboard.held())
    for (const [k, el] of els) {
      const black = el.style.zIndex === '2'
      el.style.background = held.has(k) ? '#f59e0b' : black ? '#18181b' : '#f4f4f5'
      el.style.color = held.has(k) ? '#09090b' : black ? '#e4e4e7' : '#27272a'
    }
    const take = keyboard.take()
    const last = keyboard.lastSaved
    const saved = !last ? '—' : last.silenceS ? `silence, ${last.silenceS} s` : `${last.count} notes (${last.mode})`
    status.textContent = [
      `take ${take.length} notes   held ${[...held].map((k) => noteName(keyboard.keymap[k])).join(' ') || '—'}   last saved ${saved}`,
      ...(keyboard.confirmingSilence ? [CONFIRM_SILENCE_LINE] : []),
    ].join('\n')
    // Two short lines (owner 2026-12-04: "oh my god, that's so much"); `[proposal]` wording.
    legend.textContent = [
      'Enter record onto the tape · Backspace clear',
      `${keyLabel(keyboard.toggleKey)} or ✕ close · P plays it, next to the player`,
    ].join('\n')
  }
  draw()

  return {
    keyboard,
    dispose: () => {
      keyboard.close()
      panel.remove()
    },
  }
}
