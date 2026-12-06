/**
 * What the personnel say, per phase (owner 2026-12-02 roles, SCENARIO §4a-bis). Every line is `[proposal]`: the
 * owner writes the story; this is the first full pass in each role's voice. Keyed by `CastId` (cast contract): a line
 * never names a body or a person, only the speaker's id.
 *
 * Voices:
 *  - director (the Doctor): clinical, short, says "we"; responsible for him and for the project.
 *  - technician (first assistant): practical, talks in parts and tolerances, awkward with him as a person.
 *  - historian (second assistant): precise and curious; the record, letters, what was written down.
 *  - pr (fourth assistant): bright, scheduled, sells; the public is an audience.
 * The third assistant does not exist: nobody names or acknowledges him. Lines only leave the gap where he would be
 * (the rota that skips a number, a kit signed out and never back, the shelf nobody catalogued). `HINTS_THIRD` lists them.
 *
 * Open decisions (SCENARIO §8) are written around, never decided: a line that rests on one carries `dependsOn` and is
 * held out of play by `playable()` until the owner settles it. None is held today: F2 and the disclosure rule were
 * decided 2026-12-03. The AI draw can break disclosure through three channels (SCENARIO §2): the journalist
 * (`visitContent.ts`), the technician's slip and his own admission to the fourth assistant (both below).
 */
import type { Stance, Substrate } from '@/narrative/engine/types'
import type { CastId } from '@/characters/cast'
import { ARCHIVE_VOICE } from './playbackContent'
import { T4_SISTER } from './endBeats'

export type Phase = 'Opening' | 'Roam' | 'Zoo' | 'Reception' | 'Concert'
/** What the staff can be saying: a phase's lines, the night-duty line, or the second roam (after the Reception). */
export type TalkPhase = Phase | 'Night' | 'Roam2'
export type StaffId = Extract<CastId, 'director' | 'technician' | 'historian' | 'pr'>
/** An open owner decision a line rests on (SCENARIO §8): F2 = is he told he is Mozart; disclosure = the AI-draw rule. */
export type OpenDecision = 'F2' | 'disclosure'

export interface Line {
  text: string
  /** Answer options; default Yes / No. In the Opening the first option counts as the "yes". One option: a line he only acknowledges. */
  options?: [string, string] | [string]
  /**
   * Playthrough 2026-12-05 N1 (owner, option A): every answer is a yes (an introduction: "OK" or "Can I ask more?").
   * It moves the speaker on and keeps her chain going; it is never a refusal, so the deny check (Q64) does not count it.
   */
  ack?: true
  /** `[proposal: depends on …]`: kept as content, held out of play until the owner decides. */
  dependsOn?: OpenDecision
  /** Only on this substrate draw. */
  substrate?: Substrate
  /** A motif id the first option grants (registered by the scene's motif registry; `playbackContent.ts`). */
  grants?: string
  /** AI draw: the first option, said where a guest can overhear, tells the public what he is made of. */
  breaksDisclosure?: true
  /** Easy (D4-A): the first option names the concert (`requestConcert`). */
  callsConcert?: true
  /**
   * The Opening (scene pass T-A, 2026-12-04): what he must hear before the lab lets him go. If the three yes answers end
   * the Opening before this line was put to him, the speaker says this, the line without its question, instead.
   */
  closing?: string
  /** Easy (D4-A): the line while no concert date is named (playtest B4); `text` assumes a printed date. */
  undated?: string
  /** Answering this line notes the station time under this name (see `waits`). */
  marks?: string
  /** Held until the line that `marks` this name was answered at least `minutes` of station time ago (playtest C4). */
  waits?: { mark: string; minutes: number }
  /**
   * The same person's next line, only after answer `on` (0 first, 1 second). `now`: her reply, put at once on the same
   * card (the roam talk; otherwise it waits for the next E). N8 (owner 2026-12-05): "Have her reply to 'Something does'".
   */
  followUp?: { on: 0 | 1; line: Line; now?: true }
  /**
   * Deny slice 1 (Q64, owner 2026-12-05): a compliance line. While he has said yes to none of the speaker's compliance
   * lines, a no moves her on to her next line instead of asking again; on the line that carries `warn` the first no
   * brings the warning (the same question, worded `warn`) and the second no disables him (the game is lost, Q65).
   * One yes to any of them and the check is over: her lines run as before.
   */
  deny?: { warn?: string }
}

