/**
 * The prop look (slice asset-quality): what raises a toy-mode prop's apparent resolution inside the frame budget,
 * applied through the shared batch materials and one shared geometry, never per prop. ART-PROFILE P4 (hard edges,
 * detail as geometry, no outlines, `NearestFilter` ramp steps) and P6 (silhouette against a lighter band).
 * Measured technique by technique in the asset gallery: `docs/research/asset-quality-techniques.md`.
 *
 * Contract (agent-conduct R8):
 * - `chamferBoxGeometry()` is the unit box of `EntityWorld` (base at y = 0, 1 × 1 × 1) with every edge cut at 45°.
 *   Its vertices sit on the box corners and carry a `chamfer` attribute: the inward offset, in units of the chamfer
 *   width, along the face's two tangent axes. Without the material patch it draws as the plain box (the cut faces
 *   collapse to zero area). 44 triangles against the box's 12.
 * - `patchPropMaterial(mat, look, { chamfered })` patches a `MeshToonMaterial` in place (onBeforeCompile):
 *   - chamfer: the offset is divided by the instance's (or model's) per-axis scale, so the cut is `look.chamfer` m wide
 *     on every part whatever its size, capped at 30 % of the part's smallest side (a slat keeps its shape). Normals are
 *     multiplied by that scale first, so three's inverse-scale normal step leaves the 45° faces at 45° in the world.
 *   - facets: `flatShading`; 6/8-sided cylinders shade per facet instead of round (boxes are flat already).
 *   - contact: a hard 2-step darkening at the bottom `contact.height` m of every part (capped at 35 % of its height),
 *     the toon form of baked contact AO: where a part rests on another, a dark line, no gradient (P4).
 *   - rim: the chamfer strips and corners (never a flat face: Fresnel is constant across one, so a rim there lit the
 *     whole face) take a hard step of the rim colour where they turn from the camera, added after lighting (P6: the
 *     lighter band behind a form catches its edges). Needs the chamfer; without it the rim draws nothing. Not an outline: it adds light, it never draws a dark line (P4).
 *   Same look and flags → same program (`customProgramCacheKey`); a look with everything off leaves the material as is.
 */
import { BufferAttribute, BufferGeometry, Color, Vector3, type MeshToonMaterial } from 'three'
import { paint, type PaletteSlot } from './palette'

export interface PropLook {
  /** Chamfer width, m. 0 = plain boxes. */
  chamfer: number
  /** Flat-shaded facets on cylinders (and every toon part). */
  facets: boolean
  /** Contact darkening at each part's base: band height (m) and the light kept in it (0–1). */
  contact: { height: number; keep: number } | null
  /** Rim light: palette slot, strength (0–1 of the slot colour), and how wide the grazing band is (0–1 of 1 − N·V). */
  rim: { slot: PaletteSlot; strength: number; width: number } | null
  /**
   * Baked corner AO (slice asset-t2): probe distance (m) and floor flag for the bake (`entities/cornerAo.ts`), the
   * light kept [partly shut, shut], and the radius (m) of the dark region round a shut corner. Batched parts only.
   */
  ao: { probe: number; keep: readonly [number, number]; radius: number; floor: boolean } | null
}

/** Everything off: the toy-assets look as it shipped. */
export const PROP_LOOK_OFF: PropLook = { chamfer: 0, facets: false, contact: null, rim: null, ao: null }

/**
 * The recommended set (Recommended in `docs/research/asset-quality-techniques.md`): every technique here costs
 * no draw call; the chamfer is the only one that adds triangles. Values tuned by eye in the gallery `[proposal]`.
 */
export const PROP_LOOK: PropLook = {
  chamfer: 0.018,
  facets: true,
  contact: { height: 0.05, keep: 0.62 },
  rim: { slot: 'look.rim', strength: 0.28, width: 0.32 },
  ao: null,
}

/**
 * Fidelity ladder T2 (`docs/research/fidelity-ladder.md`): T1 with the contact band replaced by baked corner AO,
 * which darkens where a part meets the floor or another part, in metres, not only at every part's base. Values tuned
 * by eye in the gallery and the station `[proposal]`.
 */
export const PROP_LOOK_T2: PropLook = {
  ...PROP_LOOK,
  contact: null,
  ao: { probe: 0.06, keep: [0.8, 0.6], radius: 0.09, floor: true },
}

/**
 * The exterior's look: faceted toon with a chamfer scaled to the station (25 cm: the look's 1.8 cm vanishes at 100 m)
 * and the rim light on it; no contact band or corner AO (their probes are sized for furniture). `[proposal]`
 * (Moved from `scenes/StationExterior.ts` 2026-12-07: `station/outsideView.ts` draws the solar wings with it.)
 */
export const EXTERIOR_LOOK: PropLook = { chamfer: 0.25, facets: true, contact: null, rim: { slot: 'look.rim', strength: 0.22, width: 0.3 }, ao: null }

