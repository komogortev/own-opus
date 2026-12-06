/**
 * Opt-in developer switches in the page's address (`?hud`, `?debug`). The router drops the query on the way to /game,
 * so the address the document was loaded with counts too (the browser's navigation entry).
 */
/** A switch's value (`?detail=prototype` → 'prototype'), from the current address or the one the page loaded with; null when absent. */
export function pageParam(name: string): string | null {
  if (typeof location === 'undefined') return null
  const loaded = globalThis.performance?.getEntriesByType?.('navigation') ?? []
  for (const u of [location.href, ...loaded.map((e) => e.name)]) {
    try {
      const v = new URL(u).searchParams.get(name)
      if (v !== null) return v
    } catch {
      // not a URL: skip
    }
  }
  return null
}

export function pageFlag(name: string): boolean {
  if (typeof location === 'undefined') return false
  const loaded = globalThis.performance?.getEntriesByType?.('navigation') ?? []
  return [location.href, ...loaded.map((e) => e.name)].some((u) => {
    try {
      return new URL(u).searchParams.has(name)
    } catch {
      return false
    }
  })
}
