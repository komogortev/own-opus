/**
 * YACHT_TERN: written by the forge (`src/forge/`, F0) on 2026-12-06. Shape it at `/forge`
 * (dev) through `window.__forge`, or by hand; `save()` writes this file whole, so edits by hand are lost on the next save.
 * Gate numbers are [proposal] (`src/forge/gate.ts`).
 */
import type { EntityDef } from '../types'

/** Distances (m) at which LOD i hands over to LOD i + 1. */
export const YACHT_TERN_LOD_DISTANCES: readonly number[] = [600, 2500]

/** Per LOD: straight lines (flat x, y, z pairs, 6 numbers a segment), one LineSegments draw per LOD. */
export const YACHT_TERN_LINES: readonly (readonly { name: string; slot: string; seg: readonly number[] }[])[] = [
  [
    { name: 'staysUpper', slot: 'yacht.rig', seg: [0, 32.6, 0, 0, 3.4, -16, 0, 32.6, 0, 0, 3.7, 8] },
    { name: 'staysLower', slot: 'yacht.rig', seg: [0, -27.4, 0, 0, 1.8, -16, 0, -27.4, 0, 0, 1.5, 8] },
  ],
  [
    { name: 'staysUpper', slot: 'yacht.rig', seg: [0, 32.6, 0, 0, 3.4, -16, 0, 32.6, 0, 0, 3.7, 8] },
    { name: 'staysLower', slot: 'yacht.rig', seg: [0, -27.4, 0, 0, 1.8, -16, 0, -27.4, 0, 0, 1.5, 8] },
  ],
  [
    { name: 'staysUpper', slot: 'yacht.rig', seg: [0, 32.6, 0, 0, 3.4, -16, 0, 32.6, 0, 0, 3.7, 8] },
    { name: 'staysLower', slot: 'yacht.rig', seg: [0, -27.4, 0, 0, 1.8, -16, 0, -27.4, 0, 0, 1.5, 8] },
  ],
]

/** Attach lines for later parts: root a → b, deploy direction (def space). */
export const YACHT_TERN_HOOKS: readonly { name: string; a: number[]; b: number[]; deploy: number[] }[] = [
  { name: 'sailRootUpper', a: [0, 4.85, 0], b: [0, 32.6, 0], deploy: [0, 0, -1] },
  { name: 'sailRootLower', a: [0, -27.4, 0], b: [0, 0.95, 0], deploy: [0, 0, -1] },
]

/** Enterable doors: opening centre, crossing normal, size, leaf parts (name prefix), slide when open. */
export const YACHT_TERN_DOORS: readonly { name: string; center: number[]; normal: number[]; width: number; height: number; slide: number[]; open?: 'slide' | 'iris'; dock?: boolean }[] = [
  { name: 'doorR', center: [1.6, 2.59, 2.5], normal: [1, 0, 0], width: 1, height: 2.18, slide: [0, 0, 2.6] },
  { name: 'doorL', center: [-1.6, 2.59, 2.5], normal: [-1, 0, 0], width: 1, height: 2.18, slide: [0, 0, 2.6] },
]

