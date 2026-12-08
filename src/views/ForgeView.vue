<script setup lang="ts">
/**
 * Forge F0 bench (dev builds only: the route is registered under `import.meta.env.DEV`, `router/index.ts`). The page
 * is a canvas and `window.__forge` (`src/forge/api.ts`); the strip at the top shows the asset's summary and a load list.
 */
import { onMounted, onUnmounted, ref } from 'vue'
import { createForgeApi, type ForgeApi } from '@/forge/api'
import type { LibraryEntry } from '@/forge/library'

const host = ref<HTMLElement | null>(null)
const lines = ref<string[]>([])
const entries = ref<LibraryEntry[]>([])
const picked = ref('')
const error = ref('')
let api: ForgeApi | null = null
let off: (() => void) | null = null

async function open(): Promise<void> {
  if (!api || !picked.value) return
  error.value = ''
  // Owner L12: never replace unsaved work silently (it is kept as a WIP entry either way).
  const name = api.forge.get().name
  if (api.dirty() && !window.confirm(`${name} has unsaved changes. It stays in the load list as "WIP: ${name}". Open ${picked.value}?`)) {
    picked.value = ''
    return
  }
  try {
    await api.open(picked.value)
    picked.value = ''
    entries.value = await api.library()
    api.shot('3/4')
  } catch (e) {
    error.value = String(e)
  }
}

onMounted(async () => {
  api = createForgeApi(host.value!)
  ;(window as unknown as { __forge?: ForgeApi }).__forge = api
  const refresh = () => (lines.value = [...api!.summary(), ...(api!.dirty() ? ['unsaved: kept as WIP in the load list'] : [])])
  off = api.forge.onChange(refresh)
  refresh()
  entries.value = await api.library()
})

onUnmounted(() => {
  off?.()
  api?.dispose()
  delete (window as unknown as { __forge?: ForgeApi }).__forge
})
</script>

<template>
  <div class="fixed inset-0 bg-black">
    <div ref="host" class="absolute inset-0" data-testid="forge-canvas" />
    <div class="absolute left-2 top-2 font-mono text-[11px] leading-tight text-zinc-400 select-none">
      <div class="pointer-events-none">forge F0 · window.__forge</div>
      <div v-for="l in lines" :key="l" class="pointer-events-none">{{ l }}</div>
      <div class="mt-1 flex gap-1">
        <select v-model="picked" class="bg-zinc-900 text-zinc-300 border border-zinc-700 rounded px-1 py-0.5 max-w-72" data-testid="forge-load-list" @change="open">
          <option value="" disabled>load…</option>
          <optgroup v-for="g in [...new Set(entries.map((e) => e.group))]" :key="g" :label="g">
            <option v-for="e in entries.filter((x) => x.group === g)" :key="e.id" :value="e.id">{{ e.title }} · {{ e.id }}</option>
          </optgroup>
        </select>
      </div>
      <div v-if="error" class="text-red-400">{{ error }}</div>
    </div>
  </div>
</template>
