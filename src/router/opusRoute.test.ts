// @vitest-environment happy-dom
/** Owner 2026-12-10: "Yes, add /opus". Publishing option A (owner 2026-12-07, `docs/plans/world-hub-experiences.md`):
 * one site, two entries. `/opus` is the Mozart game's own entry, so links made now keep working when `/` becomes the
 * hub (H1 step 3). Until then `/opus` shows the same landing as `/`. */
import { createMemoryHistory } from 'vue-router'
import { describe, expect, it, vi } from 'vitest'
import { createAppRouter } from '@/router'

// The real views are slow to load beside the architecture suite (see `rightHoldGuard.test.ts`); the route is what is tested.
vi.mock('@/views/LandingView.vue', () => ({ default: { name: 'LandingStub', render: () => null } }))

describe('/opus entry', () => {
  it('known positive: an unknown path is redirected to the landing at /', async () => {
    const router = createAppRouter(createMemoryHistory())
    await router.push('/no-such-page')
    expect(router.currentRoute.value.name).toBe('landing')
    expect(router.currentRoute.value.path).toBe('/')
  })

  it('/opus stays at /opus (not redirected) and shows the Mozart landing', async () => {
    const router = createAppRouter(createMemoryHistory())
    // Visit `/` first: the router swaps a lazy loader for the loaded view on navigation, so compare loaded views.
    await router.push('/')
    const landing = router.currentRoute.value.matched[0]?.components?.default
    expect(landing).toMatchObject({ name: 'LandingStub' })
    await router.push('/opus')
    expect(router.currentRoute.value.path).toBe('/opus')
    expect(router.currentRoute.value.name).toBe('opus')
    expect(router.currentRoute.value.matched[0]?.components?.default).toBe(landing)
  })
})
