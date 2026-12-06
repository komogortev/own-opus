/** Entities (Spec B, slice E0): descriptors, behaviour registry, palette port, EntityWorld. Headless-testable. */
export * from './types'
export { createPalette, ACCENT_SLOT, type Palette } from './palette'
export { BehaviourRegistry, defaultBehaviours, alongPath, BUILT_IN_ANCHORS, type BehaviourKind, type MotionTarget, type Runner, type Cadence } from './behaviours'
export { defProblems, kitProblems, type DefEnv } from './validate'
export { EntityWorld, type EntityWorldOptions, type Interactable, type WorldStats, type ZoneEvent } from './world'
export { kitGeometry, kitKey, facet, capProfile, triangleCount, isFaceted } from './kit'
