/**
 * Key bindings for the station game (owner 2026-12-03: "we need key binding settings menu").
 *
 * One table of actions with default keys; the player's overrides persist in localStorage and the Station scene reads
 * them on every key press, so a change in Settings applies without a reload. Keys are layout keys (`layoutKey`): the
 * physical key for letters and digits (KeyZ → z), so Shift, Caps Lock and non-Latin layouts press the same action.
 *
 * Fixed, not bindable: Escape (the menu), 0–9 (dialog answers 1–n; deck jumps 0–3 in the free scene), and the melody
 * keyboard's own keys while it is open (Enter, Backspace, `/`). The melody toggle may not be a note key, or the open
 * keyboard would play it instead of closing.
 */
import { QWERTY_TWO_OCTAVES } from '@/narrative/melody'

export type ActionId =
  | 'forward' | 'back' | 'left' | 'right'
  | 'turnLeft' | 'turnRight' | 'tiltUp' | 'tiltDown'
  | 'run' | 'jump'
  | 'interact' | 'meditate' | 'melody' | 'cassettePlay' | 'cassetteRewind' | 'dialogHistory'
  | 'tour' | 'ceiling' | 'hoverLook'
  | 'nextEpisode' | 'crowdSpeed' | 'visitors'

export type ActionGroup = 'Move' | 'Look' | 'Act' | 'View' | 'Dev'

export interface ActionDef {
  id: ActionId
  label: string
  group: ActionGroup
  key: string
}

export const ACTIONS: readonly ActionDef[] = [
  { id: 'forward', label: 'Walk forward', group: 'Move', key: 'w' },
  { id: 'back', label: 'Walk back', group: 'Move', key: 's' },
  { id: 'left', label: 'Strafe left', group: 'Move', key: 'a' },
  { id: 'right', label: 'Strafe right', group: 'Move', key: 'd' },
  { id: 'run', label: 'Run (hold)', group: 'Move', key: 'shift' },
  { id: 'jump', label: 'Jump', group: 'Move', key: ' ' },
  { id: 'turnLeft', label: 'Turn left', group: 'Look', key: 'arrowleft' },
  { id: 'turnRight', label: 'Turn right', group: 'Look', key: 'arrowright' },
  { id: 'tiltUp', label: 'Look up', group: 'Look', key: 'arrowup' },
  { id: 'tiltDown', label: 'Look down', group: 'Look', key: 'arrowdown' },
  { id: 'interact', label: 'Talk / use (in reach)', group: 'Act', key: 'e' },
  { id: 'meditate', label: 'Meditate (an hour passes)', group: 'Act', key: 'm' },
  { id: 'melody', label: 'Melody keyboard open / close', group: 'Act', key: 'k' },
  { id: 'cassettePlay', label: 'Cassette play / stop', group: 'Act', key: 'p' },
  { id: 'cassetteRewind', label: 'Cassette rewind', group: 'Act', key: 'r' },
  { id: 'dialogHistory', label: 'Dialogue history show / hide', group: 'Act', key: 'h' },
  { id: 'tour', label: 'Scripted tour', group: 'View', key: 't' },
  { id: 'ceiling', label: 'Top-floor ceiling see-through', group: 'View', key: 'c' },
  { id: 'hoverLook', label: 'Look by mouse hover', group: 'View', key: 'l' },
  { id: 'nextEpisode', label: 'Skip to the next episode', group: 'Dev', key: 'n' },
  { id: 'crowdSpeed', label: 'Crowd speed ×4 / ×1', group: 'Dev', key: 'f' },
  { id: 'visitors', label: '10 visitors arrive', group: 'Dev', key: 'v' },
]

export const ACTION_GROUPS: readonly ActionGroup[] = ['Move', 'Look', 'Act', 'View', 'Dev']

/** Keys no action may take (see the file header). */
export const RESERVED_KEYS: ReadonlySet<string> = new Set(['escape', 'enter', 'backspace', '/', 'tab', ...'0123456789'])

export const STORAGE_KEY = 'universe.keybindings.v1'

/** The subset of a KeyboardEvent `layoutKey` reads. */
export interface KeyLikeCode {
  key: string
  code?: string
}

/**
 * The layout key an event stands for. Prefers the physical `code` (KeyZ → z, Digit2 → 2), so Shift (`@` for 2),
 * Caps Lock and non-Latin layouts (Cyrillic `я` on KeyZ) still press the same key; falls back to `key`.
 */
export function layoutKey(e: KeyLikeCode): string {
  const m = /^(?:Key([A-Z])|Digit([0-9]))$/.exec(e.code ?? '')
  if (m) return (m[1] ?? m[2]).toLowerCase()
  return e.key.toLowerCase()
}

