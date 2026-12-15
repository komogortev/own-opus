/**
 * Station (slice 1 of the station track): station-a's sector 1 as a standalone scene. Walk the
 * character over four decks under artificial gravity; planet-a and the star through the windows.
 * Every resource goes through `SceneModule.track()`, so the scene-switch leak check counts it.
 *
 * Keys (defaults; the player rebinds them in Settings → Controls, `src/input/keyBindings.ts`): WASD walk/strafe · ←/→ turn · ↑/↓ tilt · Shift run · Space jump · T scripted tour · C top-floor ceiling transparent · 0–3 jump to a deck · V 10 visitors arrive by the lift ·
 * N episodes: start, then next (EpisodeDirector debug; EPISODES §3e) · K melody keyboard (EPISODES §4h) ·
 * P play/stop · R rewind the cassette player, within 3 m of it (EPISODES §4i) · click captures the
 * mouse (pointer lock; move to look) · Esc releases the mouse / menu. Debug handle: `window.__universe.station`.
 */
import { BoxGeometry, Mesh, MeshToonMaterial, Vector3, type WebGLRenderer } from 'three'
import type { EngineContext, ShellContext } from '@/vendor/engine-core'
import { SceneModule, resourceLedger } from '@/scenes/SceneModule'
import type { SceneAction, SceneActionProvider } from '@/scenes/actions'
import { borrowWorld } from '@/world/session'
import { systemPart } from '@/world/parts'
import type { OrbitViewFactory, ViewState } from '@/world/views'
import { StationViews } from './stationViews'
// Type-only: the layer (and Rapier's inlined wasm) loads on first mount, not with the shell.
import type { StationLayer } from '@/station/StationLayer'
import type { DirectorEvents, EpisodeDirector, EpisodeId } from '@/station/venueDirector'
import type { ChoicePresentedPayload, Mode } from '@/narrative/engine/types'
import { ChoiceDialog, autoChoiceParam } from '@/episodes/choiceDialog'
import { mountDialogue, rememberAnswer } from '@/ui/dialogue'
import { denyHandler, openingInterview, type LabInterview } from '@/episodes/openingInterview'
import { LIVE_POINTS, PromptPoints, QUARTERS_BED, pointMarks } from '@/episodes/dayCycle'
import { buildQuartersBed } from '@/episodes/quartersBed'
import { PhaseTalk } from '@/episodes/phaseTalk'
import { TalkMarkers } from '@/ui/talkMarkers'
import { mountInteractHint } from '@/ui/interactHint'
import { arView } from '@/ui/arView'
import { mountHelmReadouts } from './helmReadouts'
import { mountGoalHint, mountPlayerClock } from '@/ui/playerClock'
import { Interaction, withCeilingStand } from '@/game/interaction'; import { withCassette } from '@/game/cassettePoint'; import { worldNowS, worldPause } from '@/universe/pause'; import { withInteriorPoints } from '@/game/interiorPoints'; import { spawnFor, ternKeyFob, ternKeySeed, withTernKey } from '@/game/ternKey'; import { TernHelm, withTernHelm } from './ternHelm'; import { MemoryWorldSave } from '@/experiences/contract'
import { conversationFor } from '@/game/conversation'
import { checkPresented, gateChoice, meditateQuestion, routeChoice } from '@/game/choiceRouter'
import { pieceNotMade } from '@/narrative/content/playbackContent'
import { StationClock } from '@/episodes/stationClock'
import { FixedStepper, UniverseTime } from '@/universe/time'
import { timeSettings } from '@/universe/timeSettings'
import { PERSONNEL, nightOf, overnight } from '@/episodes/personnel'
import type { NpcPawn } from '@/station/npc/NpcPawn'
import { syncNavDressings as navDressings } from '@/station/navDressings'
import { keyBindings } from '@/input/keyBindings'
import type { EscapeHandler } from '@/input/escape'
import { FrameStats, type StationFrameStats } from '@/dev/frameStats'
import { universe, type StationRenderInfo } from '@/dev/stationDebug'
import { StationInput } from '@/control/stationInput'
import { PointerLook } from '@/control/pointerLook'
import { StoryLog } from '@/game/storyLog'
import { StaffShifts } from '@/game/staffShifts'
import { ZooDay, zooStageHooks } from '@/game/zooDay'
import { ReceptionDay, receptionStageHooks } from '@/game/receptionDay'
import { OpeningDay, openingStageHooks } from '@/game/openingDay'
import { Concert } from '@/game/concert'
import { EpisodeFlow } from '@/game/episodeFlow'
import { FIXED_DT, MAX_STEPS_PER_FRAME, stepStation, type StationStepParts } from '@/game/stationLoop'
import { HUD_EVERY_MS, SpeedMeter, hudLines, mountStationHud, storyLine } from '@/ui/stationHud'
import { keyOwner } from '@/input/keyOwner'
import { fitCamera } from '@/render/fovByAspect'

/** Deck spawn points (feet), clear of walls and holes. */
const DECK_SPAWNS: [number, number, number][] = [
  [0, 0, -54], // the spawn room (the lift rides up to the lobby)
  [0, 6, 30],
  [30, 12, 30],
  [30, 18, -30],
]

/** Interact target, hint and markers refresh rate (Hz): hasDialog walks the guests in the Reception. */
const REACH_HZ = 8


export class StationModule extends SceneModule implements SceneActionProvider, EscapeHandler {
  readonly id = 'station'

