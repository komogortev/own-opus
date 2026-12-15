// @vitest-environment happy-dom
/**
 * Bodies too large to bracket keep a dot and their distance (owner 2026-12-14, after "on approach to Moon, it lost its
 * label indicator": "I'd still want to see perhaps a dot with a distance as a label. I want to see distance to the
 * object"): a dot at the body's centre, "Moon · 14.5 km" (her distance to its ground), pinned to the screen's edge while
 * the centre is off screen; one per body; the lock as before. KNOWN POSITIVE: R6 (`30b4425`) returns nothing for it.
 */
import { describe, expect, it } from 'vitest'
import { PerspectiveCamera, Sphere, Vector3 } from 'three'
import { TOY } from '@/universe/profiles'
import { UniverseFrames } from '@/universe/station'
import { mountBrackets } from '@/ui/brackets'
import { BRACKETS, bracketTargets, selectBrackets } from './bracketTargets'
import { DOT_LABEL, bracketViews, edgePoint, projectPoint, spreadDots } from './bracketsMount'

const W = 1600, H = 900

function moonAt(km: number, turn = 0, lock: string | null = null, pitch = 0) {
  const frames = new UniverseFrames(TOY.planets, TOY.station)
  const ts = bracketTargets(frames, TOY.station.id, new Sphere(new Vector3(), 800), 5000)
  const moon = ts.find((t) => t.id === 'moon')!
  const her = moon.scene.clone().add(new Vector3(0, 0, km * 1000))
  const eye = new PerspectiveCamera(65, W / H, 0.05, 400)
  eye.position.copy(her)
  eye.lookAt(moon.scene)
  eye.rotateY(turn)
  eye.rotateX(pitch)
  eye.updateMatrixWorld()
  const pxPerRad = (eye.projectionMatrix.elements[5]! * H) / 2
  const got = selectBrackets(ts.filter((t) => t.id === 'moon'), eye.position, (q) => projectPoint(eye, q, W, H), pxPerRad, lock, her, (q) => edgePoint(eye, q, W, H))
  return { moon, got, pxPerRad }
}