export const lookKey = (l: PropLook): string =>
  `c${l.chamfer}|f${+l.facets}|a${l.contact ? `${l.contact.height},${l.contact.keep}` : '-'}|r${l.rim ? `${l.rim.slot},${l.rim.strength},${l.rim.width}` : '-'}|o${l.ao ? `${l.ao.probe},${l.ao.keep.join(',')},${l.ao.radius},${+l.ao.floor}` : '-'}`

export const lookIsOff = (l: PropLook): boolean => l.chamfer <= 0 && !l.facets && !l.contact && !l.rim && !l.ao

// ─── Chamfered unit box ──────────────────────────────────────────────────────────────────────────────────────────────

/** Unit box with chamfer offsets: 6 inset faces, 12 edge strips, 8 corner triangles (44 triangles). */
export function chamferBoxGeometry(): BufferGeometry {
  const pos: number[] = []
  const nor: number[] = []
  const off: number[] = []
  const corner = (s: Vector3) => [s.x * 0.5, (s.y + 1) / 2, s.z * 0.5]
  /** The vertex at corner `s` as it belongs to the face whose normal axis is `axis`: inset along the other two. */
  const faceVert = (s: Vector3, axis: number): [number[], number[]] => {
    const o = [-s.x, -s.y, -s.z]
    o[axis] = 0
    return [corner(s), o]
  }
  const tri = (vs: [number[], number[]][], n: Vector3) => {
    // wind counter-clockwise seen from the outside: check with the chamfered positions at a nominal width
    const p = vs.map(([c, o]) => new Vector3(c[0]! + o[0]! * 0.1, c[1]! + o[1]! * 0.1, c[2]! + o[2]! * 0.1))
    const cross = new Vector3().subVectors(p[1]!, p[0]!).cross(new Vector3().subVectors(p[2]!, p[0]!))
    const order = cross.dot(n) >= 0 ? [0, 1, 2] : [0, 2, 1]
    const nn = n.clone().normalize()
    for (const i of order) {
      pos.push(...vs[i]![0])
      off.push(...vs[i]![1])
      nor.push(nn.x, nn.y, nn.z)
    }
  }
  const quad = (vs: [number[], number[]][], n: Vector3) => {
    tri([vs[0]!, vs[1]!, vs[2]!], n)
    tri([vs[0]!, vs[2]!, vs[3]!], n)
  }
  const S = (x: number, y: number, z: number) => new Vector3(x, y, z)
  const axes = ['x', 'y', 'z'] as const
  // faces
  for (let a = 0; a < 3; a++) {
    for (const sa of [-1, 1]) {
      const [b, c] = [(a + 1) % 3, (a + 2) % 3]
      const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sb, sc]) => {
        const s = S(0, 0, 0)
        s[axes[a]] = sa
        s[axes[b]] = sb!
        s[axes[c]] = sc!
        return faceVert(s, a)
      })
      const n = S(0, 0, 0)
      n[axes[a]] = sa
      quad(ring, n)
    }
  }
  // edge strips: between face a (sign sa) and face b (sign sb), running along axis c
  for (let a = 0; a < 3; a++) {
    const b = (a + 1) % 3
    const c = (a + 2) % 3
    for (const sa of [-1, 1]) for (const sb of [-1, 1]) {
      const at = (sc: number) => {
        const s = S(0, 0, 0)
        s[axes[a]] = sa
        s[axes[b]] = sb
        s[axes[c]] = sc
        return s
      }
      const n = S(0, 0, 0)
      n[axes[a]] = sa
      n[axes[b]] = sb
      quad([faceVert(at(-1), a), faceVert(at(1), a), faceVert(at(1), b), faceVert(at(-1), b)], n)
    }
  }
  // corners
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const s = S(sx, sy, sz)
    tri([faceVert(s, 0), faceVert(s, 1), faceVert(s, 2)], s.clone())
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3))
  g.setAttribute('chamfer', new BufferAttribute(new Float32Array(off), 3))
  return g
}

// ─── Material patch ──────────────────────────────────────────────────────────────────────────────────────────────────

const SCALE_GLSL = /* glsl */ `
#ifdef USE_INSTANCING
  vec3 plScale = vec3( length( mat3( instanceMatrix )[ 0 ] ), length( mat3( instanceMatrix )[ 1 ] ), length( mat3( instanceMatrix )[ 2 ] ) );
#else
  vec3 plScale = vec3( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ), length( modelMatrix[ 2 ].xyz ) );
#endif
`

const AO_DECL_V = /* glsl */ `#ifdef PL_AO
attribute vec4 plAoLo;
attribute vec4 plAoHi;
varying vec3 vPlUnit;
varying vec3 vPlScl;
varying vec4 vPlAoLo;
varying vec4 vPlAoHi;
#endif`
const AO_DECL_F = /* glsl */ `#ifdef PL_AO
varying vec3 vPlUnit;
varying vec3 vPlScl;
varying vec4 vPlAoLo;
varying vec4 vPlAoHi;
#endif`
/**
 * Corner AO: per axis, a fragment within the radius of the low end may take only the corners at that end, within it
 * of the high end only those, else both; it keeps the most light among the corners it may take. So a shut corner
 * darkens a radius-sized box round it, two shut corners the strip between them, four a whole face. Hard edges (P4).
 */