const NAMES: Readonly<Record<string, string>> = {
  ' ': 'Space', shift: 'Shift', control: 'Ctrl', alt: 'Alt', meta: 'Meta', capslock: 'Caps Lock',
  arrowleft: '←', arrowright: '→', arrowup: '↑', arrowdown: '↓',
}

/** How a key is shown: letters upper-case, named keys by name. */
export function keyLabel(key: string): string {
  if (NAMES[key]) return NAMES[key]
  if (key.length === 1) return key.toUpperCase()
  return key.charAt(0).toUpperCase() + key.slice(1)
}

export type BindResult =
  | { ok: true; swapped?: ActionId }
  | { ok: false; reason: string }

export interface BindingStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

const DEFAULTS: Readonly<Record<ActionId, string>> = Object.fromEntries(ACTIONS.map((a) => [a.id, a.key])) as Record<ActionId, string>

export class KeyBindings {
  private map: Record<ActionId, string> = { ...DEFAULTS }
  private readonly listeners = new Set<() => void>()

  constructor(private readonly storage?: BindingStorage) {
    this.load()
  }

  /** The key bound to an action. */
  get(action: ActionId): string {
    return this.map[action]
  }

  /** The action a key presses, if any. */
  action(key: string): ActionId | undefined {
    for (const a of ACTIONS) if (this.map[a.id] === key) return a.id
    return undefined
  }

  /** Every action → key (a copy). */
  all(): Readonly<Record<ActionId, string>> {
    return { ...this.map }
  }

  isDefault(action: ActionId): boolean {
    return this.map[action] === DEFAULTS[action]
  }

  /**
   * Binds `key` to `action`. A key another action holds is swapped: that action takes this one's old key, so no
   * action is ever left without a key. Reserved keys, and a note key for the melody toggle, are refused.
   */
  set(action: ActionId, rawKey: string): BindResult {
    const key = rawKey.toLowerCase()
    if (RESERVED_KEYS.has(key)) return { ok: false, reason: `${keyLabel(key)} is fixed (menu, dialog answers or decks)` }
    if (action === 'melody' && QWERTY_TWO_OCTAVES[key] !== undefined)
      return { ok: false, reason: `${keyLabel(key)} plays a note on the melody keyboard, so it could not close it` }
    const old = this.map[action]
    if (old === key) return { ok: true }
    const other = this.action(key)
    if (other === 'melody' && QWERTY_TWO_OCTAVES[old] !== undefined)
      return { ok: false, reason: `${keyLabel(key)} closes the melody keyboard; its swap key ${keyLabel(old)} is a note key` }
    this.map[action] = key
    if (other) this.map[other] = old
    this.save()
    return other ? { ok: true, swapped: other } : { ok: true }
  }

  reset(): void {
    this.map = { ...DEFAULTS }
    this.storage?.removeItem(STORAGE_KEY)
    this.emit()
  }

  /** Called after every change; returns the unsubscribe. */
  subscribe(fn: () => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  /** Only the overrides are stored, so a later default change still reaches untouched actions. */
  private save(): void {
    const over: Partial<Record<ActionId, string>> = {}
    for (const a of ACTIONS) if (this.map[a.id] !== DEFAULTS[a.id]) over[a.id] = this.map[a.id]
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(over))
    } catch {
      // storage full or blocked: the binding still holds for this page
    }
    this.emit()
  }

  /** Reads stored overrides; an unknown action, a reserved key or a duplicate key drops the stored map (defaults win). */
  private load(): void {
    let raw: string | null = null
    try {
      raw = this.storage?.getItem(STORAGE_KEY) ?? null
    } catch {
      return
    }
    if (!raw) return
    try {
      const over = JSON.parse(raw) as Record<string, unknown>
      const next: Record<ActionId, string> = { ...DEFAULTS }
      for (const [id, key] of Object.entries(over)) {
        if (!(id in DEFAULTS) || typeof key !== 'string' || RESERVED_KEYS.has(key)) throw new Error('bad binding')
        next[id as ActionId] = key
      }
      if (new Set(Object.values(next)).size !== ACTIONS.length) throw new Error('duplicate key')
      if (QWERTY_TWO_OCTAVES[next.melody] !== undefined) throw new Error('melody toggle on a note key')
      this.map = next
    } catch {
      this.storage?.removeItem(STORAGE_KEY)
    }
  }

  private emit(): void {
    for (const fn of this.listeners) fn()
  }
}

const browserStorage = (): BindingStorage | undefined => {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage
  } catch {
    return undefined
  }
}

/** The app's bindings: Settings writes them, the Station scene and the melody keyboard read them. */
export const keyBindings = new KeyBindings(browserStorage())