describe('a body too large to bracket: a dot and its distance', () => {
  it('the toy Moon from 15 km (over 40 px): a dot at its centre, her distance to its ground', () => {
    const { moon, got, pxPerRad } = moonAt(15)
    expect(2 * Math.atan(moon.radius / 15_000) * pxPerRad).toBeGreaterThan(BRACKETS.maxPx) // KNOWN POSITIVE: too large for a box
    expect(got.length).toBe(1)
    expect(got[0]!.dot).toBe(true)
    expect(got[0]!.x).toBeCloseTo(W / 2, 0)
    expect(got[0]!.y).toBeCloseTo(H / 2, 0)
    expect(got[0]!.distance).toBeCloseTo(15_000 - moon.radius, 0)
    expect(bracketViews(got, null, { pos: new Vector3(), vel: new Vector3() })[0]!.label).toBe(`Moon · ${((15_000 - moon.radius) / 1000).toFixed(1)} km`)
  })

  it('its centre off screen (turned 90° away, and behind): the dot sits on the screen edge toward it', () => {
    const right = moonAt(15, Math.PI / 2).got[0]! // turned left by 90°: the Moon is to the right
    expect(right.dot).toBe(true)
    expect(right.x).toBeCloseTo(W - (DOT_LABEL.w / 2 + 10), 0) // on the right edge, its label's half-width in
    expect(right.x).toBeLessThanOrEqual(W)
    expect(Math.abs(right.y - H / 2)).toBeLessThan(5)
    const behind = moonAt(15, Math.PI * 0.75).got[0]! // 135°: behind and to the right
    expect(behind.dot).toBe(true)
    expect(behind.x).toBeCloseTo(W - (DOT_LABEL.w / 2 + 10), 0)
  })

  it('small, it keeps its box (no dot); locked and large, the box as before', () => {
    const far = moonAt(60).got[0]!
    expect(far.dot ?? false).toBe(false)
    const frames = new UniverseFrames(TOY.planets, TOY.station)
    const ts = bracketTargets(frames, TOY.station.id, new Sphere(new Vector3(), 800), 5000).filter((t) => t.id === 'moon')
    const eye = new PerspectiveCamera(65, W / H, 0.05, 400)
    eye.position.copy(ts[0]!.scene).add(new Vector3(0, 0, 15_000))
    eye.lookAt(ts[0]!.scene)
    eye.updateMatrixWorld()
    const locked = selectBrackets(ts, eye.position, (q) => projectPoint(eye, q, W, H), (eye.projectionMatrix.elements[5]! * H) / 2, 'moon', eye.position, (q) => edgePoint(eye, q, W, H))
    expect(locked.length).toBe(1)
    expect(locked[0]!.dot ?? false).toBe(false)
  })

  it('pinned to the edge, the label stays on screen (on-screen: "Planet a · 5.3 km" cut at the right edge)', () => {
    const right = moonAt(15, Math.PI / 2).got[0]!
    expect(right.x + DOT_LABEL.w / 2).toBeLessThanOrEqual(W)
    // on screen but near the edge (the eye pitched up 32°: its centre 27 px above the bottom): held at the margin too
    // (review: on screen it took the raw place, its label cut, then jumped ~60 px as it pinned)
    const low = moonAt(15, 0, null, (32 * Math.PI) / 180).got[0]!
    expect(low.y).toBeCloseTo(H - DOT_LABEL.h * 2, 0)
  })

  it('two dots at one edge spot step apart until their labels do not touch (on-screen: the Sun and Planet a 14 px apart); KNOWN POSITIVE before, touching', () => {
    const v = (id: string, x: number, y: number) => ({ id, cls: 'Planet', label: id, x, y, size: 6, lock: null, dot: true })
    const views = [v('a', 1530, 841), v('b', 1530, 855), v('c', 800, 450)]
    const touch = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.abs(p.x - q.x) < DOT_LABEL.w && Math.abs(p.y - q.y) < DOT_LABEL.h
    expect(touch(views[0]!, views[1]!)).toBe(true)
    const out = spreadDots(views, W, H)
    expect(touch(out[0]!, out[1]!)).toBe(false)
    expect(out[0]).toMatchObject({ x: 1530, y: 841 }) // the first stays
    expect(out[2]).toMatchObject({ x: 800, y: 450 }) // one apart is untouched
    expect(out[1]!.x).toBe(1530) // on a side edge it steps along it
    // three or four at one spot, on the centre line (behind him to one side): each its own place (review: they bounced
    // back across the line and ended where they began)
    for (const n of [3, 4]) {
      const many = spreadDots(Array.from({ length: n }, (_, i) => v(`d${i}`, 1530, 450)), W, H)
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) expect(touch(many[i]!, many[j]!)).toBe(false)
    }
    const bottom = spreadDots(Array.from({ length: 3 }, (_, i) => v(`b${i}`, 800, 864)), W, H)
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) expect(touch(bottom[i]!, bottom[j]!)).toBe(false)
  })

  it('locked with its centre off screen it stays a dot on the edge, so it can be seen and clicked off (review: it vanished, locked for good)', () => {
    const got = moonAt(15, Math.PI / 2, 'moon').got
    expect(got.length).toBe(1)
    expect(got[0]!.dot).toBe(true)
    expect(got[0]!.x).toBeCloseTo(W - (DOT_LABEL.w / 2 + 10), 0)
    const v = bracketViews(got, 'moon', { pos: new Vector3(), vel: new Vector3() })[0]!
    expect(v.lock).not.toBeNull() // its readout with it
  })

  it('a very small view gives a place, not NaN', () => {
    const p = moonAt(15, Math.PI / 2).got[0]!
    expect(Number.isFinite(p.x)).toBe(true)
    const eye = new PerspectiveCamera(65, 1, 0.05, 400)
    eye.updateMatrixWorld()
    const q = edgePoint(eye, new Vector3(1000, 0, 0), 100, 60)
    expect(Number.isFinite(q.x) && Number.isFinite(q.y)).toBe(true)
  })

  it('the UI draws a dot (no corners), and a click on it finds it, to lock', () => {
    const c = document.createElement('div')
    const b = mountBrackets(c, 6)
    b.update([{ id: 'moon', cls: 'Moon', label: 'Moon · 14.5 km', x: 300, y: 200, size: 6, lock: null, dot: true }])
    const el = c.querySelector<HTMLElement>('[data-testid=bracket]')!
    expect(el.querySelector<HTMLElement>('[data-dot]')!.style.display).not.toBe('none')
    for (const k of el.querySelectorAll<HTMLElement>('[data-corner]')) expect(k.style.display).toBe('none')
    expect(el.textContent).toContain('Moon · 14.5 km')
    expect(b.at(305, 203)).toBe('moon')
    b.dispose()
  })
})
