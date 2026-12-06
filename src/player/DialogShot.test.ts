/** The dialog camera (P5, INBOX 5e9a1c37): a conversation takes the camera slot and hands it back. */
import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { CameraRig, makeMount, type Slottable } from './CameraRig'
import { CUT_EASE_S, DIALOG_EASE_S, DialogCamera, REOPEN_GRACE_S, SHOTS, SPEAKER_MAX_S, TALK_WINDOW_S, TWO_SHOT, reverseShot, twoShot } from './DialogShot'

const chase: Slottable = {
  slotId: 'pawn',
  cameraMount: (out) => (out.position.set(0, 3, -5), out.target.set(0, 1, 0), out),
  applyInput: () => {},
  look: () => {},
  zoom: () => {},
}

function setup() {
  let t = 100
  const rig = new CameraRig(new PerspectiveCamera(), chase, 0.5)
  const feet: Record<string, [number, number, number]> = { doctor: [0, 0, 3] }
  const cam = new DialogCamera(rig, chase, () => [0, 0, 0], (id) => feet[id], () => t)
  return { rig, cam, feet, tick: (s: number) => (t += s) }
}

describe('player/DialogShot', () => {
  it('the two-shot stands behind his shoulder, out to the side, aimed toward the speaker', () => {
    const m = twoShot([0, 0, 0], [0, 0, 3], makeMount())
    expect(m.position.z).toBeCloseTo(-TWO_SHOT.back) // behind him, away from the speaker
    expect(Math.abs(m.position.x)).toBeCloseTo(TWO_SHOT.side) // over a shoulder
    expect(m.target.z).toBeGreaterThan(1.5) // looking toward the speaker
  })

  it('a dialog opened right after walking up to someone takes the slot, easing in', () => {
    const { rig, cam } = setup()
    cam.talkTo('doctor')
    cam.dialog(true)
    expect(rig.slot).toBe(cam.shot)
    expect(rig.easing).toBe(true)
    expect(rig.easeS).toBe(DIALOG_EASE_S)
  })

  it('a dialog nobody was walked up to keeps the chase camera (prompt points, the bed, meditate)', () => {
    const { rig, cam, tick } = setup()
    cam.dialog(true)
    expect(rig.slot).toBe(chase)
    cam.dialog(false)
    cam.talkTo('doctor')
    tick(TALK_WINDOW_S + 0.1)
    cam.dialog(true)
    expect(rig.slot).toBe(chase)
  })

  it('questions in a row keep the shot; closing for good hands the slot back', () => {
    const { rig, cam, tick } = setup()
    cam.talkTo('doctor')
    cam.dialog(true)
    cam.dialog(false)
    tick(REOPEN_GRACE_S / 2)
    cam.update()
    cam.dialog(true) // the next question
    tick(REOPEN_GRACE_S)
    cam.update()
    expect(rig.slot).toBe(cam.shot)
    cam.dialog(false)
    tick(REOPEN_GRACE_S + 0.01)
    cam.update()
    expect(rig.slot).toBe(chase)
  })
})

/** Where a head lands in the frame (NDC: x, y in −1..1, +y up) from a mount, the station camera's fov at 16:9. */
function onScreen(m: ReturnType<typeof makeMount>, head: [number, number, number]) {
  const cam = new PerspectiveCamera(65, 16 / 9, 0.05, 400)
  cam.position.copy(m.position)
  cam.up.copy(m.up)
  cam.lookAt(m.target)
  cam.updateMatrixWorld()
  return new Vector3(...head).project(cam)
}
/** The dialogue bar covers the bottom ~30 % of the view at 720 p (NDC y below −0.4): heads stay above this line. */
const BAR_TOP_NDC = -0.3

