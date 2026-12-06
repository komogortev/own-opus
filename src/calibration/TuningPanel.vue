<script setup lang="ts">
/**
 * Live tuning panel (phase 1: standalone, not mounted in any scene).
 * Reads and writes the host's `tunables` object IN PLACE (pass a `reactive()` one; the scene reads
 * the same object each step in phase 2). Shows each knob's target row and, when the host passes
 * harness `results`, the measured value and verdict. Export = the JSON the owner hands back.
 */
import { computed, ref } from 'vue'
import { TARGETS } from './targets'
import type { RowResult } from './harness'
import { TUNABLE_SPECS, exportTunables, getTunable, setTunable, type TunableGroup, type TunableSpec, type Tunables } from './tunables'

const props = defineProps<{ tunables: Tunables; results?: readonly RowResult[] }>()
const emit = defineEmits<{ change: [spec: TunableSpec, value: number]; export: [json: string] }>()

const GROUP_LABEL: Record<TunableGroup, string> = {
  walker: 'On foot',
  footCamera: 'Camera on foot',
  ship: 'Ship',
  fly: 'Spectator',
  transition: 'Transitions',
}
const groups = computed(() => {
  const out = new Map<TunableGroup, TunableSpec[]>()
  for (const s of TUNABLE_SPECS) out.set(s.group, [...(out.get(s.group) ?? []), s])
  return [...out.entries()]
})
const rowOf = (s: TunableSpec) => (s.rowId ? TARGETS.find((r) => r.id === s.rowId) : undefined)
const resultOf = (s: TunableSpec) => (s.rowId ? props.results?.find((r) => r.row.id === s.rowId) : undefined)
const exported = ref('')

function onInput(s: TunableSpec, e: Event) {
  const v = Number((e.target as HTMLInputElement).value)
  if (!Number.isFinite(v)) return
  setTunable(props.tunables, s, v)
  emit('change', s, getTunable(props.tunables, s))
}

function onExport() {
  exported.value = exportTunables(props.tunables)
  emit('export', exported.value)
  try {
    void navigator.clipboard?.writeText(exported.value).catch(() => {})
  } catch {
    /* clipboard unavailable: the textarea still shows it */
  }
}

const fmt = (v: number | null | undefined) =>
  v === null || v === undefined ? '—' : !Number.isFinite(v) ? '∞' : Math.abs(v) >= 1e5 || (v !== 0 && Math.abs(v) < 1e-3) ? v.toExponential(2) : String(+v.toFixed(4))
</script>

<template>
  <div class="calibration-panel w-80 max-h-[80vh] overflow-y-auto rounded bg-zinc-900/90 p-3 text-xs text-zinc-100" data-testid="tuning-panel">
    <div class="mb-2 flex items-center justify-between">
      <span class="font-semibold">Calibration</span>
      <button class="rounded bg-zinc-700 px-2 py-0.5 hover:bg-zinc-600" data-testid="export" @click="onExport">Export JSON</button>
    </div>
    <section v-for="[group, specs] in groups" :key="group" class="mb-3">
      <h3 class="mb-1 text-zinc-400">{{ GROUP_LABEL[group] }}</h3>
      <label v-for="s in specs" :key="s.key" class="mb-1 block" :data-key="`${s.group}.${s.key}`">
        <span class="flex justify-between">
          <span>{{ s.label }} ({{ s.unit }})</span>
          <span
            v-if="resultOf(s)"
            :class="resultOf(s)!.verdict === 'pass' ? 'text-emerald-400' : resultOf(s)!.verdict === 'fail' ? 'text-rose-400' : resultOf(s)!.verdict === 'owner?' ? 'text-amber-400' : 'text-zinc-400'"
          >
            {{ fmt(resultOf(s)!.value) }} {{ resultOf(s)!.verdict }}
          </span>
        </span>
        <input
          type="number"
          class="w-full rounded bg-zinc-800 px-1"
          :min="s.min"
          :max="s.max"
          :step="s.step"
          :value="getTunable(tunables, s)"
          @change="onInput(s, $event)"
        />
        <span v-if="rowOf(s)" class="text-zinc-500">
          target {{ fmt(rowOf(s)!.target) }} {{ rowOf(s)!.unit }} ({{ fmt(rowOf(s)!.min) }}–{{ fmt(rowOf(s)!.max) }})
        </span>
      </label>
    </section>
    <textarea v-if="exported" class="h-32 w-full rounded bg-zinc-800 p-1 font-mono" readonly :value="exported" data-testid="json" />
  </div>
</template>
