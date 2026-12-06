/**
 * Body data for the system layer: the metre definitions from the one scale source
 * (`src/universe/scale.ts`, S3c). The layer converts with its `unitsPerMetre`; nothing here is in
 * layer units.
 */
import { PLANET_SPECS, STAR_SPEC, type PlanetSpec, type StarSpec } from '@/universe/scale'

export type StarStub = StarSpec
export type PlanetStub = PlanetSpec

export const STAR: StarStub = STAR_SPEC
export const PLANETS: readonly PlanetStub[] = PLANET_SPECS