  private renderer?: WebGLRenderer
  private layer?: StationLayer
  private hud?: ReturnType<typeof mountStationHud>
  private raf = 0
  private lastTime = 0
  /** Fixed-step accounting: every timer in the loop advances by the step's dt (2026-12-03 frame-rate fix). */
  private readonly stepper = new FixedStepper(FIXED_DT, MAX_STEPS_PER_FRAME)
  /** What the fixed step reads (`game/stationLoop.ts`), made at mount. */
  private stepParts?: StationStepParts
  private input?: StationInput
  private pointer?: PointerLook
  private readonly frameStats = new FrameStats()
  private lastHud = 0
  private readonly speed = new SpeedMeter()
  private director?: EpisodeDirector
  private directorStarted = false
  private lastEvent = ''
  private readonly rosterLog: string[] = []
  private engine?: import('@/narrative').ReactionEngine
  private wiring?: import('@/episodes/wireEpisodes').EpisodeWiring
  /** The HUD's story line (`game/storyLog.ts`). */
  private readonly story = new StoryLog()
  private dialog?: ChoiceDialog
  private ui?: import('@/ui/dialogue').DialogueUi
  private melody?: import('@/episodes/melodyKeyboard').MelodyKeyboard
  private interview?: LabInterview
  /** Who says what per phase: the personnel's lines, the Reception's and Concert's tone choices, the barks. */
  private talk?: PhaseTalk
  private walkUpIndex = 0
  /** The interact key's target, markers and hint (`game/interaction.ts`), refreshed at `REACH_HZ`. */
  private interaction?: Interaction
  private reachAcc = 0
  /** Station time (owner 2026-12-02): runs with play, M meditates an hour away, sleep goes to the next morning. */
  /** The universe clock (owner 2026-12-03, scope A): orbit, sunlight and station time read it; pace from Settings → Time. */
  get time(): UniverseTime { return (this.borrowed ??= borrowWorld()).world.clock } // the session world's: a switch keeps it
  private borrowed?: ReturnType<typeof borrowWorld>
  private stationClock?: StationClock
  get clock(): StationClock { return (this.stationClock ??= new StationClock(this.time)) }
  /** Who is on board by the clock: personnel, guards, barista (`game/staffShifts.ts`). */
  private shifts?: StaffShifts
  private prompts?: PromptPoints
  /** The Zoo morning: the public's stream, the drops, the walls (`game/zooDay.ts`). */
  private zoo?: ZooDay
  /** The Reception's evening: groups, askers, reactions, the evening light (`game/receptionDay.ts`). */
  private reception?: ReceptionDay
  private syncDrops?: () => void
  /** The Concert and the cassette player's game side (`game/concert.ts`). */
  private concert?: Concert
  /** New game: start the episode sequence at mount (the Opening, in the lab). */
  private readonly autoStart: boolean
  private endHost?: HTMLElement
  private endShown = false

  /** Start the sequence at this episode instead of the Opening (the menu's "Zoo episode"). */
  private readonly startAt?: EpisodeId
  /** The difficulty the narrative is created in (New game's choice). */
  readonly mode: Mode

  /** Inside (third person) or the station in orbit (Q105: one scene, two views; Tab switches, `stationViews.ts`). */
  private views?: StationViews
  readonly composition: string

  constructor(private readonly opts: { autoStart?: boolean; startAt?: EpisodeId; mode?: Mode; view?: ViewState; orbit?: OrbitViewFactory; composition?: string } = {}) {
    super()
    this.mode = opts.mode ?? 'normal'
    this.autoStart = opts.autoStart ?? false
    this.startAt = opts.startAt
    this.composition = opts.composition ?? (this.autoStart ? '' : 'station') // a run (New game, Zoo) is never another scene's view
  }

  get view(): ViewState { return this.views?.view ?? this.opts.view ?? 'inside' }
  setView(view: ViewState): Promise<void> | void { return this.views?.set(view) }

