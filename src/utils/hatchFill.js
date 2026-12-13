/**
 * Hatch lines for a filled area, for the SVG.
 *
 * The colour modes export closed areas with a fill. A screen shows the fill,
 * and a pen plotter draws only the outline: a fill is not a stroke. This turns
 * an area into the strokes a pen can draw, in the exporter, where the areas
 * already exist as page-space rings.
 *
 * ── The scanline ─────────────────────────────────────────────────────────────
 * The rings are rotated so the hatch runs along x. Each scanline collects its
 * crossings with every edge of every ring, sorts them, and pairs them. Pairing
 * crossings in order is the even-odd rule, which is the rule the exporter
 * writes on the solid fill too, so a hole stays a hole in both. An edge counts
 * on the half-open interval [y0, y1), so a scanline through a vertex crosses
 * once and not twice.
 *
 * ── The order ────────────────────────────────────────────────────────────────
 * Consecutive scanlines run in opposite directions. The pen lifts at the end of
 * one line and puts down next to it, instead of travelling back across the
 * area. On a plotter that is most of the saving a router would find, at no cost.
 */
import { nominalFor } from './penLibrary'

/**
 * @param {number[][]} loops rings as flat [x, y, x, y, …] in page units
 * @param {number} pitch distance between hatch lines, in the same units
 * @param {number} angleDeg hatch direction, degrees from +x
 * @returns {{segs: number[], ink: number, travel: number, strokes: number}}
 *   `segs` is flat [x0, y0, x1, y1, …] in drawing order.
 */
export function hatchLoops(loops, pitch, angleDeg) {
  const out = { segs: [], ink: 0, travel: 0, strokes: 0 }
  if (!(pitch > 0) || !loops.length) return out
  const a = (angleDeg * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a)
  // Into the hatch frame: u along the stroke, v across it.
  const rot = loops.map((pts) => {
    const r = new Float64Array(pts.length)
    for (let i = 0; i < pts.length; i += 2) {
      r[i] = pts[i] * ca + pts[i + 1] * sa
      r[i + 1] = -pts[i] * sa + pts[i + 1] * ca
    }
    return r
  })
  let vMin = Infinity, vMax = -Infinity
  for (const r of rot) for (let i = 1; i < r.length; i += 2) {
    if (r[i] < vMin) vMin = r[i]
    if (r[i] > vMax) vMax = r[i]
  }
  // Half a pitch in from the edge, so no line grazes a vertex at the extreme.
  const xs = []
  let flip = false, lastX = NaN, lastY = NaN
  for (let v = vMin + pitch / 2; v < vMax; v += pitch) {
    xs.length = 0
    for (const r of rot) {
      const n = r.length
      for (let i = 0; i < n; i += 2) {
        const j = (i + 2) % n
        const u0 = r[i], v0 = r[i + 1], u1 = r[j], v1 = r[j + 1]
        if ((v0 <= v && v < v1) || (v1 <= v && v < v0)) {
          xs.push(u0 + ((v - v0) / (v1 - v0)) * (u1 - u0))
        }
      }
    }
    if (xs.length < 2) continue
    xs.sort((p, q) => p - q)
    const pairs = []
    for (let k = 0; k + 1 < xs.length; k += 2) if (xs[k + 1] > xs[k]) pairs.push(xs[k], xs[k + 1])
    if (flip) pairs.reverse()
    for (let k = 0; k < pairs.length; k += 2) {
      const ua = pairs[k], ub = pairs[k + 1]
      // Back to page space.
      const x0 = ua * ca - v * sa, y0 = ua * sa + v * ca
      const x1 = ub * ca - v * sa, y1 = ub * sa + v * ca
      if (lastX === lastX) out.travel += Math.hypot(x0 - lastX, y0 - lastY)
      out.segs.push(x0, y0, x1, y1)
      out.ink += Math.abs(ub - ua)
      out.strokes++
      lastX = x1; lastY = y1
    }
    flip = !flip
  }
  return out
}

/**
 * CIE L* of a `#rrggbb` ink, scaled to [0, 1].
 *
 * Perceived lightness, not luminance: a mid grey has a luminance of 0.22 and
 * reads as half-way, which is what L* says. Hatch density is a tone, so it
 * follows what the eye sees.
 */
export function inkLightness(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? '')
  if (!m) return 0
  const n = parseInt(m[1], 16)
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
  const y = 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255)
  const l = y > 216 / 24389 ? 116 * Math.cbrt(y) - 16 : (24389 / 27) * y
  return l / 100
}

/**
 * How one ink is hatched: its pitch and whether it gets a second direction.
 *
 * The tone the fill stood for is the ink's contrast with the paper, so the hatch
 * density follows that and not the hue. An ink at full contrast gets the base
 * pitch. Half the contrast gets twice the pitch. The darkest third is also
 * crossed. An ink the paper can barely tell apart gets no hatch, only its
 * outline.
 */
