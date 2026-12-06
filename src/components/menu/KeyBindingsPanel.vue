<script setup lang="ts">
/**
 * Settings → Controls: rebinds the station game's actions (`src/input/keyBindings.ts`). Click a key, press the new
 * one; Escape cancels. A key another action holds is swapped onto that action; fixed keys are refused with a reason.
 */
import { computed, onBeforeUnmount, ref } from 'vue'
import { ACTION_GROUPS, ACTIONS, keyBindings, keyLabel, layoutKey, type ActionId } from '@/input/keyBindings'

const map = ref(keyBindings.all())
const unsubscribe = keyBindings.subscribe(() => (map.value = keyBindings.all()))
const capturing = ref<ActionId | null>(null)
const message = ref('')

const groups = computed(() => ACTION_GROUPS.map((g) => ({ group: g, actions: ACTIONS.filter((a) => a.group === g) })))
const labelOf = (id: ActionId) => ACTIONS.find((a) => a.id === id)!.label

function onKey(e: KeyboardEvent): void {
  const action = capturing.value
  if (!action) return
  e.preventDefault()
  e.stopImmediatePropagation()
  if (e.key === 'Escape') {
    capturing.value = null
    message.value = ''
    return
  }
  const r = keyBindings.set(action, layoutKey(e))
  capturing.value = null
  if (!r.ok) message.value = r.reason
  else if (r.swapped) message.value = `${labelOf(r.swapped)} moved to ${keyLabel(keyBindings.get(r.swapped))}`
  else message.value = ''
}

function capture(id: ActionId): void {
  capturing.value = id
  message.value = 'Press a key (Escape cancels)'
}

function resetAll(): void {
  keyBindings.reset()
  capturing.value = null
  message.value = 'Defaults restored'
}

window.addEventListener('keydown', onKey, true)
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey, true)
  unsubscribe()
})
</script>

<template>
  <div class="bg-zinc-900 rounded-2xl p-6 border border-zinc-800" data-testid="keybindings">
    <div class="flex items-center justify-between mb-3">
      <label class="block text-xs font-semibold uppercase tracking-widest text-zinc-500">Controls</label>
      <button class="text-xs text-zinc-400 hover:text-white transition-colors" @click="resetAll">Reset to defaults</button>
    </div>
    <p class="text-xs text-zinc-500 mb-4">
      Click a key, then press the new one. Fixed: Esc (menu), 0–9 (dialog answers, decks), Enter, Backspace, /.
    </p>
    <div v-for="g in groups" :key="g.group" class="mb-4 last:mb-0">
      <div class="text-[11px] uppercase tracking-wider text-zinc-600 mb-1.5">{{ g.group }}</div>
      <div v-for="a in g.actions" :key="a.id" class="flex items-center justify-between py-1">
        <span class="text-sm text-zinc-300">{{ a.label }}</span>
        <button
          :data-action="a.id"
          class="min-w-[5.5rem] text-sm rounded-lg px-3 py-1 border transition-colors"
          :class="capturing === a.id
            ? 'bg-indigo-600 border-indigo-400 text-white'
            : map[a.id] === a.key
              ? 'bg-zinc-800 border-zinc-700 text-white hover:border-indigo-500'
              : 'bg-zinc-800 border-amber-500/60 text-amber-200 hover:border-indigo-500'"
          @click="capture(a.id)"
        >
          {{ capturing === a.id ? '…' : keyLabel(map[a.id]) }}
        </button>
      </div>
    </div>
    <p v-if="message" class="text-xs text-indigo-300 mt-3" data-testid="keybindings-message">{{ message }}</p>
  </div>
</template>
