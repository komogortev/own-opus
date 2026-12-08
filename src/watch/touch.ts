/**
 * Watch entry helpers (mobile M0, 2026-12-07). Touch detection lives in `@/universe/device` (the perf-probe half);
 * this file re-exports it so the watch callers keep one import, and adds the `?watch` desktop override.
 */
export { isTouchDevice } from '@/universe/device'

/** `?watch` (any value) offers watch mode on a desktop too, for testing. */
export function watchRequested(search: string): boolean {
  return new URLSearchParams(search).has('watch')
}
