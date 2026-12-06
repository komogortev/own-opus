// Source: copied from three-dreams/src/reaction/index.ts (f86eade); exports follow the extension.
export { ReactionEngine, type ReactionEngineOptions, type ContentEntry } from './ReactionEngine'
export { ReactionRegistry } from './ReactionRegistry'
export { ReactionExecutor, REACTION_HANDLERS, presentChoice, applyChoice } from './ReactionExecutor'
export {
  CONDITION_EVALUATORS,
  compare,
  evaluateConditions,
  evaluateOne,
  newConditionState,
  recordFired,
  type ConditionState,
} from './ConditionEvaluator'
export * from './types'