  protected async onMount(container: HTMLElement, _context: ShellContext | EngineContext): Promise<void> {
    if (getComputedStyle(container).position === 'static') container.style.position = 'relative'
    this.endHost = container

    // The session's world (docs/architecture/UNIVERSE-RUNTIME.md): its clock and its `interior` renderer outlive this scene.
    const world = (this.borrowed ??= borrowWorld()).world
    this.track('world', () => (this.borrowed?.release(), (this.borrowed = undefined), (this.renderer = this.layer = this.hud = undefined)))
    if (this.autoStart) world.clock.t = 0 // a new run starts the world's day at its morning [assumed]
    const renderer = (this.renderer = world.renderer('interior'))
    const canvas = renderer.domElement
    canvas.tabIndex = 0
    const views = (this.views = new StationViews({ world, container, orbit: this.opts.orbit, onChange: (v) => (this.emit('station:view', v), v === 'inside' && (this.input?.letGoFirst(), this.pointer?.pauseHover(), this.pointer?.capture())), // back in: keys held through it wait to be let go, the mouse steers again (where the lock is refused, after a click: owner 2026-12-13 "Click to steer")
      feet: () => this.layer?.focusPoint() ?? [0, 0, 0], // at the Tern's helm, the Tern (frame tree, owner 2026-12-08)
      onSize: (w, h) => this.layer && fitCamera(this.layer.camera, w, h) })) // portrait keeps the fov across (mobile M0)
    this.track('views', () => (views.dispose(), (this.views = undefined)))

    const [{ StationLayer }, { EpisodeDirector, createEventBus }, narrative, { EpisodeWiring, directorFlags }, { crowdRoster }, { mountMelodyKeyboard }, cassetteMod, deviceMod, { placeOnEpisodeStart }] = await Promise.all([
      import('@/station/StationLayer'),
      import('@/station/venueDirector'),
      import('@/narrative'),
      import('@/episodes/wireEpisodes'),
      import('@/episodes/crowdRoster'),
      import('@/episodes/melodyKeyboardView'),
      import('@/episodes/cassette'),
      import('@/episodes/cassetteDevice'),
      import('@/episodes/episodeStart'),
    ])
    const profile = await world.profile() // Settings → Time & scale (owner 2026-12-03), read once per session and grade
    const layer = await StationLayer.create({ time: this.time, spec: profile.station, star: profile.star, system: await systemPart(world), spawn: spawnFor(this.autoStart) }) // the windows look out on the world's system (S3)
    this.layer = layer
    this.track('layer', () => {
      const before = this.info()
      layer.dispose()
      universe().lastStationUnmount = { before, after: this.info() }
    })

    const hud = (this.hud = mountStationHud(container)) // dev builds with ?hud only
    if (hud) this.track('dom', hud.dispose)

    if (import.meta.env.DEV) {
      const [{ mountTuningPanel }, { applyFoot }] = await Promise.all([import('@/calibration/mountPanel'), import('@/calibration/apply')])
      this.track('dom', mountTuningPanel(container, (t) => applyFoot(t, { walker: layer.walker, input: layer.pawn, rig: layer.pawn, camera: layer.camera })))
    }

    fitCamera(layer.camera, container.clientWidth, container.clientHeight)

    // Episodes (EPISODES §4f): the layer's venue runtime is the stage, the slice 2 crowd is the roster, and the
    // narrative engine (N4 thread content; the placeholder pack is retired) hears the director and the crowd through the wiring.
    const engine = new narrative.ReactionEngine({ state: narrative.logRunStart(narrative.createState({ mode: this.mode })), motifs: narrative.THREAD_MOTIFS })
    engine.registerAll(narrative.THREAD_ENTRIES)
    // Tone choices (EPISODES §4g): the dialog overlay; `?autoChoice=<n>` answers headlessly instead.
    // The Opening's exit condition (owner 2026-12-02): the lab personnel's yes/no questions; `lab:` answers go to it.
    let interview: LabInterview | undefined
    const conv = conversationFor(layer, (on) => ui.bar.letterbox(on)); this.track('conversation', () => conv.release()) // dialogue pass: who stops for him
    let prompts: PromptPoints | undefined
    const dialog: ChoiceDialog = new ChoiceDialog({
      submit: (s) => {
        const meditate = (min?: number) => (this.clock.skip(min), this.shifts?.markJumped(), this.clock.label()) // M, and the quiet room's lectern (Q163)
        if (routeChoice(s, { meditate, notice: (a, b) => ui.say(a, b, 'bark'), talk: this.talk, interview, prompts, lift: layer.elevator, story: this.story, state: () => engine.state }) === 'emit') engine.emitStimulus(s)
      },
      autoAnswer: autoChoiceParam(location.search), onPresent: (p) => checkPresented(p, this.story),
      onAnswered: (c, pos) => rememberAnswer(ui.lines, c, pos),
      onChange: () => {
        if (dialog.open) ui.lines.clear() // the question takes the bar; the line it replaces is in the history
        ui.render(), conv.dialog(dialog.open, dialog.current?.prompt)
        if (dialog.open) {
          this.input?.clear() // a held W must not keep walking under the dialog
          this.pointer?.release() // the cursor must reach the options
        } else canvas.focus()
      },
    })
    const ui = mountDialogue(container, dialog, { now: worldNowS, melodyOpen: () => !!this.melody?.isOpen, onAdvance: (l) => void (this.concert?.voice.said[this.concert.voice.said.length - 1]?.text === l.text && this.concert.voice.advance()) })
    this.dialog = dialog; this.ui = ui
    this.track('dom', () => (dialog.dispose(), ui.dispose(), (this.dialog = this.ui = undefined)))
    engine.on(narrative.NARRATIVE_EVENTS.CHOICE_PRESENTED, (p) => {
      const c = p as ChoicePresentedPayload
      const gate = gateChoice(c, !!interview?.isActive, this.story)
      if (gate === 'dropped') engine.state.pendingChoice = null
      if (gate === 'present') dialog.present(c)
    })
    engine.on(narrative.NARRATIVE_EVENTS.CHOICE_RESOLVED, (p) => (this.story.say(`choice resolved ${JSON.stringify(p)}`)))
    engine.on(narrative.NARRATIVE_EVENTS.WARNING, (p) => (this.story.say(`WARNING ${(p as { message: string }).message}`)))
    engine.on(narrative.NARRATIVE_EVENTS.OUTCOME, (p) => (this.story.say(`OUTCOME ${JSON.stringify(p)}`)))
    engine.on(narrative.NARRATIVE_EVENTS.MOTIF_GRANTED, (p) => void this.concert?.motif((p as { motifId: string }).motifId))
    const bus = createEventBus<DirectorEvents>()
    let directorRef: EpisodeDirector | undefined
    const wiring = new EpisodeWiring({ engine, director: { refreshGates: () => directorRef?.refreshGates() }, directorBus: bus, crowdBus: layer.crowd.bus })
    this.track('episode-wiring', () => wiring.dispose())
    this.engine = engine
    this.wiring = wiring
    for (const type of ['episode_started', 'episode_ended', 'episode_skipped', 'visit_started', 'visit_ended', 'concert_started', 'break_started', 'break_ended'] as const) {
      bus.on(type, (p) => {
        this.lastEvent = `${type} ${JSON.stringify(p)}`; if (type === 'episode_started') ui.lines.clear() // no line outlives its day
        console.info('[director]', type, p)
      })
    }
    // He starts each episode at its point (owner 2026-12-02): the lab bed, his quarters, inside the zoo walls, the stage.
    const unplace = placeOnEpisodeStart(bus, (feet, heading) => layer.teleport(feet, heading))
    this.track('episode-start', unplace)
    const director = new EpisodeDirector({
      stage: layer.venue,
      roster: crowdRoster(
        layer.crowd,
        wiring,
        { residents: [], visitors: narrative.GUEST_CAST },
        this.rosterLog,
      ),
      bus,
      flags: directorFlags(engine),
      // Owner 2026-12-02: the Opening ends on the personnel's yes answers (no clock), and every episode but the
      // last is followed by a break in which every gate is open; N (or the menu) starts the next episode.
      breaks: true,
      // The day cycle (owner 2026-12-02): wake in the lab → roam until sleep → the Zoo morning → roam until sleep → …
      // The Resident episodes are the roaming itself, so the sequence runs the hosted days only `[inferred]`.
      sequence: GAME_SEQUENCE,
      // No clocks: each day ends by its own exit (yes answers, the Zoo emptied, sleep, the tape's end).
      durations: { Opening: Infinity, Zoo: Infinity, Reception: Infinity, Concert: Infinity },
      // The Zoo's public streams in; the Opening's people are the station's personnel, placed below.
      streamed: ['Zoo', 'Opening'],
    })
    directorRef = director
    const opening = new OpeningDay({ story: this.story, interview: () => interview, ...openingStageHooks(layer, () => this.shifts), say: (l) => this.concert?.voice.push(l) }); const lost = (id: string) => (this.story.say('the Doctor stops the trial: he is disabled (Q64)'), conv.capture(id), this.input?.freeze(), this.pointer?.release(), director.lose()) // Q131: the Opening's and the first roam's
    interview = openingInterview({ present: (q) => dialog.present(q), state: () => engine.state, asked: (id) => (conv.asked(id), opening.asked(id)), answered: (id, l, o) => opening.answered(id, l, o), left: () => (this.concert?.announceMode(this.mode, opening.complete()), director.complete()), lost })
    this.interview = interview
    const concert = new Concert({
      story: this.story,
      show: (speaker, text, ms, kind) => ui.say(speaker, text, kind ?? 'bark', ms),
      engine: () => this.engine,
      episode: () => this.director?.current?.episode,
      complete: () => this.director?.complete(),
      pawns: () => this.layer?.crowd.pawns ?? [], mood: () => this.layer?.mood, him: () => this.layer && { x: this.layer.walker.position.x, y: this.layer.walker.feetY, z: this.layer.walker.position.z },
      resolveConcert: () => wiring.resolveConcert(),
    })
    this.concert = concert
    const talk = new PhaseTalk({
      present: (q) => dialog.present(q),
      bark: (speaker, text, passing) => (ui.say(speaker, text, passing ? 'bark' : 'line'), this.story.say(`${speaker}: ${text}`)),
      staff: () => new Map([...(this.shifts?.staff ?? [])].map(([id, b]) => [id, b.id] as const)),
      roleOf: (id) => {
        if ([...(this.shifts?.guards.values() ?? [])].some((b) => b.id === id)) return 'guard'
        if (this.shifts?.postOf(id)) return this.shifts.postOf(id)! // the barista and the crew (O73 O76 O78)
        return layer.crowd.pawns.some((b) => b.id === id && b.archetype.id === 'visitor') ? 'visitor' : null
      },
      visitors: () => layer.crowd.pawns.filter((b) => b.archetype.id === 'visitor').map((b) => b.id),
      state: () => engine.state,
      motifs: engine.motifs,
      showStance: () => narrative.rulesFor(engine.state).stanceHints,
      now: worldNowS, // the world clock (pause world)
      clock: () => this.clock.minutes,
      onMotif: (id) => void concert.motif(id),
      bindCast: (npcId, cast) => (wiring.bind(npcId, cast), layer.crowd.dressRecurring(npcId, cast)), // Q90: their own face
      onAsk: (id) => (conv.asked(id), this.reception?.asked(id)), onToneAnswered: (id, r) => this.reception?.answered(id, r), onDeny: denyHandler(() => engine.state, 'Roam', lost), onStaffAnswer: (id, l) => opening.staffAnswered(id, l), // Q131: her check in the roam; Feld leaves the lab after his body check
    })
    this.talk = talk
    // Interaction by key (owner 2026-12-03): markers over people with a dialog, a hint for what is in reach.
    const markers = new TalkMarkers(); layer.scene.add(markers.group); const worldSave = new MemoryWorldSave({ items: [ternKeySeed()] }), keyFob = ternKeyFob(layer.scene, worldSave), helm = new TernHelm(layer); helm.steerPaused = () => !!this.pointer?.hoverPaused; this.track('tern-key', keyFob.dispose); this.track('tern-helm', helm.dispose); this.track('tern-helm-view', this.on('station:view', (v) => helm.watch(v === 'orbit'))) // the Tern key on dock 3's floor (inventory I1+I2, owner 2026-12-08); in memory until I3
    const hint = mountInteractHint(container, () => this.interaction?.interact()); this.track('player-clock', mountPlayerClock(container, this.clock)); this.track('goal-hint', mountGoalHint(container, () => opening.goal)); this.track('helm-readouts', mountHelmReadouts(container, layer, helm)) // 2026-12-04: a clock he can see; O96: his goal; readouts R1–R3 (`helmReadouts.ts`)
    const music = cassetteMod.mountMusicRoom(layer.rooms.rooms.flatMap((r) => r.placements), () => this.engine?.state, (sp, t) => (ui.say(sp, t, 'bark'), this.story.say(`music: ${t}`))); this.track('music-room', music.dispose) // O97: instruments on E
    this.interaction = new Interaction(withTernHelm(helm, withTernKey(worldSave, () => this.time.t, withInteriorPoints({ elevator: layer.elevator, lift: layer.crowd.lift, placements: () => layer.rooms.rooms.flatMap((r) => r.placements), present: (q) => this.dialog?.present(q) }, withCeilingStand(layer, cassetteMod.withMusicRoom(music, withCassette(concert, { // Q141 ceiling stand; Q160 Q163; pause world: the cassette on F
      pawns: () => layer.crowd.pawns,
      feet: () => ({ x: layer.walker.position.x, y: layer.walker.feetY, z: layer.walker.position.z }),
      dialogOpen: () => !!this.dialog?.open || !!this.endHost?.querySelector('[data-testid=end-card]'), stageBusy: () => !!this.concert?.performing,
      hasDialog: (id) => !!(this.interview?.has(id) || this.talk?.hasDialog(id)),
      canChat: (id) => talk.canChat(id),
      point: () => this.prompts?.reach,
      usePoint: () => this.prompts?.trigger(),
      approach: (id) => void (conv.approach(id), this.interview?.approach(id) || this.talk?.approach(id)),
      render: (target, marked) => {
        markers.update(marked, [...pointMarks(this.prompts?.liveIds ?? []), ...opening.marks()], layer.camera.position)
        hint.show(opening.hint(target), concert.recorderHint({ x: layer.walker.position.x, y: layer.walker.feetY + 1, z: layer.walker.position.z }, !!this.dialog?.open || !!this.melody?.isOpen))
      },
      story: this.story,
    })))), keyFob, layer.collarHatches.hatch('dock-3'))))
    this.track('interact', () => {
      layer.scene.remove(markers.group)
      markers.dispose()
      hint.dispose()
      this.interaction = undefined
    })
    // The worn dressings' furniture closes its cells on the NPC grid (`station/navDressings.ts`).
    const syncNavDressings = () => navDressings(layer)
    syncNavDressings()
    // The personnel, guards and barista by the clock (owner 2026-12-02); `game/staffShifts.ts`.
    const shifts = new StaffShifts({
      crowd: layer.crowd,
      clock: this.clock,
      story: this.story,
      beforePlace: syncNavDressings,
      bindCast: (npcId, cast) => wiring.bind(npcId, cast),
      onPersonnelChange: () => flow.personnelChanged(),
    })
    this.shifts = shifts
    // The Zoo morning's public: a stream through the lift to the top floor and out again; the button inside the walls
    // stops it, and once the last guest has left the Zoo ends (the break puts the hall back: the walls come down).
    const zoo = new ZooDay({
      crowd: layer.crowd, story: this.story, episode: () => this.director?.current?.episode, complete: () => this.director?.complete(),
      ...zooStageHooks(layer, { hall: (fn) => concert.hall(fn), bark: (id) => void (dialog.open || talk.ambient(id)), show: (s, t) => ui.say(s, t, 'bark') }),
    })
    this.zoo = zoo
    const reception = (this.reception = new ReceptionDay({ crowd: layer.crowd, story: this.story, askers: () => talk.guests(), ...receptionStageHooks(layer, { hall: (fn) => concert.hall(fn) }) }))
    // The director's bus handlers and the prompt points' yes (`game/episodeFlow.ts`), in the pre-M4 order.
    const flow: EpisodeFlow = new EpisodeFlow({
      dialog,
      shifts,
      talk,
      interview,
      director,
      clock: this.clock,
      crowd: layer.crowd,
      zoo, reception, opening,
      concert, notice: (a, b, k) => ui.say(a, b, k ?? 'bark'),
      prompts: () => prompts!,
      livePointsFor: (ep) => LIVE_POINTS[ep] ?? [],
      story: this.story,
    })
    prompts = new PromptPoints({ present: (q) => dialog.present(q), onYes: (id) => flow.onYes(id) })
    this.prompts = prompts
    const offInterview = flow.wire(bus, layer.crowd.bus)
    // What the visitors drop into the enclosure (owner 2026-12-02): drawn here, one small box each; walking onto one finds it.
    const drops = zoo.drops
    const dropMeshes = new Map<number, Mesh>()
    this.syncDrops = () => {
      for (const it of drops.items) {
        let m = dropMeshes.get(it.n)
        if (!m) {
          m = new Mesh(new BoxGeometry(...it.kind.size), new MeshToonMaterial({ color: it.kind.color, gradientMap: layer.gradient }))
          m.name = `zoo-drop:${it.kind.id}`
          m.rotation.y = it.n * 1.7
          dropMeshes.set(it.n, m)
          layer.scene.add(m)
        }
        m.position.set(it.x, it.y, it.z)
        m.visible = !it.found
      }
      for (const [n, m] of dropMeshes) {
        if (drops.items.some((i) => i.n === n)) continue
        layer.scene.remove(m)
        m.geometry.dispose()
        ;(m.material as MeshToonMaterial).dispose()
        dropMeshes.delete(n)
      }
    }
    this.track('zoo-drops', () => {
      drops.items.length = 0
      this.syncDrops?.()
      this.syncDrops = undefined
    })
    // His bed, in his quarters (a box drawn at the prototype grade only; the base grade's bed: `station/rooms/his.ts`).
    const bed = buildQuartersBed(layer.gradient)
    layer.scene.add(bed)
    layer.venue.colliders.setGroup('quarters:bed', [QUARTERS_BED])
    layer.venue.colliders.commit()
    this.track('quarters-bed', () => {
      layer.scene.remove(bed)
      bed.geometry.dispose()
      ;(bed.material as MeshToonMaterial).dispose()
    })
    this.track('lab-interview', () => {
      offInterview.forEach((off) => off())
      interview!.stop()
      talk.stop()
      this.talk = undefined
      zoo.stop()
      this.reception = this.interview = undefined
      this.prompts = this.zoo = undefined
    })
    this.director = director
    this.directorStarted = false
    this.track('director', () => {
      this.director = undefined
      this.engine = undefined
      this.wiring = undefined
    })

    // The cassette player (EPISODES §4i): one device. Its tape is the opus; its sound loads lazily (own chunk) and
    // the AudioContext is made on the first key press that needs it. It stands in the quarters; the concert
    // carries the same instance to the stage and plays the opus from the top.
    const deck = new cassetteMod.CassetteDeck({
      medium: () => cassetteMod.opusNotes(this.engine?.state), transport: { silenceS: () => cassetteMod.tapeSilenceS(this.engine?.state) },
      createAudio: async () => (await import('@/episodes/cassetteAudio')).createCassetteAudio(),
      onEvent: (e) => concert.onDeckEvent(e),
    })
    const device = new deviceMod.CassetteDevice(deviceMod.buildCassetteMesh(layer.gradient))
    const table = deviceMod.buildQuartersTable(layer.gradient)
    layer.scene.add(device.object, table)
    layer.venue.colliders.setGroup('device:quarters-table', [deviceMod.QUARTERS_TABLE])
    layer.venue.colliders.commit()
    const unfollow = deviceMod.followDirector(bus, device, deck, { autoplay: false })
    concert.cassette = { deck, device }
    this.track('cassette', () => {
      unfollow()
      deck.dispose()
      layer.scene.remove(device.object, table)
      ;(device.object.userData.dispose as () => void)()
      table.geometry.dispose()
      ;(table.material as import('three').Material).dispose()
      concert.dispose() // the deck goes with the scene, and the hall's sound with it
    })

    // Melody keyboard (EPISODES §4h): K opens it; while open it captures the keyboard, so the player stands still.
    // Its live tone is the cassette player's monitor; Enter records the take onto the cassette (the opus).
    const melody = mountMelodyKeyboard(container, { state: () => this.engine?.state, onOpen: () => (this.input?.clear(), document.exitPointerLock?.()), onNote: (p, on) => deck.live(p, on), outranked: () => this.dialog?.open === true })
    this.melody = melody.keyboard
    this.track('melody-keyboard', () => {
      melody.dispose()
      this.melody = undefined
    })

    // Dev builds start with the visitors sped up (owner 2026-12-02: "speed up visitors for the dev cycle"); F toggles.
    // Settings → Time sets it (null = dev ×4, release ×1) and the pace; both apply live. F still toggles for the session.
    layer.crowdSpeed = timeSettings.crowdSpeed()
    this.track('time-settings', timeSettings.subscribe(() => {
      layer.crowdSpeed = timeSettings.crowdSpeed() // the pace: the world's clock follows Settings itself
    }))
    this.bindInput(canvas)

    const u = universe()
    u.ledger = resourceLedger
    u.station = {
      layer,
      stats: () => this.stats(),
      resetStats: () => this.frameStats.reset(),
      info: () => this.info(),
      tour: (on, run = false) => layer.setTour(on, run),
      watch: (eye) => (layer.watchFrom = eye ? new Vector3(...eye) : null),
      npcs: (n = 70) => layer.crowd.measureLoad(n),
      director,
      rosterLog: this.rosterLog,
      engine,
      dialog,
      melody: melody.keyboard,
      cassette: { deck, device },
    }
    this.track('debug-handle', () => {
      delete universe().station
    })

    // New game (owner 2026-12-02): the sequence starts at mount, so he wakes in the lab at the Opening's point.
    if (this.autoStart) {
      this.directorStarted = layer.walker.mover.stopsLift = true // the Mozart run: the lift holds him (O74) and she says it (O73)
      this.endShown = false
      this.director?.start(this.startAt)
    }

    this.stepParts = {
      layer, started: () => this.directorStarted, director: () => this.director, engine: () => this.engine, wiring: () => this.wiring,
      zoo: () => this.zoo, reception: () => this.reception, shifts: () => this.shifts, concert: () => this.concert, prompts: () => this.prompts,
      endShown: () => this.endShown, showEnd: () => this.showEnd(), syncDrops: () => this.syncDrops?.(), conversation: () => conv,
    }
    this.lastTime = performance.now()
    this.raf = requestAnimationFrame(this.frame)
    this.track('raf', () => cancelAnimationFrame(this.raf))
    this.emit('station:ready')
    if (this.opts.view === 'orbit') void views.set('orbit') // the menu's "Station in orbit": the same scene, seen from outside
  }

