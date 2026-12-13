/**
 * The sheet as transparent ink puts it on paper, for the plot view.
 *
 * The plot view shows the exported SVG as an image, and an image draws each
 * pen layer as one flat paint: where a pen crosses its own line, or draws a
 * line twice (Passes), the ink looks no darker. Transparent ink does get
 * darker there: each stroke is a coloured filter over what is under it. This
 * reads the strokes back from the file and draws every one of them on its own
 * with multiply, so a crossing, an overlap and a second pass darken the paper
 * as they will on the sheet.
 *
 * Only the pen output is read: stroked paths, polylines and lines. A fill, a
 * circle and text are not pen strokes, so a plotter does not draw them and
 * neither does this.
 */

const ATTR = (name) => new RegExp(`\\s${name}="([^"]*)"`)
const STROKE = ATTR('stroke')
const WIDTH = ATTR('stroke-width')
const DISPLAY = ATTR('display')

/**
 * The strokes of an SVG, in document order, which is the plot order.
 *
 * @param {string} svg the file
 * @returns {{
 *   viewBox: number[],
 *   strokes: Array<{color: string, width: number, pts: number[], closed: boolean,
 *     tap: boolean, passes: number, box: number[]}>,
 *   skipped: number,
 * }} `skipped` counts elements that a pen does not draw
 */
export function parseInkSheet(svg) {
  const viewBox = (/viewBox="([^"]+)"/.exec(svg)?.[1] ?? '0 0 0 0').trim().split(/[\s,]+/).map(Number)
  const strokes = []
  let skipped = 0
  // What a group passes down to what it holds.
  const stack = [{ color: null, width: 1, hidden: false }]
  const tags = /<(\/?)(g|path|polyline|line|circle|rect|text|defs|metadata|title|desc)\b([^>]*?)(\/?)>/g
  let quiet = 0
  for (const m of svg.matchAll(tags)) {
    const [, close, name, attrs, self] = m
    if (name === 'defs' || name === 'metadata' || name === 'title' || name === 'desc') {
      if (!self) quiet += close ? -1 : 1
      continue
    }
    if (quiet > 0) continue
    if (name === 'g') {
      if (close) { if (stack.length > 1) stack.pop(); continue }
      const top = stack[stack.length - 1]
      const next = inherit(top, attrs)
      if (!self) stack.push(next)
      continue
    }
    if (close) continue
    const own = inherit(stack[stack.length - 1], attrs)
    if (name === 'rect' || name === 'circle' || name === 'text') { if (name !== 'rect') skipped++; continue }
    if (own.hidden || !own.color || own.color === 'none' || !(own.width > 0)) { skipped++; continue }
    if (name === 'path') {
      const d = /\sd="([^"]*)"/.exec(attrs)?.[1] ?? ''
      for (const sub of subpaths(d)) strokes.push(stroke(own, sub.pts, sub.closed))
    } else if (name === 'polyline') {
      const nums = ((/\spoints="([^"]*)"/.exec(attrs)?.[1]) ?? '').trim().split(/[\s,]+/).map(Number)
      if (nums.length >= 2 && nums.every(Number.isFinite)) strokes.push(stroke(own, nums, false))
    } else if (name === 'line') {
      const v = ['x1', 'y1', 'x2', 'y2'].map((k) => Number(ATTR(k).exec(attrs)?.[1] ?? 0))
      strokes.push(stroke(own, v, false))
    }
  }
  return { viewBox, strokes, skipped }
}

function inherit(top, attrs) {
  const color = STROKE.exec(attrs)?.[1]
  const width = WIDTH.exec(attrs)?.[1]
  return {
    color: color != null ? color.toLowerCase() : top.color,
    width: width != null ? Number(width) : top.width,
    hidden: top.hidden || DISPLAY.exec(attrs)?.[1] === 'none',
  }
}

/**
 * The subpaths of path data, as points. The exporter writes absolute M, L, H,
 * V and Z, and `h0` for a tap; a relative h or v of zero is read too.
 */
