/**
 * Which open layer a key press belongs to (STATE Broken 2026-12-03: the melody keyboard's number keys shadowed a
 * dialog presented over it). The topmost owner takes the press, the same rule `escape.ts` applies to Escape:
 *   1. an open choice dialog: a question waits for its answer (1–n), every key is its own;
 *   2. an open melody keyboard: the note rows, Enter / Backspace / `/`, its toggle;
 *   3. otherwise the scene (movement and the bound actions).
 * A dialog can only open over the keyboard, never the other way: while a dialog is open the toggle key is the
 * dialog's too.
 */
export type KeyOwner = 'dialog' | 'melody' | 'scene'

export interface OpenLayers {
  dialogOpen: boolean
  melodyOpen: boolean
}

export function keyOwner(s: OpenLayers): KeyOwner {
  if (s.dialogOpen) return 'dialog'
  if (s.melodyOpen) return 'melody'
  return 'scene'
}
