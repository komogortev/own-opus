/**
 * The station scene's HUD (M4.2, moved out of `StationModule`): the element and the 16 lines it shows. Every line is
 * built here from read-only views the scene hands over; nothing here changes the game. Type-only imports from the
 * layers below (`ui/` ranks above `station/`, `episodes/`, `narrative/`); no import from `game/` or `control/`.
 */
import type { StationLayer } from '@/station/StationLayer'
import type { EpisodeDirector } from '@/station/venueDirector'
import type { NarrativeState } from '@/narrative/store'
import { keyBindings, keyLabel, type ActionId } from '@/input/keyBindings'
import { pageFlag } from '@/input/pageFlags'
import { stationDayRealMin } from '@/universe/time'

/** How often the HUD redraws, ms. */
export const HUD_EVERY_MS = 200

/** Mounted only in a dev build opened with `?hud` (playtest B2, 2026-12-04): otherwise nothing, and play has no HUD. */
export function mountStationHud(container: HTMLElement): { render(lines: string[]): void; dispose(): void } | undefined {
  if (!(import.meta.env.DEV && pageFlag('hud'))) return undefined
  const hud = document.createElement('div')
  hud.style.cssText =
    'position:absolute;right:16px;bottom:16px;padding:8px 12px;border-radius:8px;font:11px/1.45 ui-monospace,monospace;' +
    'color:#e4e4e7;background:rgba(0,0,0,.6);border:1px solid rgba(255,255,255,.1);pointer-events:none;white-space:pre'
  hud.dataset.testid = 'station-hud'
  container.appendChild(hud)
  return {
    render: (lines) => void (hud.textContent = lines.join('\n')),
    dispose: () => hud.remove(),
  }
}

/** Walking speed from successive HUD samples (m/s, horizontal); 0 until the second sample. */
export class SpeedMeter {
  private last?: { x: number; z: number; t: number }
  speed = 0
  sample(x: number, z: number, now: number): number {
    if (this.last) {
      const dt = (now - this.last.t) / 1000
      if (dt > 0) this.speed = Math.hypot(x - this.last.x, z - this.last.z) / dt
    }
    this.last = { x, z, t: now }
    return this.speed
  }
}

/** The episode line's inputs. `zoo` and `opening` are read only when that episode runs. */
export interface DirectorView {
  director?: Pick<EpisodeDirector, 'done' | 't' | 'skipped' | 'between' | 'current'>
  started: boolean
  sequenceLength: number
  opening?: { counts: { yes: number; no: number; interactions: number }; goal: number }
  zoo?: () => { visitorsIn: number; arrived: number; arriving: boolean; wallsSinking: boolean; dropped: number; found: string; walkedOut: number }
}

export function directorLine(v: DirectorView): string {
  const d = v.director
  if (!d || !v.started) return 'episodes: not started (N starts the slice sequence)'
  const skipped = d.skipped.length ? `  skipped: ${d.skipped.map((s) => s.message).join(' | ')}` : ''
  if (d.done) return `episodes: sequence done at ${d.t.toFixed(0)} s${skipped}`
  if (d.between) return `FREE ROAM after ${d.between.after}: every gate open · ${keyLabel(keyBindings.get('interact'))} at the bed in your quarters to sleep (N skips)${skipped}`
  const c = d.current!
  if (c.episode === 'Zoo' && v.zoo) {
    const z = v.zoo()
    const arr = z.arriving ? 'ON (the button inside the walls stops them)' : z.wallsSinking ? 'STOPPED: everyone has left, the walls are rolling down' : 'STOPPED: the walls come down when the last one leaves'
    return `episode ${c.index + 1}/${v.sequenceLength} Zoo: visitors in ${z.visitorsIn}, arrived ${z.arrived}, arrivals ${arr}  dropped ${z.dropped}, found ${z.found}${z.walkedOut ? `  LOST visitors walked out: ${z.walkedOut}` : ''}${skipped}`
  }
  if (c.episode === 'Opening' && v.opening) {
    const k = v.opening.counts
    return `episode 1/${v.sequenceLength} Opening in ${c.volume}  lab interview: yes ${k.yes}/${v.opening.goal}  no ${k.no}  interactions ${k.interactions} (${keyLabel(keyBindings.get('interact'))} at the marked personnel)  roster ${c.headcount}${skipped}`
  }
  return `episode ${c.index + 1}/${v.sequenceLength} ${c.episode} in ${c.volume}${c.audience ? ' (audience ' + c.audience + ')' : ''}  clock ${c.clock.toFixed(0)}/${c.duration} s  roster ${c.headcount}${skipped}`
}

