/**
 * Inspect an item through the choice dialog (owner playthrough 2026-12-05, O90 O91; ledger Q50 `[assumed]`): the panel
 * shows the item's name as its title and its text as the prompt, with one option that puts it away. A focus view (the
 * item turned in 3D) is later. Headless: the scene routes `item:` answers here (`game/choiceRouter.ts`).
 */
import type { ChoicePresentedPayload } from '@/narrative/engine/types'
import { ITEMS, type Item } from '@/narrative/content/items'

export const ITEM_PREFIX = 'item:'

export interface ItemInspectOptions {
  present: (p: ChoicePresentedPayload) => void
  /** Called when he has put an item away (it counts as read). */
  onRead?: (id: string) => void
  items?: Readonly<Record<string, Item>>
}

export class ItemInspect {
  private readonly read = new Set<string>()
  private readonly items: Readonly<Record<string, Item>>

  constructor(private readonly o: ItemInspectOptions) {
    this.items = o.items ?? ITEMS
  }

  /** He has looked at `id` and put it away. */
  isRead(id: string): boolean {
    return this.read.has(id)
  }

  /** Show `id` in the dialog panel. False when there is no such item. */
  inspect(id: string): boolean {
    const it = this.items[id]
    if (!it) return false
    this.o.present({ choiceId: `${ITEM_PREFIX}${id}`, speakerId: it.name, prompt: it.text, options: [{ index: 0, text: it.close ?? 'Put it away' }] })
    return true
  }

  /** The dialog answered an `item:` choice: the item is read. True when it was one of ours. */
  answer(choiceId: string, _option: number): boolean {
    if (!choiceId.startsWith(ITEM_PREFIX)) return false
    const id = choiceId.slice(ITEM_PREFIX.length)
    if (!this.read.has(id)) {
      this.read.add(id)
      this.o.onRead?.(id)
    }
    return true
  }
}