const AO_FRAG = /* glsl */ `#ifdef PL_AO
  vec3 plU = vec3( vPlUnit.x + 0.5, vPlUnit.y, vPlUnit.z + 0.5 ) * vPlScl;
  vec3 plR = min( vec3( plAoRadius ), 0.35 * vPlScl );
  vec3 plLo = 1.0 - step( plR, plU );
  vec3 plHi = 1.0 - step( plR, vPlScl - plU );
  vec3 plA0 = 1.0 - plHi * ( 1.0 - plLo );
  vec3 plA1 = 1.0 - plLo * ( 1.0 - plHi );
  vec4 plWyz = vec4( plA0.y * plA0.z, plA0.y * plA1.z, plA1.y * plA0.z, plA1.y * plA1.z );
  vec4 plCm = max( vPlAoLo * plWyz * plA0.x, vPlAoHi * plWyz * plA1.x );
  outgoingLight *= max( max( plCm.x, plCm.y ), max( plCm.z, plCm.w ) );
#endif`

/**
 * Patches a toon material with the look. `chamfered`: the mesh draws `chamferBoxGeometry()`. `ao`: the mesh is an
 * `InstancedMesh` whose geometry carries the `plAoLo` / `plAoHi` instanced attributes (corners x = 0 / x = 1, each
 * `(y, z)` = 00, 01, 10, 11), so the look's corner AO applies.
 */
export function patchPropMaterial(mat: MeshToonMaterial, look: PropLook, o: { chamfered: boolean; ao?: boolean }): void {
  if (lookIsOff(look)) return
  const chamfer = o.chamfered && look.chamfer > 0
  const ao = !!o.ao && !!look.ao
  // MeshToonMaterial does not declare `flatShading`, but WebGLPrograms reads it from any material (FLAT_SHADED).
  ;(mat as MeshToonMaterial & { flatShading: boolean }).flatShading = look.facets
  const rimColor = look.rim ? new Color(paint(look.rim.slot)).multiplyScalar(look.rim.strength) : new Color(0)
  const key = `${lookKey(look)}|${+chamfer}|${+ao}`
  mat.customProgramCacheKey = () => key
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.plChamfer = { value: look.chamfer }
    shader.uniforms.plContact = { value: look.contact ? [look.contact.height, look.contact.keep] : [0, 1] }
    shader.uniforms.plRimColor = { value: rimColor }
    shader.uniforms.plRimWidth = { value: look.rim?.width ?? 0 }
    shader.uniforms.plAoRadius = { value: look.ao?.radius ?? 0 }
    const defs = [chamfer && '#define PL_CHAMFER', look.contact && '#define PL_CONTACT', look.rim && '#define PL_RIM', ao && '#define PL_AO']
      .filter(Boolean)
      .join('\n')
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\n${defs}\nuniform float plChamfer;\n#ifdef PL_CHAMFER\nattribute vec3 chamfer;\n#endif\nvarying float vPlBaseY;\nvarying float vPlHeight;\nvarying float vPlEdge;\n${AO_DECL_V}`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>\n${SCALE_GLSL}\n#ifdef PL_CHAMFER\n  objectNormal *= plScale;\n#endif`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
#ifdef PL_CHAMFER
  float plW = min( plChamfer, 0.3 * min( plScale.x, min( plScale.y, plScale.z ) ) );
  transformed += chamfer * plW / plScale;
#endif
  vPlBaseY = transformed.y * plScale.y;
  vPlHeight = plScale.y;
  // a chamfer strip or corner: its (object) normal leans on two or three axes; a face leans on one
#ifdef PL_CHAMFER
  vPlEdge = step( 1.5, step( 0.01, abs( normal.x ) ) + step( 0.01, abs( normal.y ) ) + step( 0.01, abs( normal.z ) ) );
#else
  vPlEdge = 0.0;
#endif
#ifdef PL_AO
  vPlUnit = position;
  vPlScl = plScale;
  vPlAoLo = plAoLo;
  vPlAoHi = plAoHi;
#endif`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\n${defs}\nuniform vec2 plContact;\nuniform vec3 plRimColor;\nuniform float plRimWidth;\nuniform float plAoRadius;\nvarying float vPlBaseY;\nvarying float vPlHeight;\nvarying float vPlEdge;\n${AO_DECL_F}`,
      )
      .replace(
        '#include <opaque_fragment>',
        `#ifdef PL_CONTACT
  float plH = min( plContact.x, 0.35 * vPlHeight );
  float plAo = vPlBaseY < plH * 0.5 ? plContact.y : ( vPlBaseY < plH ? mix( plContact.y, 1.0, 0.5 ) : 1.0 );
  outgoingLight *= plAo;
#endif
${AO_FRAG}
#ifdef PL_RIM
  float plFres = 1.0 - clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 );
  // on the chamfer strips only: a flat face has one Fresnel value, so a rim on it lit the whole face
  outgoingLight += plRimColor * step( 1.0 - plRimWidth, plFres ) * step( 0.5, vPlEdge );
#endif
#include <opaque_fragment>`,
      )
  }
  mat.needsUpdate = true
}
