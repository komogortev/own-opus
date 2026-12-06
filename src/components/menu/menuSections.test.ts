/**
 * Folded menu sections + Escape routing. House rule: each check first runs against a planted defect and must fail there.
 */
import { describe, expect, it } from 'vitest'
import type { SceneAction } from '@/scenes/actions'
import { routeEscape } from '@/input/escape'
import { UNGROUPED, groupActions, loadSectionState, saveSectionState, sectionOpen, SECTION_STORAGE_KEY, type ActionSection } from './menuSections'

const act = (id: string, group?: string): SceneAction => ({ id, label: id, group, run: () => {} })
const ids = (s: ActionSection[]) => s.flatMap((x) => x.actions.map((a) => a.id)).sort()

describe('groupActions: every action in exactly one section', () => {
  const list = [act('tour', 'View'), act('deck-0', 'Travel'), act('loose'), act('deck-1', 'Travel'), act('ceiling', 'View')]
  const allOnce = (f: (l: SceneAction[]) => ActionSection[]) => JSON.stringify(ids(f(list))) === JSON.stringify(list.map((a) => a.id).sort())

  it('planted defect first: dropping ungrouped actions loses one from the menu', () => {
    const dropUngrouped = (l: SceneAction[]) => groupActions(l.filter((a) => a.group))
    expect(allOnce(dropUngrouped)).toBe(false)
  })

  it('keeps every action once, sections in first-appearance order, ungrouped under Actions', () => {
    const s = groupActions(list)
    expect(allOnce(groupActions)).toBe(true)
    expect(s.map((x) => x.id)).toEqual(['View', 'Travel', UNGROUPED])
    expect(s[1].actions.map((a) => a.id)).toEqual(['deck-0', 'deck-1'])
  })

  it('a blank group reads as ungrouped', () => {
    expect(groupActions([act('a', '  ')]).map((x) => x.id)).toEqual([UNGROUPED])
  })
})

describe('section open state in storage', () => {
  const mem = () => {
    const m = new Map<string, string>()
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }
  }

  it('round-trips a toggle; a section never toggled falls back to its default', () => {
    const s = mem()
    saveSectionState({ Travel: true, Scenes: false }, s)
    const st = loadSectionState(s)
    expect(sectionOpen(st, 'Travel', false)).toBe(true)
    expect(sectionOpen(st, 'Scenes', true)).toBe(false)
    expect(sectionOpen(st, 'NPCs', false)).toBe(false)
  })

  it('broken or foreign stored values read as nothing stored', () => {
    for (const raw of ['{', '[true]', '"x"', '{"Travel":"yes","View":true}']) {
      const s = mem()
      s.m.set(SECTION_STORAGE_KEY, raw)
      const st = loadSectionState(s)
      expect(st.Travel).toBeUndefined()
      if (raw.includes('View')) expect(st.View).toBe(true)
    }
  })
})

describe('routeEscape: the topmost owner takes Escape', () => {
  const scene = (holds: boolean) => {
    const calls: number[] = []
    return { calls, handleEscape: () => (calls.push(1), holds) }
  }

  it('planted defect first: a router that ignores the scene opens the menu over an open dialog', () => {
    const naive = (menuOpen: boolean) => (menuOpen ? 'close-menu' : 'open-menu')
    expect(naive(false)).not.toBe(routeEscape(false, scene(true)))
  })

  it('menu open → closes it, without asking the scene', () => {
    const s = scene(true)
    expect(routeEscape(true, s)).toBe('close-menu')
    expect(s.calls).toHaveLength(0)
  })

  it('scene holds it (open keyboard / dialog) → the menu stays shut', () => {
    expect(routeEscape(false, scene(true))).toBe('scene')
  })

  it('scene does not hold it, or has no handler → the menu opens', () => {
    expect(routeEscape(false, scene(false))).toBe('open-menu')
    expect(routeEscape(false, {})).toBe('open-menu')
    expect(routeEscape(false, null)).toBe('open-menu')
  })
})