  protected async onUnmount(): Promise<void> {
    // SceneModule.unmount releases every tracked handle in reverse order.
  }

  private bindInput(canvas: HTMLCanvasElement): void {
    const input = new StationInput({
      canvas,
      consume: (k, e) => !!this.ui?.key(k, e.repeat) || !!this.dialog?.handleKey(k, e.repeat),
      onKey: (k, e) => {
        const layer = this.layer
        if (k === 'tab' && !e.repeat && this.views?.canOrbit) return void (e.preventDefault(), this.views.toggle()) // Q105: out ↔ in (at the Tern's helm too: the orbit view follows her node)
        if (keyBindings.action(k) === 'arView' && !this.melody?.isOpen) return void (!e.repeat && arView.toggle()) // readouts F6: Z, everywhere (helm, ashore, Tab view); the open melody keyboard plays Z as C4
        if (!layer || this.view !== 'inside' || (layer.vehicleHeld && keyBindings.action(k) !== 'interact') || (layer.ternFeet && !['interact', 'jump'].includes(keyBindings.action(k) ?? ''))) return // outside, only Tab is his; at a helm, the helm's keys; out of the landed Tern (H4.5), walk, jump and use
        // Actions come from the player's bindings (Settings → Controls), read on every press.
        const act = keyBindings.action(k)
        const once = !e.repeat
        if (act === 'jump') layer.input.jump = true
        if (act === 'tour' && once) layer.setTour(!layer.tour)
        if (act === 'ceiling' && once) layer.setCeilingTransparent(!layer.ceilingTransparent)
        if (act === 'hoverLook' && once && this.pointer) this.pointer.hoverLook = !this.pointer.hoverLook
        // Deck jumps are a sandbox tool: in a game (New game, Zoo episode) 1–n belong to the dialog only (owner 2026-12-02:
        // a second 1 after answering the button jumped him out of the Zoo).
        if (!this.autoStart && ['0', '1', '2', '3'].includes(k) && !e.repeat) layer.teleport(DECK_SPAWNS[Number(k)])
        if (act === 'nextEpisode' && once) this.nextEpisode()
        if (act === 'interact' && once) this.interaction?.interact()
        if (act === 'meditate' && once && !this.dialog?.open)
          this.dialog?.present(meditateQuestion())
        if (act === 'visitors' && once) layer.crowd.arrivals(10)
        if (this.melody && act === 'melody' && once) this.melody.open()
        if (act === 'cassetteRewind' && once) this.cassetteKey('r')
      },
    })
    this.input = input
    this.track('listener', () => (input.dispose(), (this.input = undefined)))
    // Mouse look (`control/pointerLook.ts`); the layer's camera rig is the look sink until the camera plan's C0.
    const pointer = new PointerLook({ canvas, sink: () => this.layer?.rig, dialogOpen: () => !!this.dialog?.open || !!this.input?.frozen })
    this.pointer = pointer
    this.track('listener', () => (pointer.dispose(), (this.pointer = undefined)))
  }

