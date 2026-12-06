/**
 * Who talks to him, and how, per person and phase (playthrough N5; Q131 option A, owner 2026-12-05: "Build it as a
 * per-character intent table (per person and phase: initiates or waits for E, line pool, follows/watches)").
 *
 * A phase with rows here plays only its rows (`playableByStaff`): the Opening is the Doctor's greeting, which ends it;
 * the first roam is everyone's pool, each on E. The other phases keep `STAFF_LINES` as they were until the playthrough
 * notes reach them. The text stays in `STAFF_LINES`; a row names the pool, the interest and the manner.
 */
import { STAFF_LINES, type Line, type StaffId, type TalkPhase } from './staffLines'

export interface Intent {
  /** What this person wants from him in this phase; their lines are about this. */
  interest: string
  /**
   * Who opens the conversation. `E`: they wait for him to press E. Nobody opens one on their own yet: a note that asks
   * for it adds `self` and its behaviour.
   */
  opens: 'E'
  /** Whether they follow or watch him. Nobody does yet: a note that asks for it adds the value and its behaviour. */
  watch: 'none'
  /** The Opening ends once he has answered every line of this pool (Q131 A: the Doctor's greeting). */
  ends?: true
  /**
   * They stay in this room when the phase starts, facing him, until he has answered `until` (one of their pool's lines);
   * then they go to their place for the phase. Owner 2026-12-05: "Yes, keep him in the lab" (Feld, his body check).
   */
  staysIn?: { room: 'lab'; until: Line }
  /** The lines, in order (their text lives in `STAFF_LINES`). */
  pool: readonly Line[]
}

export type IntentPhase = Extract<TalkPhase, 'Opening' | 'Roam'>

export const INTENTS: Readonly<Record<IntentPhase, Partial<Record<StaffId, Intent>>>> = {
  Opening: {
    director: { interest: 'greet him: who she is, what happened to him, what comes next (N1, N2)', opens: 'E', watch: 'none', ends: true, pool: STAFF_LINES.Opening.director! },
  },
  /** The first roam (and any roam before the Zoo's). */
  Roam: {
    director: { interest: 'her instructions and her attitude until the meeting after the Zoo (Q131)', opens: 'E', watch: 'none', pool: STAFF_LINES.Roam.director! },
    historian: {
      interest: 'keep his body and persona in check: the body first, then the memory (N3, Q131)', opens: 'E', watch: 'none', pool: STAFF_LINES.Roam.historian!,
      staysIn: { room: 'lab', until: STAFF_LINES.Roam.historian!.find((l) => l.text === 'Can you stand?')! },
    },
    technician: { interest: 'the machines, his included', opens: 'E', watch: 'none', pool: STAFF_LINES.Roam.technician! },
    pr: { interest: 'the public: when he can be shown', opens: 'E', watch: 'none', pool: STAFF_LINES.Roam.pr! },
  },
}

export const hasIntents = (phase: TalkPhase): phase is IntentPhase => phase in INTENTS
