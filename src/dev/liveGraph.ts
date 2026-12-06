/**
 * Live layout (owner 2026-12-05, dev only): which modules a station edit refreshes. Pure over a module-graph shape, so
 * the Vite plugin (`vite-plugins/liveLayout.ts`) and its test share it.
 *
 * The rule: walk up from the changed files through their importers, never past the station scene (`root`) and never
 * into the app shell (router, stores, scene registry, Vue components, `main.ts`, the live entry itself); keep only the
 * modules the scene itself reaches. Those get a fresh copy when the scene is imported again; everything else (the
 * router, settings and other singletons) stays the same instance, so the shell keeps running around the new station.
 */
export interface LiveGraphNode {
  id: string | null
  importers: Set<LiveGraphNode>
  importedModules: Set<LiveGraphNode>
}

const isVue = (n: LiveGraphNode) => /\.vue($|\?)/.test(n.id ?? '')

/**
 * App-shell modules a live rebuild never refreshes: the shell itself, and any module a Vue component imports (a
 * singleton the menu panels share with the scene, e.g. `timeSettings`, `keyBindings`: a fresh copy would cut the
 * running station off from Settings). An edit that only such a module carries reaches the station at the next reload.
 */
export function isLiveShell(n: LiveGraphNode): boolean {
  const id = (n.id ?? '').replace(/\\/g, '/')
  return (
    !id ||
    id.includes('/node_modules/') ||
    isVue(n) ||
    [...n.importers].some(isVue) ||
    /\/src\/(router|stores)\//.test(id) ||
    /\/src\/scenes\/registry\.ts$/.test(id) ||
    /\/src\/main\.ts$/.test(id) ||
    /\/src\/liveLayout\.ts$/.test(id)
  )
}

/** The modules to refresh for `changed`, or null when the station scene does not import any of them (normal HMR). */
export function liveInvalidationSet<N extends LiveGraphNode>(changed: Iterable<N>, root: N, shell: (n: N) => boolean): Set<N> | null {
  const reach = new Set<N>([root])
  for (const queue = [root]; queue.length; ) {
    // The scene imports the router back (end card): the walk stops at the shell, or it would reach the whole app.
    for (const m of queue.pop()!.importedModules as Set<N>) if (!reach.has(m) && !shell(m)) (reach.add(m), queue.push(m))
  }
  const starts = [...changed].filter((m) => reach.has(m) && !shell(m))
  if (!starts.length) return null
  const out = new Set<N>()
  for (const queue = [...starts]; queue.length; ) {
    const m = queue.pop()!
    if (out.has(m) || shell(m) || !reach.has(m)) continue
    out.add(m)
    if (m !== root) queue.push(...(m.importers as Set<N>))
  }
  out.add(root)
  return out
}
