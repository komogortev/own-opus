/**
 * Scene actions: commands a scene offers to the global menu (teleport, time scale, toggles).
 * The menu reads them when it opens; a scene without actions shows none.
 */
export interface SceneAction {
  id: string
  label: string
  /**
   * The menu section this action folds into (Travel, Episodes, NPCs, View …); sections appear in the order the list
   * first names them, and an action without one lands under "Actions" (`src/components/menu/menuSections.ts`).
   */
  group?: string
  run(): void
}

export interface SceneActionProvider {
  actions(): SceneAction[]
}

export function isActionProvider(m: unknown): m is SceneActionProvider {
  return typeof (m as SceneActionProvider | null)?.actions === 'function'
}