describe('player/DialogShot framing (dialogue pass 2026-12-05: shot / reverse-shot, heads clear of the bar)', () => {
  for (const d of [1.2, 1.8, 2.5, 4]) {
    for (const [name, shot] of [['shot (onto the speaker)', twoShot], ['reverse (onto him)', reverseShot]] as const) {
      it(`${name}, ${d} m apart: both heads in frame, above the bar, and apart (neither hides the other)`, () => {
        const m = shot([0, 0, 0], [0, 0, d], makeMount())
        const his = onScreen(m, [0, SHOTS.over.eye, 0])
        const hers = onScreen(m, [0, SHOTS.over.eye, d])
        for (const h of [his, hers]) {
          expect(Math.abs(h.x)).toBeLessThan(0.85)
          expect(h.y).toBeGreaterThan(BAR_TOP_NDC)
          expect(h.y).toBeLessThan(0.8)
          expect(h.z).toBeLessThan(1) // in front of the camera
        }
        expect(Math.abs(his.x - hers.x)).toBeGreaterThan(0.35)
      })
    }
    it(`the 180° rule at ${d} m: shot and reverse keep him on the same side of the screen`, () => {
      const a = twoShot([0, 0, 0], [0, 0, d], makeMount())
      const b = reverseShot([0, 0, 0], [0, 0, d], makeMount())
      const side = (m: ReturnType<typeof makeMount>) => Math.sign(onScreen(m, [0, SHOTS.over.eye, 0]).x - onScreen(m, [0, SHOTS.over.eye, d]).x)
      expect(side(a)).toBe(side(b))
    })
  }
})

describe('player/DialogShot capture beat (deny slice 1, Q65): the shot on her is held for good', () => {
  it('from the reverse: cuts back to her and never gives the slot back, whatever dialogs do', () => {
    const { rig, cam, tick } = setup()
    const letterbox: boolean[] = []
    cam.onActive = (on) => void letterbox.push(on)
    cam.talkTo('doctor')
    cam.dialog(true, 1)
    tick(1.1), cam.update()
    expect(rig.slot).toBe(cam.reverse)
    cam.capture('doctor')
    expect(rig.slot).toBe(cam.shot)
    cam.dialog(false)
    tick(REOPEN_GRACE_S * 10), cam.update()
    cam.dialog(true, 1)
    tick(60), cam.update()
    expect(rig.slot).toBe(cam.shot)
    expect(letterbox).toEqual([true])
  })
  it('with the chase camera up (no dialog): takes the shot on her', () => {
    const { rig, cam } = setup()
    cam.capture('doctor')
    expect(rig.slot).toBe(cam.shot)
    expect(rig.easeS).toBe(DIALOG_EASE_S)
  })
  it('KNOWN NEGATIVE: without the capture the same closing hands the slot back to the chase camera', () => {
    const { rig, cam, tick } = setup()
    cam.talkTo('doctor')
    cam.dialog(true)
    cam.dialog(false)
    tick(REOPEN_GRACE_S * 10), cam.update()
    expect(rig.slot).toBe(chase)
  })
})

describe('player/DialogShot beats: on the speaker while her line is read, then the reverse on him', () => {
  it('opens on her, cuts (quick ease) to the reverse after her line; the next question cuts back to her', () => {
    const { rig, cam, tick } = setup()
    const letterbox: boolean[] = []
    cam.onActive = (on) => void letterbox.push(on)
    cam.talkTo('doctor')
    cam.dialog(true, 2)
    expect(rig.slot).toBe(cam.shot)
    tick(1.9)
    cam.update()
    expect(rig.slot).toBe(cam.shot)
    tick(0.2)
    cam.update()
    expect(rig.slot).toBe(cam.reverse)
    expect(rig.easeS).toBe(CUT_EASE_S)
    cam.dialog(false)
    tick(REOPEN_GRACE_S / 2)
    cam.update()
    cam.dialog(true, 1) // the Doctor's next question
    expect(rig.slot).toBe(cam.shot)
    cam.dialog(false)
    tick(REOPEN_GRACE_S + 0.01)
    cam.update()
    expect(rig.slot).toBe(chase)
    expect(letterbox).toEqual([true, false])
  })
  it('a long line holds her at most SPEAKER_MAX_S; no reading time given: she keeps the frame', () => {
    const { rig, cam, tick } = setup()
    cam.talkTo('doctor')
    cam.dialog(true, 30)
    tick(SPEAKER_MAX_S + 0.01)
    cam.update()
    expect(rig.slot).toBe(cam.reverse)
    const b = setup()
    b.cam.talkTo('doctor')
    b.cam.dialog(true)
    b.tick(60)
    b.cam.update()
    expect(b.rig.slot).toBe(b.cam.shot)
  })
})
