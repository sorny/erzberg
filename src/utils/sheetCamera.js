/**
 * Where the sheet lies in the plot view, and which part of it is drawn sharp.
 *
 * A camera is `{ scale, x, y }`: CSS pixels per millimetre, and where the
 * sheet's corner lies in the view. A shot is one sharp drawing of a part of the
 * sheet: `{ scale, x, y, left, top, w, h, dpr }`, the camera it was drawn for
 * and the rectangle it fills in the view of that camera.
 *
 * While the sheet moves, the shot is moved and scaled as a picture, which costs
 * the same for ten strokes and for a million. It is drawn again only when the
 * camera rests on something the shot does not show.
 */

/** How far a shot reaches past each edge of the view, as a part of the view. */
const OVERSCAN = 0.25
/** A shot larger than this many device pixels is cut to the view itself. */
const MAX_PIXELS = 24e6

/** The part of the sheet inside the view grown by `grow`, in CSS pixels, or null. */
function visible(view, page, cam, grow = 0) {
  const x0 = Math.max(cam.x, 0 - view.w * grow)
  const y0 = Math.max(cam.y, 0 - view.h * grow)
  const x1 = Math.min(cam.x + page.w * cam.scale, view.w * (1 + grow))
  const y1 = Math.min(cam.y + page.h * cam.scale, view.h * (1 + grow))
  return x1 > x0 && y1 > y0 ? { x0, y0, x1, y1 } : null
}

/** The shot to draw for a camera at rest, on whole device pixels, or null when no sheet is in view. */
export function shotFor(view, page, cam, dpr) {
  if (!visible(view, page, cam)) return null
  let r = visible(view, page, cam, OVERSCAN)
  if ((r.x1 - r.x0) * (r.y1 - r.y0) * dpr * dpr > MAX_PIXELS) r = visible(view, page, cam)
  const left = Math.floor(r.x0 * dpr) / dpr, top = Math.floor(r.y0 * dpr) / dpr
  return {
    scale: cam.scale, x: cam.x, y: cam.y, left, top, dpr,
    w: Math.ceil((r.x1 - left) * dpr) / dpr, h: Math.ceil((r.y1 - top) * dpr) / dpr,
  }
}

/** Where a shot lies for another camera: its corner in the view, and its scale. */
export function placeShot(shot, cam) {
  const f = cam.scale / shot.scale
  return { x: cam.x + (shot.left - shot.x) * f, y: cam.y + (shot.top - shot.y) * f, f }
}

/** Whether a shot still shows everything in view at full sharpness. */
export function shotCovers(shot, view, page, cam, dpr) {
  const r = visible(view, page, cam)
  if (!r) return true
  if (!shot || shot.dpr !== dpr || Math.abs(shot.scale / cam.scale - 1) > 1e-6) return false
  const at = placeShot(shot, cam)
  const slack = 0.5
  return at.x <= r.x0 + slack && at.y <= r.y0 + slack &&
    at.x + shot.w >= r.x1 - slack && at.y + shot.h >= r.y1 - slack
}

/** The camera after a zoom by `k` about a point of the view, which stays where it is. */
export function zoomAt(cam, k, mx, my) {
  // Up to about sixteen times life size: a 0.3 mm line is then 18 px wide.
  const scale = Math.min(60, Math.max(0.2, cam.scale * k))
  const f = scale / cam.scale
  return { scale, x: mx - (mx - cam.x) * f, y: my - (my - cam.y) * f }
}
