/**
 * SAMPLE CONTENT PACK — PLACEHOLDER ONLY.
 *
 * Every line of text, every motif and every NPC here is a stand-in that exercises the mechanism.
 * None of it is the game's dialog or motif list: SCENARIO §6 leaves content to the owner.
 *
 * Drives one thread through Opening → Resident → Zoo → Resident → Reception → Resident → Concert
 * (see sampleThread.test.ts). What it touches, by episode:
 *   Opening    handler introduces (dialog) → intro_done
 *   Resident 1 archivist (proximity, once) → record motif, archivist stage 1
 *   Zoo        crowd reaction → public_mood +1; pilot dwell ≥ 20 s → lived/outside motif, view opens, pilot stage 1
 *   Resident 2 handler (proximity, pilot stage ≥ 1) → tone choice P1
 *   Reception  critic (proximity) → tone choice P2; "as himself" grants a lived motif
 *   Resident 3 archivist (proximity, stage ≥ 1, ≥ 1 lived motif) → archivist stage 2
 *   Concert    opus assembled from held motifs (+ user melody), outcome by mode
 */

import type { ContentEntry } from '../engine/ReactionEngine'
import { EPISODE_ENTITY } from '../engine/types'
import type { MotifDef } from '../motifs'
import { COUNTERS, FLAGS } from '../store'

const PH = '[placeholder]'

export const SAMPLE_NPCS = {
  handler: 'npc.handler',
  archivist: 'npc.archivist',
  pilot: 'npc.pilot',
  critic: 'npc.critic',
  crowd: 'crowd.zoo',
} as const

export const SAMPLE_MOTIFS: MotifDef[] = [
  { id: 'ph.record.overture', source: 'record', tags: [], from: SAMPLE_NPCS.archivist, title: `${PH} record motif` },
  { id: 'ph.lived.port-view', source: 'lived', tags: ['outside'], from: SAMPLE_NPCS.pilot, title: `${PH} lived motif, outside` },
  { id: 'ph.lived.critic-talk', source: 'lived', tags: [], from: SAMPLE_NPCS.critic, title: `${PH} lived motif` },
]

export const SAMPLE_CHOICES = { handlerP1: 'ph.choice.handler-1', criticP2: 'ph.choice.critic-2' } as const

const N = SAMPLE_NPCS

export const SAMPLE_ENTRIES: ContentEntry[] = [
  // ── Opening ──
  { entityId: EPISODE_ENTITY, stimulus: 'visit_started', entry: {
    id: 'ph.opening.intro',
    conditions: [{ kind: 'visit_is', type: 'opening' }, { kind: 'once' }],
    reaction: { kind: 'sequence', steps: [
      { reaction: { kind: 'dialog', speakerId: N.handler, lines: [{ text: `${PH} introduction line` }] } },
      { reaction: { kind: 'set_flag', key: FLAGS.introDone, value: true } },
    ] },
  } },

  // ── Zoo: crowd template reaction feeds public mood only ──
  { entityId: EPISODE_ENTITY, stimulus: 'visit_started', entry: {
    id: 'ph.zoo.crowd-mood',
    conditions: [{ kind: 'visit_is', type: 'zoo' }],
    reaction: { kind: 'add_counter', key: COUNTERS.publicMood, delta: 1 },
  } },

  // ── Archivist: stage 1 in resident time, stage 2 once a lived motif is held ──
  { entityId: N.archivist, stimulus: 'proximity_enter', entry: {
    id: 'ph.archivist.stage2',
    priority: 10,
    conditions: [
      { kind: 'visit_is', type: 'resident' },
      { kind: 'thread_stage', npcId: N.archivist, cmp: { op: 'eq', value: 1 } },
      { kind: 'motif_count', source: 'lived', cmp: { op: 'gte', value: 1 } },
    ],
    reaction: { kind: 'sequence', steps: [
      { reaction: { kind: 'dialog', speakerId: N.archivist, lines: [{ text: `${PH} archivist, stage 2` }] } },
      { reaction: { kind: 'advance_thread', npcId: N.archivist, to: 2 } },
    ] },
  } },
  { entityId: N.archivist, stimulus: 'proximity_enter', entry: {
    id: 'ph.archivist.stage1',
    conditions: [{ kind: 'visit_is', type: 'resident' }, { kind: 'once' }],
    reaction: { kind: 'sequence', steps: [
      { reaction: { kind: 'dialog', speakerId: N.archivist, lines: [{ text: `${PH} archivist, stage 1` }] } },
      { reaction: { kind: 'grant_motif', motifId: 'ph.record.overture' } },
      { reaction: { kind: 'advance_thread', npcId: N.archivist, to: 1 } },
    ] },
  } },

  // ── Pilot: time spent near him at the zoo opens the outside ──
  { entityId: N.pilot, stimulus: 'dwell', entry: {
    id: 'ph.pilot.stage1',
    conditions: [
      { kind: 'visit_is', type: 'zoo' },
      { kind: 'payload_cmp', key: 'seconds', cmp: { op: 'gte', value: 20 } },
      { kind: 'once' },
    ],
    reaction: { kind: 'sequence', steps: [
      { reaction: { kind: 'grant_motif', motifId: 'ph.lived.port-view' } },
      { reaction: { kind: 'open_view', viewId: 'obs-deck' } },
      { reaction: { kind: 'advance_thread', npcId: N.pilot, to: 1 } },
    ] },
  } },

  // ── Handler: tone choice in resident time once the pilot's thread moved ──
  { entityId: N.handler, stimulus: 'proximity_enter', entry: {
    id: 'ph.handler.p1',
    conditions: [
      { kind: 'visit_is', type: 'resident' },
      { kind: 'thread_stage', npcId: N.pilot, cmp: { op: 'gte', value: 1 } },
      { kind: 'once' },
    ],
    reaction: { kind: 'choice', id: SAMPLE_CHOICES.handlerP1, speakerId: N.handler, prompt: `${PH} handler asks`,
      options: [
        { text: `${PH} reply A`, stance: 'expected' },
        { text: `${PH} reply B`, stance: 'himself', effects: [{ kind: 'npc_memory', npcId: N.handler, add: { relationship: 1 } }] },
        { text: `${PH} reply C`, stance: 'evasive' },
      ] },
  } },

  // ── Critic at the reception: the choice that weighs most ──
  { entityId: N.critic, stimulus: 'proximity_enter', entry: {
    id: 'ph.critic.p2',
    conditions: [{ kind: 'visit_is', type: 'reception' }, { kind: 'once' }],
    reaction: { kind: 'choice', id: SAMPLE_CHOICES.criticP2, speakerId: N.critic, prompt: `${PH} critic asks`,
      options: [
        { text: `${PH} reply A`, stance: 'expected', effects: [{ kind: 'add_counter', key: COUNTERS.publicMood, delta: 1 }] },
        { text: `${PH} reply B`, stance: 'himself', effects: [
          { kind: 'grant_motif', motifId: 'ph.lived.critic-talk' },
          { kind: 'add_counter', key: COUNTERS.publicMood, delta: -2 },
        ] },
        { text: `${PH} reply C`, stance: 'evasive' },
      ] },
  } },

  // ── Concert applause line (outcome is resolved by the built-in effect first) ──
  { entityId: EPISODE_ENTITY, stimulus: 'concert_started', entry: {
    id: 'ph.concert.applause',
    conditions: [],
    reaction: { kind: 'dialog', speakerId: N.handler, lines: [{ text: `${PH} the concert plays` }] },
  } },
]