/** Lines that can be played now: drops the ones resting on an open decision, and the other draw's lines. */
export function playable(lines: readonly Line[] | undefined, substrate?: Substrate): Line[] {
  return (lines ?? []).filter((l) => !l.dependsOn && (!l.substrate || l.substrate === substrate))
}

export const STAFF_LINES: Readonly<Record<TalkPhase, Partial<Record<StaffId, readonly Line[]>>>> = {
  /**
   * The lab, Day 1 07:00. Since Q131 (owner 2026-12-05, option A; playthrough N5) the Opening is the Doctor's greeting
   * alone: answering it ends the Opening. Her instructions and Feld's lines wait for E in the first roam (`Roam`;
   * who says what is the intent table, `intents.ts`). The technician's line is kept but not played (she is on her round,
   * O42, and the Opening has no row for her).
   */
  Opening: {
    director: [
      {
        // Playthrough 2026-12-05 N1 (owner, option A): she opens with who she is, what happened to him and what comes
        // next, not a checkup. "OK" is the skip; "Can I ask more?" brings how it was done, and the hint of his work.
        // N2 (owner 2026-12-05): his wording, in paragraphs (a blank line between them; the bar keeps the breaks).
        text: 'Good morning.\n\nYou are Mr. Mozart. I am the doctor. I lead this laboratory.\n\nYou died and we have brought you back. Welcome back to life.\n\nThe station is your home for now. Walk, rest, get used to the modern world. Tomorrow we meet and I will answer your questions.',
        options: ['OK', 'Can I ask more?'],
        ack: true,
        followUp: {
          on: 1,
          line: {
            text: 'Briefly, then. We had a body for you, and everything written by you and about you: letters, scores, accounts. From all of it we built one snapshot of you, and woke you at the moment you died. How it is done is our work, not yours. Yours is different: after tomorrow\'s meeting I will have a task for you. Music. Until then, rest.',
            options: ['OK'],
            ack: true,
          },
        },
      },
    ],
    technician: [{ text: 'First assistant, technical. I keep the machines here running, yours included. Is the light all right for your eyes?', options: ['It is fine', 'Too bright'] }],
  },
  /** Free roam: one conversation each, anywhere he can go; any answer moves on. */
  Roam: {
    director: [
      // Q131 (owner 2026-12-05): her instructions until the meeting, on E; the deny check (Q64, Q71) moved here with it.
      {
        // Playtest C4 asked it of him; since O74 (2026-12-05) the lift waits while he is in it, and the receptionist says he cannot leave (O73). `[proposal]`
        text: 'You may walk anywhere inside the doors. The lift is for arrivals; I would rather you stayed up here. We will talk every day. Agreed?',
        options: ['Agreed', 'Why up here?'],
        // Q64: the one line she warns about; the warning is her last question before the trial is stopped `[proposal]`.
        // N7 (owner 2026-12-05): worded for one no (Q131: a single no to this line brings it).
        deny: { warn: 'I need a yes to this one. I will ask once more: you stay up here, inside the doors. Agreed?' },
      },
      {
        text: 'You found the corridors. Tonight I stay on board; after me the first, the second, the fourth. That is the whole rota. Anything feel wrong?',
        options: ['Nothing yet', 'Something does'],
        // N8 (owner 2026-12-05): she answers "Something does"; Feld keeps his body and persona in check (Q131). Wording kept by the owner: "Keep it"
        followUp: {
          on: 1,
          now: true,
          line: { text: 'Then tell Feld today, whatever it is: your hands, your sight, a voice that is not yours. Keeping you in one piece is his work.', options: ['OK'], ack: true },
        },
      },
    ],
    technician: [
      { text: 'Lift doors stick on deck two; logged it four times. And somebody keeps signing out my calibration kit and never signing it back. Not you?', options: ['Not me', 'Who would?'] },
    ],
    historian: [
      // N9 (owner 2026-12-05): "Move his introduction line before the body check": he says who he is first.
      { text: 'Second assistant. I mapped what you remember: letters, scores, what other people wrote. May I check it with you, slowly?', options: ['Yes', 'Not yet'] },
      // N3 + Q131 (owner 2026-12-05): his interest is his body and persona; the body check is his, not the Doctor's. The
      // claim first, then the question on its own line, so the question stays if he only acknowledges the claim.
      { text: 'Your heart and lungs read normal. Your hands may feel borrowed for a day or two.', options: ['OK'], ack: true },
      { text: 'Can you stand?', options: ['I can stand', 'Not yet'] },
      {
        text: 'Close your eyes for me. Do you hear anything? A key, a tune, a voice?',
        options: ['I hear something', 'Only silence'],
        // N10 (owner 2026-12-05): "Have him reply to 'I hear something'", at once on the same card. Wording kept by the owner: "Keep it"
        followUp: {
          on: 0,
          now: true,
          line: { text: 'Good. Keep it, and do not chase it. If it is still there tomorrow, tell me what it was: that is how I know the map holds.', options: ['OK'], ack: true },
        },
      },
      { text: 'The letters came back to you first and the music last. It surprises everyone but me. Has anything come back today?', options: ['Something has', 'Nothing yet'] },
      { text: 'The archive index skips a shelf, the third one. I keep meaning to ask who catalogued it. Will you look with me some day?', options: ['I will', 'Not today'], marks: 'third-shelf' },
      // Source gap 3 (T13): the skipped shelf holds a voice, not music. Works after either answer above.
      { text: 'I looked at the third shelf after all. One cassette, and it is a voice, not music: an old poet reading, older than the archive. Will you play it on your deck?', options: ['Play it', 'Leave it'], grants: ARCHIVE_VOICE, waits: { mark: 'third-shelf', minutes: 60 } },
    ],
    pr: [
      { text: 'Fourth assistant, public relations. Do not ask about the numbering; it confuses the brochures. People want to see you. Shall I tell them you are ready?', options: ['Tell them', 'Not yet'] },
    ],
  },
  /** After 19:00: only the one on overnight duty is on board, and says this in a roam. The third's night is skipped. */
  Night: {
    director: [{ text: 'My night. After the fourth comes the Doctor again. Nobody asks why it skips. Will you try to sleep?', options: ['I will try', 'Why does it?'] }],
    technician: [{ text: 'Night shift. Pumps, air and you: three readings an hour. Pretend I am not here; the pumps do. Anything rattling?', options: ['Nothing', 'Something'] }],
    historian: [{ text: 'I stay tonight. The archive is quiet after seven, and the letters read differently. Do you remember working at night?', options: ['I think I do', 'Not yet'] }],
    pr: [{ text: 'My turn on the rota. No cameras until seven, I promise. So, off the record: how are you holding up?', options: ['Holding', 'Ask me tomorrow'] }],
  },
  /** The second free roam, after the Reception: the eve of the concert. */
  Roam2: {
    director: [{ text: 'Tomorrow the hall. Your resting pulse is up nine. We call that anticipation. Do you?', undated: 'The hall waits for a date. Your resting pulse is up nine anyway. We call that anticipation. Do you?', options: ['I do', 'I call it fear'] }],
    technician: [{ text: 'Fresh belt in the player, and I kept the old one in case. Tape stretches if you worry it. Do you trust it?', options: ['I trust it', 'Not quite'] }],
    historian: [
      { text: 'The story says he wrote an overture the night before it was played. Please do not feel obliged. Will you sleep?', undated: 'The story says he wrote an overture the night before it was played. The hall waits for a date, so tonight is not that night. Will you sleep?', options: ['I will sleep', 'I may work'] },
      // Source gap 3 again: Roam lines do not repeat, so the third shelf stays reachable here until he takes it.
      { text: 'There is a cassette on the shelf the index skips: a voice, not music, an old poet reading. It is the last quiet evening. Will you play it?', undated: 'There is a cassette on the shelf the index skips: a voice, not music, an old poet reading. The hall waits for a date, and the evening is quiet. Will you play it?', options: ['Play it', 'Leave it'], grants: ARCHIVE_VOICE },
    ],
    pr: [{ text: 'Eve of the concert. The posters are up and one of them even spells you right. Anything I should not announce?', undated: 'The posters wait for a date; my drafts are ready and one even spells you right. Anything I should not announce?', options: ['Nothing', 'The tape, for now'] }],
  },
  /** The Zoo: he is behind the glass; these are said once the walls are down (or by the technician on his round, at the glass). */
  Zoo: {
    director: [{ text: 'They paid to look; you owe them nothing else. If it became too much, the button was always yours. Did it?', options: ['I managed', 'It did'] }],
    technician: [{ text: 'That glass is rated for a lot more than a crowd. You were safe in there. From them, I mean. You all right?', options: ["I'm all right", 'Safe is not free'] }],
    historian: [
      { text: 'I wrote down what the balcony said about you. Half of it is from biographies, and the other half is wrong. Want to read it?', options: ['Show me', 'Keep it'] },
      // Source gap T4 (N5, D6-A): his sister; the record on her is too thin to rebuild. `[proposal]`
      { text: 'There is your sister. The record on her is too thin to build from: some letters, a diary, one portrait. Do you want what there is?', options: ['Tell me', 'Let her be'], grants: T4_SISTER },
    ],
    pr: [{ text: 'Record numbers on the balcony. Next time, wave once; it costs nothing and it sells the reception. Deal?', options: ['Deal', 'No waving'] }],
  },
  /** The Reception: the hosts on the aisle; the guests' tone choices are in `visitContent.ts`. */
  Reception: {
    director: [{ text: 'Tonight they want to talk, not just look. Be whoever you are. I will be near the aisle. Ready?', options: ['Ready', 'Stay close'] }],
    technician: [
      { text: 'I asked for the night off. They said a full staff photographs better. So here I am, photographing. Need anything?', options: ['A drink', 'Nothing'] },
      { text: "Firmware's patched. Sorry, I mean you slept well?", options: ['Firmware?', 'Well enough'], substrate: 'ai', breaksDisclosure: true },
    ],
    historian: [{ text: 'The critic will quote a letter at you. It is probably misquoted. You may tell him so. Will you?', options: ['I might', 'I will let it go'] }],
    pr: [
      { text: 'Patrons first, critics second, journalists never alone. Smile at the cameras. Shall I walk you round?', options: ['Walk me round', 'I will go alone'] },
      {
        text: 'One rule tonight: if anyone asks what you are made of, you are Mozart, full stop. The ticket says Mozart. Clear?',
        options: ['Clear', 'And if I say otherwise?'],
        substrate: 'ai',
        followUp: {
          on: 1,
          line: {
            text: 'Then you say it to a room that bought tickets for Mozart, and I rewrite the brochure at midnight. Are you going to say it?',
            options: ['"I am a machine." (aloud)', 'No. Mozart, then.'],
            substrate: 'ai',
            breaksDisclosure: true,
          },
        },
      },
    ],
  },
  /** The Concert: by the east side of the stage, before the tape plays. */
  Concert: {
    director: [{ text: 'Whatever is on that tape was made here, with us. I am proud of it, whatever they decide. Shall we?', options: ['We shall', 'Not yet'] }],
    technician: [{ text: 'I checked the player twice: heads clean, belt new. If it stops, it is not the machine. Go on?', options: ['Go on', 'Check it again'] }],
    historian: [{ text: 'Nobody will hold the tape up against the record tonight. Except me, later, quietly. Do you mind?', options: ['I do not mind', 'Please do not'] }],
    pr: [{ text: 'Sold out, standing room on the balcony. Whatever is on the tape, I have already called it a premiere. Ready?', options: ['Ready', 'Give me a minute'] }],
  },
}

