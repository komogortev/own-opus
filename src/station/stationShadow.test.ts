import { AmbientLight, BoxGeometry, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshToonMaterial, Scene, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { STATION_SHADOW, StationShadow, shadowRole } from './stationShadow'
import { SECTOR, deckFloorY } from './sectorLayout'

const mesh = (name: string, transparent = false) => {
  const m = new Mesh(new BoxGeometry(), transparent ? new MeshBasicMaterial({ transparent: true }) : new MeshToonMaterial())
  m.name = name
  return m
}

describe('station/stationShadow (asset-t2)', () => {
  it('the role rule: entities and dressings cast and receive, floors receive, roof/glass/gates/pavilions do nothing', () => {
    expect(shadowRole(mesh('entities:prop:guard-post|box|toon||toon3'))).toBe('both')
    expect(shadowRole(mesh('entities:prop:guard-post|box|glass|0.3|toon3', true))).toBe('none')
    expect(shadowRole(mesh('entities:rooms|box|toon||toon3'))).toBe('both')
    expect(shadowRole(mesh('entities:rooms-small|box|toon||toon3'))).toBe('receive')
    expect(shadowRole(mesh('venue:dressing:concert'))).toBe('both')
    expect(shadowRole(mesh('venue:dressing:zoo:glass', true))).toBe('none')
    for (const k of ['floor', 'step', 'ramp', 'rail']) expect(shadowRole(mesh(`station:${k}`))).toBe('receive')
    for (const k of ['wall', 'frame', 'prop']) expect(shadowRole(mesh(`station:${k}`))).toBe('both')
    for (const k of ['roof', 'hull', 'glass', 'gate', 'light', 'pavilion:clear']) expect(shadowRole(mesh(`station:${k}`))).toBe('none')
    expect(shadowRole(mesh('nameplate:bar3'))).toBe('none')
  })

  it('classify flags the scene, keeps the key casting (it is named station:key), and marks later children of a caster', () => {
    const scene = new Scene()
    const floor = mesh('station:floor')
    const roof = mesh('station:roof')
    const batch = mesh('entities:prop:cargo-dock|box|toon||toon3')
    scene.add(floor, roof, batch)
    const shadow = new StationShadow(scene)
    const crowd = new Group()
    scene.add(crowd)
    shadow.addCaster(crowd)
    shadow.classify()
    // the regression: the name rule once switched the key's own shadow off
    expect(shadow.key.name).toBe('station:key')
    expect(shadow.key.castShadow).toBe(true)
    expect([floor.castShadow, floor.receiveShadow]).toEqual([false, true])
    expect([roof.castShadow, roof.receiveShadow]).toEqual([false, false])
    expect([batch.castShadow, batch.receiveShadow]).toEqual([true, true])
    const npc = mesh('npc:torso')
    crowd.add(npc)
    shadow.classify()
    expect([npc.castShadow, npc.receiveShadow]).toEqual([true, true])
    shadow.dispose()
  })

  it('the fill lights give the key their share and get it back on dispose', () => {
    const scene = new Scene()
    const hemi = new HemisphereLight(0xffffff, 0x000000, 1)
    const amb = new AmbientLight(0xffffff, 0.25)
    scene.add(hemi, amb)
    const shadow = new StationShadow(scene)
    expect(hemi.intensity).toBeCloseTo(STATION_SHADOW.fill)
    expect(amb.intensity).toBeCloseTo(0.25 * STATION_SHADOW.fill)
    expect(scene.children).toContain(shadow.key)
    shadow.dispose()
    expect(hemi.intensity).toBe(1)
    expect(amb.intensity).toBe(0.25)
    expect(scene.children).not.toContain(shadow.key)
  })

  it('follow: the near plane sits just under the slab over his deck, also on a raised stage; texel-snapped', () => {
    const shadow = new StationShadow(new Scene())
    const dirY = new Vector3(...STATION_SHADOW.toLight).normalize().y
    const ceiling = deckFloorY(2) - SECTOR.slab
    // on deck 1's floor (walker 0.92 m over his feet)
    shadow.follow(new Vector3(1, 6.92, -41), 6)
    expect(shadow.key.position.y).toBeLessThan(ceiling)
    expect(shadow.key.position.y).toBeGreaterThan(ceiling - 0.6)
    // on the 0.8 m stage: still under the slab
    shadow.follow(new Vector3(2, 7.72, 16.5), 6.8)
    expect(shadow.key.position.y).toBeLessThan(ceiling)
    expect(shadow.key.shadow.camera.far).toBeCloseTo((ceiling - 0.05 - 7.72 + STATION_SHADOW.below) / dirY, 5)
    // a 1 cm step does not move the box by a fraction of a texel across the light
    const texel = (2 * STATION_SHADOW.half) / STATION_SHADOW.mapSize
    shadow.follow(new Vector3(0, 0.92, 0), 0)
    const a = shadow.key.target.position.clone()
    shadow.follow(new Vector3(0.001, 0.92, 0), 0)
    // across the light (depth along it is left free): either no move or a whole texel
    const dir = new Vector3(...STATION_SHADOW.toLight).normalize()
    const move = shadow.key.target.position.clone().sub(a)
    const across = move.sub(dir.clone().multiplyScalar(move.dot(dir))).length()
    expect(across < 1e-6 || across >= texel * 0.99).toBe(true)
    shadow.dispose()
  })

  it('tied to the sun, the key follows a mood that dims it (Concert house lights)', () => {
    const sun = { intensity: 1.4 }
    const shadow = new StationShadow(new Scene(), STATION_SHADOW, sun)
    shadow.follow(new Vector3(0, 0.92, 0), 0)
    expect(shadow.key.intensity).toBeCloseTo(STATION_SHADOW.intensity)
    sun.intensity = 0.25
    shadow.follow(new Vector3(0, 0.92, 0), 0)
    expect(shadow.key.intensity).toBeCloseTo((STATION_SHADOW.intensity * 0.25) / 1.4)
    shadow.dispose()
  })
})
