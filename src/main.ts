import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { router } from './router'
import './style.css'
import { mountFpsReadout } from './ui/fpsReadout'
import { mountRotatePrompt } from './ui/rotatePrompt'

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
app.use(router)
app.mount('#app')

// Mobile M0: the fps readout on touch devices or with `?fps` (the owner's phone reading, docs/plans/mobile-gap-2026-12-07.md).
mountFpsReadout()
// Mobile M0 (owner 2026-12-07, option A): on a phone held upright, the game view asks to be turned sideways.
mountRotatePrompt({ onGame: () => router.currentRoute.value.name === 'game', onRouteChange: (cb) => router.afterEach(cb) })

// Live layout (owner 2026-12-05, dev only): `?live=layout` skips the menu into the station and rebuilds it on edits.
if (import.meta.env.DEV && location.search.includes('live=')) void import('./liveLayout').then((m) => m.startLive({ router, pinia }))
