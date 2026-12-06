/**
 * The station scene's debug handle, `window.__universe.station` (M4.1, moved out of `StationModule`): its shape and the
 * accessor. Type-only imports: nothing here loads the layer or the narrative.
 */
import type { StationLayer } from '@/station/StationLayer'
import type { EpisodeDirector } from '@/station/venueDirector'
import type { ChoiceDialog } from '@/episodes/choiceDialog'
import type { StationFrameStats } from './frameStats'

export type { StationFrameStats } from './frameStats'

export interface StationRenderInfo {
  calls: number
  triangles: number
  geometries: number
  textures: number
}

export interface StationDebugHandle {
  layer: StationLayer
  stats(): StationFrameStats
  resetStats(): void
  info(): StationRenderInfo
  tour(on: boolean, run?: boolean): void
  /** Zoo view: a visitor's eye on the deck 3 gallery (station-local), looking at the body; null = back to the chase camera. */
  watch(eye: [number, number, number] | null): void
  /** The slice 2 measure: `n` NPCs walking in sector 1 (default 70). */
  npcs(n?: number): void
  /** The episode director (venue runtime); `N` starts it, then advances. */
  director: EpisodeDirector
  /** Roster stub log (the npc-pawns slice replaces the stub). */
  rosterLog: string[]
  /** The narrative engine and the tone-choice dialog (EPISODES §4g). */
  engine: import('@/narrative').ReactionEngine
  dialog: ChoiceDialog
  /** The melody keyboard (K); commits go to the narrative state's opus. */
  melody: import('@/episodes/melodyKeyboard').MelodyKeyboard
  /** The cassette player (EPISODES §4i): the deck (transport + lazy audio, event log) and the one device in the world. */
  cassette: { deck: import('@/episodes/cassette').CassetteDeck; device: import('@/episodes/cassetteDevice').CassetteDevice }
}

type UniverseDebug = NonNullable<Window['__universe']> & {
  station?: StationDebugHandle
  lastStationUnmount?: { before: StationRenderInfo; after: StationRenderInfo }
}

/** `window.__universe`, created on first use. */
export const universe = (): UniverseDebug => (window.__universe = window.__universe ?? {}) as UniverseDebug
