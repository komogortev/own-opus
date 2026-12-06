<script setup lang="ts">
// A4: the build id in a corner, so a tester's report names the build. Never takes a click.
import { BUILD_ID } from '@/alpha/alphaInfo'
</script>

<template>
  <div
    class="pointer-events-none fixed bottom-1 left-2 z-50 select-none font-mono text-[10px] text-zinc-500/80"
    data-testid="build-id"
  >
    alpha {{ BUILD_ID }}
  </div>
</template>
