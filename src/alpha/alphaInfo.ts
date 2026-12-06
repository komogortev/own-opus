/**
 * What an alpha tester needs to see (A4, docs/ALPHA-GAP-2026-12-06.md): the title, the premise, the controls, the
 * build id and where to report. One place for the tester-facing constants, so the landing, the controls card and the
 * corner badge cannot drift apart.
 */
import { ACTIONS, keyLabel, type ActionId } from '@/input/keyBindings'

/** Owner-approved title (= the public repo name, 2026-12-06). */
export const GAME_TITLE = 'Own Opus'

/** Landing premise. `[proposal]`: wording awaits the owner's approval. */
export const PREMISE =
  'A copy of Wolfgang Amadeus Mozart wakes on an orbital station. The public comes up to see him: visitors, ' +
  'a concert, questions he cannot always answer. You walk the station beside him, and in the end you judge: ' +
  'is the copy his own person, or only a likeness of someone who died long ago?'

/** Where testers report. Default: the public repo's issues (owner may pick another channel). */
export const FEEDBACK_URL = 'https://github.com/komogortev/own-opus/issues'

export const CONTROLS_SEEN_KEY = 'own-opus.controls-seen.v1'

export interface ControlsRow {
  label: string
  key: string
}
export interface ControlsGroup {
  group: string
  rows: ControlsRow[]
}

/** The card's rows: every player action (Dev ones left out) with its current key, then the fixed keys and mouse. */
export function controlsCardRows(bound: Readonly<Record<ActionId, string>>): ControlsGroup[] {
  const groups = new Map<string, ControlsRow[]>()
  for (const a of ACTIONS) {
    if (a.group === 'Dev') continue
    let rows = groups.get(a.group)
    if (!rows) groups.set(a.group, (rows = []))
    rows.push({ label: a.label, key: keyLabel(bound[a.id]) })
  }
  const out = [...groups.entries()].map(([group, rows]) => ({ group, rows }))
  out.push({
    group: 'Fixed',
    rows: [
      { label: 'Menu (controls, settings, exit)', key: 'Esc' },
      { label: 'Dialogue answers', key: '1 – 9' },
      { label: 'Capture the mouse, then move to look', key: 'Click' },
    ],
  })
  return out
}

/** True until the player has dismissed the card once; a storage that cannot be read shows it. */
export function shouldShowControls(storage: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage): boolean {
  try {
    return !storage?.getItem(CONTROLS_SEEN_KEY)
  } catch {
    return true
  }
}

export function markControlsSeen(storage: Pick<Storage, 'setItem'> | undefined = globalThis.localStorage): void {
  try {
    storage?.setItem(CONTROLS_SEEN_KEY, '1')
  } catch {
    // Storage full or blocked: the card shows again next time, which is harmless.
  }
}

export interface BuildStamp {
  sha: string
  date: string
  dirty: boolean
}

/** "10f981d · 2026-12-06"; `+` marks a build from uncommitted changes; no git reads "local". */
export function formatBuildId(s: BuildStamp): string {
  const id = s.sha ? s.sha.slice(0, 7) + (s.dirty ? '+' : '') : 'local'
  return `${id} · ${s.date}`
}

/** This build's stamp, injected by Vite `define` (vite.config.ts → vite-plugins/buildStamp.ts). */
export const BUILD_ID = formatBuildId(__BUILD_STAMP__)
