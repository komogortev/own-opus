<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import ModuleMount from '@/components/modules/ModuleMount.vue'
import GlobalMenu from '@/components/menu/GlobalMenu.vue'
import ControlsCard from '@/components/alpha/ControlsCard.vue'
import WatchOverlay from '@/components/watch/WatchOverlay.vue'
import { watching } from '@/watch/watchMode'
import { markControlsSeen, shouldShowControls } from '@/alpha/alphaInfo'
import { useControlsCard } from '@/alpha/controlsCard'
import { useShellContext } from '@/composables/useShellContext'
import { useShellStore } from '@/stores/shell'
import { useSceneStore } from '@/stores/scenes'
import { routeEscape } from '@/input/escape'
import { keyBindings, keyLabel, layoutKey } from '@/input/keyBindings'
import { routePauseKey } from '@/input/pauseKey'
import { pausedTag, worldPause } from '@/universe/pause'
import { enqueueLifecycle } from '@/components/modules/lifecycleQueue'
import { closeWorldSession, openWorldSession } from '@/world/session'
import { episodeStatus, type DirectorView } from '@/game/episodeStatus'

const context = useShellContext()
const shell = useShellStore()
const scenes = useSceneStore()
const statusTitle = ref(scenes.activeTitle)
// A4: the controls card on first entry; the menu reopens it (shared flag, alpha/controlsCard.ts).
const controls = useControlsCard()
controls.open.value = shouldShowControls() && !watching.value // watch mode (mobile M0) shows itself: no key card over it
function closeControls(): void {
  controls.open.value = false
  markControlsSeen()
}
let statusTimer = 0

function refreshStatusTitle(): void {
  // INBOX c7e2a913: the station's director, read without importing the module type (scenes hold any SceneModule).
  const director = (scenes.module as unknown as { director?: DirectorView } | null)?.director
  statusTitle.value = director ? episodeStatus(director, scenes.activeTitle) : scenes.activeTitle
}

// One universe per session of play (docs/architecture/UNIVERSE-RUNTIME.md): every scene in /game borrows it, so a
// switch keeps the world; it closes after the last scene has unmounted (same serial queue).
const world = openWorldSession()
scenes.ensure()
refreshStatusTitle()
watch(
  () => scenes.module,
  (m) => (shell.setActiveModule(m?.id ?? null), worldPause.set(false)), // pause world: a scene comes in running
  { immediate: true },
)

// Escape is fixed (keyBindings.ts): the menu when open, else whatever in the scene holds it (open keyboard / dialog),
// else it opens the menu. Capture phase + stop, so a scene listener never sees the same press a second time.
function onKey(e: KeyboardEvent): void {
  if (e.key !== 'Escape') return onPauseKey(e)
  if (e.repeat) return
  if (controls.open.value) {
    closeControls()
    e.stopImmediatePropagation()
    e.preventDefault()
    return
  }
  const route = routeEscape(scenes.menuOpen, scenes.module)
  if (route !== 'scene') scenes.toggleMenu(route === 'open-menu')
  e.stopImmediatePropagation()
  e.preventDefault()
}
// Pause world (owner 2026-12-14): P toggles it anywhere the world runs; while paused only looking reaches the scene
// (`input/pauseKey.ts`). One switch for the session, off whenever the game view comes or goes.
const paused = ref(false)
worldPause.set(false)
const offPause = worldPause.subscribe((p) => (paused.value = p))
function onPauseKey(e: KeyboardEvent): void {
  const t = e.target
  const inField = t instanceof Element && !!t.closest('input, textarea, select, [contenteditable]')
  const modifier = e.ctrlKey || e.altKey || e.metaKey
  const route = routePauseKey(layoutKey(e), { paused: worldPause.paused, overlayOpen: scenes.menuOpen || controls.open.value, inField, repeat: e.repeat, modifier })
  if (route === 'pass') return
  if (route === 'toggle') worldPause.toggle()
  e.stopImmediatePropagation()
  e.preventDefault()
}
onMounted(() => {
  window.addEventListener('keydown', onKey, true)
  statusTimer = window.setInterval(refreshStatusTitle, 200)
})
onUnmounted(() => {
  window.removeEventListener('keydown', onKey, true)
  window.clearInterval(statusTimer)
  offPause()
  worldPause.set(false)
  scenes.toggleMenu(false)
  scenes.release()
  void enqueueLifecycle(async () => closeWorldSession(world))
})
</script>

<template>
  <div class="relative w-screen h-screen bg-black overflow-hidden">
    <ModuleMount
      v-if="scenes.module"
      :key="scenes.mountKey"
      :module="scenes.module"
      :context="context"
      class="absolute inset-0"
    />

    <button
      class="absolute top-4 left-4 z-10 flex items-center gap-2 px-4 py-2 bg-black/50 hover:bg-black/70 text-white text-xs font-medium rounded-lg backdrop-blur-sm border border-white/10 transition-colors"
      data-testid="menu-button"
      @click="scenes.toggleMenu(true)"
    >
      ☰ Menu <span class="text-zinc-400">· {{ statusTitle }}</span>
    </button>

    <div
      v-if="paused"
      class="absolute top-4 left-1/2 -translate-x-1/2 z-10 px-3 py-1 bg-black/60 text-white text-xs font-medium rounded-md backdrop-blur-sm border border-white/10 pointer-events-none select-none"
      data-testid="paused-tag"
    >
      {{ pausedTag(keyLabel(keyBindings.get('pause'))) }}
    </div>

    <WatchOverlay v-if="watching" />
    <GlobalMenu v-if="scenes.menuOpen" />
    <ControlsCard v-if="controls.open.value" @close="closeControls" />
  </div>
</template>