/** The clock line's inputs. */
export interface TimeView {
  clockLabel: string
  timeScale: number
  /** Station minutes per universe second (the profile's clock). */
  minPerUniverseS?: number
  /** Today's guard shift id ('' before the first). */
  shift: string
  guards: string[]
  staff: number
  /** The overnight duty's title, or null by day. */
  nightDuty: string | null
  barista?: string
  talk?: { phase: string; interactions: number }
}

export function timeLine(v: TimeView): string {
  const talk = v.talk ? `  talk (${v.talk.phase}) ${v.talk.interactions}` : ''
  const night = v.nightDuty === null ? '' : `  night duty: ${v.nightDuty}`
  const guards = v.guards.join(', ') || '—'
  return `${v.clockLabel}${v.timeScale !== 1 ? ` (pace ×${v.timeScale}: a day is ${+stationDayRealMin(v.timeScale, v.minPerUniverseS).toFixed(1)} min)` : ''}  guards (${v.shift}): ${guards}  staff ${v.staff}${night}  ${v.barista ?? 'no barista'} at the café${talk}  (${keyLabel(keyBindings.get('meditate'))}: meditate)`
}

export function storyLine(st: NarrativeState | undefined, lastStory: string): string {
  if (!st) return '—'
  const met = Object.entries(st.npcs).filter(([, m]) => m.met).map(([id]) => id.replace('npc.', ''))
  const mel = st.opus.userMelody
  const melody = mel ? `${mel.notes.length} notes ${mel.mode}` : '—'
  return `visit ${st.visit.type ?? '—'}#${st.visit.index}  motifs ${st.motifs.length}  met ${met.join(',') || '—'}  melody ${melody}  log ${st.log.length}  ${lastStory.slice(0, 140)}`
}

/** The cassette line's inputs; `undefined` before the deck exists. */
export interface CassetteView {
  place: string
  transport?: { state: string; position(): number; pending(): number }
  /** Notes on the tape (the opus), undefined or 0 = blank. */
  notes: number | undefined
  last: string
}

export const cassetteTape = (n: number | undefined) => (n ? `${n} notes` : 'blank')

export function cassetteLine(c: CassetteView | undefined): string {
  if (!c) return 'cassette: —'
  const tr = c.transport
  const state = tr ? `${tr.state} at ${tr.position().toFixed(2)} s, ${tr.pending()} pending` : 'no sound yet (first key press loads it)'
  return `cassette: in the ${c.place}  ${state}  tape ${cassetteTape(c.notes)}  ${c.last.slice(0, 120)}`
}

/** The HUD's key line, from the live bindings (Settings → Controls). */
export function helpLine(): string {
  const b = (a: ActionId) => keyLabel(keyBindings.get(a))
  return [
    `${b('forward')}${b('left')}${b('back')}${b('right')} walk/strafe`,
    `${b('turnLeft')}/${b('turnRight')} turn`,
    `${b('tiltUp')}/${b('tiltDown')} tilt`,
    `${b('run')} run`,
    `${b('jump')} jump`,
    `${b('tour')} tour`,
    `${b('ceiling')} ceiling`,
    '0–3 deck',
    `${b('nextEpisode')} episode`,
    `${b('visitors')} visitors`,
    `${b('melody')} melody keyboard`,
    `${b('meditate')} meditate`,
    `${b('interact')}/${b('cassetteRewind')} cassette`,
    `${b('pause')} pause`,
    'Esc menu · Settings → Controls rebinds',
  ].join(' · ')
}

/** The mouse line: captured, refused (the app pane) with the hover-look state, or neither. */
export function pointerLine(p: { locked: boolean; refused: boolean; hoverLook: boolean; paused?: boolean }): string {
  return p.locked
    ? 'mouse captured: move to look · Esc releases'
    : p.refused && p.paused && p.hoverLook
      ? 'mouse capture refused by this browser (the app pane does): click to steer (hover look waits after Tab) · drag · arrow keys'
      : p.refused
      ? `mouse capture refused by this browser (the app pane does): hover look ${p.hoverLook ? 'ON' : 'off'} (L) · drag · arrow keys`
      : 'click to capture the mouse (move to look) · or drag · or arrow keys'
}

