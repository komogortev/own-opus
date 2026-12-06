<script setup lang="ts">
/**
 * Settings → Time (owner 2026-12-03, scope A of `docs/UNIVERSE-TIMINGS.md`): the pace of the one universe clock
 * (orbit, sunlight and station time together) and, in dev builds, the crowd speed. Saved in localStorage; the Station
 * scene applies a change at once.
 */
import { computed, onBeforeUnmount, ref } from 'vue'
import { CROWD_SPEEDS, DEV_TIME_SCALES, timeSettings } from '@/universe/timeSettings'
import { stationDayRealMin } from '@/universe/time'
import { stationOrbit } from '@/universe/station'
import { activeProfileFor } from '@/universe/activeProfile'
import { PSEUDO_REAL, SCALE_GRADES, profileFor, stationPeriodS, type ScaleGrade } from '@/universe/profiles'

const dev = import.meta.env.DEV
const v = ref(timeSettings.get())
const crowd = ref(timeSettings.crowdSpeed())
const unsubscribe = timeSettings.subscribe(() => {
  v.value = timeSettings.get()
  crowd.value = timeSettings.crowdSpeed()
})
onBeforeUnmount(unsubscribe)

// reads the reactive copy `v` so the figure follows a grade change
const orbitS = computed(() => (v.value.grade, stationOrbit(activeProfileFor(timeSettings).station).period))
const fmtMin = (m: number) => (m >= 1 ? `${+m.toFixed(1)} min` : `${Math.round(m * 60)} s`)
const spinS = computed(() => (v.value.grade, activeProfileFor(timeSettings).station.parent.rotationPeriodS ?? NaN))
const describe = (scale: number) =>
  `a station day lasts ${fmtMin(stationDayRealMin(scale))}, an orbit ${fmtMin(orbitS.value / scale / 60)}, Earth turns once in ${fmtMin(spinS.value / scale / 60)}`
const paces = timeSettings.paces()
const isDevPace = (s: number) => (DEV_TIME_SCALES as readonly number[]).includes(s)

const setPace = (scale: number) => timeSettings.set({ timeScale: scale })
const setCrowd = (speed: number) => timeSettings.set({ crowdSpeed: speed })

const GRADE_LABEL: Record<ScaleGrade, string> = { toy: 'Toy', 'pseudo-real': 'Pseudo-real', real: 'Real' }
const GRADE_NOTE: Record<ScaleGrade, string> = {
  toy: '2 km planets; distances and day lengths tuned for play.',
  // the grade applies when a scene starts (leaving the game for Settings unmounts it)
  'pseudo-real': `Solar ratios from NASA data, Earth ${(PSEUDO_REAL.planets[0].radiusM / 1000).toFixed(1)} km, 1 AU ${Math.round(PSEUDO_REAL.planets[0].orbit.semiMajorAxis / 1000).toLocaleString('en')} km, station lap ${Math.round(stationPeriodS(PSEUDO_REAL))} s.`,
  real: 'Later.',
}
const selectable = (g: ScaleGrade) => !!profileFor(g)?.available
const setGrade = (g: ScaleGrade) => timeSettings.set({ grade: g })
</script>

<template>
  <div class="bg-zinc-900 rounded-2xl p-6 border border-zinc-800" data-testid="time-settings">
    <div class="flex items-center justify-between mb-3">
      <label class="block text-xs font-semibold uppercase tracking-widest text-zinc-500">Time &amp; scale</label>
      <button class="text-xs text-zinc-400 hover:text-white transition-colors" @click="timeSettings.reset()">Reset to defaults</button>
    </div>
    <p class="text-xs text-zinc-500 mb-4">
      One clock runs the station's orbit, the sunlight through the windows and the station clock. Meditation and sleep
      move all three.
    </p>
    <div class="text-[11px] uppercase tracking-wider text-zinc-600 mb-1.5">Pace</div>
    <div class="flex gap-2 mb-2">
      <button
        v-for="s in paces"
        :key="s"
        :data-pace="s"
        :title="isDevPace(s) ? 'dev build only' : undefined"
        class="flex-1 text-sm rounded-lg px-2 py-1 border transition-colors"
        :class="v.timeScale === s ? 'bg-indigo-600 border-indigo-400 text-white' : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:border-indigo-500'"
        @click="setPace(s)"
      >
        ×{{ s }}
      </button>
    </div>
    <p class="text-xs text-zinc-400 mb-4" data-testid="time-pace-note">At ×{{ v.timeScale }}: {{ describe(v.timeScale) }}.</p>
    <div class="text-[11px] uppercase tracking-wider text-zinc-600 mb-1.5">Scale</div>
    <div class="flex gap-2 mb-2">
      <button
        v-for="g in SCALE_GRADES"
        :key="g"
        :data-grade="g"
        :disabled="!selectable(g)"
        class="flex-1 text-sm rounded-lg px-2 py-1 border transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        :class="v.grade === g ? 'bg-indigo-600 border-indigo-400 text-white' : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:border-indigo-500'"
        @click="setGrade(g)"
      >
        {{ GRADE_LABEL[g] }}
      </button>
    </div>
    <ul class="text-xs text-zinc-400 mb-4 space-y-0.5" data-testid="scale-notes">
      <li v-for="g in SCALE_GRADES" :key="g"><span class="text-zinc-300">{{ GRADE_LABEL[g] }}:</span> {{ GRADE_NOTE[g] }}</li>
    </ul>
    <template v-if="dev">
      <div class="text-[11px] uppercase tracking-wider text-zinc-600 mb-1.5">Crowd speed (dev)</div>
      <div class="flex gap-2 mb-2">
        <button
          v-for="s in CROWD_SPEEDS"
          :key="s"
          :data-crowd="s"
          class="flex-1 text-sm rounded-lg px-2 py-1 border transition-colors"
          :class="crowd === s ? 'bg-indigo-600 border-indigo-400 text-white' : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:border-indigo-500'"
          @click="setCrowd(s)"
        >
          ×{{ s }}
        </button>
      </div>
      <p class="text-xs text-zinc-400">NPCs and the lift only; above ×1 do not ride the lift. F toggles it in play without saving.</p>
    </template>
  </div>
</template>
