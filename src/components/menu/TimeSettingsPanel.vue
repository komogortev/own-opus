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
import { PSEUDO_REAL, SCALE_GRADES, profileFor, stationMinPerUniverseS, stationPeriodS, type ScaleGrade } from '@/universe/profiles'
import { combosFor, comboProfile, comboSelectable, defaultComboFor, playedProfile } from '@/universe/combinations'
import { TRAVEL_TIERS, TRAVEL_TIER_S, type TravelTier } from '@/universe/distance'

const dev = import.meta.env.DEV
const v = ref(timeSettings.get())
const crowd = ref(timeSettings.crowdSpeed())
const unsubscribe = timeSettings.subscribe(() => {
  v.value = timeSettings.get()
  crowd.value = timeSettings.crowdSpeed()
})
onBeforeUnmount(unsubscribe)

// reads the reactive copy `v` so the figure follows a grade or combination change
const orbitS = computed(() => (v.value.grade, v.value.combo, v.value.tier, stationOrbit(activeProfileFor(timeSettings).station).period))
const rate = computed(() => (v.value.grade, v.value.combo, stationMinPerUniverseS(activeProfileFor(timeSettings))))
const fmtMin = (m: number) => (m >= 1440 ? `${+(m / 1440).toFixed(1)} days` : m >= 90 ? `${+(m / 60).toFixed(1)} h` : m >= 1 ? `${+m.toFixed(1)} min` : `${Math.round(m * 60)} s`)
const spinS = computed(() => (v.value.grade, v.value.combo, activeProfileFor(timeSettings).station.parent.rotationPeriodS ?? NaN))
const describe = (scale: number) =>
  `a station day lasts ${fmtMin(stationDayRealMin(scale, rate.value))}, an orbit ${fmtMin(orbitS.value / scale / 60)}, Earth turns once in ${fmtMin(spinS.value / scale / 60)}`
const paces = timeSettings.paces()
const isDevPace = (s: number) => (DEV_TIME_SCALES as readonly number[]).includes(s)

const setPace = (scale: number) => timeSettings.set({ timeScale: scale })
const setCrowd = (speed: number) => timeSettings.set({ crowdSpeed: speed })

const GRADE_LABEL: Record<ScaleGrade, string> = { toy: 'Toy', 'pseudo-real': 'Pseudo-real', real: 'Real' }
const GRADE_NOTE: Record<ScaleGrade, string> = {
  toy: '2 km planets; distances and day lengths tuned for play (below).',
  // the grade applies when a scene starts (leaving the game for Settings unmounts it)
  'pseudo-real': `The real Solar System × 1/100 from NASA data: Earth ${(PSEUDO_REAL.planets[0].radiusM / 1000).toFixed(1)} km, the Moon ${Math.round(PSEUDO_REAL.planets[0].moon!.orbit.semiMajorAxis / 1000).toLocaleString('en')} km out, 1 AU ${Math.round(PSEUDO_REAL.planets[0].orbit.semiMajorAxis / 1000).toLocaleString('en')} km; time and gravity below.`,
  real: 'Later.',
}
const selectable = (g: ScaleGrade) => !!profileFor(g)?.available
const setGrade = (g: ScaleGrade) => timeSettings.set({ grade: g })

