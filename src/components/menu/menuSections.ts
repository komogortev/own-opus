/**
 * Folded menu sections (owner 2026-12-03: "menu can benefit from optimization folding related sections").
 *
 * A scene's action list declares its sections: each `SceneAction` may carry a `group` (Travel, Episodes, NPCs …);
 * the menu shows one collapsible section per group, in the order the list first names it, and actions without a
 * group under "Actions". Every action lands in exactly one section, so nothing a scene offers drops out of reach.
 *
 * Open state: Scenes open by default, every other section shut (Dev scenes open when a dev scene is running). A
 * toggle is remembered per section id in localStorage, across scenes and reloads.
 */
import type { SceneAction } from '@/scenes/actions'

export const UNGROUPED = 'Actions'
export const SECTION_STORAGE_KEY = 'universe-spike.menu.sections'

export interface ActionSection {
  /** Section id = the group name; also the storage key and the title. */
  id: string
  actions: SceneAction[]
}

/** Groups in first-appearance order; ungrouped actions under `UNGROUPED`. */
export function groupActions(actions: readonly SceneAction[]): ActionSection[] {
  const sections = new Map<string, ActionSection>()
  for (const a of actions) {
    const id = a.group?.trim() || UNGROUPED
    let s = sections.get(id)
    if (!s) sections.set(id, (s = { id, actions: [] }))
    s.actions.push(a)
  }
  return [...sections.values()]
}

export type SectionState = Record<string, boolean>

/** Stored toggles; a missing, broken or foreign value reads as none stored. */
export function loadSectionState(storage: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage): SectionState {
  try {
    const raw = storage?.getItem(SECTION_STORAGE_KEY)
    const v: unknown = raw ? JSON.parse(raw) : null
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
    const out: SectionState = {}
    for (const [k, b] of Object.entries(v)) if (typeof b === 'boolean') out[k] = b
    return out
  } catch {
    return {}
  }
}

export function saveSectionState(state: SectionState, storage: Pick<Storage, 'setItem'> | undefined = globalThis.localStorage): void {
  try {
    storage?.setItem(SECTION_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Storage full or blocked: the toggle still applies for this session.
  }
}

/** A section's open state: the stored toggle if any, else its default. */
export function sectionOpen(state: SectionState, id: string, fallback: boolean): boolean {
  return state[id] ?? fallback
}
