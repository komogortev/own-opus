/**
 * Touch detection and the quality preset for the shell (views, landing, watch mode). The implementation lives in
 * `@/universe/device` (core rank, dependency-free) so the game's renderers and the fps readout can import it too
 * (`architecture/importDirection.test.ts`: `platform/` ranks above them).
 */
export * from '@/universe/device'
