# Vendored: @base/physics (part)

Copied from `SHARED/packages/physics/src` at SHARED `9e44e74` (2026-10-03) on 2026-11-30, for S3b (surface layer).
Policy (docs/PLAN.md §2): harvested @base code is copied in, never linked. Changes here do not flow back to SHARED.

| File | Source | Changes |
|---|---|---|
| `CharacterMover.ts` | `CharacterMover.ts` | added `setUp(up, rotation)` (per-step radial up + capsule rotation), a `collider` getter, and `MoveResult.normals` (obstacle normals per move, for the walker's own slope limit: Rapier 0.14's climb limit had no effect, calibration 2026-11-30), marked `[universe-spike change]`; station slice 2 (2026-12-02): capsules in `CHARACTER_GROUPS`, moves query `WORLD_QUERY_GROUPS` (characters never collide with each other, so a moving lift may refresh the query pipeline without stale capsules); 2026-12-04: closed venue gates in `GATE_COLLIDER_GROUPS`, `holdsKeys` movers query `KEYHOLDER_QUERY_GROUPS` and walk through them |
| `types.ts` | `types.ts` | `MoveResult.normals` added (see above); the query result types it also exports are unused here |
| `initRapier.ts` | `PhysicsWorld.ts` → `initRapier()` | extracted on its own; `PhysicsWorld` itself is not taken (it is a never-stepped, query-only world; S3b steps a world with dynamic bodies) |

Rapier: `@dimforge/rapier3d-compat` 0.14.0 (same major/minor as SHARED).
