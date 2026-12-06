<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import type { EngineModule, ShellContext } from '@/vendor/engine-core'
import { enqueueLifecycle } from './lifecycleQueue'

const props = defineProps<{
  module: EngineModule
  context: ShellContext
}>()

const container = ref<HTMLElement>()
let mounted = false

onMounted(() => {
  const el = container.value
  if (!el) return
  void enqueueLifecycle(async () => {
    await props.module.mount(el, props.context)
    mounted = true
  })
})

onUnmounted(() => {
  void enqueueLifecycle(async () => {
    if (!mounted) return
    mounted = false
    await props.module.unmount()
  })
})
</script>

<template>
  <div ref="container" class="w-full h-full" />
</template>
