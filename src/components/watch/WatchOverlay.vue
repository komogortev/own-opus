<script setup lang="ts">
/**
 * Watch mode's overlay (mobile M0): runs the legs (`src/watch/watchRun.ts`), shows the leg's caption, skips on a tap,
 * and ends on a card with Play / Watch again. It sits under the ☰ Menu button (z-10) and the menu (z-20), so the menu
 * still works; an open menu or the turn-your-phone prompt holds the legs, and picking another scene from it leaves watch mode.
 */
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useSceneStore } from '@/stores/scenes'
import { useControlsCard } from '@/alpha/controlsCard'
import { shouldShowControls } from '@/alpha/alphaInfo'
import { universe } from '@/dev/stationDebug'
import { WatchRun, watchLegs } from '@/watch/watchRun'
import { runHeld, storeControl, watching } from '@/watch/watchMode'
import { isTouchDevice } from '@/watch/touch'

const scenes = useSceneStore()
const controls = useControlsCard()
const touch = isTouchDevice()

const legIndex = ref(0)
const ready = ref(false)
const ended = ref(false)
const run = new WatchRun(watchLegs(storeControl(scenes)), {
  onEnd: () => (ended.value = true),
  onLeg: () => (legIndex.value = run.index),
})
const leg = computed(() => run.legs[legIndex.value])
// Measuring handle (the run's wall-clock log), as the station's debug handle is.
;(universe() as Record<string, unknown>).watch = run

let timer = 0
let last = 0
function tick(): void {
  const now = performance.now()
  run.paused = runHeld(scenes.menuOpen) // the menu, or the turn-your-phone prompt (owner 2026-12-07)
  run.tick((now - last) / 1000)
  last = now
  ready.value = run.ready
}

function begin(): void {
  ended.value = false
  legIndex.value = 0
  last = performance.now()
  run.start()
}

function skip(): void {
  if (!ended.value) run.skip()
}

function leave(): void {
  watching.value = false
}

function play(): void {
  leave()
  controls.open.value = shouldShowControls()
  scenes.select('new-game')
}

// The scene the run expects; a pick from the menu shows another, and watch mode ends there.
const expected = computed(() => (ended.value ? 'watch-concert' : leg.value?.scene))
watch(
  () => scenes.activeId,
  (id) => {
    if (expected.value && id !== expected.value) leave()
  },
)

onMounted(() => {
  begin()
  timer = window.setInterval(tick, 100)
})
onUnmounted(() => {
  window.clearInterval(timer)
  delete (universe() as Record<string, unknown>).watch
  watching.value = false
})
</script>

<template>
  <div class="absolute inset-0 z-[5] select-none" data-testid="watch-overlay" @click="skip">
    <div
      v-if="!ended && leg"
      class="absolute left-1/2 -translate-x-1/2 top-16 px-4 py-2 rounded-xl bg-black/60 border border-white/10 text-center pointer-events-none whitespace-nowrap"
      data-testid="watch-caption"
    >
      <span class="block text-sm font-semibold text-white">{{ leg.title }}</span>
      <span class="block text-xs text-zinc-400">{{ legIndex + 1 }} of {{ run.legs.length }} · {{ ready ? 'tap to skip' : 'loading…' }}</span>
    </div>
    <!-- Under the scene's own UI (the interact hint, z 14, and the dialogue): a viewer who taps Talk sees the answer over the card.
         So the card keeps clear of the hint (bottom 30 %): anchored at the top, and on a short screen (a phone held sideways)
         wider with its buttons side by side (landscape check 2026-12-07: the hint sat on Watch again). -->
    <div v-if="ended" class="absolute inset-0 flex items-start justify-center pt-16 bg-black/50" data-testid="watch-end" @click.stop>
      <div class="flex flex-col items-center gap-3 w-64 [@media(max-height:500px)]:w-[28rem] px-6 py-6 [@media(max-height:500px)]:py-4 rounded-2xl bg-zinc-950/90 border border-white/10 text-center">
        <p class="text-lg font-semibold text-white">That was Own Opus</p>
        <p class="text-xs text-zinc-400">
          A station in orbit, its decks, and the hall where the concert is played.
          <template v-if="touch"> Playing needs a keyboard and mouse.</template>
        </p>
        <div class="flex flex-col [@media(max-height:500px)]:flex-row gap-3 w-full">
          <button class="w-full px-6 py-3 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold rounded-xl" data-testid="watch-play" @click="play">Play</button>
          <button class="w-full px-6 py-3 bg-zinc-800 hover:bg-zinc-700 text-white text-sm font-semibold rounded-xl" data-testid="watch-again" @click="begin">Watch again</button>
        </div>
      </div>
    </div>
  </div>
</template>