  /** R rewind, only within reach of the cassette player [proposal]; play/stop is F at it (`game/cassettePoint.ts`). */
  private cassetteKey(k: 'r'): void {
    const w = this.layer?.walker
    if (w) this.concert?.key(k, { x: w.position.x, y: w.feetY + 1, z: w.position.z })
  }

  /** The game cycle's end: the concert's outcome and a way back in. */
  private showEnd(): void {
    this.endShown = true
    const container = this.endHost
    if (!container) return
    void import('@/episodes/endCard').then(({ mountEndCard }) => {
      if (!this.director) return // unmounted meanwhile
      const remove = mountEndCard(container, this.engine?.state.outcome ?? null, {
        newGame: () => void import('@/stores/scenes').then(({ useSceneStore }) => useSceneStore().select('new-game')),
        title: () => void import('@/router').then(({ router }) => router.push('/')),
      }, this.engine ? pieceNotMade(this.engine.state) : null, this.engine && { opus: this.engine.state.opus, motifs: this.engine.motifs, log: this.engine.state.log })
      this.track('end-card', remove)
    })
  }

  /** Debug: the first press starts the slice sequence, later presses end the current episode early. */
  private nextEpisode(): void {
    const d = this.director
    if (!d) return
    if (!this.directorStarted || d.done) {
      this.directorStarted = this.layer!.walker.mover.stopsLift = true // the Mozart run from here (O74, O73)
      this.endShown = false
      d.start()
    } else d.advance()
  }

