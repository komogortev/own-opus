/** The window passes borrow the focus offset per draw and leave no zoom on a shared camera (owner 2026-12-07). */
import { PerspectiveCamera } from 'three'
import { describe, expect, it } from 'vitest'
import { withViewOffset } from './viewOffset'

describe('withViewOffset', () => {
  it('draws with the lender\'s offset at the borrower\'s own aspect, then leaves the borrower as it was', () => {
    const interior = new PerspectiveCamera(60, 2)
    interior.setViewOffset(2, 1, 0.5, 0.2, 0.8, 0.4) // a 2.5x focus window
    const shared = new PerspectiveCamera(60, 2)
    const before = shared.projectionMatrix.clone()
    let seen: number[] = []
    withViewOffset(interior, shared, () => (seen = [...shared.projectionMatrix.elements]))
    expect(seen).toEqual([...interior.projectionMatrix.elements]) // the window pass drew zoomed like the room
    expect(shared.view?.enabled ?? false).toBe(false)
    expect(shared.aspect).toBe(2)
    expect(shared.projectionMatrix.equals(before)).toBe(true)
  })

  it('without a focus the draw sees the borrower untouched (known negative)', () => {
    const interior = new PerspectiveCamera(60, 2)
    const shared = new PerspectiveCamera(60, 2)
    const before = shared.projectionMatrix.clone()
    let same = false
    withViewOffset(interior, shared, () => (same = shared.projectionMatrix.equals(before)))
    expect(same).toBe(true)
  })
})
