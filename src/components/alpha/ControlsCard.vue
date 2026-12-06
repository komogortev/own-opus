<script setup lang="ts">
// A4: the controls card. Shown on first entry to /game (GameView), dismissable, reopened from the menu.
import { computed } from 'vue'
import { keyBindings } from '@/input/keyBindings'
import { FEEDBACK_URL, controlsCardRows } from '@/alpha/alphaInfo'

const emit = defineEmits<{ close: [] }>()
// Read when the card mounts (v-if), so a binding changed in Settings shows the next time it opens.
const groups = computed(() => controlsCardRows(keyBindings.all()))
</script>

<template>
  <div
    class="absolute inset-0 z-30 flex items-center justify-center bg-black/60 backdrop-blur-sm"
    data-testid="controls-card"
    @click.self="emit('close')"
  >
    <div class="flex max-h-[90vh] w-[34rem] max-w-[95vw] flex-col rounded-2xl border border-zinc-800 bg-zinc-950/95 p-6 text-white shadow-2xl">
      <h2 class="mb-1 text-xs font-semibold uppercase tracking-[0.3em] text-zinc-500">Controls</h2>
      <p class="mb-4 text-xs text-zinc-400">Keys can be changed in Settings. This card is in the menu (Esc) any time.</p>
      <div class="-mx-1 mb-4 grid flex-1 grid-cols-2 gap-x-6 gap-y-3 overflow-y-auto px-1">
        <section v-for="g in groups" :key="g.group">
          <h3 class="mb-1 text-[11px] font-semibold uppercase tracking-widest text-zinc-500">{{ g.group }}</h3>
          <ul class="flex flex-col gap-1">
            <li v-for="r in g.rows" :key="r.label" class="flex items-baseline justify-between gap-3 text-xs">
              <span class="text-zinc-300">{{ r.label }}</span>
              <kbd class="shrink-0 rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 font-mono text-[11px] text-zinc-100">{{ r.key }}</kbd>
            </li>
          </ul>
        </section>
      </div>
      <p class="mb-3 text-xs text-zinc-400">
        Alpha build: something broken, confusing or boring?
        <a :href="FEEDBACK_URL" target="_blank" rel="noopener" class="text-indigo-400 underline hover:text-indigo-300">Tell us</a>.
      </p>
      <button
        class="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold hover:bg-indigo-500"
        data-testid="controls-close"
        @click="emit('close')"
      >
        Got it
      </button>
    </div>
  </div>
</template>