/** The frame timing and render counters the two performance lines read (`dev/` produces them; `ui/` ranks below it). */
export interface HudFrameStats {
  fps: number
  p95FrameMs: number
  avgWorkMs: number
  maxWorkMs: number
  avgStepMs: number
  avgRenderMs: number
}
export interface HudRenderInfo {
  calls: number
  triangles: number
  geometries: number
}

/** Everything the 16 lines read. */
export interface HudSources {
  layer: StationLayer
  speed: number
  stats: HudFrameStats
  info: HudRenderInfo
  director: DirectorView
  time: TimeView
  story: string
  cassette: CassetteView | undefined
  lastEvent: string
  pointer: { locked: boolean; refused: boolean; hoverLook: boolean; paused?: boolean }
}

/** Today's 16 HUD lines, in order (the 12th is blank). */
export function hudLines(h: HudSources): string[] {
  const { layer, stats: s, info: r } = h
  const w = layer.walker
  const p = w.position
  const o = layer.orbitInfo()
  const bearing = (Math.atan2(o.planetLocal.x, -o.planetLocal.z) * 180) / Math.PI
  const tour = layer.tour
  return [
    `Station ${layer.spec.id}  orbit ${(o.altitudeM / 1000).toFixed(1)} km above ${layer.spec.parent.id}  ${o.speedMs.toFixed(1)} m/s  period ${o.periodS.toFixed(0)} s  attitude ${layer.spec.attitude}  planet bearing ${bearing.toFixed(0)}°`,
    `deck ${layer.deck}  feet (${p.x.toFixed(1)}, ${w.feetY.toFixed(2)}, ${p.z.toFixed(1)}) m  speed ${h.speed.toFixed(1)} m/s  ${w.grounded ? 'grounded' : 'airborne'}  g ${w.gravity.toFixed(2)} m/s² along −Y`,
    `walked ${w.distanceWalked.toFixed(0)} m  fell-through ${w.fallThroughSteps}  camera clear ${layer.pawn.cameraClear.toFixed(1)} m  slot: ${layer.rig.slot.slotId}` +
      (tour ? `  [tour ${tour.index}/${tour.route.length}${tour.stuck ? ' STUCK at ' + tour.current?.label : ''}]` : ''),
    `colliders ${layer.physics.staticColliders} static + ${layer.venue.colliders.colliderCount} venue  boxes drawn ${layer.drawnBoxes}`,
    `NPCs ${layer.crowd.pawns.length}${layer.crowdSpeed > 1 ? ` ×${layer.crowdSpeed} (menu: Time & scale)` : ' ×1'}  crowd step ${layer.crowd.stepMs.toFixed(2)} ms  lift ${layer.crowd.lift.phase} deck ${layer.crowd.lift.deck} (${layer.crowd.lift.carY.toFixed(1)} m)  trips ${layer.crowd.lift.trips}`,
    directorLine(h.director),
    timeLine(h.time),
    `story: ${h.story}`,
    cassetteLine(h.cassette),
    `gates closed: ${layer.venue.colliders.closedGates.join(', ') || 'none'} (set ${layer.venue.gateSet})  dressings: ${Object.entries(layer.venue.worn).map(([v, d]) => `${v}=${d ?? '—'}`).join(' ')}`,
    h.lastEvent ? `last event: ${h.lastEvent.slice(0, 160)}` : 'last event: —',
    '',
    `CPU/frame avg ${s.avgWorkMs.toFixed(2)} ms (step ${s.avgStepMs.toFixed(2)} · render ${s.avgRenderMs.toFixed(2)})  max ${s.maxWorkMs.toFixed(1)} ms`,
    `fps ${s.fps.toFixed(0)}  frame p95 ${s.p95FrameMs.toFixed(1)} ms   draw calls ${r.calls}  tris ${r.triangles}  geos ${r.geometries}`,
    helpLine(),
    pointerLine(h.pointer),
  ]
}
