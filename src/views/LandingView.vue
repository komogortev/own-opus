<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { setNewGameMode, type NewGameMode } from '@/narrative/newGame'
import { useSceneStore } from '@/stores/scenes'
import { FEEDBACK_URL, GAME_TITLE, PREMISE } from '@/alpha/alphaInfo'

const router = useRouter()
const scenes = useSceneStore()

const choosingMode = ref(false)
/** Zoo episode / Enter are dev shortcuts: hidden from testers in production builds (owner 2026-12-06: "Hide them"). */
const devEntries = import.meta.env.DEV
/** What each offered mode changes (D4-A). */
const MODES: readonly { id: NewGameMode; title: string; note: string }[] = [
  { id: 'easy', title: 'Easy', note: 'replies show their stance' },
  { id: 'normal', title: 'Normal', note: 'two visits, then the concert · no hints' },
]

/** New game: the station with the episode sequence running from the Opening (lab), in the chosen mode. */
function newGame(mode: NewGameMode): void {
  setNewGameMode(mode)
  scenes.select('new-game')
  void router.push('/game')
}

/** Zoo episode: straight into the Zoo morning (dev cycle). */
function zooDay(): void {
  scenes.select('zoo-day')
  void router.push('/game')
}

/** Enter: the free scenes, never a second new game left over from the last one. */
function enter(): void {
  if (scenes.activeId === 'new-game' || scenes.activeId === 'zoo-day') scenes.activeId = 'station'
  void router.push('/game')
}
</script>

<template>
  <div class="flex flex-col items-center justify-center min-h-screen bg-zinc-950 gap-4 select-none">
    <div class="flex flex-col items-center gap-3 mb-8 max-w-xl px-6 text-center">
      <h1 class="text-5xl font-bold tracking-tight text-white" data-testid="game-title">{{ GAME_TITLE }}</h1>
      <p class="text-xs font-medium tracking-[0.3em] uppercase text-zinc-500">alpha test</p>
      <p class="mt-2 text-sm leading-relaxed text-zinc-300" data-testid="premise">{{ PREMISE }}</p>
    </div>

    <div class="flex flex-col gap-3 w-52">
      <button
        class="w-full px-6 py-3 bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white text-sm font-semibold rounded-xl transition-colors"
        data-testid="new-game"
        :aria-expanded="choosingMode"
        @click="choosingMode = !choosingMode"
      >
        New game
      </button>
      <template v-if="choosingMode">
        <button
          v-for="m in MODES"
          :key="m.id"
          class="w-full px-4 py-2 bg-indigo-950 hover:bg-indigo-900 active:bg-indigo-800 text-white rounded-xl border border-indigo-500/40 transition-colors"
          :data-testid="`new-game-${m.id}`"
          @click="newGame(m.id)"
        >
          <span class="block text-sm font-semibold">{{ m.title }}</span>
          <span class="block text-xs text-zinc-400">{{ m.note }}</span>
        </button>
      </template>
      <button
        v-if="devEntries"
        class="w-full px-6 py-3 bg-zinc-800 hover:bg-zinc-700 active:bg-zinc-900 text-white text-sm font-semibold rounded-xl transition-colors"
        data-testid="zoo-day"
        @click="zooDay"
      >
        Zoo episode
      </button>
      <button
        v-if="devEntries"
        class="w-full px-6 py-3 bg-zinc-800 hover:bg-zinc-700 active:bg-zinc-900 text-white text-sm font-semibold rounded-xl transition-colors"
        data-testid="enter"
        @click="enter"
      >
        Enter
      </button>
      <button
        class="w-full px-6 py-3 bg-zinc-800 hover:bg-zinc-700 active:bg-zinc-900 text-white text-sm font-semibold rounded-xl transition-colors"
        @click="router.push('/settings')"
      >
        Settings
      </button>
    </div>

    <p class="mt-6 max-w-md px-6 text-center text-xs text-zinc-500">
      Desktop Chrome, keyboard and mouse. Found a bug, got stuck, or have a thought?
      <a :href="FEEDBACK_URL" target="_blank" rel="noopener" class="text-indigo-400 underline hover:text-indigo-300" data-testid="feedback-link">Report it here</a>.
    </p>
  </div>
</template>
