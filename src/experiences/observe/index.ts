/**
 * The observe toy as the hub registers it: a lazy chunk (the three-dependent body loads only on entry).
 */
import type { Object3D } from 'three'
import type { ExperienceEntry } from '../contract'
import type { ObserveOptions } from './observe'

export type { ObserveOptions }
export const OBSERVE_ID = 'observe'

export function observeEntry(opts: ObserveOptions, id = OBSERVE_ID): ExperienceEntry<Object3D> {
  return {
    id,
    title: 'Observe: watch the planet rise',
    async load() {
      const m = await import('./observe')
      return { create: () => m.createObserve(opts, id) }
    },
  }
}