  actions(): SceneAction[] {
    if (this.input?.frozen) return [] // the capture beat (Q65): no teleport, tour or restart behind the end card
    const { layer, director: d } = this
    // Menu sections (owner 2026-12-03: fold related sections): Episodes, Travel, NPCs, View, in this order.
    const acts: SceneAction[] = []
    acts.push({
      id: 'episode-next',
      group: 'Episodes',
      label: !this.directorStarted || d?.done ? 'Episodes: start the slice sequence (N)' : d?.between ? `Episodes: end the break, start the next (N)` : `Episodes: next (N) — now ${d?.current?.episode ?? '—'}`,
      run: () => this.nextEpisode(),
    })
    DECK_SPAWNS.forEach((p, i) => acts.push({ id: `deck-${i}`, group: 'Travel', label: `Go to deck ${i} (${i})`, run: () => layer?.teleport(p) }))
    // Dev (2026-12-03): stand 1.5 m from the next person of the personnel / the next guest; the interact key talks.
    const walkUpTo = (bodies: NpcPawn[]) => {
      if (!layer || !bodies.length) return
      const b = bodies[this.walkUpIndex++ % bodies.length]
      const [x, y, z] = b.feet
      layer.teleport([x, y, z - 1.5], [0, 0, 1])
    }
    acts.push(
      { id: 'talk-staff', group: 'NPCs', label: 'Talk: walk up to the next of the personnel (dev)', run: () => walkUpTo([...(this.shifts?.staff.values() ?? [])]) },
      { id: 'talk-guest', group: 'NPCs', label: 'Talk: walk up to the next guest (dev)', run: () => walkUpTo(layer?.crowd.pawns.filter((b) => b.archetype.id === 'visitor') ?? []) },
    )
    acts.push(
      { id: 'npc-arrive', group: 'NPCs', label: 'NPCs: 10 visitors arrive by the lift (V)', run: () => layer?.crowd.arrivals(10) },
      { id: 'npc-70', group: 'NPCs', label: 'NPCs: 70 walking (hall, balcony, arrivals)', run: () => layer?.crowd.measureLoad(70) },
      { id: 'npc-clear', group: 'NPCs', label: 'NPCs: clear', run: () => layer?.crowd.clear() },
    )
    acts.push(
      { id: 'tour', group: 'View', label: layer?.tour ? 'Stop scripted tour (T)' : 'Scripted tour, all decks (T)', run: () => layer?.setTour(!layer.tour) },
      { id: 'tour-run', group: 'View', label: 'Scripted tour at a sprint', run: () => layer?.setTour(true, true) },
      { id: 'ceiling', group: 'View', label: layer?.ceilingTransparent ? 'Top-floor ceiling: opaque (C)' : 'Top-floor ceiling: transparent (C)', run: () => layer?.setCeilingTransparent(!layer.ceilingTransparent) },
    )
    return acts
  }