// Toy's universe combinations (owner 2026-12-07: T2 day 2 h default, T3 day 1 h; UNIVERSE-TIMINGS §10)
const toyCombos = combosFor('toy')
const comboId = computed(() => (comboSelectable('toy', v.value.combo) ? v.value.combo! : defaultComboFor('toy')!.id))
const setCombo = (id: string) => timeSettings.set({ combo: id })
const km = (m: number) => `${Math.round(m / 1000).toLocaleString('en')} km`
// Travel tier (owner 2026-12-07): Earth → Moon one-way; on toy the Moon's distance follows it (UNIVERSE-TIMINGS §11)
const TIER_LABEL: Record<TravelTier, string> = { toy: '1 min', adult: '5 min', dedicated: '10 min' }
const setTier = (t: TravelTier) => timeSettings.set({ tier: t })
const tierNote = computed(() => {
  const c = toyCombos.find((x) => x.id === comboId.value) ?? toyCombos[0]
  const p = playedProfile(c, v.value.tier)
  const home = p.station.parent
  const moonA = home.moon!.orbit.semiMajorAxis
  return `Earth → Moon in ${TRAVEL_TIER_S[v.value.tier] / 60} min at orbital speed: the Moon orbits ${km(moonA)} out, once in ${fmtMin(home.moon!.orbit.period / 60)}.`
})
// Pseudo-real's universe (owner 2026-12-08, "ok, all approved": PS synced default, P1 real time offered; UNIVERSE-TIMINGS §12)
const pseudoCombos = combosFor('pseudo-real')
const pseudoId = computed(() => (comboSelectable('pseudo-real', v.value.combo) ? v.value.combo! : defaultComboFor('pseudo-real')!.id))
const frac = (x: number) => (x === 1 ? '× 1' : `× 1/${Math.round(1 / x)}`)
const pseudoNote = computed(() => {
  const c = pseudoCombos.find((x) => x.id === pseudoId.value) ?? pseudoCombos[0]
  const p = comboProfile(c)
  const m = p.modifiers!
  const a = p.planets[0]
  return `Distances ${frac(m.distance)}, bodies ${frac(m.body)}, ship gravity ${frac(m.gravity)} (${a.surfaceGravity.toFixed(2)} m/s²; walking ${(a.walkGravity ?? a.surfaceGravity).toFixed(2)}), time ${frac(m.time)}: a day ${fmtMin((a.rotationPeriodS ?? NaN) / 60)}, station lap ${fmtMin(stationPeriodS(p) / 60)}, the Moon's month ${fmtMin(a.moon!.orbit.period / 60)}, a year ${fmtMin(a.orbit.period / 60)}.`
})
const comboNote = computed(() => {
  const c = toyCombos.find((x) => x.id === comboId.value) ?? toyCombos[0]
  const p = comboProfile(c)
  const [a, b] = p.planets
  const days = c.calendar.year.kind === 'days' ? c.calendar.year.days : NaN
  return `Distances ×${p.distanceFactor}: planet-a ${km(a.orbit.semiMajorAxis)} from the star, planet-b ${km(b.orbit.semiMajorAxis)}; a year is ${days} days of ${fmtMin((a.rotationPeriodS ?? NaN) / 60)}.`
})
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
    <template v-if="v.grade === 'toy'">
      <div class="text-[11px] uppercase tracking-wider text-zinc-600 mb-1.5">Toy universe</div>
      <div class="flex gap-2 mb-2">
        <button
          v-for="c in toyCombos"
          :key="c.id"
          :data-combo="c.id"
          :title="c.label"
          class="flex-1 text-sm rounded-lg px-2 py-1 border transition-colors"
          :class="comboId === c.id ? 'bg-indigo-600 border-indigo-400 text-white' : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:border-indigo-500'"
          @click="setCombo(c.id)"
        >
          {{ c.short }}
        </button>
      </div>
      <p class="text-xs text-zinc-400 mb-2" data-testid="combo-note">{{ comboNote }}</p>
      <div class="text-[11px] uppercase tracking-wider text-zinc-600 mb-1.5">Earth → Moon</div>
      <div class="flex gap-2 mb-2">
        <button
          v-for="t in TRAVEL_TIERS"
          :key="t"
          :data-tier="t"
          class="flex-1 text-sm rounded-lg px-2 py-1 border transition-colors"
          :class="v.tier === t ? 'bg-indigo-600 border-indigo-400 text-white' : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:border-indigo-500'"
          @click="setTier(t)"
        >
          {{ TIER_LABEL[t] }}
        </button>
      </div>
      <p class="text-xs text-zinc-400 mb-2" data-testid="tier-note">{{ tierNote }}</p>
    </template>
    <template v-if="v.grade === 'pseudo-real'">
      <div class="text-[11px] uppercase tracking-wider text-zinc-600 mb-1.5">Pseudo-real universe</div>
      <div class="flex gap-2 mb-2">
        <button
          v-for="c in pseudoCombos"
          :key="c.id"
          :data-combo="c.id"
          :title="c.label"
          class="flex-1 text-sm rounded-lg px-2 py-1 border transition-colors"
          :class="pseudoId === c.id ? 'bg-indigo-600 border-indigo-400 text-white' : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:border-indigo-500'"
          @click="setCombo(c.id)"
        >
          {{ c.short }}
        </button>
      </div>
      <p class="text-xs text-zinc-400 mb-2" data-testid="pseudo-note">{{ pseudoNote }}</p>
    </template>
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
      <p class="text-xs text-zinc-400">NPCs and the lift only; above ×1 do not ride the lift.</p>
    </template>
  </div>
</template>
