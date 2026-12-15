// @vitest-environment happy-dom
/**
 * M4.2: the HUD's lines leave `StationModule` byte-equal. Expected strings are the old template literals filled by hand
 * and, for the key line and the Opening's lines, the text read off the browser pane on main 3f6daaf (baseline capture).
 */
import { describe, expect, it } from 'vitest'
import type { StationLayer } from '@/station/StationLayer'
import { SpeedMeter, cassetteLine, directorLine, helpLine, hudLines, mountStationHud, pointerLine, storyLine, timeLine, type DirectorView, type HudSources } from './stationHud'

const BASELINE_HELP =
  'WASD walk/strafe · ←/→ turn · ↑/↓ tilt · Shift run · Space jump · T tour · C ceiling · 0–3 deck · N episode · V visitors · K melody keyboard · M meditate · F/R cassette · P pause · Esc menu · Settings → Controls rebinds'

const current = (o: Record<string, unknown>) => ({ index: 0, episode: 'Opening', volume: 'room-ne-a', headcount: 3, clock: 0, duration: Infinity, audience: undefined, ...o })
const director = (o: Record<string, unknown>) => ({ done: false, t: 0, skipped: [], between: null, current: current({}), ...o }) as unknown as DirectorView['director']

describe('station HUD lines (M4.2)', () => {
  it('key line equals the pane baseline (default bindings)', () => {
    expect(helpLine()).toBe(BASELINE_HELP)
  })

  it('episode line: not started, Opening (baseline), done, break, Zoo, other', () => {
    expect(directorLine({ started: false, sequenceLength: 4, director: director({}) })).toBe('episodes: not started (N starts the slice sequence)')
    expect(directorLine({ started: true, sequenceLength: 4, director: director({}), opening: { counts: { yes: 0, no: 0, interactions: 0 }, goal: 3 } })).toBe(
      'episode 1/4 Opening in room-ne-a  lab interview: yes 0/3  no 0  interactions 0 (F at the marked personnel)  roster 3',
    )
    expect(directorLine({ started: true, sequenceLength: 4, director: director({ done: true, t: 812.4, skipped: [{ message: 'a' }, { message: 'b' }] }) })).toBe(
      'episodes: sequence done at 812 s  skipped: a | b',
    )
    expect(directorLine({ started: true, sequenceLength: 4, director: director({ between: { after: 'Zoo' } }) })).toBe(
      'FREE ROAM after Zoo: every gate open · F at the bed in your quarters to sleep (N skips)',
    )
    const zoo = { visitorsIn: 5, arrived: 12, arriving: false, wallsSinking: true, dropped: 3, found: 'hat', walkedOut: 1 }
    expect(directorLine({ started: true, sequenceLength: 4, director: director({ current: current({ index: 1, episode: 'Zoo' }) }), zoo: () => zoo })).toBe(
      'episode 2/4 Zoo: visitors in 5, arrived 12, arrivals STOPPED: everyone has left, the walls are rolling down  dropped 3, found hat  LOST visitors walked out: 1',
    )
    expect(directorLine({ started: true, sequenceLength: 4, director: director({ current: current({ index: 3, episode: 'Concert', volume: 'atrium-hall', audience: 40, clock: 12.6, duration: Infinity }) }) })).toBe(
      'episode 4/4 Concert in atrium-hall (audience 40)  clock 13/Infinity s  roster 3',
    )
  })

  it('clock line: the baseline Opening, and a pace + night duty + talk', () => {
    expect(timeLine({ clockLabel: 'Day 1 07:05', timeScale: 1, shift: 'early', guards: ['Guard A', 'Guard B'], staff: 4, nightDuty: null, barista: 'Barista 1' })).toBe(
      'Day 1 07:05  guards (early): Guard A, Guard B  staff 4  Barista 1 at the café  (M: meditate)',
    )
    expect(timeLine({ clockLabel: 'Day 2 23:00', timeScale: 2, shift: '', guards: [], staff: 1, nightDuty: 'the Doctor', talk: { phase: 'Roam', interactions: 2 } })).toMatch(
      /^Day 2 23:00 \(pace ×2: a day is [\d.]+ min\)  guards \(\): —  staff 1  night duty: the Doctor  no barista at the café  talk \(Roam\) 2  \(M: meditate\)$/,
    )
  })

  it('story, cassette and mouse lines', () => {
    expect(storyLine(undefined, 'x')).toBe('—')
    const st = { npcs: { 'npc.handler': { met: true }, 'npc.pilot': { met: false } }, opus: { userMelody: null }, visit: { type: 'opening', index: 0 }, motifs: [], log: [1] }
    expect(storyLine(st as never, 'early shift on duty: Guard A, Guard B')).toBe('visit opening#0  motifs 0  met handler  melody —  log 1  early shift on duty: Guard A, Guard B')
    expect(cassetteLine(undefined)).toBe('cassette: —')
    expect(cassetteLine({ place: 'quarters', notes: undefined, last: '' })).toBe('cassette: in the quarters  no sound yet (first key press loads it)  tape blank  ')
    expect(cassetteLine({ place: 'stage', notes: 7, last: 'play {}', transport: { state: 'playing', position: () => 1.234, pending: () => 2 } })).toBe(
      'cassette: in the stage  playing at 1.23 s, 2 pending  tape 7 notes  play {}',
    )
    expect(pointerLine({ locked: false, refused: false, hoverLook: true })).toBe('click to capture the mouse (move to look) · or drag · or arrow keys')
    expect(pointerLine({ locked: true, refused: true, hoverLook: true })).toBe('mouse captured: move to look · Esc releases')
    expect(pointerLine({ locked: false, refused: true, hoverLook: false })).toBe('mouse capture refused by this browser (the app pane does): hover look off (L) · drag · arrow keys')
    expect(pointerLine({ locked: false, refused: true, hoverLook: true, paused: true })).toBe('mouse capture refused by this browser (the app pane does): click to steer (hover look waits after Tab) · drag · arrow keys') // review: on foot the pause said nothing
    expect(pointerLine({ locked: false, refused: true, hoverLook: true, paused: false })).toContain('hover look ON (L)')
  })

  it('16 lines in order, the 12th blank; the layer lines read the layer', () => {
    const layer = {
      spec: { id: 'station-a', parent: { id: 'planet-a' }, attitude: 'inertial' },
      orbitInfo: () => ({ altitudeM: 4000, speedMs: 80.9, periodS: 466, planetLocal: { x: -1, z: 0 } }),
      walker: { position: { x: 31.7, y: 13, z: 35.7 }, feetY: 12.02, grounded: true, gravity: 9.81, distanceWalked: 0, fallThroughSteps: 0 },
      deck: 2,
      pawn: { cameraClear: 3.8 },
      rig: { slot: { slotId: 'character' } },
      tour: null,
      physics: { staticColliders: 1676 },
      venue: { colliders: { colliderCount: 44, closedGates: ['main-gate'] }, gateSet: 'lab-only', worn: { 'room-ne-a': 'lab', 'atrium-hall': null } },
      drawnBoxes: 618,
      crowd: { pawns: new Array(7), stepMs: 0.2, lift: { phase: 'open', deck: 1, carY: 6, trips: 1 } },
      crowdSpeed: 4,
    } as unknown as StationLayer
    const h: HudSources = {
      layer,
      speed: 0,
      stats: { fps: 13, p95FrameMs: 200.1, avgWorkMs: 6.5, maxWorkMs: 87.5, avgStepMs: 4.74, avgRenderMs: 1.76 },
      info: { calls: 34, triangles: 27564, geometries: 18 },
      director: { started: false, sequenceLength: 4 },
      time: { clockLabel: 'Day 1 07:05', timeScale: 1, shift: 'early', guards: [], staff: 0, nightDuty: null },
      story: '—',
      cassette: undefined,
      lastEvent: '',
      pointer: { locked: false, refused: false, hoverLook: true },
    }
    const lines = hudLines(h)
    expect(lines).toHaveLength(16)
    expect(lines[11]).toBe('')
    expect(lines[0]).toBe('Station station-a  orbit 4.0 km above planet-a  80.9 m/s  period 466 s  attitude inertial  planet bearing -90°')
    expect(lines[1]).toBe('deck 2  feet (31.7, 12.02, 35.7) m  speed 0.0 m/s  grounded  g 9.81 m/s² along −Y')
    expect(lines[2]).toBe('walked 0 m  fell-through 0  camera clear 3.8 m  slot: character')
    expect(lines[3]).toBe('colliders 1676 static + 44 venue  boxes drawn 618')
    expect(lines[4]).toBe("NPCs 7 ×4 (menu: Time & scale)  crowd step 0.20 ms  lift open deck 1 (6.0 m)  trips 1")
    expect(lines[9]).toBe('gates closed: main-gate (set lab-only)  dressings: room-ne-a=lab atrium-hall=—')
    expect(lines[10]).toBe('last event: —')
    expect(lines[12]).toBe('CPU/frame avg 6.50 ms (step 4.74 · render 1.76)  max 87.5 ms')
    expect(lines[13]).toBe('fps 13  frame p95 200.1 ms   draw calls 34  tris 27564  geos 18')
    expect(lines[14]).toBe(BASELINE_HELP)
  })

  it('speed meter: 0 on the first sample, then horizontal m/s', () => {
    const m = new SpeedMeter()
    expect(m.sample(0, 0, 1000)).toBe(0)
    expect(m.sample(3, 4, 2000)).toBe(5)
  })

  it('F1: no HUD without ?hud in the address (playtest B2)', () => {
    history.replaceState(null, '', '/game')
    const host = document.createElement('div')
    mountStationHud(host)
    expect(host.querySelector('[data-testid=station-hud]')).toBeNull()
  })

  it('mounts one element with the test id and removes it on dispose', () => {
    history.replaceState(null, '', '/game?hud')
    const host = document.createElement('div')
    const hud = mountStationHud(host)!
    hud.render(['a', 'b'])
    const el = host.querySelector('[data-testid=station-hud]')
    expect(el?.textContent).toBe('a\nb')
    hud.dispose()
    expect(host.querySelector('[data-testid=station-hud]')).toBeNull()
  })
})
