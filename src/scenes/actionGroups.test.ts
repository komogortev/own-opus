// @vitest-environment happy-dom
/**
 * The scenes' own action lists (unmounted modules: labels read their idle state). Every action declares its menu
 * section, and the Station scene holds Escape while its melody keyboard or choice dialog is open.
 * Known negatives: run against main before the groups and `handleEscape` existed, both blocks failed.
 */
import { describe, expect, it } from 'vitest'
import { StationModule } from '@/modules/StationModule'
import { PlayboxModule } from '@/modules/PlayboxModule'
import { SurfaceModule } from '@/modules/SurfaceModule'
import { groupActions } from '@/components/menu/menuSections'
import { routeEscape } from '@/input/escape'
import { ChoiceDialog } from '@/episodes/choiceDialog'

const scenes = {
  station: () => new StationModule(),
  playbox: () => new PlayboxModule(),
  surface: () => new SurfaceModule(),
}

describe('scene action lists declare their menu sections', () => {
  for (const [name, make] of Object.entries(scenes)) {
    it(`${name}: every action carries a group, and grouping keeps them all`, () => {
      const list = make().actions()
      expect(list.length).toBeGreaterThan(0)
      expect(list.filter((a) => !a.group).map((a) => a.id)).toEqual([])
      expect(groupActions(list).reduce((n, s) => n + s.actions.length, 0)).toBe(list.length)
    })
  }

  it('station: the sections the owner named (Travel, Episodes, NPCs, View)', () => {
    const groups = groupActions(new StationModule().actions()).map((s) => s.id)
    expect(groups).toEqual(expect.arrayContaining(['Travel', 'Episodes', 'NPCs', 'View']))
  })

  it('station capture beat (Q65): once he is frozen the menu offers no scene action (no teleport, tour or restart); KNOWN NEGATIVE: unfrozen it does', () => {
    const with_ = (frozen: boolean) => (Object.assign(new StationModule(), { input: { frozen } }) as unknown as StationModule).actions()
    expect(with_(false).map((a) => a.id)).toEqual(expect.arrayContaining(['deck-0', 'tour', 'episode-next']))
    expect(with_(true)).toEqual([])
  })
})

describe('station: an open keyboard or dialog keeps Escape', () => {
  type Inner = { melody?: { isOpen: boolean; close(): void }; dialog?: { open: boolean; handleKey?(k: string): boolean } }
  const station = (inner: Inner) => Object.assign(new StationModule(), inner) as unknown as StationModule

  it('nothing open → the menu opens', () => {
    expect(routeEscape(false, station({ dialog: { open: false } }))).toBe('open-menu')
  })

  it('melody keyboard open → it closes, the menu stays shut', () => {
    let closed = 0
    const m = station({ melody: { isOpen: true, close: () => closed++ }, dialog: { open: false } })
    expect(routeEscape(false, m)).toBe('scene')
    expect(closed).toBe(1)
  })

  it('choice dialog open → it stays open, the menu stays shut', () => {
    const dialog = new ChoiceDialog({ submit: () => {} })
    dialog.present({ choiceId: 'pt:bed', speakerId: 'Bed', prompt: 'Go to sleep?', options: [{ index: 0, text: 'Yes' }, { index: 1, text: 'No' }] })
    expect(routeEscape(false, station({ dialog }))).toBe('scene')
    expect(dialog.open).toBe(true)
  })

  it('dialog over an open keyboard → the dialog (topmost) keeps Escape; the keyboard stays open under it', () => {
    let closed = 0
    const dialog = new ChoiceDialog({ submit: () => {} })
    dialog.present({ choiceId: 'pt:bed', speakerId: 'Bed', prompt: 'Go to sleep?', options: [{ index: 0, text: 'Yes' }, { index: 1, text: 'No' }] })
    const m = station({ melody: { isOpen: true, close: () => closed++ }, dialog })
    expect(routeEscape(false, m)).toBe('scene')
    expect(closed).toBe(0)
    expect(dialog.open).toBe(true)
  })

  it('O91: an inspected item (one option) is put away by Escape; the menu stays shut', () => {
    const dialog = new ChoiceDialog({ submit: () => {} })
    dialog.present({ choiceId: 'item:coin', speakerId: 'A coin', prompt: 'A coin.', options: [{ index: 0, text: 'Put it away' }] })
    expect(routeEscape(false, station({ dialog }))).toBe('scene')
    expect(dialog.open).toBe(false)
  })
})
