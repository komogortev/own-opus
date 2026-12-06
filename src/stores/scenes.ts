import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import type { EngineModule } from '@/vendor/engine-core'
import { getDefaultSceneId, getScene, listScenes } from '@/scenes/registry'
import { isViewSwitchable } from '@/world/views'

/**
 * Active scene + global menu state. `select(id)` switches the mounted module's view when the entry is another view of
 * its composition (Q105), else builds a fresh module from the
 * registry factory and bumps `mountKey`; GameView keys its ModuleMount on it, so
 * Vue unmounts the old module and mounts the new one (serialized by ModuleMount).
 */
export const useSceneStore = defineStore('scenes', () => {
  const activeId = ref<string>(getDefaultSceneId())
  const module = shallowRef<EngineModule | null>(null)
  const mountKey = ref(0)
  const menuOpen = ref(false)

  const scenes = computed(() => listScenes())
  const activeTitle = computed(() => getScene(activeId.value)?.title ?? activeId.value)

  function select(id: string): void {
    const entry = getScene(id)
    if (!entry) throw new Error(`unknown scene "${id}"`)
    // Another view of the mounted scene's composition (Q105): switch its view, keep the module and its run.
    const m = module.value
    if (entry.view && isViewSwitchable(m) && m.composition === entry.view.of) {
      activeId.value = id
      void m.setView(entry.view.state)
      return
    }
    activeId.value = id
    module.value = entry.factory()
    mountKey.value++
  }

  /** Build the active scene's module if none exists yet (entering /game). */
  function ensure(): void {
    if (!module.value) select(activeId.value)
  }

  /** Drop the module reference (leaving /game; ModuleMount unmounts it). */
  function release(): void {
    module.value = null
  }

  function toggleMenu(open = !menuOpen.value): void {
    menuOpen.value = open
  }

  return { activeId, activeTitle, module, mountKey, menuOpen, scenes, select, ensure, release, toggleMenu }
})
