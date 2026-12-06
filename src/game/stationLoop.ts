/**
 * The station's fixed-step body (M4.6e, moved out of `StationModule.frame`). The scene's frame keeps the skeleton
 * (input, the stepper, the per-frame work, render); every step runs this with the step's dt, never the frame's
 * (2026-12-03 frame-rate fix; `universe/frameRate.guard.test.ts` scans this file). Order is behaviour.
 */
import type { StationLayer } from '@/station/StationLayer'
import type { EpisodeDirector } from '@/station/venueDirector'
import type { ReactionEngine } from '@/narrative'
import type { EpisodeWiring } from '@/episodes/wireEpisodes'
import type { PromptPoints } from '@/episodes/dayCycle'
import type { StaffShifts } from './staffShifts'
import type { ZooDay } from './zooDay'
import type { ReceptionDay } from './receptionDay'
import type { Concert } from './concert'

/** The fixed step, s. */
export const FIXED_DT = 1 / 60
/** At most this many steps per frame (a long frame drops time rather than spiral). */
export const MAX_STEPS_PER_FRAME = 5

/** What one step reads; getters, because the parts appear at mount and go at unmount. */
import type { Conversation } from './conversation'

export interface StationStepParts {
  layer: Pick<StationLayer, 'tick' | 'crowdSpeed' | 'crowd' | 'walker'>
  /** The episode sequence has been started (N, or New game). */
  started(): boolean
  director(): Pick<EpisodeDirector, 'tick' | 'done'> | undefined
  engine(): Pick<ReactionEngine, 'tick'> | undefined
  wiring(): Pick<EpisodeWiring, 'update'> | undefined
  zoo(): Pick<ZooDay, 'stepPublic' | 'stepWalls'> | undefined
  /** The Reception's evening (scene pass 2026-12-04); absent in older parts lists. */
  reception?(): Pick<ReceptionDay, 'step'> | undefined
  shifts(): Pick<StaffShifts, 'update'> | undefined
  concert(): Pick<Concert, 'stepAgitation'> | undefined
  prompts(): Pick<PromptPoints, 'update'> | undefined
  /** The end card is up already. */
  endShown(): boolean
  /** Show the end card (the sequence is done). */
  showEnd(): void
  /** Draw the Zoo drops where the model has them (scene-side until E2). */
  syncDrops(): void
  /** The conversation's held people (dialogue pass 2026-12-05): let go once the dialog is over. */
  conversation?(): Pick<Conversation, 'step'> | undefined
}

/** One fixed step, in the pre-M4 order. */
export function stepStation(dt: number, p: StationStepParts): void {
  const { layer } = p
  p.conversation?.()?.step()
  layer.tick(dt)
  if (p.started()) {
    p.director()?.tick(dt)
    p.engine()?.tick(dt)
    p.wiring()?.update(layer.crowd.time)
    p.zoo()?.stepPublic(dt, layer.crowdSpeed, { x: layer.walker.position.x, y: layer.walker.feetY, z: layer.walker.position.z })
    p.reception?.()?.step(dt, { x: layer.walker.position.x, y: layer.walker.feetY, z: layer.walker.position.z })
  }
  if (p.started() && p.director()?.done && !p.endShown()) p.showEnd()
  p.syncDrops()
  p.shifts()?.update()
  p.zoo()?.stepWalls(dt)
  p.concert()?.stepAgitation(dt)
  p.prompts()?.update({ x: layer.walker.position.x, y: layer.walker.feetY, z: layer.walker.position.z })
}
