/**
 * Narrative layer (station track slice 3) — headless, no three / Rapier imports.
 * Design: docs/SCENARIO.md §5; build notes: docs/EPISODES-ARCHITECTURE.md "slice 3 narrative build".
 *
 * ════════════════════════════════════════════════════════════════════════════════════════════
 *  STIMULUS INTERFACE — what the station side emits (for the integrator)
 * ════════════════════════════════════════════════════════════════════════════════════════════
 *
 *   engine.emitStimulus({ type, entityId, sourceId?, payload })      // synchronous
 *   engine.tick(deltaSeconds)                                        // every frame: story time + sequences
 *
 *   type             entityId        payload                          emitter          built-in store effect
 *   ───────────────  ──────────────  ───────────────────────────────  ───────────────  ──────────────────────────────────
 *   visit_started    'episode'       { type: EpisodeKind, index }     EpisodeDirector  state.visit = {type,index}; log;
 *                                                                                      opening + countdown → visits_left=N
 *   visit_ended      'episode'       { type: EpisodeKind, index }     EpisodeDirector  log; zoo/reception + countdown →
 *                                                                                      visits_left −1
 *   proximity_enter  npc id          —                                NPC stimuli      npc.met = true, lastSeenVisit
 *   proximity_exit   npc id          —                                NPC stimuli      —
 *   dwell            npc id          { seconds }  (this stay so far,  NPC stimuli      npc.dwellSeconds = max(…)
 *                                    sent when a threshold crosses)
 *   played_for       npc id          { motifId }  (must be held)      device / UI      log 'play' (not held → warning, dropped)
 *   choice_made      speaker id      { choiceId, option }             dialog UI        resolves the pending choice:
 *                                                                                      stance counters, log, effects
 *   concert_started  'episode'       { index }                        EpisodeDirector  opus assembled, outcome resolved,
 *                                                                                      NARRATIVE_EVENTS.OUTCOME emitted
 *   (kept from the source engine: interact, look_at, scene_entered, flag_changed {key,value}, custom {name,data?})
 *
 *   EpisodeKind = 'opening' | 'resident' | 'zoo' | 'reception' | 'concert'.
 *   visit_started / visit_ended fire for EVERY episode, opening and resident included; `index` counts public
 *   visits begun so far (0 for the opening, unchanged through a resident episode). For the concert, emit
 *   visit_started {concert} then concert_started. Which episode comes next: nextEpisode(state, rules) — the
 *   narrative decides the order and the countdown; the director plays it and reports back with these stimuli.
 *   Order of a stay near an NPC: proximity_enter → dwell* → proximity_exit.
 *
 *   Outbound (engine.on(event, fn)): REACTION_EVENTS.DIALOG_START / PLAY_ANIMATION / SEQUENCE_*,
 *   NARRATIVE_EVENTS.CHOICE_PRESENTED (stance labels only when the mode shows hints) / CHOICE_RESOLVED /
 *   MOTIF_GRANTED / OPEN_VIEW {viewId} / OUTCOME (Outcome) / WARNING {message}.
 *
 *   Save: save(engine.state) → string; restore: engine.setState(load(string)). The content pack is
 *   re-registered on a fresh engine; once/cooldown state, the pending choice and the event log are in the save.
 * ════════════════════════════════════════════════════════════════════════════════════════════
 */

export * from './engine'
export * from './store'
export * from './motifs'
export * from './modes'
export * from './concert'
export * from './melody'
export { branchesTaken, logOpeningLeft, logRunStart, unregisteredChoice } from './branchLog'
export { DISABLED_SCREEN, disableHim } from './deny'
export { GUEST_CAST, THREAD_ENTRIES, THREAD_MOTIFS } from './content/threads'
