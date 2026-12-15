/**
 * The readouts at the Tern's helm in the station scene, mounted together (`docs/research/flight-readouts.md`): R1 the
 * speed gauge, R2 the motion cue, R3 the prograde markers and the aim distance, R4 the brackets and the lock, R5 her orbit line. Returns
 * the dispose.
 */
import type { StationLayer } from '@/station/StationLayer'
import type { TernHelm } from './ternHelm'
import { mountStationGauge, stationGaugeSources } from './gaugeReading'
import { mountMotionCue } from './motionCueMount'
import { mountHelmMarkers } from './flightMarkersMount'
import { mountHelmBrackets } from './bracketsMount'
import { mountHelmOrbitLine } from './orbitLineMount'
import { mountTernJets } from './thrusterJets'

/**
 * Memorable places only where the ground is real (owner: "Yes, pseudo-real"): the station's planet carries a height map on
 * the real-terrain grades, noise on the toy (whose Moon would otherwise match its places by id).
 */
export const placesOn = (layer: Pick<StationLayer, 'spec'>): boolean => !!layer.spec.parent.heightmap

export function mountHelmReadouts(container: HTMLElement, layer: StationLayer, helm: Pick<TernHelm, 'pilot' | 'ashore' | 'views'>): () => void {
  const pilot = stationGaugeSources(layer, helm).pilot
  const off = [mountStationGauge(container, layer, helm), mountMotionCue(layer, pilot), mountHelmMarkers(container, layer, { pilot, views: () => helm.views }), mountHelmBrackets(container, layer, { pilot, places: placesOn(layer) }), mountHelmOrbitLine(layer, { pilot, views: () => helm.views }), mountTernJets(layer, pilot)]
  return () => off.forEach((d) => d())
}
