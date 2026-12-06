<script setup lang="ts">
import { useRouter } from 'vue-router'
import { computed, ref } from 'vue'
import { useSceneStore } from '@/stores/scenes'
import { isActionProvider, type SceneAction } from '@/scenes/actions'
import { useControlsCard } from '@/alpha/controlsCard'
import { FEEDBACK_URL } from '@/alpha/alphaInfo'
import { groupActions, loadSectionState, saveSectionState, sectionOpen, type SectionState } from './menuSections'

const router = useRouter()
const scenes = useSceneStore()
const controls = useControlsCard()

function showControls(): void {
  scenes.toggleMenu(false)
  controls.open.value = true
}

// Read once per menu open (the menu is v-if mounted), so labels show the current state.
const actions = computed<SceneAction[]>(() => (isActionProvider(scenes.module) ? scenes.module.actions() : []))
const sections = computed(() => groupActions(actions.value))
const play = computed(() => scenes.scenes.filter((s) => (s.group ?? 'play') === 'play'))
// Dev benches show in dev builds only: a player's menu lists the station's screens (owner 2026-12-05).
const dev = computed(() => (import.meta.env.DEV ? scenes.scenes.filter((s) => s.group === 'dev') : []))

// Folded sections (owner 2026-12-03): Scenes open, the rest shut until toggled; toggles persist in localStorage.
const SCENES = 'Scenes'
const DEV_SCENES = 'Dev scenes'
const state = ref<SectionState>(loadSectionState())
const isOpen = (id: string): boolean =>
  sectionOpen(state.value, id, id === SCENES || (id === DEV_SCENES && dev.value.some((s) => s.id === scenes.activeId)))
function onToggle(id: string, e: Event): void {
  const open = (e.target as HTMLDetailsElement).open
  if (open === isOpen(id)) return
  state.value = { ...state.value, [id]: open }
  saveSectionState(state.value)
}

function act(a: SceneAction): void {
  a.run()
  scenes.toggleMenu(false)
}

function pick(id: string): void {
  if (id !== scenes.activeId) scenes.select(id)
  scenes.toggleMenu(false)
}
</script>

<template>
  <div
    class="absolute inset-0 z-20 flex items-center justify-center bg-black/60 backdrop-blur-sm"
    data-testid="global-menu"
    @click.self="scenes.toggleMenu(false)"
  >
    <div class="flex max-h-[90vh] w-80 flex-col rounded-2xl border border-zinc-800 bg-zinc-950/95 p-6 text-white shadow-2xl">
      <h2 class="mb-4 flex items-baseline justify-between text-xs font-semibold uppercase tracking-[0.3em] text-zinc-500">
        Menu <span class="text-[10px] normal-case tracking-normal text-zinc-600">Esc</span>
      </h2>

      <div class="-mx-1 mb-4 flex-1 overflow-y-auto px-1">
        <details class="menu-section" :open="isOpen(SCENES)" :data-section="SCENES" @toggle="onToggle(SCENES, $event)">
          <summary>{{ SCENES }}</summary>
          <ul class="flex flex-col gap-2 pb-3">
            <li v-for="s in play" :key="s.id">
              <button
                class="w-full rounded-xl px-4 py-2.5 text-left text-sm font-medium transition-colors"
                :class="s.id === scenes.activeId ? 'bg-indigo-600 text-white' : 'bg-zinc-800 hover:bg-zinc-700'"
                :data-scene="s.id"
                @click="pick(s.id)"
              >
                {{ s.title }}
              </button>
            </li>
          </ul>
        </details>

        <div v-if="sections.length" data-testid="scene-actions">
          <details
            v-for="sec in sections"
            :key="sec.id"
            class="menu-section"
            :open="isOpen(sec.id)"
            :data-section="sec.id"
            @toggle="onToggle(sec.id, $event)"
          >
            <summary>
              {{ sec.id }} <span class="ml-1 text-zinc-600">{{ sec.actions.length }}</span>
            </summary>
            <ul class="grid grid-cols-1 gap-1.5 pb-3">
              <li v-for="a in sec.actions" :key="a.id">
                <button
                  class="w-full rounded-lg bg-zinc-900 px-3 py-2 text-left text-xs text-zinc-200 hover:bg-zinc-800"
                  :data-action="a.id"
                  @click="act(a)"
                >
                  {{ a.label }}
                </button>
              </li>
            </ul>
          </details>
        </div>

        <details
          v-if="dev.length"
          class="menu-section"
          :open="isOpen(DEV_SCENES)"
          :data-section="DEV_SCENES"
          @toggle="onToggle(DEV_SCENES, $event)"
        >
          <summary class="!text-zinc-600">{{ DEV_SCENES }}</summary>
          <ul class="flex flex-col gap-2 pb-3">
            <li v-for="s in dev" :key="s.id">
              <button
                class="w-full rounded-xl px-4 py-2.5 text-left text-sm font-medium transition-colors"
                :class="s.id === scenes.activeId ? 'bg-indigo-600 text-white' : 'bg-zinc-800 hover:bg-zinc-700'"
                :data-scene="s.id"
                @click="pick(s.id)"
              >
                {{ s.title }}
              </button>
            </li>
          </ul>
        </details>
      </div>

      <div class="flex flex-col gap-2">
        <button
          class="w-full rounded-xl bg-zinc-800 px-4 py-2.5 text-sm hover:bg-zinc-700"
          @click="scenes.toggleMenu(false)"
        >
          Resume
        </button>
        <button
          class="w-full rounded-xl bg-zinc-800 px-4 py-2.5 text-sm hover:bg-zinc-700"
          data-testid="menu-controls"
          @click="showControls"
        >
          Controls
        </button>
        <a
          :href="FEEDBACK_URL"
          target="_blank"
          rel="noopener"
          class="w-full rounded-xl bg-zinc-800 px-4 py-2.5 text-center text-sm hover:bg-zinc-700"
          data-testid="menu-feedback"
        >
          Report a problem ↗
        </a>
        <button
          class="w-full rounded-xl bg-zinc-800 px-4 py-2.5 text-sm hover:bg-zinc-700"
          @click="router.push('/settings')"
        >
          Settings
        </button>
        <button
          class="w-full rounded-xl bg-zinc-900 px-4 py-2.5 text-sm text-zinc-400 hover:bg-zinc-800"
          @click="router.push('/')"
        >
          Exit to landing
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.menu-section > summary {
  cursor: pointer;
  user-select: none;
  padding: 0.375rem 0;
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: rgb(113 113 122);
}
.menu-section > summary:hover {
  color: rgb(212 212 216);
}
</style>
