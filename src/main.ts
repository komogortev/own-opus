import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { router } from './router'
import './style.css'

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
app.use(router)
app.mount('#app')

// Live layout (owner 2026-12-05, dev only): `?live=layout` skips the menu into the station and rebuilds it on edits.
if (import.meta.env.DEV && location.search.includes('live=')) void import('./liveLayout').then((m) => m.startLive({ router, pinia }))
