import { createRouter, createWebHistory } from 'vue-router'
import type { RouteRecordRaw, RouterHistory } from 'vue-router'
import { rightGestureActive, watchRightButton } from '@/control/rightHold'
import { seedLandingUnderGame } from './firstEntry'

// `/` is the landing page; the global menu is an overlay inside /game
// (GameView → GlobalMenu), opened by its button or Escape.
const landing = () => import('@/views/LandingView.vue')

export const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'landing',
    component: landing,
  },
  // The Mozart game's own entry (owner 2026-12-10, "Yes, add /opus"; publishing option A of 2026-12-07 in
  // `docs/plans/world-hub-experiences.md`). Same landing as `/` until H1 step 3 makes `/` the hub; then `/opus` keeps
  // the Mozart game, so links made now survive the switch.
  {
    path: '/opus',
    name: 'opus',
    component: landing,
  },
  {
    path: '/game',
    name: 'game',
    component: () => import('@/views/GameView.vue'),
  },
  {
    path: '/settings',
    name: 'settings',
    component: () => import('@/views/SettingsView.vue'),
  },
  // Forge F0 (2026-12-06): the asset bench, dev builds only (hidden in production as the landing's dev shortcuts are)
  ...(import.meta.env.DEV ? [{ path: '/forge', name: 'forge', component: () => import('@/views/ForgeView.vue') }] : []),
  {
    path: '/:pathMatch(.*)*',
    redirect: '/',
  },
]

export function createAppRouter(history: RouterHistory) {
  const router = createRouter({ history, routes })
  // A right-button mouse gesture (focus held, then a drag) must not navigate away (owner 2026-12-07; `rightHold.ts`).
  if (typeof window !== 'undefined') watchRightButton(window)
  router.beforeEach((to, from) => (from.matched.length > 0 && to.fullPath !== from.fullPath && rightGestureActive() ? false : undefined))
  return router
}

// The game opened or reloaded directly: seed the landing under it first, so a back gesture stays in the app (`firstEntry.ts`).
if (typeof window !== 'undefined') seedLandingUnderGame(window.location, window.history, import.meta.env.BASE_URL)
export const router = createAppRouter(createWebHistory(import.meta.env.BASE_URL))