/** Where the third assistant's absence shows, for review: the line, and who says it. Nobody names him. */
export const HINTS_THIRD: readonly { by: CastId | 'guard' | 'barista'; text: string }[] = [
  { by: 'director', text: STAFF_LINES.Roam.director![0].text },
  { by: 'technician', text: STAFF_LINES.Roam.technician![0].text },
  { by: 'historian', text: STAFF_LINES.Roam.historian![1].text },
  { by: 'pr', text: STAFF_LINES.Roam.pr![0].text },
  { by: 'director', text: STAFF_LINES.Night.director![0].text },
]

// ─── Barks: one-liners from the generic people, keyed by role ────────────────

/** The station crew (O73 O76 O78, ledger Q39 `[assumed]`): the people with a post who are not the personnel. */
export type CrewRole = 'receptionist' | 'mechanic' | 'clerk'
export type BarkRole = 'guard' | 'barista' | 'visitor' | CrewRole

/**
 * The receptionist is the one who tells him he cannot leave the station (owner O73, 2026-12-05). She says it when the
 * lift waits for him (O74, `Lift.ts` `onHeld`) and the first time he speaks to her. `[proposal]` wording.
 */
export const LEAVE_LINES: readonly string[] = [
  'I am sorry: the lift will not take you. You cannot leave the station.',
  'You stay on board. That comes from the Doctor, not from me, but I am the one who has to say it.',
]

