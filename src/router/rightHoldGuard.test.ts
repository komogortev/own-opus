// @vitest-environment happy-dom
/** Owner 2026-12-07: "moving mouse while right click navigates browser history, we need fix".
 * The router's half of the gesture guard; it lives in `router/` because `control` must not import `router`
 * (import direction, `architecture/importDirection.test.ts`). */
import { createMemoryHistory } from 'vue-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { resetRightHold, setRightHeld } from '@/control/rightHold'
import { createAppRouter } from '@/router'

// The guard does not care what the pages are; the real views took over 5 s to load beside the architecture suite
// (test timed out, 2026-12-07), so the two routes this test visits resolve to empty components.
vi.mock('@/views/LandingView.vue', () => ({ default: { render: () => null } }))
vi.mock('@/views/SettingsView.vue', () => ({ default: { render: () => null } }))

afterEach(() => resetRightHold())

describe('router gesture guard', () => {
  it('the router refuses a back navigation during a gesture and allows it after (known positive first)', async () => {
    const router = createAppRouter(createMemoryHistory())
    await router.push('/')
    await router.push('/settings')
    await router.back() // known positive: with no gesture, back works
    await new Promise((r) => setTimeout(r, 0))
    expect(router.currentRoute.value.path).toBe('/')
    await router.push('/settings')
    setRightHeld(true)
    const failed = await router.push('/')
    expect(failed).toBeTruthy() // a navigation failure: cancelled by the guard
    expect(router.currentRoute.value.path).toBe('/settings')
    resetRightHold()
    await router.push('/')
    expect(router.currentRoute.value.path).toBe('/')
  })
})