export function subpaths(d) {
  const out = []
  let pts = null, closed = false, x = 0, y = 0
  const flush = () => { if (pts && pts.length >= 2) out.push({ pts, closed }); pts = null; closed = false }
  for (const m of d.matchAll(/([MLHVZmlhvz])([^MLHVZmlhvz]*)/g)) {
    const cmd = m[1]
    const n = m[2].trim() ? m[2].trim().split(/[\s,]+/).map(Number) : []
    if (cmd === 'M' || cmd === 'm') {
      flush()
      x = cmd === 'm' ? x + n[0] : n[0]; y = cmd === 'm' ? y + n[1] : n[1]
      pts = [x, y]
      for (let i = 2; i + 1 < n.length; i += 2) {
        x = cmd === 'm' ? x + n[i] : n[i]; y = cmd === 'm' ? y + n[i + 1] : n[i + 1]
        pts.push(x, y)
      }
    } else if (cmd === 'L' || cmd === 'l') {
      for (let i = 0; i + 1 < n.length; i += 2) {
        x = cmd === 'l' ? x + n[i] : n[i]; y = cmd === 'l' ? y + n[i + 1] : n[i + 1]
        pts?.push(x, y)
      }
    } else if (cmd === 'H' || cmd === 'h') {
      for (const v of n) { x = cmd === 'h' ? x + v : v; pts?.push(x, y) }
    } else if (cmd === 'V' || cmd === 'v') {
      for (const v of n) { y = cmd === 'v' ? y + v : v; pts?.push(x, y) }
    } else if (pts) {
      closed = true
      x = pts[0]; y = pts[1]
      flush()
    }
  }
  flush()
  return out
}

/**
 * One stroke. A tap is a stroke that never moves. A stroke that turns back on
 * itself exactly and repeats is the exporter's Passes: drawn forward, back and
 * forward again with the pen down. It is kept as its first pass and a count,
 * so each pass darkens the ink once.
 */
function stroke({ color, width }, pts, closed) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (let i = 0; i < pts.length; i += 2) {
    if (pts[i] < minX) minX = pts[i]
    if (pts[i] > maxX) maxX = pts[i]
    if (pts[i + 1] < minY) minY = pts[i + 1]
    if (pts[i + 1] > maxY) maxY = pts[i + 1]
  }
  const tap = maxX - minX < 1e-9 && maxY - minY < 1e-9
  const r = width / 2
  const box = [minX - r, minY - r, maxX + r, maxY + r]
  if (tap) return { color, width, pts: [pts[0], pts[1]], closed: false, tap, passes: 1, box }
  const { first, passes } = closed ? { first: pts, passes: 1 } : splitPasses(pts)
  return { color, width, pts: first, closed, tap, passes, box }
}

/** The first pass of a stroke the exporter drew several times, and how many times. */
export function splitPasses(pts) {
  const n = pts.length >> 1
  const same = (a, b) => pts[2 * a] === pts[2 * b] && pts[2 * a + 1] === pts[2 * b + 1]
  // The first turn back: the point after it is the point before it.
  let seg = -1
  for (let i = 1; i + 1 < n; i++) if (same(i + 1, i - 1)) { seg = i; break }
  if (seg < 1 || (n - 1) % seg !== 0) return { first: pts, passes: 1 }
  const passes = (n - 1) / seg
  // Every pass must be the first one, forward or back.
  for (let p = 1; p < passes; p++) {
    for (let k = 0; k <= seg; k++) {
      const at = p * seg + k
      const want = p % 2 ? seg - k : k
      if (!same(at, want)) return { first: pts, passes: 1 }
    }
  }
  return { first: pts.slice(0, 2 * (seg + 1)), passes }
}

/**
 * Draw the strokes on a 2D canvas, each on its own.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {ReturnType<typeof parseInkSheet>} sheet
 * @param {{scale: number, x: number, y: number, multiply: boolean, view?: number[]}} at
 *   `scale` canvas pixels per viewBox unit, `x` and `y` where the viewBox origin
 *   lands, `view` the visible part in viewBox units [x0, y0, x1, y1]
 * @returns {number} the strokes drawn
 */
export function drawInkSheet(ctx, sheet, { scale, x, y, multiply, view = null }) {
  const [vx, vy] = sheet.viewBox
  ctx.save()
  ctx.setTransform(scale, 0, 0, scale, x - vx * scale, y - vy * scale)
  ctx.globalCompositeOperation = multiply ? 'multiply' : 'source-over'
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  let drawn = 0, color = null, width = null
  for (const s of sheet.strokes) {
    const b = s.box
    if (view && (b[2] < view[0] || b[0] > view[2] || b[3] < view[1] || b[1] > view[3])) continue
    if (s.color !== color) { color = s.color; ctx.strokeStyle = color; ctx.fillStyle = color }
    if (s.width !== width) { width = s.width; ctx.lineWidth = width }
    ctx.beginPath()
    if (s.tap) {
      ctx.arc(s.pts[0], s.pts[1], s.width / 2, 0, Math.PI * 2)
      ctx.fill()
    } else {
      ctx.moveTo(s.pts[0], s.pts[1])
      for (let i = 2; i < s.pts.length; i += 2) ctx.lineTo(s.pts[i], s.pts[i + 1])
      if (s.closed) ctx.closePath()
      for (let p = 0; p < s.passes; p++) ctx.stroke()
    }
    drawn++
  }
  ctx.restore()
  return drawn
}