  /**
   * Escape (`src/input/escape.ts`), asked by the shell before it opens the menu. The topmost owner (`keyOwner.ts`)
   * takes it: an open choice dialog keeps the press and stays open (a choice is answered, not dismissed [proposal]),
   * even over the melody keyboard; an inspected item (one option, O91) is put away; an open keyboard closes.
   */
  handleEscape(): boolean {
    const owner = keyOwner({ dialogOpen: this.dialog?.open === true, melodyOpen: this.melody?.isOpen === true })
    if (owner === 'melody') this.melody!.close(); else if (owner === 'dialog') this.dialog!.handleKey('escape') // a choice ignores it
    return owner !== 'scene'
  }

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame)
    const renderer = this.renderer
    const layer = this.layer
    if (!renderer || !layer) return
    const dtFrame = Math.min(0.25, (now - this.lastTime) / 1000)
    this.lastTime = now

    const input = this.view === 'inside' ? this.input : undefined // outside he stands: the run goes on, nobody walks him
    const ax = input?.axes() ?? { forward: 0, right: 0, run: false }
    layer.input.forward = ax.forward
    layer.input.right = ax.right
    layer.input.run = ax.run
    const look = input?.keyLook(dtFrame, layer.pawn.lookPerPx)
    if (look) layer.rig.look(look[0], look[1])

    const t0 = performance.now()
    const nSteps = this.stepper.frame(dtFrame)
    for (let step = 0; step < nSteps; step++) stepStation(FIXED_DT, this.stepParts!)
    this.reachAcc += dtFrame
    if (this.reachAcc >= 1 / REACH_HZ) (this.reachAcc = 0), this.interaction?.refresh()
    const t1 = performance.now()
    this.concert?.cassette?.deck.tick()
    this.concert?.voice.tick(worldNowS()) // the world clock: the lines wait out a pause
    this.concert?.cassette?.device.spin(worldPause.paused ? 0 : dtFrame, !!this.concert?.cassette?.deck.playing)
    layer.frame(dtFrame)
    this.views?.frame(dtFrame, () => layer.render(renderer))
    const t2 = performance.now()

    this.frameStats.record(dtFrame * 1000, t2 - t0, t1 - t0, t2 - t1)

    if (now - this.lastHud >= HUD_EVERY_MS) {
      this.lastHud = now
      this.drawHud()
    }
  }

  private drawHud(): void {
    if (!this.hud) return
    const layer = this.layer!
    const p = layer.walker.position
    const d = this.director
    const iv = this.interview
    const zd = this.zoo
    const n = nightOf(this.clock.minutes)
    const c = this.concert?.cassette
    this.hud.render(hudLines({
      layer,
      speed: this.speed.sample(p.x, p.z, performance.now()),
      stats: this.stats(),
      info: this.info(),
      director: {
        director: d,
        started: this.directorStarted,
        sequenceLength: GAME_SEQUENCE.length,
        opening: iv ? { counts: iv.counts, goal: iv.goal } : undefined,
        zoo: zd
          ? () => ({
              visitorsIn: this.layer?.crowd.pawns.filter((b) => b.archetype.id === 'visitor').length ?? 0,
              arrived: zd.stream.arrived,
              arriving: zd.stream.arriving,
              wallsSinking: zd.wallsSink !== null,
              dropped: zd.drops.items.length,
              found: zd.drops.found.map((i) => i.kind.id).join(', ') || '—',
              walkedOut: zd.walkedOut,
            })
          : undefined,
      },
      time: {
        clockLabel: this.clock.label(),
        timeScale: this.time.scale, minPerUniverseS: this.time.stationMinPerS,
        shift: (this.shifts?.shiftId ?? '').split(':')[0]!,
        guards: [...(this.shifts?.guards.keys() ?? [])],
        staff: this.shifts?.staff.size ?? 0,
        nightDuty: n === null ? null : PERSONNEL[overnight(n)].title,
        barista: this.shifts?.barista?.name,
        talk: this.talk?.phase ? { phase: this.talk.phase, interactions: this.talk.staffTalk.counts.interactions } : undefined,
      },
      story: storyLine(this.engine?.state, this.story.last),
      cassette: c ? { place: c.device.place, transport: c.deck.transport, notes: this.engine?.state.opus.userMelody?.notes.length, last: this.concert?.lastCassette ?? '' } : undefined,
      lastEvent: this.lastEvent,
      pointer: { locked: !!this.pointer?.locked(), refused: !!this.pointer?.lockRefused, hoverLook: this.pointer?.hoverLook ?? true, paused: !!this.pointer?.hoverPaused },
    }))
  }

  private stats(): StationFrameStats {
    return this.frameStats.stats()
  }

  private info(): StationRenderInfo {
    const i = this.renderer?.info
    if (!i) return { calls: 0, triangles: 0, geometries: 0, textures: 0 }
    return { calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures }
  }
}

/** The game's days (owner 2026-12-02): the Resident episodes are the free roaming between them `[inferred]`. */



const GAME_SEQUENCE = ['Opening', 'Zoo', 'Reception', 'Concert'] as const
