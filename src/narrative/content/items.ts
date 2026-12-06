/**
 * Items he can inspect (owner playthrough 2026-12-05, O90 O91; ledger Q50 `[assumed]`: the dialog panel shows the item's
 * name and a line of text now, a 3D focus view later). The Zoo note on the stop button is the first such item; the
 * things the visitors drop are the rest. Keys are the drop kinds' ids (`episodes/zooDrops.ts` DROP_KINDS) plus the note.
 */
import { DROP_TEXTS } from './endBeats'

export interface Item {
  /** Shown as the dialog's speaker line (the title). */
  name: string
  /** What he sees on it. */
  text: string
  /** The one option that puts the dialog away. */
  close?: string
}

/** The note on the Zoo's stop button (O34, O90): read before the button does anything. */
export const ZOO_NOTE = 'zoo-note'

export const ITEMS: Readonly<Record<string, Item>> = {
  // O34: the meeting's format agreed yesterday; a safe way to meet people of today (the note does not say he is the
  // exhibit); if it feels wrong, press the button: nobody else comes in, the people inside leave, the doors close.
  [ZOO_NOTE]: {
    name: 'A note taped to the button',
    text:
      'As agreed yesterday: this morning the public may come and look in, a quiet way to meet people of today. ' +
      'The glass keeps you safe; you need not speak to anyone. If it feels wrong at any time, press this button: ' +
      'nobody else comes in, the people inside leave, and the doors close for the day. — I. B.',
    close: 'Leave it on the button',
  },
  wrapper: { name: 'A sweet wrapper', text: 'Gold foil, licked clean, folded into a tiny fan by someone with time on their hands.' },
  coin: { name: 'A coin', text: 'A coin he does not know: a face he does not know on one side, a number on the other. Still warm.' },
  flower: { name: 'A flower', text: 'A carnation, the stem cut short, the kind sold by the lift. Somebody threw it to him on purpose.' },
  note: { name: DROP_TEXTS.note.speaker, text: DROP_TEXTS.note.text },
  // Q23's Recommended (the ticket stub carries the exhibit hint); the rest of the catalog is still open.
  ticket: { name: 'A ticket stub', text: 'Torn in half. "ADMIT ONE · Deck 1 viewing · The Living Exhibit". The rest is a stamp and a time.' },
}
