/** The controls card's open flag, shared by GameView (first entry) and the menu (reopen). Module-level: one card. */
import { ref } from 'vue'

const open = ref(false)

export function useControlsCard() {
  return { open }
}
