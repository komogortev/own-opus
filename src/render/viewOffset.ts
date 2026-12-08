/**
 * Lends one camera's view offset to another for a single draw. The player's focus (right button, `CameraRig.focus`)
 * narrows the interior camera by a view offset; the window passes draw with their own cameras (the painted sky's, and
 * the system layer's, which the orbit view shares), so each pass borrows the offset only for its draw and gives it
 * back, leaving no zoom behind on a shared camera (owner 2026-12-07: focus "is player character capability, available
 * at all times - concentrate on smth", so what the windows show zooms with the room).
 */
import type { PerspectiveCamera } from 'three'

type ViewCamera = Pick<PerspectiveCamera, 'view' | 'aspect' | 'setViewOffset' | 'clearViewOffset' | 'updateProjectionMatrix'>

/** Draws with `from`'s view offset on `to` (as fractions of the view, so `to`'s own aspect is kept), then clears it. */
export function withViewOffset(from: Pick<PerspectiveCamera, 'view'>, to: ViewCamera, draw: () => void): void {
  const v = from.view
  if (!v?.enabled) {
    draw()
    return
  }
  const aspect = to.aspect
  to.setViewOffset(v.fullWidth, v.fullHeight, v.offsetX, v.offsetY, v.width, v.height)
  to.aspect = aspect // three's setViewOffset writes aspect = fullWidth / fullHeight
  to.updateProjectionMatrix()
  try {
    draw()
  } finally {
    to.clearViewOffset()
  }
}
