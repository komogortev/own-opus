/**
 * Pause world, frame level (owner 2026-12-14; the launch-path session: "nothing on the world clock advances while
 * paused, frame-level included"; "a paused Tern must show no stroke drift"): what the station moves once per rendered
 * frame stands while paused. A hatch mid-swing, the window's system tick and the motion cue get no time; the sails read
 * the world clock. Looking stays live: the camera rig still gets its frame time.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Vector3 } from 'three'
import { StationLayer } from '@/station/StationLayer'
import { worldPause } from '@/universe/pause'
import { MotionCue, type CueInput } from './motionCue'

afterEach(() => worldPause.set(false))

const DT = 1 / 60

describe('pause world: the station frame stands while paused', () => {
  it('a hatch mid-swing stops; the window pass and the cue get no time; the rig still turns (KP: running, the hatch swings)', async () => {
    const layer = await StationLayer.create()
    const hatch = layer.collarHatches.hatch('dock-3')
    hatch.setTarget(true)
    layer.frame(DT)
    const a = hatch.open
    layer.frame(DT)
    expect(hatch.open).toBeGreaterThan(a) // KNOWN POSITIVE: it swings while the world runs
    expect((layer as unknown as { lastFrameDt: number }).lastFrameDt).toBe(DT)
    worldPause.set(true)
    const held = hatch.open
    const rig = vi.spyOn(layer.rig, 'update')
    for (let i = 0; i < 30; i++) layer.frame(DT)
    expect(hatch.open).toBe(held)
    expect((layer as unknown as { lastFrameDt: number }).lastFrameDt).toBe(0) // what the cue and the window tick get
    expect(rig).toHaveBeenLastCalledWith(DT) // looking and zoom keep their frame time
    worldPause.set(false)
    layer.frame(DT)
    expect(hatch.open).toBeGreaterThan(held)
  })

  it('the sails read the world clock (the pause takes its spans out), not the page clock', async () => {
    const layer = await StationLayer.create()
    const now = vi.spyOn(worldPause, 'now')
    layer.outside.tern.sails()
    layer.frame(DT)
    expect(now).toHaveBeenCalled()
    now.mockRestore()
  })

  it('a paused Tern shows no stroke drift: the cue with no time leaves every stroke where it was (KP: a frame of time moves them)', () => {
    const cue = new MotionCue()
    const input = (): CueInput => ({ eye: new Vector3(), vRel: new Vector3(0, 0, -50), share: 1, air: true, up: null, floor: Infinity, forward: null })
    const pos = () => Array.from(cue.object.geometry.getAttribute('position').array as Float32Array)
    cue.update(DT, input())
    const p0 = pos()
    cue.update(DT, input())
    const p1 = pos()
    expect(p1.some((v, i) => Math.abs(v - p0[i]!) > 1e-6)).toBe(true) // KNOWN POSITIVE
    for (let i = 0; i < 30; i++) cue.update(0, input())
    expect(pos()).toEqual(p1)
    cue.dispose()
  })
})
