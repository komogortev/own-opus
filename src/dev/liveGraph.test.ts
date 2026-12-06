import { describe, expect, it } from 'vitest'
import { isLiveShell, liveInvalidationSet, type LiveGraphNode } from './liveGraph'

/** A tiny module graph: `edges` are importer → imported. */
function graph(edges: [string, string][]): Map<string, LiveGraphNode> {
  const nodes = new Map<string, LiveGraphNode>()
  const node = (id: string) => {
    let n = nodes.get(id)
    if (!n) nodes.set(id, (n = { id, importers: new Set(), importedModules: new Set() }))
    return n
  }
  for (const [from, to] of edges) {
    node(from).importedModules.add(node(to))
    node(to).importers.add(node(from))
  }
  return nodes
}

const ROOT = '/p/src/modules/StationModule.ts'
// The real shape: the registry imports the scene, the scene imports the router back (end card), the layer imports the
// layout, a game system imports the layout too, and a settings singleton sits beside the chain.
const G = graph([
  ['/p/src/main.ts', '/p/src/router/index.ts'],
  ['/p/src/router/index.ts', '/p/src/views/GameView.vue'],
  ['/p/src/views/GameView.vue', '/p/src/stores/scenes.ts'],
  ['/p/src/stores/scenes.ts', '/p/src/scenes/registry.ts'],
  ['/p/src/scenes/registry.ts', ROOT],
  [ROOT, '/p/src/router/index.ts'],
  [ROOT, '/p/src/station/StationLayer.ts'],
  [ROOT, '/p/src/game/zooDay.ts'],
  [ROOT, '/p/src/universe/timeSettings.ts'],
  ['/p/src/station/StationLayer.ts', '/p/src/station/sectorLayout.ts'],
  ['/p/src/game/zooDay.ts', '/p/src/station/sectorLayout.ts'],
  ['/p/src/station/sectorLayout.ts', '/p/src/station/pavilions.ts'],
  ['/p/src/scenes/registry.ts', '/p/src/modules/PlayboxModule.ts'],
  // A settings singleton the menu panel shares with the scene, and the profile data under it.
  ['/p/src/components/menu/TimeSettingsPanel.vue', '/p/src/universe/timeSettings.ts'],
  ['/p/src/universe/timeSettings.ts', '/p/src/universe/profiles.ts'],
])
const n = (id: string) => G.get(id)!

describe('live layout: which modules a station edit refreshes', () => {
  it('a pavilion edit refreshes its chain up to the scene, and nothing above or beside it', () => {
    const set = liveInvalidationSet([n('/p/src/station/pavilions.ts')], n(ROOT), isLiveShell)
    expect(set && [...set].map((m) => m.id).sort()).toEqual([
      ROOT,
      '/p/src/game/zooDay.ts',
      '/p/src/station/StationLayer.ts',
      '/p/src/station/pavilions.ts',
      '/p/src/station/sectorLayout.ts',
    ].sort())
  })

  it('never refreshes the router, the stores, the registry or a singleton beside the chain', () => {
    const ids = [...liveInvalidationSet([n('/p/src/station/sectorLayout.ts')], n(ROOT), isLiveShell)!].map((m) => m.id)
    for (const shell of ['/p/src/router/index.ts', '/p/src/stores/scenes.ts', '/p/src/scenes/registry.ts', '/p/src/main.ts', '/p/src/universe/timeSettings.ts'])
      expect(ids).not.toContain(shell)
  })

  it('a singleton a Vue panel shares with the scene keeps its one instance (review finding 2)', () => {
    const ids = [...(liveInvalidationSet([n('/p/src/universe/profiles.ts')], n(ROOT), isLiveShell) ?? [])].map((m) => m.id)
    expect(ids).not.toContain('/p/src/universe/timeSettings.ts')
  })

  it('a file the station scene does not import is left to normal HMR (null)', () => {
    expect(liveInvalidationSet([n('/p/src/modules/PlayboxModule.ts')], n(ROOT), isLiveShell)).toBeNull()
  })

  it('a Vue component, even one the scene reaches, is left to normal HMR (null)', () => {
    expect(liveInvalidationSet([n('/p/src/views/GameView.vue')], n(ROOT), isLiveShell)).toBeNull()
  })
})