/**
 * `any` plays in every phase; a phase list adds to it. `disclosed` takes the phase list's place once the public knows
 * what he is (`disclosure_broken`). `first` is said the first time he speaks to that role, before the pool. Guards and
 * baristas have lives that go on off the station; the crew's pools are hearsay for him to collect (O76).
 */
export const BARKS: Readonly<Record<BarkRole, { any: readonly string[]; disclosed?: readonly string[]; first?: string } & Partial<Record<Phase, readonly string[]>>>> = {
  guard: {
    any: [
      'Keep clear of the lift, please.',
      'Shift change at fourteen hundred. Then home.',
      'My kid has a recital on Thursday. I am on nights.',
      'Third office on the north row has been locked since I started. Nobody has the key.',
      'Nothing personal. Doors are doors.',
      'Night shift again next week. The rota never sleeps.',
    ],
    Zoo: ['Stay behind the line, folks. He is not going anywhere.', 'No tapping on the glass.'],
    Reception: ['Coats by the lift. No, I cannot hold your drink.', 'Ten more minutes, then we start moving them out.'],
    Concert: ['Balcony is full. Standing room only.', 'Nobody on the stage. That includes you, sir.'],
  },
  barista: {
    any: [
      'Long one or short one?',
      'This machine is older than the station.',
      'Four mugs on the assistants\' tray. One always comes back full.',
      'First one is on the house. They all are, for you.',
      'I am off at seven. My sister has the night shift.',
    ],
    Zoo: ['Busy day. They all want the window seat on the balcony.'],
    Reception: ['Champagne is for the guests. You get coffee. Sorry.'],
    Concert: ['I will hear it from back here. Turn it up.'],
  },
  // O73: the greeter at her desk outside the reception's main door.
  receptionist: {
    first: LEAVE_LINES[0],
    any: [
      LEAVE_LINES[1],
      'Everyone signs in at this desk. One name on the old staff list never does, and nobody will tell me whose it is.',
      'The mechanic sleeps in his workshop. He says the steam room pipes talk at night.',
      'Tomorrow: two school groups, and a critic who has already written the review.',
      'Cashless, all of it. They are billed on the way out; I only smile on the way in.',
    ],
    Zoo: ['They ask me where you sleep. I tell them it is in the brochure. It is not.'],
    Reception: ['Coats, names, badges. Then the Doctor takes them off my hands.'],
  },
  // O78: the floor's base mechanic (not the First assistant): the workshop, repairs, the steam room.
  mechanic: {
    first: 'Mechanic. Not the First assistant: I do the floor, the pipes and the steam room. You break it, I fix it.',
    any: [
      'Steam room valve again. Third time this week somebody turned it to the top.',
      'I fix what the First assistant has no time for: doors, drains, the coffee machine.',
      'I sleep here, in the workshop. The commute is short.',
      'The lift waits while somebody stands in it. Good sensor. I fitted it.',
      'Guards come and go. I stay with the pipes.',
    ],
  },
  // O76: the gift shop's clerk. No till on screen: payment is cashless and automated.
  clerk: {
    first: 'Gift shop. Nobody pays at a till here; just look. I am here if you want company.',
    any: [
      'Postcards of you sell best. The portrait ones, not the real you.',
      'Nobody pays at the counter; the station bills them. I keep the shelves full.',
      'A lady asked whether you sign the music boxes. I said I would ask you.',
      'The snow globes are on back order. Snow, on a station.',
    ],
    Zoo: ['Busiest hour of the week. Half of them only want the bag with your face on it.'],
  },
  visitor: {
    any: ['Is that really him?', 'He is shorter than the portraits.', 'My grandmother had his records. Well, somebody\'s records.'],
    Zoo: ['He looked at me!', 'Can he hear us through that?', 'Do you think he remembers dying?', 'He just walks round and round.', 'Throw him something. No, not that.'],
    Reception: ['Say something in German!', 'I hear he composes in his sleep.', 'Is it rude to ask him for an autograph?', 'He is quite charming, for a copy.'],
    Concert: ['Here he comes.', 'A cassette? How quaint.', 'If it is the famous one I will cry.', 'Shh, it is starting.'],
    disclosed: ['So it is a machine.', 'Did you hear? It came out, right here.', 'The ticket said Mozart.', 'Who built it, then? Let them take the bow.', 'Can a machine look that nervous?'],
  },
}

/** A bark for a role in a phase (the `any` pool plus the phase's own). */
export function barkFor(role: BarkRole, phase: Phase, rnd: () => number = Math.random): string {
  const pool = [...BARKS[role].any, ...(BARKS[role][phase] ?? [])]
  return pool[Math.floor(rnd() * pool.length) % pool.length]
}

/** Re-exported so content files share one stance vocabulary. */
export type { Stance }
