/**
 * His bed as a drawn box (`QUARTERS_BED`; its collider goes in the venue colliders, key `quarters:bed`). Drawn only at
 * the prototype grade: at the base grade the room dresser draws a bed over it (`station/rooms/his.ts`).
 */
import { BoxGeometry, Mesh, MeshToonMaterial, type Texture } from 'three'
import { detailGrade } from '@/station/rooms/grade'
import { QUARTERS_BED } from './dayCycle'

export function buildQuartersBed(gradient: Texture): Mesh {
  const bed = new Mesh(new BoxGeometry(...(QUARTERS_BED.half.map((h) => h * 2) as [number, number, number])), new MeshToonMaterial({ color: QUARTERS_BED.color, gradientMap: gradient }))
  bed.position.set(...QUARTERS_BED.center)
  bed.name = 'quarters:bed'
  bed.visible = detailGrade() === 'prototype'
  return bed
}