/** LOD0 first. */
export const YACHT_TERN: readonly EntityDef[] = [
  {
    def: 'yacht.tern',
    collider: { mode: 'parts' },
    instancing: 'unique',
    note: '[proposal] Forge F0 2026-12-06: stage-1 yacht (sails folded), owner L8-L13; enterable hull',
    parts: [
      { name: 'p0_top', prim: { kind: 'extrude', outline: [[-0.285714, 0], [0.285714, 0], [0.5, 1], [-0.5, 1]] }, at: [0, 3.4, -16], size: [2.8, 11.0164, 0.05], rot: [1.516305, 0, 0], slot: 'yacht.hull', collide: false },
      { name: 'p0_bottom', prim: { kind: 'extrude', outline: [[-0.285714, 0], [0.285714, 0], [0.5, 1], [-0.5, 1]] }, at: [0, 1.8, -16], size: [2.8, 11.0164, 0.05], rot: [1.625288, 0, 0], slot: 'yacht.hull', collide: false },
      { name: 'p0_sideR', prim: { kind: 'extrude', outline: [[-0.285714, 0], [0.285714, 0], [0.5, 1], [-0.5, 1]] }, at: [0.8, 2.6, -16], size: [2.8, 11.0164, 0.05], rot: [-3.141593, 1.516305, -1.570796], slot: 'yacht.hull', collide: false },
      { name: 'p0_sideL', prim: { kind: 'extrude', outline: [[-0.285714, 0], [0.285714, 0], [0.5, 1], [-0.5, 1]] }, at: [-0.8, 2.6, -16], size: [2.8, 11.0164, 0.05], rot: [0, 1.516305, 1.570796], slot: 'yacht.hull', collide: false },
      { name: 'p1_top', prim: { kind: 'extrude', outline: [[-0.4375, 0], [0.4375, 0], [0.5, 1], [-0.5, 1]] }, at: [0, 4, -5], size: [3.2, 6.0075, 0.05], rot: [1.520838, 0, 0], slot: 'yacht.hull', collide: true },
      { name: 'p1_bottom', prim: { kind: 'extrude', outline: [[-0.4375, 0], [0.4375, 0], [0.5, 1], [-0.5, 1]] }, at: [0, 1.2, -5], size: [3.2, 6.0075, 0.05], rot: [1.620755, 0, 0], slot: 'yacht.hull', collide: false },
      { name: 'p1_sideR', prim: { kind: 'extrude', outline: [[-0.411765, 0], [0.411765, 0], [0.5, 1], [-0.5, 1]] }, at: [1.4, 2.6, -5], size: [3.4, 6.0033, 0.05], rot: [-3.141593, 1.537475, -1.570796], slot: 'yacht.hull', collide: true },
      { name: 'p1_sideL', prim: { kind: 'extrude', outline: [[-0.411765, 0], [0.411765, 0], [0.5, 1], [-0.5, 1]] }, at: [-1.4, 2.6, -5], size: [3.4, 6.0033, 0.05], rot: [0, 1.537475, 1.570796], slot: 'yacht.hull', collide: true },
      { name: 'p2_top', prim: { kind: 'extrude', outline: [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]] }, at: [0, 4.3, 1], size: [3.2, 3, 0.05], rot: [1.570796, 0, 0], slot: 'yacht.hull', collide: true },
      { name: 'p2_bottom', prim: { kind: 'extrude', outline: [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]] }, at: [0, 0.9, 1], size: [3.2, 3, 0.05], rot: [1.570796, 0, 0], slot: 'yacht.hull', collide: false },
      { name: 'p2_sideRBelow', prim: { kind: 'box' }, at: [1.6, 0.9, 2.5], size: [0.05, 0.6, 3], slot: 'yacht.hull', collide: true },
      { name: 'p2_sideRAbove', prim: { kind: 'box' }, at: [1.6, 3.68, 2.5], size: [0.05, 0.62, 3], slot: 'yacht.hull', collide: true },
      { name: 'p2_sideRFore', prim: { kind: 'box' }, at: [1.6, 1.5, 1.5], size: [0.05, 2.18, 1], slot: 'yacht.hull', collide: true },
      { name: 'p2_sideRAft', prim: { kind: 'box' }, at: [1.6, 1.5, 3.5], size: [0.05, 2.18, 1], slot: 'yacht.hull', collide: true },
      { name: 'p2_sideLBelow', prim: { kind: 'box' }, at: [-1.6, 0.9, 2.5], size: [0.05, 0.6, 3], slot: 'yacht.hull', collide: true },
      { name: 'p2_sideLAbove', prim: { kind: 'box' }, at: [-1.6, 3.68, 2.5], size: [0.05, 0.62, 3], slot: 'yacht.hull', collide: true },
      { name: 'p2_sideLFore', prim: { kind: 'box' }, at: [-1.6, 1.5, 1.5], size: [0.05, 2.18, 1], slot: 'yacht.hull', collide: true },
      { name: 'p2_sideLAft', prim: { kind: 'box' }, at: [-1.6, 1.5, 3.5], size: [0.05, 2.18, 1], slot: 'yacht.hull', collide: true },
      { name: 'p3_top', prim: { kind: 'extrude', outline: [[-0.5, 0], [0.5, 0], [0.3125, 1], [-0.3125, 1]] }, at: [0, 4.3, 4], size: [3.2, 4.0447, 0.05], rot: [1.719686, 0, 0], slot: 'yacht.hull', collide: true },
      { name: 'p3_bottom', prim: { kind: 'extrude', outline: [[-0.5, 0], [0.5, 0], [0.3125, 1], [-0.3125, 1]] }, at: [0, 0.9, 4], size: [3.2, 4.0447, 0.05], rot: [1.421906, 0, 0], slot: 'yacht.hull', collide: false },
      { name: 'p3_sideR', prim: { kind: 'extrude', outline: [[-0.5, 0], [0.5, 0], [0.323529, 1], [-0.323529, 1]] }, at: [1.6, 2.6, 4], size: [3.4, 4.0447, 0.05], rot: [0, 1.421906, 1.570796], slot: 'yacht.hull', collide: true },
      { name: 'p3_sideL', prim: { kind: 'extrude', outline: [[-0.5, 0], [0.5, 0], [0.323529, 1], [-0.323529, 1]] }, at: [-1.6, 2.6, 4], size: [3.4, 4.0447, 0.05], rot: [-3.141593, 1.421906, -1.570796], slot: 'yacht.hull', collide: true },
      { name: 'sternCap', prim: { kind: 'box' }, at: [0, 1.5, 8], size: [2, 2.2, 0.05], slot: 'yacht.hull', collide: true },
      { name: 'strip0', prim: { kind: 'extrude', outline: [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]] }, at: [0, 3.465, -15.45], size: [0.24, 9.9147, 0.05], rot: [1.516305, 0, 0], slot: 'yacht.strip', collide: false, shader: 'unlit' },
      { name: 'strip1', prim: { kind: 'extrude', outline: [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]] }, at: [0, 4.059, -4.52], size: [0.24, 1.2015, 0.05], rot: [1.520838, 0, 0], slot: 'yacht.strip', collide: false, shader: 'unlit' },
      { name: 'beam', prim: { kind: 'box' }, at: [0, 1.8, -16.06], size: [1.6, 1.6, 0.08], slot: 'yacht.glint', collide: false, shader: 'unlit' },
      { name: 'bezel', prim: { kind: 'box' }, at: [0, 1.65, -16], size: [1.9, 1.9, 0.06], slot: 'yacht.recess', collide: false },
      { name: 'house', prim: { kind: 'box' }, at: [0, 4.15, -1], size: [2, 0.7, 5], slot: 'yacht.hull', collide: false },
      { name: 'housePanes', prim: { kind: 'box' }, at: [0, 4.42, -1.25], size: [2.04, 0.14, 3.7], slot: 'yacht.glint', collide: false, shader: 'unlit' },
      { name: 'mast', prim: { kind: 'cylinder', segments: 8 }, at: [0, -27.4, 0], size: [0.5, 60, 0.5], slot: 'yacht.hull', collide: true },
      { name: 'doorL', prim: { kind: 'cylinder', segments: 20 }, at: [-1.7, 2.59, 2.5], size: [2.4, 0.08, 2.4], rot: [0, 0, -1.570796], slot: 'yacht.lens', shader: 'unlit', collide: false },
      { name: 'doorLRing', prim: { kind: 'ring', sides: 16, inner: 0.4, outer: 0.43 }, at: [-1.705, 2.59, 2.5], size: [2.4, 1, 2.4], rot: [0, 0, 1.570796], slot: 'yacht.recess', shader: 'unlit', collide: false },
      { name: 'doorR', prim: { kind: 'cylinder', segments: 20 }, at: [1.7, 2.59, 2.5], size: [2.4, 0.08, 2.4], rot: [0, 0, 1.570796], slot: 'yacht.lens', shader: 'unlit', collide: false },
      { name: 'doorRRing', prim: { kind: 'ring', sides: 16, inner: 0.4, outer: 0.43 }, at: [1.705, 2.59, 2.5], size: [2.4, 1, 2.4], rot: [0, 0, -1.570796], slot: 'yacht.recess', shader: 'unlit', collide: false },
      { name: 'deck0', prim: { kind: 'box' }, at: [0, 1.4, -2], size: [2.7, 0.1, 6], slot: 'yacht.recess', collide: true },
      { name: 'deck1', prim: { kind: 'box' }, at: [0, 1.4, 2.5], size: [3.1, 0.1, 3], slot: 'yacht.recess', collide: true },
      { name: 'deck2', prim: { kind: 'box' }, at: [0, 1.4, 5.5], size: [2.2, 0.1, 3], slot: 'yacht.recess', collide: true },
      { name: 'bulkhead', prim: { kind: 'box' }, at: [0, 1.2, -5], size: [2.8, 2.8, 0.05], slot: 'yacht.recess', collide: true },
      { name: 'hallStripL', prim: { kind: 'box' }, at: [-1, 3.72, 1], size: [0.12, 0.04, 10], slot: 'yacht.strip', collide: false, shader: 'unlit' },
      { name: 'hallStripR', prim: { kind: 'box' }, at: [1, 3.72, 1], size: [0.12, 0.04, 10], slot: 'yacht.strip', collide: false, shader: 'unlit' },
      { name: 'rampR', prim: { kind: 'box' }, at: [2.2, 1.4, 2.5], size: [1.2, 0.1, 1.6], slot: 'yacht.hub', collide: true },
      { name: 'rampL', prim: { kind: 'box' }, at: [-2.2, 1.4, 2.5], size: [1.2, 0.1, 1.6], slot: 'yacht.hub', collide: true },
    ],
  },
  {
    def: 'yacht.tern.lod1',
    collider: { mode: 'none' },
    instancing: 'unique',
    note: '[proposal] Forge F0 2026-12-06: stage-1 yacht (sails folded), owner L8-L13; enterable hull',
    parts: [
      { name: 'p0_top', prim: { kind: 'extrude', outline: [[-0.285714, 0], [0.285714, 0], [0.5, 1], [-0.5, 1]] }, at: [0, 3.4, -16], size: [2.8, 11.0164, 0.05], rot: [1.516305, 0, 0], slot: 'yacht.hull', collide: false },
      { name: 'p0_bottom', prim: { kind: 'extrude', outline: [[-0.285714, 0], [0.285714, 0], [0.5, 1], [-0.5, 1]] }, at: [0, 1.8, -16], size: [2.8, 11.0164, 0.05], rot: [1.625288, 0, 0], slot: 'yacht.hull', collide: false },
      { name: 'p0_sideR', prim: { kind: 'extrude', outline: [[-0.285714, 0], [0.285714, 0], [0.5, 1], [-0.5, 1]] }, at: [0.8, 2.6, -16], size: [2.8, 11.0164, 0.05], rot: [-3.141593, 1.516305, -1.570796], slot: 'yacht.hull', collide: false },
      { name: 'p0_sideL', prim: { kind: 'extrude', outline: [[-0.285714, 0], [0.285714, 0], [0.5, 1], [-0.5, 1]] }, at: [-0.8, 2.6, -16], size: [2.8, 11.0164, 0.05], rot: [0, 1.516305, 1.570796], slot: 'yacht.hull', collide: false },
      { name: 'p1_top', prim: { kind: 'extrude', outline: [[-0.4375, 0], [0.4375, 0], [0.5, 1], [-0.5, 1]] }, at: [0, 4, -5], size: [3.2, 6.0075, 0.05], rot: [1.520838, 0, 0], slot: 'yacht.hull', collide: false },
      { name: 'p1_bottom', prim: { kind: 'extrude', outline: [[-0.4375, 0], [0.4375, 0], [0.5, 1], [-0.5, 1]] }, at: [0, 1.2, -5], size: [3.2, 6.0075, 0.05], rot: [1.620755, 0, 0], slot: 'yacht.hull', collide: false },
      { name: 'p1_sideR', prim: { kind: 'extrude', outline: [[-0.411765, 0], [0.411765, 0], [0.5, 1], [-0.5, 1]] }, at: [1.4, 2.6, -5], size: [3.4, 6.0033, 0.05], rot: [-3.141593, 1.537475, -1.570796], slot: 'yacht.hull', collide: false },
      { name: 'p1_sideL', prim: { kind: 'extrude', outline: [[-0.411765, 0], [0.411765, 0], [0.5, 1], [-0.5, 1]] }, at: [-1.4, 2.6, -5], size: [3.4, 6.0033, 0.05], rot: [0, 1.537475, 1.570796], slot: 'yacht.hull', collide: false },
      { name: 'p2_top', prim: { kind: 'extrude', outline: [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]] }, at: [0, 4.3, 1], size: [3.2, 3, 0.05], rot: [1.570796, 0, 0], slot: 'yacht.hull', collide: false },
      { name: 'p2_bottom', prim: { kind: 'extrude', outline: [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]] }, at: [0, 0.9, 1], size: [3.2, 3, 0.05], rot: [1.570796, 0, 0], slot: 'yacht.hull', collide: false },
      { name: 'p2_sideR', prim: { kind: 'extrude', outline: [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]] }, at: [1.6, 2.6, 1], size: [3.4, 3, 0.05], rot: [1.570796, 1.570796, 0], slot: 'yacht.hull', collide: false },
      { name: 'p2_sideL', prim: { kind: 'extrude', outline: [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]] }, at: [-1.6, 2.6, 1], size: [3.4, 3, 0.05], rot: [1.570796, 1.570796, 0], slot: 'yacht.hull', collide: false },
      { name: 'p3_top', prim: { kind: 'extrude', outline: [[-0.5, 0], [0.5, 0], [0.3125, 1], [-0.3125, 1]] }, at: [0, 4.3, 4], size: [3.2, 4.0447, 0.05], rot: [1.719686, 0, 0], slot: 'yacht.hull', collide: false },
      { name: 'p3_bottom', prim: { kind: 'extrude', outline: [[-0.5, 0], [0.5, 0], [0.3125, 1], [-0.3125, 1]] }, at: [0, 0.9, 4], size: [3.2, 4.0447, 0.05], rot: [1.421906, 0, 0], slot: 'yacht.hull', collide: false },
      { name: 'p3_sideR', prim: { kind: 'extrude', outline: [[-0.5, 0], [0.5, 0], [0.323529, 1], [-0.323529, 1]] }, at: [1.6, 2.6, 4], size: [3.4, 4.0447, 0.05], rot: [0, 1.421906, 1.570796], slot: 'yacht.hull', collide: false },
      { name: 'p3_sideL', prim: { kind: 'extrude', outline: [[-0.5, 0], [0.5, 0], [0.323529, 1], [-0.323529, 1]] }, at: [-1.6, 2.6, 4], size: [3.4, 4.0447, 0.05], rot: [-3.141593, 1.421906, -1.570796], slot: 'yacht.hull', collide: false },
      { name: 'sternCap', prim: { kind: 'box' }, at: [0, 1.5, 8], size: [2, 2.2, 0.05], slot: 'yacht.hull', collide: false },
      { name: 'beam', prim: { kind: 'box' }, at: [0, 1.8, -16.06], size: [1.6, 1.6, 0.08], slot: 'yacht.glint', collide: false, shader: 'unlit' },
      { name: 'house', prim: { kind: 'box' }, at: [0, 4.15, -1], size: [2, 0.7, 5], slot: 'yacht.hull', collide: false },
      { name: 'mast', prim: { kind: 'cylinder', segments: 8 }, at: [0, -27.4, 0], size: [0.5, 60, 0.5], slot: 'yacht.hull', collide: false },
      { name: 'doorL', prim: { kind: 'cylinder', segments: 20 }, at: [-1.7, 2.59, 2.5], size: [2.4, 0.08, 2.4], rot: [0, 0, -1.570796], slot: 'yacht.lens', shader: 'unlit', collide: false },
      { name: 'doorR', prim: { kind: 'cylinder', segments: 20 }, at: [1.7, 2.59, 2.5], size: [2.4, 0.08, 2.4], rot: [0, 0, 1.570796], slot: 'yacht.lens', shader: 'unlit', collide: false },
      { name: 'strip0', prim: { kind: 'extrude', outline: [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]] }, at: [0, 3.465, -15.45], size: [0.24, 9.9147, 0.05], rot: [1.516305, 0, 0], slot: 'yacht.strip', collide: false, shader: 'unlit' },
    ],
  },
  {
    def: 'yacht.tern.lod2',
    collider: { mode: 'none' },
    instancing: 'unique',
    note: '[proposal] Forge F0 2026-12-06: stage-1 yacht (sails folded), owner L8-L13; enterable hull',
    parts: [
      { name: 'p0_sideR', prim: { kind: 'extrude', outline: [[-0.285714, 0], [0.285714, 0], [0.5, 1], [-0.5, 1]] }, at: [0.8, 2.6, -16], size: [2.8, 11.0164, 0.05], rot: [-3.141593, 1.516305, -1.570796], slot: 'yacht.hull', collide: false },
      { name: 'p0_sideL', prim: { kind: 'extrude', outline: [[-0.285714, 0], [0.285714, 0], [0.5, 1], [-0.5, 1]] }, at: [-0.8, 2.6, -16], size: [2.8, 11.0164, 0.05], rot: [0, 1.516305, 1.570796], slot: 'yacht.hull', collide: false },
      { name: 'p1_sideR', prim: { kind: 'extrude', outline: [[-0.411765, 0], [0.411765, 0], [0.5, 1], [-0.5, 1]] }, at: [1.4, 2.6, -5], size: [3.4, 6.0033, 0.05], rot: [-3.141593, 1.537475, -1.570796], slot: 'yacht.hull', collide: false },
      { name: 'p1_sideL', prim: { kind: 'extrude', outline: [[-0.411765, 0], [0.411765, 0], [0.5, 1], [-0.5, 1]] }, at: [-1.4, 2.6, -5], size: [3.4, 6.0033, 0.05], rot: [0, 1.537475, 1.570796], slot: 'yacht.hull', collide: false },
      { name: 'p2_sideR', prim: { kind: 'extrude', outline: [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]] }, at: [1.6, 2.6, 1], size: [3.4, 3, 0.05], rot: [1.570796, 1.570796, 0], slot: 'yacht.hull', collide: false },
      { name: 'p2_sideL', prim: { kind: 'extrude', outline: [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]] }, at: [-1.6, 2.6, 1], size: [3.4, 3, 0.05], rot: [1.570796, 1.570796, 0], slot: 'yacht.hull', collide: false },
      { name: 'p3_sideR', prim: { kind: 'extrude', outline: [[-0.5, 0], [0.5, 0], [0.323529, 1], [-0.323529, 1]] }, at: [1.6, 2.6, 4], size: [3.4, 4.0447, 0.05], rot: [0, 1.421906, 1.570796], slot: 'yacht.hull', collide: false },
      { name: 'p3_sideL', prim: { kind: 'extrude', outline: [[-0.5, 0], [0.5, 0], [0.323529, 1], [-0.323529, 1]] }, at: [-1.6, 2.6, 4], size: [3.4, 4.0447, 0.05], rot: [-3.141593, 1.421906, -1.570796], slot: 'yacht.hull', collide: false },
      { name: 'beam', prim: { kind: 'box' }, at: [0, 1.8, -16.06], size: [1.6, 1.6, 0.08], slot: 'yacht.glint', collide: false, shader: 'unlit' },
      { name: 'mast', prim: { kind: 'cylinder', segments: 6 }, at: [0, -27.4, 0], size: [0.5, 60, 0.5], slot: 'yacht.hull', collide: false },
    ],
  },
]
