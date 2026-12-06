/** Episode music (polish pass 2026-12-04, S-A): the cues follow the mood; the roam's speakers by distance. */
import { AmbientLight, DirectionalLight, HemisphereLight, Scene } from 'three'
import { describe, expect, it } from 'vitest'
import { MoodRig, type MoodId } from '@/render/episodeMood'
import { MIN_FADE_S, MUSIC_BOX, MUSIC_SPEAKERS, MusicDirector, SALON, SPACE_ARP, cueForMood, layerTargets, notesBetween, speakerLevel, type MusicAudio, type MusicLayer } from './music'

function fakeAudio() {
  const calls: string[] = []
  const levels: Partial<Record<MusicLayer, number>> = {}
  const audio: MusicAudio = {
    level: (l, v, r) => (calls.push(`${l}=${v.toFixed(2)}/${r}`), (levels[l] = v)),
    musicBox: () => calls.push('box'),
    dispose: () => calls.push('dispose'),
  }
  return { audio, calls, levels }
}

async function loaded() {
  const f = fakeAudio()
  const d = new MusicDirector(async () => f.audio)
  return { ...f, d, flush: () => new Promise((r) => setTimeout(r, 0)) }
}

const FAR = { x: 0, y: 200, z: 0 }

describe('station/music: cues', () => {
  it('each episode has its cue; the Concert has no score', () => {
    const ids: MoodId[] = ['street', 'opening.wake', 'opening.lab', 'zoo.exhibit', 'reception.evening', 'concert.house', 'concert.confirm', 'concert.defy']
    expect(ids.map(cueForMood)).toEqual(['roam', 'lab', 'lab', 'zoo', 'reception', 'silence', 'silence', 'silence'])
    expect(layerTargets('silence', 1)).toEqual({ drone: 0, hum: 0, space: 0, salon: 0 })
    // Owner 2026-12-04 playthrough: "remove the humming, it's annoying": the lab plays no hum (only the music box).
    expect(layerTargets('lab', 0)).toEqual({ drone: 0, hum: 0, space: 0, salon: 0 })
  })

  it('the roam plays the space music only near a speaker', () => {
    expect(layerTargets('roam', 0).space).toBe(0)
    expect(layerTargets('roam', 1).space).toBeGreaterThan(0)
    expect(layerTargets('roam', 1).drone).toBe(0) // owner 2026-12-04 playthrough: no drone in any scene
    expect(speakerLevel(MUSIC_SPEAKERS[0])).toBe(1)
    expect(speakerLevel(FAR)).toBe(0)
    const s = MUSIC_SPEAKERS[1]
    const mid = speakerLevel({ x: s.x + 14, y: s.y, z: s.z })
    expect(mid).toBeGreaterThan(0)
    expect(mid).toBeLessThan(1)
  })
})

describe('station/music: notes', () => {
  it('a loop repeats across its boundary; a one-shot does not', () => {
    const loopS = SALON.loopBeats * (60 / SALON.bpm)
    const a = notesBetween(SALON, 0, 0, 0.01)
    const b = notesBetween(SALON, 0, loopS, loopS + 0.01)
    expect(a.map((x) => x.p).sort()).toEqual(b.map((x) => x.p).sort())
    expect(a.length).toBeGreaterThan(0)
    const boxS = MUSIC_BOX.loopBeats * (60 / MUSIC_BOX.bpm)
    expect(notesBetween(MUSIC_BOX, 0, boxS, boxS + 1, true)).toEqual([])
    expect(notesBetween(MUSIC_BOX, 0, 0, boxS, true)).toHaveLength(MUSIC_BOX.notes.length)
  })

  it('consecutive windows cover every note once', () => {
    let count = 0
    for (let t = 0; t < 32; t += 0.25) count += notesBetween(SPACE_ARP, 0, t, t + 0.25).length
    expect(count).toBe(SPACE_ARP.notes.length) // 32 beats at 60 bpm = 32 s, one pass
  })
})

describe('station/music: director', () => {
  it('levels set before the audio loads arrive once it is there', async () => {
    const { d, calls, flush } = await loaded()
    d.mood('reception.evening', 3)
    expect(d.sent.salon).toBe(1)
    await flush()
    expect(calls).toContain(`salon=1.00/${MIN_FADE_S}`)
  })

  it('the music box plays once per run, on the lab coming up', async () => {
    const { d, calls, flush } = await loaded()
    d.mood('opening.wake', 0)
    await flush()
    d.mood('opening.lab', 2)
    d.mood('opening.lab', 2)
    d.mood('street', 4)
    expect(calls.filter((c) => c === 'box')).toHaveLength(1)
    d.mood('opening.wake', 0) // a new run
    d.mood('opening.lab', 2)
    expect(calls.filter((c) => c === 'box')).toHaveLength(2)
  })

  it('the Concert silences every layer; a mood set at once still fades', async () => {
    const { d, levels, calls, flush } = await loaded()
    d.mood('zoo.exhibit', 2)
    await flush()
    d.mood('concert.house', 0)
    expect(levels).toMatchObject({ drone: 0, hum: 0, space: 0, salon: 0 })
    expect(calls[calls.length - 1]).toBe(`space=0.00/${MIN_FADE_S}`)
  })

  it('on a roam the speaker level follows him', async () => {
    const { d, levels, flush } = await loaded()
    d.mood('street', 0)
    await flush()
    d.update(1, FAR)
    expect(levels.space ?? 0).toBe(0)
    d.update(1, MUSIC_SPEAKERS[0])
    expect(levels.space).toBeCloseTo(0.8)
    expect(levels.drone ?? 0).toBe(0) // owner 2026-12-04: the drone is the station's overload sound, not the roam's
    d.update(1, FAR)
    expect(levels.space).toBe(0)
  })

  it('audio that loads after dispose is closed at once', async () => {
    const { d, calls, flush } = await loaded()
    d.mood('street')
    d.dispose()
    await flush()
    expect(calls).toEqual(['dispose'])
  })
})

describe('render/episodeMood: the music hook', () => {
  it('every MoodRig.set reaches onSet with its ramp', () => {
    const lights = { hemi: new HemisphereLight(), ambient: new AmbientLight(), sun: new DirectionalLight() }
    const rig = new MoodRig(new Scene(), lights, { at: [0, 1, 0], target: [0, 0, 0], angle: 0.3, penumbra: 0.5 })
    const seen: string[] = []
    rig.onSet = (id, r) => seen.push(`${id}/${r}`)
    rig.set('zoo.exhibit', 3)
    rig.set('street', 0)
    expect(seen).toEqual(['zoo.exhibit/3', 'street/0'])
  })
})