export function hatchPlan(inkHex, paperHex, basePitch) {
  const c = Math.abs(inkLightness(inkHex) - inkLightness(paperHex ?? '#ffffff'))
  if (c < 0.04) return null
  return { pitch: basePitch / Math.max(0.12, c), cross: c > 0.66 }
}

/**
 * How one area is hatched with a real pen.
 *
 * The tone the area stands for is its darkness on a scale where the paper is 0
 * and the pen's own ink is 1. An area in the pen's colour is therefore solid,
 * and a lighter tint of it is a more open hatch of the same pen.
 *
 * One direction of lines at `pitch` covers `width / pitch` of the paper on
 * nominal count. The pen's response (its solid point, measured on a test
 * plot) turns that into what the eye sees, and its inverse gives the pitch
 * for a tone. At the solid point the lines merge, so an area in the pen's own
 * colour is drawn at `width / solid` and not one line closer.
 *
 * Cross-hatching lays two directions over each other. Each covers `a` and the
 * two together `1 − (1 − a)²`, so each direction takes `a = 1 − √(1 − c)`. A
 * solid area stays one direction: a second one adds no tone, only ink.
 *
 * @param {string} areaHex  the area's ink
 * @param {{width:number, color:string, solid:number|null}} pen
 * @param {string} paperHex
 * @param {'auto'|'never'|'always'} cross  auto crosses tones above one half
 * @returns {{pitchMm:number, cross:boolean, tone:number}|null} null: outline only
 */
export function penHatchPlan(areaHex, pen, paperHex, cross = 'auto') {
  const lp = inkLightness(paperHex ?? '#ffffff')
  const span = lp - inkLightness(pen?.color ?? '#000000')
  // A pen that is not darker than the paper cannot carry a tone by density.
  if (!(span > 0.04)) return null
  const tone = Math.min(1, Math.max(0, (lp - inkLightness(areaHex)) / span))
  if (tone < 0.03) return null
  const width = Math.max(0.01, pen.width ?? 0.3)
  const crossed = tone < 0.98 && (cross === 'always' || (cross === 'auto' && tone > 0.5))
  const each = crossed ? 1 - Math.sqrt(1 - tone) : tone
  const n = Math.max(1e-3, nominalFor(each, pen))
  return { pitchMm: width / n, cross: crossed, tone }
}

/** Even-odd test of a point against rings in the same frame. */
function insideRings(rings, u, v) {
  let inside = false
  for (const r of rings) {
    const n = r.length
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
      const ui = r[i], vi = r[i + 1], uj = r[j], vj = r[j + 1]
      if ((vi > v) !== (vj > v) && u < ((uj - ui) * (v - vi)) / (vj - vi) + ui) inside = !inside
    }
  }
  return inside
}

/** Distance from a point to the nearest edge of the rings. */
function edgeDistance(rings, u, v) {
  let best = Infinity
  for (const r of rings) {
    const n = r.length
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
      const ax = r[j], ay = r[j + 1], dx = r[i] - ax, dy = r[i + 1] - ay
      const l2 = dx * dx + dy * dy
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((u - ax) * dx + (v - ay) * dy) / l2)) : 0
      const d = Math.hypot(u - (ax + t * dx), v - (ay + t * dy))
      if (d < best) best = d
    }
  }
  return best
}

/**
 * The hatch of an area as a meander: the lines of consecutive scanlines are
 * joined into one stroke where the step between them is at most `link` and
 * runs inside the area, so the pen stays down along the edge instead of lifting
 * for every line. The edge is the area's outline, which is drawn anyway.
 *
 * A row with several pieces (a concave area, or one with a hole) continues
 * each open stroke with the piece nearest its end, and starts a new stroke for
 * a piece no stroke reaches.
 *
 * @returns {{runs: {pts: number[]}[], ink: number}} strokes in page space
 */
export function hatchRuns(loops, pitch, angleDeg, link = 0) {
  const out = { runs: [], ink: 0 }
  if (!(pitch > 0) || !loops.length) return out
  const a = (angleDeg * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a)
  const rot = loops.map((pts) => {
    const r = new Float64Array(pts.length)
    for (let i = 0; i < pts.length; i += 2) {
      r[i] = pts[i] * ca + pts[i + 1] * sa
      r[i + 1] = -pts[i] * sa + pts[i + 1] * ca
    }
    return r
  })
  let vMin = Infinity, vMax = -Infinity
  for (const r of rot) for (let i = 1; i < r.length; i += 2) {
    if (r[i] < vMin) vMin = r[i]
    if (r[i] > vMax) vMax = r[i]
  }
  const toPage = (u, v) => [u * ca - v * sa, u * sa + v * ca]
  // Open strokes: their points in the hatch frame, and where they end.
  let open = []
  const done = []
  const xs = []
  for (let v = vMin + pitch / 2; v < vMax; v += pitch) {
    xs.length = 0
    for (const r of rot) {
      const n = r.length
      for (let i = 0; i < n; i += 2) {
        const j = (i + 2) % n
        const u0 = r[i], v0 = r[i + 1], u1 = r[j], v1 = r[j + 1]
        if ((v0 <= v && v < v1) || (v1 <= v && v < v0)) xs.push(u0 + ((v - v0) / (v1 - v0)) * (u1 - u0))
      }
    }
    if (xs.length < 2) { done.push(...open); open = []; continue }
    xs.sort((p, q) => p - q)
    const next = []
    const taken = new Set()
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const ua = xs[k], ub = xs[k + 1]
      if (!(ub > ua)) continue
      out.ink += ub - ua
      // The open stroke whose end is nearest one end of this piece.
      let best = -1, bestD = Infinity, fromA = true
      if (link > 0) {
        open.forEach((s, i) => {
          if (taken.has(i)) return
          const da = Math.hypot(s.eu - ua, s.ev - v), db = Math.hypot(s.eu - ub, s.ev - v)
          const d = Math.min(da, db)
          if (d < bestD) { bestD = d; best = i; fromA = da <= db }
        })
      }
      const near = fromA ? ua : ub, far = fromA ? ub : ua
      const mu = best >= 0 ? (open[best].eu + near) / 2 : 0, mv = best >= 0 ? (open[best].ev + v) / 2 : 0
      // The step runs along the edge: inside the area, or on the edge itself.
      if (best >= 0 && bestD <= link && (insideRings(rot, mu, mv) || edgeDistance(rot, mu, mv) <= pitch / 4)) {
        const s = open[best]
        taken.add(best)
        s.pts.push(near, v, far, v)
        s.eu = far; s.ev = v
        next.push(s)
      } else {
        // Alternate directions row by row, as the plain hatch does.
        const flip = Math.round((v - vMin) / pitch) % 2 === 1
        const [u0, u1] = flip ? [ub, ua] : [ua, ub]
        next.push({ pts: [u0, v, u1, v], eu: u1, ev: v })
      }
    }
    open.forEach((s, i) => { if (!taken.has(i)) done.push(s) })
    open = next
  }
  done.push(...open)
  for (const s of done) {
    const pts = new Array(s.pts.length)
    for (let i = 0; i < s.pts.length; i += 2) {
      const [x, y] = toPage(s.pts[i], s.pts[i + 1])
      pts[i] = x; pts[i + 1] = y
    }
    out.runs.push({ pts })
  }
  return out
}

/**
 * Each ring of an area, closed, and continued into a hatch stroke that starts
 * or ends on it, so the outline and one meander are one stroke and one lift.
 *
 * A hatch stroke ends exactly on an edge of the ring: the ring is opened at
 * that point, drawn round back to it, and the hatch carries on from there. No
 * ink is added, and none is left out. Rings no stroke touches stay closed on
 * their own; strokes no ring takes stay as they are.
 *
 * @param {number[][]} loops rings, flat [x, y, …], not closed
 * @param {{pts: number[]}[]} runs hatch strokes
 * @param {number} eps how near a stroke's end must lie to the ring
 * @returns {{pts: number[]}[]} the rings, joined where they can be, then the
 *   strokes no ring took
 */
export function ringsIntoHatch(loops, runs, eps) {
  const used = new Uint8Array(runs.length)
  const out = []
  for (const ring of loops) {
    const n = ring.length >> 1
    if (n < 3) continue
    let best = null
    for (let r = 0; r < runs.length && !(best && best.d === 0); r++) {
      if (used[r]) continue
      const pts = runs[r].pts
      for (let end = 0; end < 2; end++) {
        const px = end ? pts[pts.length - 2] : pts[0], py = end ? pts[pts.length - 1] : pts[1]
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n
          const ax = ring[2 * i], ay = ring[2 * i + 1], dx = ring[2 * j] - ax, dy = ring[2 * j + 1] - ay
          const l2 = dx * dx + dy * dy
          const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0
          const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
          if (d <= eps && (!best || d < best.d)) best = { r, end, i, d, px, py }
        }
      }
    }
    if (!best) {
      out.push({ pts: [...ring, ring[0], ring[1]] })
      continue
    }
    used[best.r] = 1
    // Round the ring from the hatch's end and back to it, then into the hatch.
    const pts = [best.px, best.py]
    for (let k = 1; k <= n; k++) {
      const v = (best.i + k) % n
      pts.push(ring[2 * v], ring[2 * v + 1])
    }
    pts.push(best.px, best.py)
    const h = runs[best.r].pts
    if (best.end) for (let k = h.length - 4; k >= 0; k -= 2) pts.push(h[k], h[k + 1])
    else for (let k = 2; k < h.length; k += 2) pts.push(h[k], h[k + 1])
    out.push({ pts })
  }
  runs.forEach((run, r) => { if (!used[r]) out.push(run) })
  return out
}
