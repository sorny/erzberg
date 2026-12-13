/**
 * SVG export — projects current line segment geometry through the active camera
 * into screen-space pixel coordinates, computes a tight bounding box around all
 * visible segments, and triggers a download.
 *
 * Occlusion: a software depth buffer (view-space Z, world-unit precision) is
 * rasterised from the terrain surface mesh in JavaScript so that peaks hide lines
 * behind them, matching the depth-buffer behaviour of the live viewport.
 *
 * ── WHY THIS IS NOT IN A WORKER ──────────────────────────────────────────────
 * It looks like it should be. `buildZBuffer` and the occlusion walk are pure
 * Float32Array arithmetic plus four THREE matrix operations, with no DOM
 * anywhere, which is the usual argument for moving work off the main thread. It
 * was considered and measured, and the numbers say no:
 *
 *   default plate     365 ms      X-Ray       767 ms
 *   Static            546 ms      Alpine Survey  1 023 ms   (a 15 MB SVG)
 *
 * — end to end, with the page responsive throughout, because the pacer in
 * utils/pacing.js already hands the main thread back every 24 ms and the
 * measured longest unbroken stretch is 39 ms. There is no freeze left to fix.
 *
 * And a worker would have to be *paid for* rather than merely added. The
 * occluders are the surface mesh and the per-layer curtains, which the renderer
 * owns and is still drawing: transferring them detaches the buffers out from
 * under three.js, so they would have to be copied first — tens to hundreds of
 * megabytes, on the main thread, before any work could start. That buys back a
 * fraction of a second that is already yielding, at the cost of a copy, a
 * serialization contract and a second cancellation path.
 *
 * A large share of the remaining time is assembling the SVG string itself (52 MB
 * for Static), which a worker cannot help with either — the string has to come
 * back across the boundary.
 *
 * If this is ever revisited, the thing to re-measure first is whether the export
 * still yields: the case for a worker is a page that stops painting, and this one
 * does not.
 */
import * as THREE from 'three'
import { DASH_SEGMENT_SIZES, dotSpacing } from './stylePresets'
import { chainSegments } from './chainSegments'
import { clipSegment, insideRect } from './frame'
import { isDarkBackground } from './colorUtils'
import { screenInk, screenInkHex } from './screenInk'
import { traceAreaRings } from './areaRings'
import { makePacer, makeReporter, CANCELLED, STRIDE } from './pacing'
import { bridgeRuns, cleanupFor, dedupeRuns, dropShortRuns, multipassRuns, orderRuns, reloopRuns, routeStats, runLength, simplifyRuns } from './penRoute'
import { hatchLoops, hatchPlan, hatchRuns, inkLightness, penHatchPlan, ringsIntoHatch } from './hatchFill'
import { penOfInk, slotsOf } from './penLibrary'
import { MODE_LABEL } from './drawModes'
import { MAX_SPLIT_INKS } from './pens'
import { FAMILIES } from '../components/panel/markFamilies'
import { raisedOccludes } from './builders/lift'

const MARGIN    = 20   // px padding around the geometry bounding box
const N_SAMPLES = 64   // depth-test samples per segment (increased for precision)

/**
 * How close two screen-space endpoints must be to count as the same pen stroke.
 *
 * Serves two readers. The occlusion walk uses it to keep a dash pattern flowing
 * across the many little segments one terrain line is cut into; the writer uses
 * it to fold those same segments back into one `<polyline>`. Both are asking the
 * same question — "did the pen ever leave the paper between these two?" — so
 * they must not answer it differently, which is why this is one constant and not
 * two.
 *
 * A pixel is the right scale: the segments being joined were split by a
 * per-pixel depth buffer, so anything closer than that was never a real gap.
 */
const CONNECT_EPS = 1.0

// ─── Software depth buffer (view-space Z) ─────────────────────────────────────

/**
 * Rasterises the occluders into a software depth buffer and returns a sampler.
 *
 * The SVG has no depth test of its own, so hiding a line behind a mountain means
 * knowing how far away the terrain is at each pixel. The occluders — the surface
 * mesh and the per-layer occlusion curtains — are scan-converted here into a
 * screen-sized buffer, and each line sample then compares its own depth against
 * it.
 *
 * The buffer stores **inverse** view-space depth (`1 / -z`), for two reasons: it
 * interpolates linearly in screen space where `z` does not, so `fillTriangle`
 * can lerp it down an edge correctly; and it makes `0` a usable empty value,
 * since no real surface is infinitely far away. The returned sampler turns that
 * back into a depth, reporting `-Infinity` — nothing here, never occlude —
 * wherever no occluder was drawn.
 */
async function buildZBuffer(zGeos, groupMatrix, camera, W, H, elevMinCut, elevMaxCut,
                            pacer = null, onPhase = null) {
  const buf = new Float32Array(W * H).fill(0)
  const camInv = camera.matrixWorldInverse
  const wld = new THREE.Vector3()
  const viw = new THREE.Vector3()
  // `??`, not `||`: 0 is a legitimate cut. With `||`, dragging High cut to 0
  // fell back to 100 and the depth buffer kept every triangle the viewport had
  // discarded, so the export culled lines against terrain that was not there.
  const cutLo = (elevMinCut ?? 0) / 100
  const cutHi = (elevMaxCut ?? 100) / 100
  // View-space z of the near plane (camera looks down -z). Vertices on the
  // camera side of it project to garbage screen coordinates (the perspective
  // divide mirrors them), so triangles touching them must not be rasterised.
  const nearZ = -(camera.near ?? 0.1)

  // Work total up front so the caller's bar is determinate rather than a guess.
  let totalUnits = 0
  for (const g of zGeos) {
    if (!g.positions || g.positions.length === 0) continue
    totalUnits += g.positions.length / 3 + g.indices.length / 3
  }
  let done = 0

  for (const geo of zGeos) {
    const { positions, indices, brightnessBuf } = geo
    if (!positions || positions.length === 0) continue
    // The cut is a fraction of the data's own brightness range, matching the
    // surface shader and the line builders. Curtain geometry carries no bounds
    // (and no brightness either), so it falls back to the full range and the
    // test below is skipped for it anyway.
    const lo = geo.metadata?.minB ?? 0
    const span = Math.max(1e-5, (geo.metadata?.maxB ?? 1) - lo)
    const nVerts = positions.length / 3
    const vx  = new Float32Array(nVerts)
    const vy  = new Float32Array(nVerts)
    const vd  = new Float32Array(nVerts)
    const behind = new Uint8Array(nVerts)
    const vb  = brightnessBuf ? new Float32Array(nVerts) : null

    for (let i = 0; i < nVerts; i++) {
      if (pacer && (i & STRIDE) === 0 && pacer.due()) {
        await pacer.yield()
        onPhase?.((done + i) / totalUnits)
      }
      wld.set(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2])
      if (groupMatrix) wld.applyMatrix4(groupMatrix)
      viw.copy(wld).applyMatrix4(camInv)
      if (viw.z > nearZ) { behind[i] = 1; continue }
      vd[i] = 1.0 / (-viw.z)
      wld.project(camera)
      vx[i] = ( wld.x + 1) * 0.5 * W
      vy[i] = (-wld.y + 1) * 0.5 * H
      if (vb) vb[i] = brightnessBuf[i]
    }

    done += nVerts

    const nTri = indices.length / 3
    for (let t = 0; t < nTri; t++) {
      if (pacer && (t & STRIDE) === 0 && pacer.due()) {
        await pacer.yield()
        onPhase?.((done + t) / totalUnits)
      }
      const a = indices[t * 3], b = indices[t * 3 + 1], c = indices[t * 3 + 2]
      if (behind[a] || behind[b] || behind[c]) continue
      // Reject triangles fully outside the canvas — when zoomed in, that is
      // most of the terrain, and fillTriangle's per-row clamping would still
      // walk their full vertical extent.
      if ((vx[a] < 0 && vx[b] < 0 && vx[c] < 0) || (vx[a] > W && vx[b] > W && vx[c] > W) ||
          (vy[a] < 0 && vy[b] < 0 && vy[c] < 0) || (vy[a] > H && vy[b] > H && vy[c] > H)) continue
      if (vb) {
        const avgB = ((vb[a] + vb[b] + vb[c]) / 3 - lo) / span
        if (avgB < cutLo || avgB > cutHi) continue
      }
      fillTriangle(vx[a], vy[a], vd[a], vx[b], vy[b], vd[b], vx[c], vy[c], vd[c], buf, W, H)
    }
    done += nTri
  }

  return (sx, sy) => {
    const xi = Math.min(W - 1, Math.max(0, Math.round(sx)))
    const yi = Math.min(H - 1, Math.max(0, Math.round(sy)))
    const inv_w = buf[yi * W + xi]
    return inv_w > 0 ? -1.0 / inv_w : -Infinity
  }
}

function fillTriangle(x0, y0, d0, x1, y1, d1, x2, y2, d2, buf, W, H) {
  if (y1 < y0) { let t; t=x0;x0=x1;x1=t; t=y0;y0=y1;y1=t; t=d0;d0=d1;d1=t }
  if (y2 < y0) { let t; t=x0;x0=x2;x2=t; t=y0;y0=y2;y2=t; t=d0;d0=d2;d2=t }
  if (y2 < y1) { let t; t=x1;x1=x2;x2=t; t=y1;y1=y2;y2=t; t=d1;d1=d2;d2=t }
  const dy02 = y2 - y0
  if (dy02 < 0.5) return
  for (let y = Math.max(0, Math.ceil(y0)); y <= Math.min(H - 1, Math.floor(y2)); y++) {
    const t02 = (y - y0) / dy02
    const lx = x0 + (x2 - x0) * t02
    const ld = d0 + (d2 - d0) * t02
    let rx, rd
    if (y <= y1) {
      const dy01 = y1 - y0
      const t01  = dy01 > 0 ? (y - y0) / dy01 : 0
      rx = x0 + (x1 - x0) * t01
      rd = d0 + (d1 - d0) * t01
    } else {
      const dy12 = y2 - y1
      const t12  = dy12 > 0 ? (y - y1) / dy12 : 0
      rx = x1 + (x2 - x1) * t12
      rd = d1 + (d2 - d1) * t12
    }
    const xL = lx <= rx ? lx : rx
    const xR = lx <= rx ? rx : lx
    const dL = lx <= rx ? ld : rd
    const dR = lx <= rx ? rd : ld
    const dx = xR - xL
    for (let x = Math.max(0, Math.ceil(xL)); x <= Math.min(W - 1, Math.floor(xR)); x++) {
      const t = dx > 0 ? (x - xL) / dx : 0
      const d = dL + (dR - dL) * t
      const idx = y * W + x
      if (d > buf[idx]) buf[idx] = d
    }
  }
}

// ─── XML escaping ─────────────────────────────────────────────────────────────
//
// Layer names are user data now — a GeoJSON file called `a&b.geojson` becomes a
// layer called `a&b`, and an unescaped `&` makes the whole SVG unparseable.

const xmlAttr = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// XML ids may not contain a colon, which every vector layer id does.
const xmlId = (s) => String(s).replace(/[^A-Za-z0-9_-]/g, '-')

// Character data, not an attribute: quotes are legal here and a label is far
// likelier to contain one than a layer name is — Hell's Gate, "The Nose".
const xmlText = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// ─── Layer names and document metadata ───────────────────────────────────────

const SVG_NS = 'xmlns="http://www.w3.org/2000/svg" ' +
  'xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" ' +
  'xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd" ' +
  'xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" ' +
  'xmlns:cc="http://creativecommons.org/ns#" xmlns:dc="http://purl.org/dc/elements/1.1/"'

/*
 * The layer list is the plot's legend, so each label says what the layer is
 * and what it holds: `03 · Contours · Minor · #1a1a1a · 0.21 mm`. The number
 * is the plot order, and a plotter driver such as AxiDraw's reads a leading
 * number as the layer to plot. `data-name` keeps the bare name for a script,
 * and `<title>` and `<desc>` are what an editor's object panel shows.
 */
function layerWriter(pxPerMm, start = 0) {
  let no = start
  const mm = (swPx) => (swPx / pxPerMm).toFixed(2)
  const penWidth = (swPx) => `${mm(swPx)} mm`
  const inkWord = (inks) => (inks.length === 1 ? inks[0] : inks.length > 1 ? `${inks.length} inks` : null)
  const docLayer = (id, name, body, { inks = [], swPx = null, pen = false, penId = null, desc = '' } = {}) => {
    // A land cover part already ends in its ink: `Pillars · Forest #228833`.
    const ink = inks.length === 1 && String(name).endsWith(inks[0]) ? null : inkWord(inks)
    const label = [String(++no).padStart(2, '0'), name, ink, swPx != null ? penWidth(swPx) : null]
      .filter(Boolean).join(' · ')
    const facts = (inks.length === 1 ? ` data-ink="${inks[0]}"` : '') +
      (pen && swPx != null ? ` data-pen-mm="${mm(swPx)}"` : '') +
      (penId ? ` data-pen="${xmlAttr(penId)}"` : '')
    return `<g id="layer-${id}" inkscape:groupmode="layer" inkscape:label="${xmlAttr(label)}"${facts} data-name="${xmlAttr(name)}">` +
      `<title>${xmlText(label)}</title>${desc ? `<desc>${xmlText(desc)}</desc>` : ''}${body}</g>`
  }
  return { docLayer, penWidth, count: () => no }
}

/*
 * The page in millimetres: the Sheet width across, and the height in the
 * drawing's own proportion. The viewBox stays in export pixels, so every
 * coordinate in the file is unchanged and only the page has a size. Without
 * units an editor reads a pixel as 1/96 inch, and an A4 plate opened at
 * 410 × 580 mm. Three decimals keep an ISO page at 1:1.41421.
 */
function pageSize(vw, vh, sheetMm) {
  // From the viewBox as written, so the page and the viewBox share one ratio.
  const bw = Number(vw.toFixed(1)), bh = Number(vh.toFixed(1))
  const w = Math.max(1, sheetMm || 297)
  return `width="${w.toFixed(3)}mm" height="${(w * bh / Math.max(1e-9, bw)).toFixed(3)}mm"`
}

/*
 * The paper, as a locked layer under everything. A name that starts with `%`
 * is one AxiDraw's driver does not plot, and `sodipodi:insensitive` stops an
 * editor selecting it when a click meant the line on top.
 */
function paperLayer(fill, inks) {
  const label = `% Paper · ${inks.length === 1 ? inks[0] : `${inks[0]} to ${inks[inks.length - 1]}`}`
  return `<g id="layer-paper" inkscape:groupmode="layer" inkscape:label="${xmlAttr(label)}" sodipodi:insensitive="true">` +
    `<title>${xmlText(label)}</title><desc>The paper colour. It is not ink, so plotters skip this layer.</desc>` +
    `<rect width="100%" height="100%" fill="${fill}"/></g>`
}

/*
 * What the whole file is: a title and a summary an editor or a file browser
 * shows, and the Dublin Core block Inkscape keeps under Document Properties.
 */
function docHead({ title, attribution, sheetMm, layers, plot }) {
  const metres = plot ? plot.ink / Math.max(1e-9, plot.pxPerMm ?? 1) / 1000 : 0
  const desc = [
    'Line art drawn from an elevation model with erzberg.',
    `${layers} ${layers === 1 ? 'layer' : 'layers'} in plot order${plot ? `, ${plot.pens} ${plot.pens === 1 ? 'pen' : 'pens'}` : ''}.`,
    `Plot width ${Math.round(sheetMm)} mm${metres > 0 ? `, ${metres < 10 ? metres.toFixed(2) : Math.round(metres)} m of ink` : ''}.`,
    ...(attribution ? [String(attribution)] : []),
  ].join(' ')
  const date = new Date().toISOString().slice(0, 10)
  return [
    `<title>${xmlText(title)}</title>`,
    `<desc>${xmlText(desc)}</desc>`,
    `<metadata><rdf:RDF><cc:Work rdf:about="">` +
      `<dc:format>image/svg+xml</dc:format><dc:type rdf:resource="http://purl.org/dc/dcmitype/StillImage"/>` +
      `<dc:title>${xmlText(title)}</dc:title><dc:date>${date}</dc:date>` +
      `<dc:creator><cc:Agent><dc:title>erzberg</dc:title></cc:Agent></dc:creator>` +
      `<dc:description>${xmlText(desc)}</dc:description>` +
      (attribution ? `<dc:source>${xmlText(attribution)}</dc:source>` : '') +
      `</cc:Work></rdf:RDF></metadata>`,
  ]
}

// ─── Dash segment splitter ────────────────────────────────────────────────────

// Splits a screen-space line segment into actual on-sub-segments according to a
// dash pattern, starting at `dashOffset` px into the repeating cycle. `pattern`
// is on and off lengths in turn: [dash, gap] for a plain dash, and
// [dash, gap, dot, gap, …] for a dash-dot. Returns an array of {x0,y0,x1,y1}
// objects covering only the "on" portions.
export function splitDashSegment(x0, y0, x1, y1, dashOffset, pattern) {
  const len = Math.hypot(x1 - x0, y1 - y0)
  if (len < 0.1) return []
  const dx = (x1 - x0) / len
  const dy = (y1 - y0) / len
  let cycle = 0
  for (const v of pattern) cycle += v
  if (!(cycle > 0)) return [{ x0, y0, x1, y1 }]
  const result = []
  // Which part of the pattern the segment starts in, and how far into it.
  let cp = ((dashOffset % cycle) + cycle) % cycle
  let k = 0
  while (cp >= pattern[k]) { cp -= pattern[k]; k = (k + 1) % pattern.length }
  let sp = 0  // position along segment

  while (sp < len) {
    const left = pattern[k] - cp
    const end = Math.min(sp + left, len)
    // Even parts are dashes, odd parts are gaps.
    if (k % 2 === 0 && end > sp) result.push([sp, end])
    sp = end
    cp = 0
    k = (k + 1) % pattern.length
  }

  return result.map(([t0, t1]) => ({
    x0: x0 + dx * t0, y0: y0 + dy * t0,
    x1: x0 + dx * t1, y1: y0 + dy * t1,
  }))
}

/** The on and off lengths of a dash style, in pixels. */
export function dashPattern(sizes) {
  const out = [sizes.dashPx, sizes.gapPx]
  for (let i = 0; i < (sizes.dotCount ?? 0); i++) out.push(sizes.dotPx, sizes.gapPx)
  return out
}

/**
 * Sutherland-Hodgman: one closed loop against one half-plane of the paper.
 *
 * `clipSegment` in ./frame does this for a line, and a line is the wrong shape
 * here. Cutting a filled area edge by edge leaves the cut open, so the paint
 * runs out of it; a polygon clip walks the border of the paper instead and
 * closes the shape along it.
 *
 * `side` is 0 left, 1 right, 2 top, 3 bottom, and `v` is that border. Two
 * endpoints on opposite sides of the border always differ in the coordinate
 * being tested, so the division below cannot be by zero.
 */
function clipHalf(pts, side, v) {
  const n = pts.length / 2
  if (n === 0) return pts
  const inside = (x, y) => side === 0 ? x >= v : side === 1 ? x <= v : side === 2 ? y >= v : y <= v
  const out = []
  for (let i = 0; i < n; i++) {
    const ax = pts[i * 2], ay = pts[i * 2 + 1]
    const j = (i + 1) % n
    const bx = pts[j * 2], by = pts[j * 2 + 1]
    const ai = inside(ax, ay), bi = inside(bx, by)
    if (ai) out.push(ax, ay)
    if (ai !== bi) {
      const t = side < 2 ? (v - ax) / (bx - ax) : (v - ay) / (by - ay)
      out.push(ax + (bx - ax) * t, ay + (by - ay) * t)
    }
  }
  return out
}

/** A closed loop cut to a rectangle, as a flat [x,y,…] list. Empty if it misses. */
function clipPolygon(pts, r) {
  let out = pts
  out = clipHalf(out, 0, r.x)
  out = clipHalf(out, 1, r.x + r.w)
  out = clipHalf(out, 2, r.y)
  out = clipHalf(out, 3, r.y + r.h)
  return out
}

/** Twice the signed area of a closed screen-space loop, for the speck filter. */
function loopArea2(pts) {
  const n = pts.length / 2
  let a = 0
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    a += pts[i * 2] * pts[j * 2 + 1] - pts[j * 2] * pts[i * 2 + 1]
  }
  return a
}

const hex2 = (v) => Math.max(0, Math.min(255, Math.round(v * 255))).toString(16).padStart(2, '0')

// The tone curve lives in screenInk.js. Line inks no longer pass through it;
// the particles still do, as the viewport draws them. Re-exported for the tests.
export { screenInk, screenInkHex }

// ─── Main export ──────────────────────────────────────────────────────────────

/**
 * Project the scene and write an SVG.
 *
 * Async because it must be. The work is a few hundred milliseconds on an ordinary
 * plate and many seconds on a dense one, and run as one block that is a tab the
 * browser offers to kill — measured at a single 242 ms frame gap on the default
 * scene, with every other frame at 17 ms. It now hands the main thread back about
 * every 24 ms, which keeps the overlay painting, lets it report where it has got
 * to, and gives the user somewhere to press Cancel.
 *
 * @param onProgress  (fraction 0…1, label) — called at yield points only.
 * @param shouldCancel called at each yield; returning true unwinds without writing.
 * @returns 'done' | 'cancelled' | 'empty' | 'measured'
 */
export async function exportSVG(opts) {
  const pacer = makePacer(opts.shouldCancel)
  try {
    if (opts.anaglyph && !opts.measureOnly) return await runAnaglyph(opts, pacer)
    return await runExport(opts, pacer)
  } catch (e) {
    // The pacer throws this the moment Cancel is pressed. The download is the
    // last statement of the run, so an abandoned export leaves no file behind.
    if (e === CANCELLED) return 'cancelled'
    throw e
  }
}

/**
 * Two eyes, one document.
 *
 * The projection, the software Z-buffer, the occlusion walk and the paper clip
 * all depend on where the camera is, so a stereo pair cannot be a shifted copy
 * of one pass — it has to be two. The eye offset rides on the group matrix,
 * which every one of those already goes through, so each pass is a complete and
 * self-consistent view of the scene from its own eye.
 *
 * It therefore costs twice a plain export, which is stated in the panel. That is
 * the honest price of the thing and there is no cheaper correct version.
 *
 * The two sets of pen layers land in one file, each in its own filter ink, which
 * is what makes this native to a two-pen plotter: load red, plot the first
 * group, load cyan, plot the second. On screen it needs the glasses; on paper it
 * needs the glasses and two pens.
 */
async function runAnaglyph(opts, pacer) {
  const { anaglyphEye: sep = 2, rotation = 0, imageWidth = 800, imageHeight = 800 } = opts
  // The camera's own right vector on the ground plane, so the stereo axis stays
  // horizontal on the page however the plate is turned. The same expression the
  // viewport uses, and the same scaling by the raster's reach.
  const th = (rotation * Math.PI) / 180
  const reach = Math.max(1, Math.hypot(imageWidth, imageHeight) / 2)
  const d = reach * 0.0012 * sep
  const axis = [Math.cos(th) * d, -Math.sin(th) * d]

  const left = await runExport({
    ...opts, partsOnly: true, eye: [-axis[0], -axis[1]],
    eyeInk: opts.anaglyphLeft ?? '#ff2020',
  }, pacer)
  const right = await runExport({
    ...opts, partsOnly: true, eye: axis,
    eyeInk: opts.anaglyphRight ?? '#20e0ff',
    // The progress bar has already run to the end once. Reporting a second pass
    // over the same range would read as the export restarting.
    onProgress: null, onStats: null,
  }, pacer)
  if (typeof left === 'string') return left        // 'empty' or 'cancelled'
  if (typeof right === 'string') return right

  const { vw, vh } = left
  // The eyes combine the way the viewport combines them: multiplied on paper,
  // added on a dark ground. Painted normally, the second eye covered the first
  // wherever they crossed and the pair averaged out to grey.
  const blend = isDarkBackground(opts.bgColor) ? 'screen' : 'multiply'
  const tag = (name, groups) =>
    `<g id="anaglyph-${name}" inkscape:groupmode="layer" inkscape:label="Anaglyph · ${name}" style="mix-blend-mode:${blend}">${groups.join('')}</g>`

  const svg = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg ${SVG_NS} ${pageSize(vw, vh, opts.sheetMm ?? 297)} viewBox="0 0 ${vw.toFixed(1)} ${vh.toFixed(1)}">`,
    ...docHead({ title: opts.baseName ?? 'heightmap', attribution: opts.attribution, sheetMm: opts.sheetMm ?? 297, layers: 2 }),
    ...(opts.attribution ? [`<!-- ${xmlAttr(opts.attribution)} -->`] : []),
    ...(opts.preset ? [opts.preset] : []),
    ...left.background,
    // One outer layer per eye, so the plot is two pen changes rather than
    // sixty-six interleaved ones.
    tag('left', left.parts),
    tag('right', right.parts),
    ...left.extras,
    ...sheetMarkGroup(opts.sheetMarks, opts.sheetMarkColor ?? '#000000', left.vx, left.vy,
      layerWriter(left.vw / Math.max(1, opts.sheetMm ?? 297), 2).docLayer),
    `</svg>`,
  ].join('\n')

  await pacer.yield()
  download(svg, `${opts.baseName ?? 'heightmap'}.svg`, 'image/svg+xml')
  return 'done'
}

async function runExport({
  onProgress,
  lineGeo, lineStyles = {}, camera, width, height, attribution = null,
  // The look, already serialised and ASCII-escaped by `presetFile`. Written as a
  // comment so an SVG opened in an editor shows how it was made, and so a
  // plotter — which draws marks, not comments — never sees it.
  preset = null,
  // The scale bar and the north arrow, already laid out in this export's own
  // pixels by `sheetMarks`. Its own Inkscape layer, because a plotter run is
  // sorted by layer and these two marks are the ones you might want in a
  // different pen from the terrain.
  sheetMarks: marks = null, sheetMarkColor = '#000000',
  // Plotter routing and preflight. `penOrder` re-orders open strokes so the
  // carriage travels less; `onStats` reports what the plot costs either way, and
  // `measureOnly` runs the whole pipeline and writes no file — which is how the
  // panel can answer "is this drawing too dense" before the click rather than at
  // the machine. See utils/penRoute.js.
  penOrder = false, measureOnly = false, onStats = null,
  // 'layer' writes one top layer per pen layer, 'ink' one top layer per ink
  // with the pen layers of that ink inside it. See `inkTree`.
  groupBy = 'layer',
  // Clean-up of the pen strokes, in millimetres on paper; each is off at 0.
  // See simplifyRuns, dropShortRuns and bridgeRuns in utils/penRoute.js.
  simplifyMm = 0, minLengthMm = 0, joinGapMm = 0,
  // Ink another stroke of the layer already drew, within this many mm, is left
  // out; and each stroke is drawn this many times. See dedupeRuns, multipassRuns.
  dedupeMm = 0, passes = 1,
  // 'pen' fits the clean-up to each layer's pen (`cleanupFor`) instead of the
  // values above; `penTipMm` is the pen when no pen library is in use.
  cleanup = 'custom', penTipMm = 0.3,
  // Filled areas as hatch strokes instead of fills. The pitch is millimetres on
  // paper, so it needs the sheet width to become page units. See hatchFill.js.
  areaFill = 'solid', hatchPitchMm = 0.8, hatchAngle = 45, sheetMm = 297,
  /*
   * Real pens. `{ library, map, slots, cross }`: the pen library, ink → pen id
   * (`layer:<id>` for a layer in many inks), pen id → carousel slot, and the
   * cross-hatch rule. With pens every layer is drawn in its pen's colour and
   * width, areas are hatched from the pen's solid point, dots are taps, and
   * the file has one top layer per pen, numbered with its slot. See
   * `penTree` and docs/Plotting.md. Null writes the plate's own inks.
   */
  pens = null,
  // 'download' writes the file; 'string' returns `{ svg, stats }` for the plot view.
  output = 'download',
  /*
   * Anaglyph. `eye` is a world-space offset applied before the camera, which is
   * a real eye separation under a perspective camera: a near mark moves further
   * across the page than a far one. `eyeInk` forces every stroke to one filter
   * colour, because a per-vertex ramp underneath is a colour a stereo pair
   * cannot carry. `partsOnly` returns the pieces instead of writing a file, so
   * `exportSVG` can run this twice and assemble one document.
   */
  eye = null, eyeInk = null, partsOnly = false,
  bgColor, bgGradient, bgGradientStops,
  surfaceGeo, groupMatrix,
  surfaceOccludes, groundOccludes = false, fillOccludes = false, haloDepth = 4,
  // The viewport's stroke lift, in half widths, and the CSS height a stroke's
  // width is measured against there (see `liftPerW` below).
  strokeLift = 0, viewHeight = 0,
  depthOcclusion, occlusionBias, occlusionOpacity, occlusionColor,
  particlePositions, particleCount, particleColor, particleSize, particleSizeMax, particleSegments, particleOpacity,
  particleShadows, particleShadowLift, particleShadowColor, particleShadowOpacity, particleShadowSize,
  elevMinCut, elevMaxCut,
  // Paper framing. `frame` becomes the viewBox; `frameClip` is that rect inset
  // by the margin and is what geometry is actually cut to. Both null when
  // framing is off, which leaves every path below exactly as it was.
  frame, frameClip,
  baseName,
}, pacer) {
  // The eye offset is a translation of the whole scene before the camera, so it
  // rides on the matrix `project` already applies — the software Z-buffer,
  // the frame clip and the occlusion walk all move with it, which is what makes
  // each eye a complete and self-consistent view rather than a shifted copy.
  if (eye) {
    const shift = new THREE.Matrix4().makeTranslation(eye[0], 0, eye[1])
    groupMatrix = groupMatrix ? shift.clone().multiply(groupMatrix) : shift
  }

  const bias = occlusionBias ?? 0.1
  const ghostOpac = occlusionOpacity ?? 0
  // One ghost ink for the whole file: the hidden pass, the hidden dots and the
  // hidden half of the flock all draw in it, and they must not disagree.
  // Each ink as its picked hex: the viewport draws line inks without the tone
  // curve, so the picked colour is the colour on screen.
  const inkRGB = (r, g, b) => `#${hex2(r)}${hex2(g)}${hex2(b)}`
  const inkHex = (h) => (h || '#000000').toLowerCase()
  const ghostInk = inkHex(occlusionColor)
  const camInv = camera.matrixWorldInverse
  const wld2 = new THREE.Vector3()
  const viw2 = new THREE.Vector3()

  // The export captures what the viewport shows. Geometry behind the camera's
  // near plane projects to garbage screen coordinates (the perspective divide
  // mirrors it, often millions of px out), and when zoomed in most of the
  // terrain lies far outside the canvas — both previously inflated the SVG
  // viewBox until the actual content was a sub-pixel sliver. So: segments are
  // clipped against the near plane, anything fully outside the canvas (+PAD)
  // is dropped, and the final viewBox is clamped to the canvas rect.
  const nearZ = -(camera.near ?? 0.1)
  const PAD = MARGIN

  /**
   * The paper crop, intersected with the canvas.
   *
   * `frame` stays exactly as given — it is the viewBox, and the page keeping the
   * shape you chose is the entire point of framing, so it must not be trimmed to
   * whatever happens to be on screen. What *is* trimmed is the region geometry is
   * cut to, because beyond the canvas there is no scene to export: Offset X/Y
   * reach ±50% at Scale 100%, which puts part of the frame off the drawing buffer.
   * Culling against the untrimmed frame let that part through, and the depth
   * sampler clamps its lookup to the buffer's edge pixel — so hidden-line removal
   * out there was decided against the depth of the last on-screen column, with a
   * seam at the boundary. Overhang now yields blank paper, which is the truth.
   */
  const clipRect = frameClip ? (() => {
    const x0 = Math.max(frameClip.x, 0), y0 = Math.max(frameClip.y, 0)
    const x1 = Math.min(frameClip.x + frameClip.w, width)
    const y1 = Math.min(frameClip.y + frameClip.h, height)
    return { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) }
  })() : null

  /**
   * Half the largest point sprite the GPU will actually draw.
   *
   * `gl_PointSize` is silently clamped to `ALIASED_POINT_SIZE_RANGE` — 511 on
   * one machine here, and as little as 63 on others — while this exporter was
   * happily projecting the unclamped size. Both compute `size · 300 / −z`, so
   * they agree until that product passes the ceiling, and then they diverge by
   * however far past it the maths went: at a close zoom with a large Size the
   * viewport shows a sprite pinned at the ceiling and the SVG shows one fifty
   * times bigger. The export is supposed to be what the viewport shows, so it
   * has to inherit the same limit.
   */
  const maxRadius = (particleSizeMax ?? Infinity) / 2

  const viewZOf = (x, y, z) => {
    wld2.set(x, y, z)
    if (groupMatrix) wld2.applyMatrix4(groupMatrix)
    viw2.copy(wld2).applyMatrix4(camInv)
    return viw2.z
  }

  const project = (x, y, z) => {
    wld2.set(x, y, z)
    if (groupMatrix) wld2.applyMatrix4(groupMatrix)
    viw2.copy(wld2).applyMatrix4(camInv)
    const viewZ = viw2.z
    wld2.project(camera)
    return [
      ( wld2.x + 1) * 0.5 * width,
      (-wld2.y + 1) * 0.5 * height,
      viewZ,
    ]
  }

  // ── Fast path for the per-sample occlusion walk ────────────────────────────
  //
  // `project` above is fine for the handful of one-off calls, but the occlusion
  // loop runs it millions of times, and there it does four mat4 transforms where
  // one suffices: groupMatrix, camInv for viewZ, then .project() which applies
  // camInv *again* before the projection matrix. Folding the whole chain into a
  // single MVP, plus the one row of the modelview that produces viewZ, cuts it to
  // one transform and no allocation — the array `project` returns was the other
  // half of the cost, at two objects per sample.
  const mvp = new THREE.Matrix4()
    .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  if (groupMatrix) mvp.multiply(groupMatrix)
  const m = mvp.elements

  const mv = new THREE.Matrix4().copy(camInv)
  if (groupMatrix) mv.multiply(groupMatrix)
  const e = mv.elements
  // Third row of the modelview — view-space z as a plain dot product.
  const z0 = e[2], z1 = e[6], z2 = e[10], z3 = e[14]

  /*
   * The stroke lift, as the viewport applies it (`patchStrokeDepth` in
   * HeightmapLines): a stroke is moved toward the camera by `strokeLift` of its
   * half widths, in world units at its depth. The viewport draws a stroke as a
   * quad at its centre line's depth, and without the lift the ground under its
   * near edge thinned it on steep slopes. This walk tests the centre line
   * alone, so it lifts each sample by the same amount to agree with the screen.
   * Per unit of clip w, for a stroke of weight 1.
   */
  const P11 = camera.projectionMatrix.elements[5]
  const liftPerW = strokeLift > 0 && viewHeight > 0 && P11 ? strokeLift / (viewHeight * P11) : 0

  const hw = 0.5 * width, hh = 0.5 * height
  // Reused across every segment; sized for the sample ceiling.
  const sxBuf = new Float64Array(N_SAMPLES + 1)
  const syBuf = new Float64Array(N_SAMPLES + 1)
  const visBuf = new Uint8Array(N_SAMPLES + 1)

  // Everything outside this is not worth projecting. Without a frame it is the
  // canvas, as before; with one it is the paper, so most off-frame geometry
  // never reaches the occlusion walk at all.
  const cull = clipRect
    ? { x0: clipRect.x, y0: clipRect.y, x1: clipRect.x + clipRect.w, y1: clipRect.y + clipRect.h }
    : { x0: 0, y0: 0, x1: width, y1: height }

  const offCanvas2 = (p0, p1) =>
    (p0[0] < cull.x0 - PAD && p1[0] < cull.x0 - PAD) || (p0[0] > cull.x1 + PAD && p1[0] > cull.x1 + PAD) ||
    (p0[1] < cull.y0 - PAD && p1[1] < cull.y0 - PAD) || (p0[1] > cull.y1 + PAD && p1[1] > cull.y1 + PAD)

  const offCanvas1 = (sx, sy) =>
    sx < cull.x0 - PAD || sx > cull.x1 + PAD || sy < cull.y0 - PAD || sy > cull.y1 + PAD

  /**
   * A mark that cannot be cut in half — a stipple dot, a particle, a shadow.
   * A pen either draws a dot or it does not, so these are kept or dropped by
   * their centre; one whose centre is inside may overhang the paper edge by its
   * own radius, which for a plotted dot is the right trade.
   */
  const dotInside = (x, y) => !clipRect || insideRect(x, y, clipRect)

  const zGeos = []
  if (surfaceOccludes && surfaceGeo && groupMatrix) {
    zGeos.push(surfaceGeo)
  }
  // Under the Ground model the sheet is closed into a solid by its skirt, so a
  // sight line cannot pass under the plate's edge (builders/surface.js).
  if (groundOccludes && surfaceGeo?.skirt?.positions?.length && groupMatrix) {
    zGeos.push(surfaceGeo.skirt)
  }
  const curtainGeos = []
  if (Array.isArray(lineGeo)) {
    for (const layer of lineGeo) {
      // A raised layer below full opacity hides nothing, as in the viewport.
      if (layer.curtains && layer.curtains.positions.length > 0 && raisedOccludes(layer, lineStyles[layer.id]?.opacity ?? 1)) {
        zGeos.push(layer.curtains)
        curtainGeos.push(layer.curtains)
      }
    }
  }
  // Lines that live inside the ground (Pillars' columns, Stems' stems) are not
  // hidden by it: they test against a second buffer without the ground in it,
  // as the viewport draws them before the ground's depth. A filled surface is
  // drawn before every line there, so it stays in that buffer and hides them,
  // as it did before the Ground model.
  const needsNoGround = groundOccludes && Array.isArray(lineGeo) && lineGeo.some((l) => l.insideGround)
  const noGroundGeos = [...(fillOccludes && surfaceGeo && groupMatrix ? [surfaceGeo] : []), ...curtainGeos]

  const willBuildZ = !!((depthOcclusion || surfaceOccludes) && zGeos.length > 0 && groupMatrix)

  /**
   * Where each phase sits on the bar.
   *
   * Fixed shares rather than a unit count spanning all three, because their units
   * are not comparable — a triangle, a segment sampled up to 64 times and an
   * emitted string element cost wildly different amounts, so a single counter
   * would stall and then sprint. Ranges keep the bar monotonic and roughly
   * truthful, which is all a progress bar owes anyone. With occlusion off there is
   * no depth buffer, so the walk takes its share.
   */
  const PHASE = willBuildZ
    ? { z: [0, 0.25], walk: [0.25, 0.85], build: [0.85, 1] }
    : { z: [0, 0],    walk: [0, 0.8],     build: [0.8, 1] }

  // Throttled in the reporter, so callers get whole percentage points and the
  // loops below can report as freely as they like.
  const emit = makeReporter(onProgress)
  const report = (range, frac, label) => {
    const f = frac < 0 ? 0 : frac > 1 ? 1 : frac
    emit(range[0] + (range[1] - range[0]) * f, label)
  }

  // Build the Z-buffer when depth occlusion is on, or when any fill layer is
  // drawing. A visible surface acts as a depth occluder here — it is never
  // rasterised into the SVG as polygons, only used to cull lines behind it,
  // which is what keeps the export matching the viewport.
  report(PHASE.z, 0, 'Building depth buffer…')
  const surfViewZ = willBuildZ
    ? await buildZBuffer(zGeos, groupMatrix, camera, width, height, elevMinCut, elevMaxCut,
                         pacer, (f) => report(PHASE.z, f, 'Building depth buffer…'))
    : null
  const noGroundZ = willBuildZ && needsNoGround
    ? (noGroundGeos.length
      ? await buildZBuffer(noGroundGeos, groupMatrix, camera, width, height, elevMinCut, elevMaxCut, pacer, null)
      : () => -Infinity)
    : null

  /*
   * Haloes (Appel, Rohlf and Stein, 1979), as the viewport draws them: lines
   * farther away break where they pass behind a layer's strokes. Each halo
   * layer's *visible* runs are rasterised as thick strokes into a buffer of
   * their own, pushed back by `haloDepth`, so a line on the same patch of
   * ground is not broken and one behind is. The width maps the way stroke
   * widths do here: half a weight unit per pixel of the viewport. Like the
   * viewport's, it needs Occlusion on and nothing else: a plate with no
   * occluders still has haloes.
   */
  const haloLayers = depthOcclusion && Array.isArray(lineGeo)
    ? lineGeo.filter((l) => (lineStyles[l.id]?.halo ?? 0) > 0 && l.positions?.length >= 6)
    : []
  let haloZ = null
  if (haloLayers.length) {
    const hbuf = new Float32Array(width * height)
    const nearH = -(camera.near ?? 0.1)
    const zs = new Float64Array(N_SAMPLES + 1), xs = new Float64Array(N_SAMPLES + 1), ys = new Float64Array(N_SAMPLES + 1)
    const vis = new Uint8Array(N_SAMPLES + 1)
    const thick = (xa, ya, za, xb, yb, zb, half) => {
      let dx = xb - xa, dy = yb - ya
      const L = Math.hypot(dx, dy)
      if (L < 1e-6) { dx = 1; dy = 0 } else { dx /= L; dy /= L }
      const nx = -dy * half, ny = dx * half, ex = dx * half, ey = dy * half
      const da = 1 / -(za - haloDepth), db = 1 / -(zb - haloDepth)
      const ax = xa - ex, ay = ya - ey, bx = xb + ex, by = yb + ey
      fillTriangle(ax + nx, ay + ny, da, bx + nx, by + ny, db, bx - nx, by - ny, db, hbuf, width, height)
      fillTriangle(ax + nx, ay + ny, da, bx - nx, by - ny, db, ax - nx, ay - ny, da, hbuf, width, height)
    }
    for (const layer of haloLayers) {
      const st = lineStyles[layer.id] ?? {}
      const half = (st.weight ?? 1) * 0.25 + st.halo * 0.5
      const liftL = layer.insideGround && groundOccludes && !fillOccludes ? 0 : liftPerW * (st.weight ?? 1)
      const zOf = layer.insideGround && noGroundZ ? noGroundZ : surfViewZ
      const seen = (sx, sy, vz) => {
        if (!zOf) return true
        const sz = zOf(sx, sy)
        return sz === -Infinity || vz >= sz - bias
      }
      const P = layer.positions
      for (let i = 0; i < P.length; i += 6) {
        if (pacer && ((i / 6) & STRIDE) === 0 && pacer.due()) await pacer.yield()
        if (layer.isPoints) {
          // A dot is kept or dropped by its centre, so its halo is a square
          // there, as wide as the dot and the halo together.
          const cx = (P[i] + P[i + 3]) / 2, cy = (P[i + 1] + P[i + 4]) / 2, cz = (P[i + 2] + P[i + 5]) / 2
          const [sx, sy, vz] = project(cx, cy, cz)
          const lift = liftL * (m[3] * cx + m[7] * cy + m[11] * cz + m[15])
          if (vz <= nearH && !offCanvas1(sx, sy) && seen(sx, sy, vz + lift)) thick(sx, sy, vz, sx, sy, vz, half)
          continue
        }
        let ax = P[i], ay = P[i + 1], az = P[i + 2], bx = P[i + 3], by = P[i + 4], bz = P[i + 5]
        const za = z0 * ax + z1 * ay + z2 * az + z3, zb = z0 * bx + z1 * by + z2 * bz + z3
        if (za > nearH && zb > nearH) continue
        if (za > nearH || zb > nearH) {
          const t = (nearH - za) / (zb - za)
          const cx = ax + (bx - ax) * t, cy = ay + (by - ay) * t, cz = az + (bz - az) * t
          if (za > nearH) { ax = cx; ay = cy; az = cz } else { bx = cx; by = cy; bz = cz }
        }
        const q0 = project(ax, ay, az), q1 = project(bx, by, bz)
        if (offCanvas2(q0, q1)) continue
        const n = Math.max(2, Math.min(N_SAMPLES, Math.ceil(2 * Math.hypot(q1[0] - q0[0], q1[1] - q0[1]))))
        for (let t = 0; t <= n; t++) {
          const f = t / n
          const x = ax + (bx - ax) * f, y = ay + (by - ay) * f, z = az + (bz - az) * f
          const cw = 1 / (m[3] * x + m[7] * y + m[11] * z + m[15])
          xs[t] = ((m[0] * x + m[4] * y + m[8] * z + m[12]) * cw + 1) * hw
          ys[t] = (-((m[1] * x + m[5] * y + m[9] * z + m[13]) * cw) + 1) * hh
          zs[t] = z0 * x + z1 * y + z2 * z + z3
          vis[t] = seen(xs[t], ys[t], zs[t] + liftL / cw) ? 1 : 0
        }
        // A halo is cut from the visible part of the stroke only: a stroke
        // behind a hill breaks nothing.
        let r0 = -1
        for (let t = 0; t <= n + 1; t++) {
          if (t <= n && vis[t]) { if (r0 < 0) r0 = t; continue }
          if (r0 >= 0) { const r1 = Math.max(r0, t - 1); thick(xs[r0], ys[r0], zs[r0], xs[r1], ys[r1], zs[r1], half); r0 = -1 }
        }
      }
    }
    haloZ = (sx, sy) => {
      const xi = Math.min(width - 1, Math.max(0, Math.round(sx)))
      const yi = Math.min(height - 1, Math.max(0, Math.round(sy)))
      const inv = hbuf[yi * width + xi]
      return inv > 0 ? -1.0 / inv : -Infinity
    }
  }

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  const expandBB = (x, y) => {
    if (x < minX) minX = x; if (x > maxX) maxX = x
    if (y < minY) minY = y; if (y > maxY) maxY = y
  }

  const svgLayers = []

  // Segments across every layer, so the walk's share of the bar advances evenly
  // rather than restarting per layer.
  const WALK_LABEL = 'Hiding lines behind terrain…'
  const walkTotal = Array.isArray(lineGeo)
    ? lineGeo.reduce((n, l) => n + (l.positions ? l.positions.length / 6 : 0), 0)
    : 0
  let walkDone = 0
  report(PHASE.walk, 0, WALK_LABEL)

  // Where a filled area is cut off. With framing on that is the paper, and
  // without it the canvas — the viewBox crops there anyway, and a ring left
  // uncut would drag the bounding box out to wherever the terrain runs off.
  const paperRect = clipRect ?? { x: 0, y: 0, w: width, h: height }

  /**
   * The filled areas of one blocking colour mode, grouped one bucket per ink.
   *
   * ── OCCLUSION ───────────────────────────────────────────────────────────────
   * A catchment can run behind a ridge, and the whole of the answer is which
   * lattice cells are handed to the tracer. With a depth buffer built, a cell
   * whose centre fails the same test the segment walk applies is dropped, and
   * the ring closes along the silhouette. With no depth buffer — Depth occlusion
   * off and no fill layer drawing — every cell is kept and each area comes out
   * whole. That is a map rather than a view, and it is the mode to export from
   * for plotting.
   *
   * The cut edge is a cell boundary, so it steps at the lattice pitch. The ghost
   * line layer is sampled per pixel, so the two can disagree by up to half a
   * cell along a silhouette. Refining it would mean clipping rings against the
   * depth buffer in vector form, which is a different and much larger problem.
   *
   * ── ORDER ───────────────────────────────────────────────────────────────────
   * Areas are written farthest first. With occlusion on this changes nothing,
   * because two visible cells of a heightfield do not overlap on screen. With it
   * off they can, and painter order by mean depth is then a heuristic: it is
   * wrong for an area that wraps around a ridge and holds both its near and its
   * far side. There is no ordering that is right for that case.
   */
  const buildAreaGroups = async (layer) => {
    const { lw, lh, step, scl, halfW, halfH, half, region, elev, inks } = layer.areas
    const nCells = lw * lh
    if (nCells === 0 || inks.length === 0) return null

    const keep = new Uint8Array(nCells)
    for (let li = 0; li < nCells; li++) {
      if ((li & STRIDE) === 0 && pacer.due()) await pacer.yield()
      if (region[li] < 0) continue
      if (!surfViewZ) { keep[li] = 1; continue }
      const lr = (li / lw) | 0, lc = li - lr * lw
      const [sx, sy, vz] = project(lc * step * scl - halfW, elev[li], lr * step * scl - halfH)
      if (vz > nearZ) continue
      const sz = surfViewZ(sx, sy)
      if (sz === -Infinity || vz >= sz - bias) keep[li] = 1
    }

    const traced = traceAreaRings(region, lw, lh,
      (i) => keep[i] === 1, (a, b) => elev[a] === elev[b])
    if (traced.length === 0) return null

    // One traced area is one ink: the lattice is keyed by ink, so a number here
    // is just its index, stable across a re-export.
    const cw = lw + 1
    const byInk = new Map()
    for (const { area, loops } of traced) {
      const hex = inkRGB(inks[area * 3], inks[area * 3 + 1], inks[area * 3 + 2])
      const kept = []
      let depthSum = 0, depthN = 0
      for (const loop of loops) {
        if (pacer.due()) await pacer.yield()
        const raw = []
        for (let k = 0; k < loop.corners.length; k++) {
          const cid = loop.corners[k]
          const gx = (cid % cw) * step * scl - halfW - half
          const gz = ((cid / cw) | 0) * step * scl - halfH - half
          const [sx, sy, vz] = project(gx, elev[loop.cells[k]], gz)
          raw.push(sx, sy)
          depthSum += vz; depthN++
        }
        const cut = clipPolygon(raw, paperRect)
        if (cut.length < 6) continue
        // Under one square pixel. Mineral's areas are material classes rather
        // than connected shapes, so it throws off thousands of single-cell
        // specks that no pen can draw and that would dominate the file.
        if (Math.abs(loopArea2(cut)) < 2) continue
        for (let k = 0; k < cut.length; k += 2) expandBB(cut[k], cut[k + 1])
        kept.push(cut)
      }
      if (kept.length === 0) continue
      const depth = depthN > 0 ? depthSum / depthN : 0
      let g = byInk.get(hex)
      if (!g) { g = { hex, no: area + 1, paths: [], depthSum: 0, count: 0 }; byInk.set(hex, g) }
      g.paths.push({ loops: kept, depth })
      g.depthSum += depth; g.count++
    }

    // View-space z is negative in front of the camera, so ascending is far to
    // near — the order a painter works in.
    const groups = [...byInk.values()]
    for (const g of groups) g.paths.sort((a, b) => a.depth - b.depth)
    groups.sort((a, b) => (a.depthSum / a.count) - (b.depthSum / b.count))
    return groups
  }

  /*
   * Areas that arrive as closed rings rather than as a lattice (Louvres' bars):
   * the same groups, one per ink. A ring is kept when most of its corners pass
   * the depth test the segment walk applies, so a bar behind a ridge is left
   * out whole rather than cut along the silhouette.
   */
  const buildPolyGroups = async (layer) => {
    const { positions: P, starts, inks } = layer.polys
    const byInk = new Map()
    for (let k = 0; k < starts.length - 1; k++) {
      if ((k & STRIDE) === 0 && pacer.due()) await pacer.yield()
      const raw = []
      let depth = 0, seen = 0, n = 0
      for (let v = starts[k]; v < starts[k + 1]; v++) {
        const [sx, sy, vz] = project(P[v * 3], P[v * 3 + 1], P[v * 3 + 2])
        raw.push(sx, sy); depth += vz; n++
        if (vz > nearZ) continue
        const sz = surfViewZ ? surfViewZ(sx, sy) : -Infinity
        if (sz === -Infinity || vz >= sz - bias) seen++
      }
      if (n < 3 || seen * 2 < n) continue
      const cut = clipPolygon(raw, paperRect)
      if (cut.length < 6 || Math.abs(loopArea2(cut)) < 0.5) continue
      for (let i = 0; i < cut.length; i += 2) expandBB(cut[i], cut[i + 1])
      const hex = inkRGB(inks[k * 3], inks[k * 3 + 1], inks[k * 3 + 2])
      let g = byInk.get(hex)
      if (!g) { g = { hex, no: byInk.size + 1, paths: [], depthSum: 0, count: 0 }; byInk.set(hex, g) }
      g.paths.push({ loops: [cut], depth: depth / n })
      g.depthSum += depth / n; g.count++
    }
    const groups = [...byInk.values()]
    for (const g of groups) g.paths.sort((a, b) => a.depth - b.depth)
    groups.sort((a, b) => (a.depthSum / a.count) - (b.depthSum / b.count))
    return groups
  }

  if (Array.isArray(lineGeo)) {
    for (const layer of lineGeo) {
      const { id, positions, colors, isPoints } = layer
      const { weight = 1, opacity = 1, dash = 'solid', dotStep, color, name } = lineStyles[id] ?? {}
      // Opacity 0 draws nothing in the viewport, so it writes no pen layer.
      if (!(opacity > 0)) continue
      // Inside the ground, with no fill, nothing the lift answers can hide it.
      const liftL = layer.insideGround && groundOccludes && !fillOccludes ? 0 : liftPerW * weight
      // Vector layers carry no per-vertex colour buffer unless hypsometric is
      // on; their one colour arrives with the style instead, so it can be
      // changed without a geometry rebuild. A vector layer's *area* fill is
      // still not exported: it arrives as thousands of terrain-conforming
      // triangles, and a triangle soup has no outline to trace. The outline of
      // every such area is here as lines, so nothing goes missing.
      // One filter colour for the whole eye when an anaglyph is being written.
      // A per-vertex ramp underneath would be seen by one eye and not the other,
      // which is not a colour a stereo pair can carry. Written raw: the file is
      // for glasses and a two-pen plotter, and the tone curve once turned
      // #ff2020 into a salmon #f37870 that the red filter
      // leaks, which is what made an exported anaglyph read as a grey drawing.
      const flatStroke = eyeInk ? eyeInk : inkHex(color)

      // ── Area layers (Indexed, Mineral, Watershed) ────────────────────────
      //
      // These modes block colour rather than draw it, and used to leave as
      // unordered boundary edges — enough to look at, and nothing an editor
      // could select or a hatch-fill tool could work on. `layer.areas` carries
      // the lattice they were painted from, which is the one input a closed ring
      // can be traced out of.
      const areaGroups = layer.areas ? await buildAreaGroups(layer) : null
      const suppressLines = !!(areaGroups && areaGroups.length > 0)
      // Ring areas keep their lines: those are the bars' outlines, drawn on purpose.
      const polyGroups = layer.polys ? await buildPolyGroups(layer) : null
      const polyLayer = polyGroups?.length ? { id, name, isAreas: true, groups: polyGroups, weight, opacity } : null

      if (!positions || positions.length === 0) {
        if (suppressLines) svgLayers.push({ id, name, isAreas: true, groups: areaGroups, weight, opacity })
        if (polyLayer) svgLayers.push(polyLayer)
        continue
      }

      // ── Point layers (stipple dots) ──────────────────────────────────────────
      if (isPoints) {
        const dotR = (weight ?? 1) * 0.25
        const visibleDots = []
        const ghostDots = []
        const dotCount = positions.length / 6
        for (let s = 0; s < dotCount; s++) {
          if ((s & STRIDE) === 0 && pacer.due()) {
            await pacer.yield()
            report(PHASE.walk, (walkDone + s) / Math.max(1, walkTotal), WALK_LABEL)
          }
          const i = s * 6
          const cx3 = (positions[i] + positions[i+3]) * 0.5
          const cy3 = (positions[i+1] + positions[i+4]) * 0.5
          const cz3 = (positions[i+2] + positions[i+5]) * 0.5
          const [sx, sy, lineZ] = project(cx3, cy3, cz3)
          if (lineZ > nearZ || offCanvas1(sx, sy)) continue
          if (!dotInside(sx, sy)) continue
          const fill = (!eyeInk && colors && colors.length > i + 2)
            ? inkRGB(colors[i], colors[i+1], colors[i+2])
            : flatStroke
          // Lifted as the viewport lifts it, by its weight, at its depth.
          const dotZ = lineZ + liftL * (m[3] * cx3 + m[7] * cy3 + m[11] * cz3 + m[15])
          let visible = true
          if (surfViewZ) {
            const surfZ = surfViewZ(sx, sy)
            visible = surfZ === -Infinity || dotZ >= surfZ - bias
          }
          // Behind a halo a dot is gone, not a ghost: the gap is the point.
          if (visible && haloZ && dotZ < haloZ(sx, sy)) continue
          if (visible) {
            visibleDots.push({ cx: sx, cy: sy, fill })
            expandBB(sx - dotR, sy - dotR); expandBB(sx + dotR, sy + dotR)
          } else if (ghostOpac > 0) {
            ghostDots.push({ cx: sx, cy: sy, fill: ghostInk })
            expandBB(sx - dotR, sy - dotR); expandBB(sx + dotR, sy + dotR)
          }
        }
        walkDone += dotCount
        if (visibleDots.length > 0 || ghostDots.length > 0) {
          svgLayers.push({ id, name, isPoints: true, visibleDots, ghostDots, dotR, weight, opacity })
        }
        continue
      }

      /*
       * ── Label layers, as text ────────────────────────────────────────────
       *
       * An outline-face label also arrives as `textRuns`, and when it does this
       * writes `<text>` instead of forty little paths per word — so a name can
       * be retyped in Inkscape rather than redrawn. The strokes are dropped for
       * that layer: keeping both would mean every label plotted twice.
       *
       * Three world points per run become an exact 2-D affine. The up column is
       * negated because SVG counts y downwards and an em box counts it up.
       *
       * Two honest losses against the stroke path this replaces. A run is
       * depth-tested at its origin only, so a name is present or absent rather
       * than disappearing behind a ridge letter by letter — the same bargain the
       * flock's streaks take. And it is dropped whole if its origin falls
       * outside the page, where a stroke would have been cut at the boundary.
       */
      if (layer.textRuns?.length) {
        const runs = []
        for (const run of layer.textRuns) {
          const [ox, oy, oz] = run.origin
          if (viewZOf(ox, oy, oz) > nearZ) continue
          const O = project(ox, oy, oz)
          if (offCanvas1(O[0], O[1])) continue
          if (clipRect && !dotInside(O[0], O[1])) continue
          if (surfViewZ) {
            const surfZ = surfViewZ(O[0], O[1])
            if (!(surfZ === -Infinity || O[2] >= surfZ - bias)) continue
          }
          const R = project(...run.emRight)
          const U = project(...run.emUp)
          runs.push({
            text: run.text, anchor: run.anchor,
            a: R[0] - O[0], b: R[1] - O[1],
            c: -(U[0] - O[0]), d: -(U[1] - O[1]),
            e: O[0], f: O[1],
          })
        }
        if (runs.length) {
          // `flatStroke`, the ink as the layer writes it. The text writer must
          // not convert it a second time: under the old tone curve a label set
          // to #00ff00 went out as #d0dfb9 rather than #93e459.
          svgLayers.push({ id, name, isText: true, runs, style: layer.textStyle,
                           color: flatStroke, weight, opacity })
          // The strokes for this layer are not walked, so their share of the
          // progress bar is credited here rather than silently going missing.
          walkDone += positions.length / 6
          continue
        }
      }

      // ── Line layers ──────────────────────────────────────────────────────────
      const layerZ = layer.insideGround && noGroundZ ? noGroundZ : surfViewZ
      const visibleSegs = []
      const ghostSegs = []
      const segCount = positions.length / 6

      // Track cumulative screen-space length per connected chain so stroke-dashoffset
      // makes the dash pattern flow continuously across all segments of a terrain line.
      let visCumLen = 0, ghostCumLen = 0
      let visLastX = null, visLastY = null
      let ghostLastX = null, ghostLastY = null

      for (let s = 0; s < segCount; s++) {
        if ((s & STRIDE) === 0 && pacer.due()) {
          await pacer.yield()
          report(PHASE.walk, (walkDone + s) / Math.max(1, walkTotal), WALK_LABEL)
        }
        const i = s * 6
        let ax = positions[i], ay = positions[i+1], az = positions[i+2]
        let bx = positions[i+3], by = positions[i+4], bz = positions[i+5]

        // Near-plane clip in view space. World→view is affine, so the view-space
        // crossing parameter t maps to the same t on the world-space segment.
        const za = viewZOf(ax, ay, az)
        const zb = viewZOf(bx, by, bz)
        if (za > nearZ && zb > nearZ) continue // fully behind the camera
        if (za > nearZ || zb > nearZ) {
          const t = (nearZ - za) / (zb - za)
          const cx3 = ax + (bx - ax) * t, cy3 = ay + (by - ay) * t, cz3 = az + (bz - az) * t
          if (za > nearZ) { ax = cx3; ay = cy3; az = cz3 }
          else            { bx = cx3; by = cy3; bz = cz3 }
        }

        // `eyeInk` short-circuits the per-vertex ramp: one filter colour for the
        // whole eye, because a ramp under an anaglyph is a colour only one eye
        // would see.
        let stroke = flatStroke
        if (!eyeInk && colors && colors.length > i + 2) {
          stroke = inkRGB(colors[i], colors[i+1], colors[i+2])
        }

        // The one funnel every segment passes through, visible and ghost alike,
        // for every draw mode and the GPX track — so the paper crop
        // belongs here rather than in each of them.
        //
        // The chain bookkeeping advances with the *original* segment even when
        // only part of it survives, and the drawn piece carries `tHead × length`
        // added to its dash offset. Dash phase accumulates along a chain, so
        // without that a clipped stroke would restart its pattern at the paper
        // edge, which is visible as a stutter all along the frame.
        const addSeg = (x0, y0, x1, y1, isVisible) => {
          const segLen = Math.hypot(x1 - x0, y1 - y0)
          if (segLen < 0.1) return
          // Framing off is the default and this is the funnel every segment of
          // every mode passes through — a quarter of a million of them in this
          // file's own measurement — so it must not allocate a rect and repeat
          // the hypot just to arrive back at segLen.
          let cx0 = x0, cy0 = y0, cx1 = x1, cy1 = y1, tHead = 0, drawn = segLen
          if (clipRect) {
            const c = clipSegment(x0, y0, x1, y1, clipRect)
            if (c) { cx0 = c.x0; cy0 = c.y0; cx1 = c.x1; cy1 = c.y1; tHead = c.tHead
                     drawn = Math.hypot(cx1 - cx0, cy1 - cy0) }
            else   { drawn = 0 }
          }

          if (isVisible) {
            if (visLastX === null || Math.hypot(x0 - visLastX, y0 - visLastY) > CONNECT_EPS) visCumLen = 0
            if (drawn >= 0.1) {
              visibleSegs.push({ x0: cx0, y0: cy0, x1: cx1, y1: cy1, stroke,
                                 dashOffset: visCumLen + tHead * segLen })
              expandBB(cx0, cy0); expandBB(cx1, cy1)
            }
            visCumLen += segLen
            visLastX = x1; visLastY = y1
          } else {
            if (ghostLastX === null || Math.hypot(x0 - ghostLastX, y0 - ghostLastY) > CONNECT_EPS) ghostCumLen = 0
            if (drawn >= 0.1) {
              ghostSegs.push({ x0: cx0, y0: cy0, x1: cx1, y1: cy1,
                               stroke: ghostInk,
                               dashOffset: ghostCumLen + tHead * segLen })
              expandBB(cx0, cy0); expandBB(cx1, cy1)
            }
            ghostCumLen += segLen
            ghostLastX = x1; ghostLastY = y1
          }
        }

        if (!layerZ && !haloZ) {
          const p0 = project(ax, ay, az), p1 = project(bx, by, bz)
          if (offCanvas2(p0, p1)) continue
          addSeg(p0[0], p0[1], p1[0], p1[1], true)
          continue
        }

        // Skip segments entirely outside the canvas before the (expensive)
        // per-sample occlusion test — when zoomed in this is most of them.
        const q0 = project(ax, ay, az), q1 = project(bx, by, bz)
        if (offCanvas2(q0, q1)) continue

        // Sample count follows the segment's screen length instead of being a
        // flat 64. Visibility is read from a per-pixel Z-buffer, so two samples
        // per pixel resolves every transition it can represent; a fixed 64 meant
        // ~30 samples per *pixel* at a typical grid cell of ~2.7 screen px. Both
        // endpoints are already projected just above, so the length is free.
        //
        // Two per pixel rather than one: at one, a transition inside a pixel can
        // land between samples and the run boundary shifts.
        //
        // Measured on the reference terrain at a 40° tilt: the whole export goes
        // 1042 ms -> 265 ms (3.9x; the remainder is Z-buffer rasterisation and
        // string building, which this does not touch), for 255 105 elements
        // against 255 578 before — 0.19% fewer, from occlusion transitions inside
        // a single pixel that a per-pixel depth buffer could not have placed
        // accurately anyway.
        const n = Math.max(2, Math.min(N_SAMPLES,
          Math.ceil(2 * Math.hypot(q1[0] - q0[0], q1[1] - q0[1]))))

        const dx = bx - ax, dy = by - ay, dz = bz - az
        for (let t = 0; t <= n; t++) {
          const f = t / n
          const x = ax + dx * f, y = ay + dy * f, z = az + dz * f
          const cw = 1 / (m[3] * x + m[7] * y + m[11] * z + m[15])
          const sx = ((m[0] * x + m[4] * y + m[8]  * z + m[12]) * cw + 1) * hw
          const sy = (-((m[1] * x + m[5] * y + m[9] * z + m[13]) * cw) + 1) * hh
          // The sample's depth, lifted as the viewport lifts the stroke.
          const lineZ = z0 * x + z1 * y + z2 * z + z3 + liftL / cw
          const surfZ = layerZ ? layerZ(sx, sy) : -Infinity
          sxBuf[t] = sx; syBuf[t] = sy
          // 1 visible, 0 hidden (a ghost, if ghosts are on), 2 cut by a halo —
          // a gap, never a ghost, or the ghost would fill the gap it opened.
          visBuf[t] = (surfZ === -Infinity || lineZ >= surfZ - bias)
            ? (haloZ && lineZ < haloZ(sx, sy) ? 2 : 1) : 0
        }
        let runStart = 0
        for (let t = 1; t <= n; t++) {
          if (visBuf[t] !== visBuf[runStart]) {
            const isVisible = visBuf[runStart] === 1
            if (isVisible || (visBuf[runStart] === 0 && ghostOpac > 0)) {
              addSeg(sxBuf[runStart], syBuf[runStart], sxBuf[t], syBuf[t], isVisible)
            }
            runStart = t
          }
        }
        if (visBuf[runStart] === 1 || (visBuf[runStart] === 0 && ghostOpac > 0)) {
          addSeg(sxBuf[runStart], syBuf[runStart], sxBuf[n], syBuf[n], visBuf[runStart] === 1)
        }
      }

      walkDone += segCount
      /*
       * The traced rings *are* these boundary edges, in order, so writing both
       * would put the same geometry in the file twice — and a plotter would draw
       * every divide a second time. The ghost pass is kept: it is the geometry
       * the terrain hides, which no fill can stand in for.
       */
      const keptSegs = suppressLines ? [] : visibleSegs
      if (keptSegs.length > 0 || ghostSegs.length > 0) {
        svgLayers.push({ id, name, visibleSegs: keptSegs, ghostSegs, weight, opacity, dash, dotStep })
      }
      if (suppressLines) svgLayers.push({ id, name, isAreas: true, groups: areaGroups, weight, opacity })
      if (polyLayer) svgLayers.push(polyLayer)
    }
  }

  // The flock loops below take no yields on purpose. They read the *live* buffers
  // — ParticleSystem hands them out uncopied so an export catches the frame on
  // screen — so pausing mid-pass would let the birds move and splice two different
  // moments into one picture. They are small beside the segment walk, and staying
  // atomic costs nothing measurable.
  const projectedParticles = []
  if (particlePositions && particleCount > 0) {
    for (let i = 0; i < particleCount; i++) {
      wld2.set(particlePositions[i*3], particlePositions[i*3+1], particlePositions[i*3+2])
      if (groupMatrix) wld2.applyMatrix4(groupMatrix)
      viw2.copy(wld2).applyMatrix4(camInv)
      if (viw2.z >= 0) continue
      
      const r = Math.min(maxRadius, ((particleSize ?? 4) * 300 / (-viw2.z)) * 0.5)
      wld2.project(camera)
      const cx = (wld2.x+1)*0.5*width, cy = (-wld2.y+1)*0.5*height
      if (offCanvas1(cx, cy)) continue
      if (!dotInside(cx, cy)) continue

      let visible = true
      if (surfViewZ) {
        const surfZ = surfViewZ(cx, cy)
        if (surfZ !== -Infinity && viw2.z < surfZ - bias) visible = false
      }

      if (visible || ghostOpac > 0) {
        projectedParticles.push({ cx, cy, r, visible })
        expandBB(cx-r, cy-r); expandBB(cx+r, cy+r)
      }
    }
  }

  // ── Murmuration shadows ─────────────────────────────────────────────────────
  //
  // Discs on the terrain, so unlike the birds they are *behind* things rather
  // than in front and the depth test earns its keep: a shadow on the far slope
  // must be hidden by the ridge in front of it.
  const projectedShadows = []
  if (particleShadows && particleCount > 0) {
    for (let i = 0; i < particleCount; i++) {
      // Negative lift = no ground under it; the shader culls these too.
      if (particleShadowLift && particleShadowLift[i] < 0) continue
      wld2.set(particleShadows[i*3], particleShadows[i*3+1], particleShadows[i*3+2])
      if (groupMatrix) wld2.applyMatrix4(groupMatrix)
      viw2.copy(wld2).applyMatrix4(camInv)
      if (viw2.z >= 0) continue
      const r = Math.min(maxRadius, ((particleShadowSize ?? 4) * 300 / (-viw2.z)) * 0.5)
      wld2.project(camera)
      const cx = (wld2.x+1)*0.5*width, cy = (-wld2.y+1)*0.5*height
      if (offCanvas1(cx, cy)) continue
      if (!dotInside(cx, cy)) continue
      if (surfViewZ) {
        const surfZ = surfViewZ(cx, cy)
        // No ghost pass: a hidden shadow is simply not there. Drawing it faint
        // through a mountain would read as a smudge on the rock.
        if (surfZ !== -Infinity && viw2.z < surfZ - bias) continue
      }
      projectedShadows.push({ cx, cy, r })
      expandBB(cx-r, cy-r); expandBB(cx+r, cy+r)
    }
  }

  // ── Murmuration streaks ─────────────────────────────────────────────────────
  //
  // One segment per bird, nose to tail. Unlike the hologram field — whose motion
  // lives in the vertex shader and never reaches the CPU — the flock's positions
  // ARE the buffer the renderer draws from, so this is the frame on screen.
  const projectedTrails = []
  if (particleSegments && particleCount > 0) {
    for (let i = 0; i < particleCount; i++) {
      const k = i * 6
      let ax = particleSegments[k],     ay = particleSegments[k + 1], az = particleSegments[k + 2]
      let bx = particleSegments[k + 3], by = particleSegments[k + 4], bz = particleSegments[k + 5]

      // Same near-plane clip the line layers use: world→view is affine, so the
      // view-space crossing parameter is the world-space one.
      const za = viewZOf(ax, ay, az)
      const zb = viewZOf(bx, by, bz)
      if (za > nearZ && zb > nearZ) continue
      if (za > nearZ || zb > nearZ) {
        const t = (nearZ - za) / (zb - za)
        const cx3 = ax + (bx - ax) * t, cy3 = ay + (by - ay) * t, cz3 = az + (bz - az) * t
        if (za > nearZ) { ax = cx3; ay = cy3; az = cz3 }
        else            { bx = cx3; by = cy3; bz = cz3 }
      }

      let p0 = project(ax, ay, az), p1 = project(bx, by, bz)
      if (offCanvas2(p0, p1)) continue
      if (clipRect) {
        const c = clipSegment(p0[0], p0[1], p1[0], p1[1], clipRect)
        if (!c) continue
        p0 = [c.x0, c.y0, p0[2]]; p1 = [c.x1, c.y1, p1[2]]
      }

      // Depth-tested at the head only. A streak is a couple of pixels long and
      // the bird it hangs off is the thing being occluded; sampling both ends
      // would double the cost to disagree with the dot in front of it.
      let visible = true
      if (surfViewZ) {
        const surfZ = surfViewZ(p0[0], p0[1])
        visible = surfZ === -Infinity || p0[2] >= surfZ - bias
      }
      if (!visible && ghostOpac <= 0) continue
      projectedTrails.push({ x0: p0[0], y0: p0[1], x1: p1[0], y1: p1[1], visible })
      expandBB(p0[0], p0[1]); expandBB(p1[0], p1[1])
    }
  }

  if (svgLayers.length === 0 && projectedParticles.length === 0 &&
      projectedTrails.length === 0 && projectedShadows.length === 0) return 'empty'

  report(PHASE.build, 0, 'Assembling SVG…')

  // With a frame, the page *is* the frame: the whole point is an output whose
  // shape you chose rather than one the geometry happened to land in, so the
  // content box plays no part and neither does MARGIN — the paper margin is
  // already baked into frameClip, which the geometry above was cut to.
  let vx, vy, vw, vh
  if (frame) {
    vx = frame.x; vy = frame.y; vw = frame.w; vh = frame.h
  } else {
    // Clamp the content bounding box to the canvas: partially visible segments
    // are kept whole, so the box can spill slightly past the edges. The export
    // mirrors the viewport — never larger than what is on screen. (Zoomed-out
    // scenes keep their tight content box; the clamp is a no-op there.)
    minX = Math.max(minX, 0); minY = Math.max(minY, 0)
    maxX = Math.min(maxX, width); maxY = Math.min(maxY, height)
    if (maxX <= minX || maxY <= minY) return 'empty'

    vx = minX - MARGIN; vy = minY - MARGIN
    vw = (maxX - minX) + MARGIN * 2; vh = (maxY - minY) + MARGIN * 2
  }
  
  const BUILD_LABEL = 'Assembling SVG…'
  const buildTotal = svgLayers.reduce((n, l) => n +
    (l.isText   ? l.runs.length
    : l.isAreas ? l.groups.reduce((k, g) => k + g.paths.length, 0)
    : l.isPoints ? l.visibleDots.length + l.ghostDots.length
                 : l.visibleSegs.length + l.ghostSegs.length), 0)
  let buildDone = 0

  /**
   * `array.map(…)` over a quarter of a million elements is itself a long block,
   * so the element strings are produced in paced chunks like everything else.
   */
  const mapPaced = async (arr, fn, credit = arr.length) => {
    const out = new Array(arr.length)
    for (let i = 0; i < arr.length; i++) {
      if ((i & STRIDE) === 0 && pacer.due()) {
        await pacer.yield()
        report(PHASE.build, (buildDone + i) / Math.max(1, buildTotal), BUILD_LABEL)
      }
      out[i] = fn(arr[i])
    }
    // `credit` is what the progress bar was promised, which is not always what
    // this wrote: joining segments into polylines maps over fewer elements than
    // `buildTotal` counted, and without it the bar stops short of full.
    buildDone += credit
    return out
  }

  /**
   * One Inkscape pen layer.
   *
   * `inkscape:label` is what the editor shows and what somebody sorting a plot
   * by pen actually reads, so it carries the human name; `id` stays a slug,
   * because it has to be a valid XML id and is what a script would match on.
   */
  /**
   * What this plot costs, tallied as the file is built.
   *
   * Measured here rather than estimated from the segment count because the two
   * numbers a plotter cares about are distances, and the segment count says
   * nothing about either: forty thousand stipple dots and forty long contours
   * can carry the same total and take an hour apart.
   *
   * `travelAsBuilt` is the pen-up distance in the order the exporter thinks in —
   * by depth, which is right for occlusion and blind to the carriage. The other
   * is what a nearest-neighbour route would cost instead.
   */
  // `lengthsMm` is every solid stroke's length on paper before the clean-up,
  // which the panel's Recommended values read to tell strays from dots.
  const plot = { ink: 0, travelAsBuilt: 0, travelOrdered: 0, strokes: 0, pens: 0, dashed: false,
                 dropped: 0, joined: 0, dedupedPx: 0, lengthsMm: [], taps: 0, byPen: {} }
  // The clean-up tolerances in export pixels, through the sheet width.
  const strokePxPerMm = vw / Math.max(1, sheetMm)
  const simplifyPx = (simplifyMm ?? 0) * strokePxPerMm
  const minLengthPx = (minLengthMm ?? 0) * strokePxPerMm
  const joinGapPx = (joinGapMm ?? 0) * strokePxPerMm
  const dedupePx = (dedupeMm ?? 0) * strokePxPerMm
  // Fitted to each pen, the tolerances are worked out per layer from its pen
  // and its own strokes, in `routeRuns`.
  const fitPens = cleanup === 'pen'
  const anyCleanup = fitPens || simplifyPx > 0 || minLengthPx > 0 || joinGapPx > 0 || dedupePx > 0

  /*
   * One route per pen. The plotter draws a pen's layers one after the other,
   * so each layer's plotter order starts where the pen stopped in the layer
   * before it, and the step between them counts as travel. Without pens the
   * file plots layer by layer (or ink by ink), so the route runs through it in
   * that order. A pen also keeps one dedupe grid, so a line that two of its
   * layers draw is drawn once.
   */
  const routes = new Map()
  const routeOf = (key) => {
    if (!routes.has(key)) routes.set(key, { built: null, ordered: null, grids: new Map() })
    return routes.get(key)
  }
  const ends = (runs) => {
    const last = runs[runs.length - 1]?.pts
    return last ? { x: last[last.length - 2], y: last[last.length - 1] } : null
  }
  const hop = (from, runs) => (from && runs[0] ? Math.hypot(runs[0].pts[0] - from.x, runs[0].pts[1] - from.y) : 0)

  /*
   * The strokes of one pen layer, as the plotter will draw them: dedupe, then
   * join, min length and simplify, in plotter order when it is on, and the
   * passes last. `penMm` is the layer's pen, for the fitted clean-up; `measure`
   * collects the stroke lengths the plot view's numbers read.
   */
  const routeRuns = (raw, { key, penMm, measure = false }) => {
    let lengths = null
    if (measure || fitPens) {
      lengths = []
      for (const r of bridgeRuns(orderRuns(raw), CONNECT_EPS).runs) lengths.push(runLength(r.pts) / strokePxPerMm)
      if (measure && (measureOnly || output === 'string')) for (const l of lengths) plot.lengthsMm.push(l)
    }
    const fit = fitPens ? cleanupFor(penMm, lengths) : null
    const tol = fit
      ? { simplify: fit.simplifyMm * strokePxPerMm, minLength: fit.minLengthMm * strokePxPerMm,
          joinGap: fit.joinGapMm * strokePxPerMm, dedupe: fit.dedupeMm * strokePxPerMm }
      : { simplify: simplifyPx, minLength: minLengthPx, joinGap: joinGapPx, dedupe: dedupePx }
    // Joined first, so min length judges whole strokes and not the pieces
    // a contour is built from. Simplify last, on what will be written.
    const clean = (runs) => {
      const joined = bridgeRuns(runs, tol.joinGap)
      const short = dropShortRuns(joined.runs, tol.minLength)
      return { runs: simplifyRuns(short.runs, tol.simplify), joined: joined.joined, dropped: short.dropped }
    }
    const route = routeOf(key)
    // A pen shares its dedupe grid across its layers; without pens each layer
    // keeps its own, because two layers may be two pens.
    const grid = pens && tol.dedupe > 0
      ? (route.grids.get(tol.dedupe) ?? route.grids.set(tol.dedupe, new Map()).get(tol.dedupe))
      : null
    // Dedupe before anything else: the passes after it then never see ink
    // that is drawn twice. It keeps the first stroke, so it reads the order
    // the layer was built in, whichever order is written.
    // A cut inside a stroke must save more than 2 mm, the ink of a fraction of a lift.
    const deduped = dedupeRuns(raw, tol.dedupe, 2 * strokePxPerMm, grid)
    plot.dedupedPx += deduped.removed
    const asBuiltRuns = clean(deduped.runs)
    const asBuilt = routeStats(asBuiltRuns.runs)
    plot.ink += asBuilt.ink
    plot.travelAsBuilt += asBuilt.travel + hop(route.built, asBuiltRuns.runs)
    route.built = ends(asBuiltRuns.runs) ?? route.built
    // The optimised figure costs a pass of its own, so it is computed when
    // it is going to be used — either because the export is taking it, or
    // because a preflight asked what it would be worth.
    const wantOrder = penOrder || measureOnly || output === 'string'
    const ordered = wantOrder
      ? clean(reloopRuns(orderRuns(deduped.runs, route.ordered), CONNECT_EPS, route.ordered))
      : asBuiltRuns
    plot.travelOrdered += wantOrder ? routeStats(ordered.runs).travel + hop(route.ordered, ordered.runs) : asBuilt.travel
    if (wantOrder) route.ordered = ends(ordered.runs) ?? route.ordered
    const chosen = penOrder ? ordered : asBuiltRuns
    // Passes go on last, on the strokes as written: the ink grows by their
    // number, the lifts do not.
    const written = passes > 1 ? { ...chosen, runs: multipassRuns(chosen.runs, passes) } : chosen
    if (passes > 1) plot.ink += asBuilt.ink * (Math.round(passes) - 1)
    plot.strokes += written.runs.length
    plot.joined += written.joined
    plot.dropped += written.dropped
    return written.runs
  }
  // The route a layer belongs to: its pen, else its ink when the file is
  // grouped by ink, else the one route through the file.
  const routeKey = (pen, ink) => (pen ? `pen:${pen.id}` : groupBy === 'ink' && ink ? `ink:${ink}` : 'file')

  /*
   * The layer list is the plot's legend, so each label says what the pen is
   * and what it holds: `03 · Contours · Minor · #1a1a1a · 0.21 mm`. The number
   * is the plot order, and a plotter driver such as AxiDraw's reads a leading
   * number as the layer to plot. `data-name` keeps the bare name for a script.
   * `<title>` and `<desc>` are what an editor's object panel shows.
   */
  const { docLayer, penWidth, count } = layerWriter(strokePxPerMm)
  /*
   * Real pens, when the plot view maps them. `penOf` is the pen an ink plots
   * with; a layer in many inks has one pen of its own, mapped by its id.
   */
  const penOf = pens ? (hex) => penOfInk(hex, pens.map, pens.library) : null
  const penOfPart = (layerId, part) => {
    if (!penOf) return null
    if (part.one) return penOf(part.one)
    const id = pens.map?.[`layer:${layerId}`]
    return (id && pens.library.find((q) => q.id === id)) || penOf(part.inks?.[0] ?? '#000000')
  }
  const penPx = (mm) => mm * strokePxPerMm
  // A pen cannot draw a line lighter: its ink goes down at full strength, so a
  // pen layer is written at opacity 1. The layers set lighter are listed, so
  // the plot view can say which ones plot darker than they look on screen.
  const lighter = new Map()
  const penOpacity = (opacity, name, pen) => {
    if (opacity < 0.995) lighter.set(name, Math.min(lighter.get(name) ?? 1, opacity))
    return pen ? 1 : opacity
  }
  // What has been drawn so far, so a layer can say what it added.
  const tally = () => ({ ink: plot.ink, strokes: plot.strokes, taps: plot.taps,
    travel: penOrder ? plot.travelOrdered : plot.travelAsBuilt,
    asBuilt: plot.travelAsBuilt, ordered: plot.travelOrdered })
  const since = (t0) => {
    const now = tally()
    return { inkPx: now.ink - t0.ink, strokes: now.strokes - t0.strokes, taps: now.taps - t0.taps, travelPx: now.travel - t0.travel,
      asBuiltPx: now.asBuilt - t0.asBuilt, orderedPx: now.ordered - t0.ordered }
  }
  const penLayer = (id, name, body, facts = {}) => {
    plot.pens++
    if (facts.penId) {
      const b = plot.byPen[facts.penId] ??= { ink: 0, travel: 0, strokes: 0, taps: 0, asBuilt: 0, ordered: 0 }
      b.ink += facts.inkPx ?? 0; b.travel += facts.travelPx ?? 0
      b.strokes += facts.strokes ?? 0; b.taps += facts.taps ?? 0
      b.asBuilt += facts.asBuiltPx ?? 0; b.ordered += facts.orderedPx ?? 0
    }
    return docLayer(id, name, body, { pen: true, ...facts })
  }
  /*
   * One sentence on what a layer is, one on the pen, and one on what it costs.
   * The family comes from the panel's own grouping, so the file and the Marks
   * sheet describe a mode the same way.
   */
  const describe = (layerId, kind, { inks = [], swPx = null, dash = 'solid', opacity = 1, inkPx = 0, strokes = 0 } = {}) => {
    const base = String(layerId ?? 'Lines').replace(/@\w+$/, '').split('-')[0]
    const mode = MODE_LABEL[base]
    const family = mode && FAMILIES.find(([, , labels]) => labels.some((l) => l.toLowerCase() === mode.toLowerCase()))?.[0]
    const what = {
      lines: mode ? `Draw mode ${mode}${family ? `, ${family} family` : ''}.` : 'Map feature layer.',
      hidden: `Strokes the terrain hides${mode ? ` in ${mode}` : ''}, kept as a ghost pass. Delete this layer to plot only what shows.`,
      dots: mode ? `Dots of draw mode ${mode}.` : 'Point layer.',
      text: 'Text, as outlines a single-line font can draw.',
      areas: `Filled areas${mode ? ` of draw mode ${mode}` : ''}, one layer per ink.`,
      hatch: `Hatched areas${mode ? ` of draw mode ${mode}` : ''}, one layer per ink.`,
    }[kind] ?? ''
    const pen = swPx != null
      ? `Pen ${penWidth(swPx)}, ${dash === 'solid' ? 'solid' : dash} line, opacity ${Math.round(opacity * 100)}%.`
      : ''
    const ink = inks.length === 1 ? `Ink ${inks[0]}.`
      : inks.length > 1 ? `${inks.length} inks in a graded ramp.` : ''
    const metres = inkPx / strokePxPerMm / 1000
    const cost = strokes > 0
      ? `${strokes.toLocaleString('en-US')} strokes${metres > 0 ? `, ${metres < 10 ? metres.toFixed(2) : Math.round(metres)} m of ink` : ''}.`
      : ''
    return [what, pen, ink, cost].filter(Boolean).join(' ')
  }
  // A layer of a few inks is a few pens, so it is split one layer per ink; past
  // this count the inks are a graded ramp and stay together. An ink's number is
  // the file's and not the layer's, so "ink 03" is one pen wherever it shows.
  const inkIndex = new Map()
  const inkNo = (hex) => {
    if (!inkIndex.has(hex)) inkIndex.set(hex, inkIndex.size + 1)
    return String(inkIndex.get(hex)).padStart(2, '0')
  }
  const inkParts = (items, inkOf) => {
    const by = new Map()
    for (const it of items) {
      const k = inkOf(it)
      let a = by.get(k)
      if (!a) by.set(k, (a = []))
      a.push(it)
    }
    const inks = [...by.keys()]
    if (inks.length <= 1 || inks.length > MAX_SPLIT_INKS) return [{ items, inks, one: inks.length === 1 ? inks[0] : null, id: '', name: '' }]
    return inks.map((ink) => {
      const no = inkNo(ink)
      return { items: by.get(ink), inks: [ink], one: ink, id: `-ink-${no}`, name: ` · ink ${no}` }
    })
  }

  /*
   * Taps, as one pen layer's body. Ordered nearest first when plotter order is
   * on, and then marked `data-sorted`, so the plotter driver keeps the order. Written in
   * paths of a few hundred subpaths: one path of forty thousand is slow to
   * open in an editor.
   */
  const TAPS_PER_PATH = 500
  const tapBody = async (raw, pen, opacity) => {
    const wantOrder = penOrder || measureOnly || output === 'string'
    // Taps continue the pen's route like its strokes do.
    const route = routeOf(routeKey(pen))
    const ordered = wantOrder ? orderRuns(raw, route.ordered) : raw
    plot.travelAsBuilt += routeStats(raw).travel + hop(route.built, raw)
    plot.travelOrdered += wantOrder ? routeStats(ordered).travel + hop(route.ordered, ordered) : routeStats(raw).travel
    route.built = ends(raw) ?? route.built
    if (wantOrder) route.ordered = ends(ordered) ?? route.ordered
    const taps = penOrder ? ordered : raw
    plot.strokes += taps.length
    plot.taps += taps.length
    const subs = await mapPaced(taps, ({ pts }) => `M${(pts[0] - vx).toFixed(1)},${(pts[1] - vy).toFixed(1)}h0`)
    let paths = ''
    for (let i = 0; i < subs.length; i += TAPS_PER_PATH) paths += `<path d="${subs.slice(i, i + TAPS_PER_PATH).join('')}"/>`
    return `<g fill="none" stroke="${pen.color}" stroke-width="${penPx(pen.dot).toFixed(3)}" stroke-linecap="round" ` +
      `opacity="${opacity}"${penOrder ? ' data-sorted="1"' : ''}>${paths}</g>`
  }

  /*
   * A hatched area ink as routed strokes: each ring closed, then the hatch as
   * meanders, all through `routeRuns`. A ring the clean-up kept whole is
   * written closed; everything else is open subpaths, a few hundred a path.
   */
  const HATCH_SUBPATHS = 500
  const hatchedEls = async (g, plan, pen) => {
    const raw = []
    for (const { loops } of g.paths) {
      const rings = loops.filter((pts) => pts.length >= 6)
      if (!plan) { for (const pts of rings) raw.push({ pts: [...pts, pts[0], pts[1]] }); continue }
      // Lines of one area join along its edge up to three pitches apart, and
      // with a clean-up each outline runs on into a meander: one lift, not two.
      const link = anyCleanup ? 3 * plan.pitch : 0
      const hatch = []
      for (const angle of plan.cross ? [hatchAngle, hatchAngle + 90] : [hatchAngle]) {
        for (const r of hatchRuns(rings, plan.pitch, angle, link).runs) hatch.push(r)
      }
      if (anyCleanup) for (const r of ringsIntoHatch(rings, hatch, 0.05)) raw.push(r)
      else {
        for (const pts of rings) raw.push({ pts: [...pts, pts[0], pts[1]] })
        for (const r of hatch) raw.push(r)
      }
      if (pacer.due()) await pacer.yield()
    }
    const runs = routeRuns(raw, { key: routeKey(pen, pen ? null : g.hex), penMm: pen?.width ?? penTipMm })
    const els = []
    let open = '', count = 0
    const flush = () => { if (open) els.push(`<path d="${open}"/>`); open = ''; count = 0 }
    for (const { pts } of runs) {
      const n = pts.length
      const closed = n >= 8 && Math.hypot(pts[0] - pts[n - 2], pts[1] - pts[n - 1]) <= CONNECT_EPS
      let d = ''
      for (let k = 0; k < (closed ? n - 2 : n); k += 2) d += `${k === 0 ? 'M' : 'L'}${(pts[k] - vx).toFixed(1)},${(pts[k + 1] - vy).toFixed(1)}`
      if (closed) { flush(); els.push(`<path d="${d}Z"/>`) } else { open += d; if (++count >= HATCH_SUBPATHS) flush() }
    }
    flush()
    return els
  }

  const layerGroups = []
  for (const layer of svgLayers) {
    const sw        = (layer.weight * 0.5).toFixed(3)
    const dashSizes = DASH_SEGMENT_SIZES[layer.dash ?? 'solid'] ?? null
    const modeId    = xmlId(layer.id ?? 'Lines')
    // Draw modes are CamelCase ids and get spaced out; vector layers carry a
    // real name, which is the one worth putting on the pen layer.
    const modeLabel = layer.name ?? (layer.id ?? 'Lines').replace(/([A-Z])/g, ' $1').trim()
    const swPx      = layer.weight * 0.5
    const inner = []

    /*
     * ── Filled areas, one pen layer per ink ──────────────────────────────
     *
     * One `<path>` per area rather than one per ink: the area stays a single
     * object an editor can select and a hatch-fill tool can work on, while the
     * layer still groups a whole pen.
     *
     * `fill-rule="evenodd"` is what makes a hole a hole. An area's outer ring
     * and its holes are subpaths of the same `<path>`, and the tracer gives them
     * opposite windings, so either rule would do — even-odd is chosen because it
     * survives an editor reversing a subpath, which the non-zero rule does not.
     *
     * Fill and stroke are the same ink on purpose. The ring is the boundary, so
     * a plot of the outlines alone is still the map these modes used to export,
     * and a plot of the fills is the map filled in.
     */
    if (layer.isAreas) {
      /*
       * Hatched, the fill becomes strokes and the ring stays as the outline.
       * The pitch is set on paper, so it is converted through the sheet width:
       * a 0.8 mm hatch is 0.8 mm whatever the export's pixel size. Each ink
       * keeps its own pen layer, and its density follows its contrast with the
       * paper — see `hatchPlan`.
       */
      // With pens an area is always hatched: a plotter cannot draw a fill.
      const hatched = areaFill === 'hatch' || !!pens
      const pxPerMm = vw / Math.max(1, sheetMm)
      /*
       * An anaglyph eye paints every area in its own filter ink, with the
       * area's tone as the ink's weight: on paper the eyes multiply, so ink at
       * the area's darkness; on a dark ground they add, so ink at its
       * lightness. In the areas' own colours both eyes carried the same picture
       * and the glasses could not tell them apart.
       */
      const darkPaper = isDarkBackground(bgColor)
      for (const g of layer.groups) {
        const t0 = tally()
        const pen = penOf ? penOf(g.hex) : null
        // With a pen the pitch follows its width and solid point, and the
        // area's tone between the paper and the pen's ink (`penHatchPlan`).
        const penPlan = pen ? penHatchPlan(g.hex, pen, bgColor, pens.cross ?? 'auto') : null
        const plan = pen
          ? (penPlan && { pitch: penPlan.pitchMm * pxPerMm, cross: penPlan.cross })
          : hatched ? hatchPlan(g.hex, bgColor, (fitPens ? penTipMm : hatchPitchMm) * pxPerMm) : null
        const light = inkLightness(g.hex)
        const ink = eyeInk ?? pen?.color ?? g.hex
        const areaSw = pen ? penPx(pen.width).toFixed(3) : sw
        const inkOpacity = eyeInk ? (darkPaper ? light : 1 - light) : 1
        // With a clean-up or plotter order, a hatched area is strokes like any
        // other, and an open pen order shows nothing: there is no fill to
        // cover. Its outlines and its meander hatch then take the route.
        const routed = hatched && (anyCleanup || penOrder)
        const els = routed ? await hatchedEls(g, plan, pen) : await mapPaced(g.paths, ({ loops }) => {
          let d = ''
          for (const pts of loops) {
            for (let i = 0; i < pts.length; i += 2) {
              d += `${i === 0 ? 'M' : 'L'}${(pts[i] - vx).toFixed(1)},${(pts[i + 1] - vy).toFixed(1)}`
              if (i > 0) plot.ink += Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1])
            }
            d += 'Z'
            plot.ink += Math.hypot(pts[0] - pts[pts.length - 2], pts[1] - pts[pts.length - 1])
            plot.strokes++
          }
          if (!plan) return `<path d="${d}"/>`
          let h = ''
          for (const angle of plan.cross ? [hatchAngle, hatchAngle + 90] : [hatchAngle]) {
            const r = hatchLoops(loops, plan.pitch, angle)
            for (let k = 0; k < r.segs.length; k += 4) {
              h += `M${(r.segs[k] - vx).toFixed(1)},${(r.segs[k + 1] - vy).toFixed(1)}` +
                   `L${(r.segs[k + 2] - vx).toFixed(1)},${(r.segs[k + 3] - vy).toFixed(1)}`
            }
            plot.ink += r.ink; plot.strokes += r.strokes
            plot.travelAsBuilt += r.travel; plot.travelOrdered += r.travel
          }
          return `<path d="${d}"/>` + (h ? `<path d="${h}"/>` : '')
        })
        const no = String(g.no).padStart(2, '0')
        const fill = hatched ? 'none' : ink
        // A hatch is already a tone, so its strokes take the eye ink at full
        // weight; a fill carries the tone as its opacity.
        const tone = eyeInk && !hatched ? ` fill-opacity="${inkOpacity.toFixed(3)}" stroke-opacity="${inkOpacity.toFixed(3)}"` : ''
        const areaOpacity = penOpacity(layer.opacity, modeLabel, pen)
        const facts = { inks: [pen ? g.hex : ink], swPx: pen ? penPx(pen.width) : swPx, penId: pen?.id,
          opacity: areaOpacity, ...since(t0) }
        layerGroups.push(penLayer(`${modeId}-ink-${no}`, `${modeLabel} · ink ${no}`,
          `<g fill="${fill}" fill-rule="evenodd" stroke="${ink}" stroke-width="${areaSw}"${tone} ` +
          `stroke-linejoin="round" stroke-linecap="round" opacity="${areaOpacity}">${els.join('')}</g>`,
          { ...facts, desc: describe(layer.id, hatched ? 'hatch' : 'areas', facts) }))
      }
      continue
    }

    if (layer.isText) {
      const st = layer.style ?? {}
      const pen = penOf ? penOf(layer.color) : null
      const textSwPx = pen ? penPx(pen.width) : layer.weight * 0.5
      // font-size 1 with the em box carried in the matrix: the transform is the
      // projection, so a perspective label keeps its foreshortening without the
      // size having to be computed twice.
      // stroke-width resolves in each element's *own* user space, and that space
      // is scaled by the em box in the matrix — so the group's width would come
      // out multiplied by the type size, and by more for a near label than a far
      // one under perspective. Dividing by each run's own scale is what puts one
      // pen width on the paper, which is the only reading a plotter has for it.
      const els = await mapPaced(layer.runs, (r) => {
        const scale = Math.hypot(r.a, r.b) || 1
        return `<text transform="matrix(${r.a.toFixed(4)} ${r.b.toFixed(4)} ${r.c.toFixed(4)} ${r.d.toFixed(4)} ` +
          `${(r.e - vx).toFixed(2)} ${(r.f - vy).toFixed(2)})" ` +
          `font-size="1" stroke-width="${(textSwPx / scale).toPrecision(4)}" ` +
          `text-anchor="${r.anchor}" xml:space="preserve">${xmlText(r.text)}</text>`
      })
      // Stroked and unfilled, like every other layer here — this is a line-art
      // format and the paths these replace were the glyph outlines, drawn in the
      // label's own ink. Filling instead would silently discard the stroke
      // colour and weight, and would export a stroke-only label as a solid.
      const textOpacity = penOpacity(layer.opacity, modeLabel, pen)
      inner.push(
        `<g fill="none" stroke="${pen?.color ?? layer.color}" stroke-width="${textSwPx.toFixed(3)}" ` +
        `opacity="${textOpacity}" stroke-linecap="round" stroke-linejoin="round" ` +
        `font-family="${xmlAttr(st.family ?? 'Space Mono')}, monospace" ` +
        `font-weight="${st.weight ?? 400}" font-style="${st.style ?? 'normal'}">${els.join('')}</g>`)
      const facts = { inks: [layer.color], swPx: textSwPx, penId: pen?.id, opacity: textOpacity }
      const runs = layer.runs.length === 1 ? 'One run' : `${layer.runs.length.toLocaleString('en-US')} runs`
      layerGroups.push(penLayer(modeId, modeLabel, inner.join(''),
        { ...facts, desc: `${describe(layer.id, 'text', facts)} ${runs} of type in ${st.family ?? 'Space Mono'}.` }))
      continue
    }

    if (layer.isPoints) {
      const r = layer.dotR.toFixed(2)
      // A pen draws a dot as a stroke of its own width, so the dot's diameter
      // is the pen width the label gives.
      const dotPens = async (dots, id, name, kind, opacity) => {
        for (const part of inkParts(dots, (d) => d.fill)) {
          const pen = penOfPart(layer.id, part)
          if (pen) {
            // A pen draws a dot as one tap: a zero-length path, which the plotter driver
            // plots as a pen-down and a lift. A circle would plot its outline.
            const t0 = tally()
            const full = penOpacity(opacity, name, pen)
            const body = await tapBody(part.items.map(({ cx, cy }) => ({ pts: [cx, cy, cx, cy] })), pen, full)
            const facts = { inks: part.inks, swPx: penPx(pen.dot), penId: pen.id, opacity: full, ...since(t0) }
            layerGroups.push(penLayer(id + part.id, name + part.name, body,
              { ...facts, desc: describe(layer.id, kind, { ...facts, strokes: facts.taps }) }))
            continue
          }
          const els = await mapPaced(part.items, ({ cx, cy, fill }) =>
            `<circle cx="${(cx-vx).toFixed(1)}" cy="${(cy-vy).toFixed(1)}" r="${r}"${part.one ? '' : ` fill="${fill}"`}/>`)
          penOpacity(opacity, name, null)
          const facts = { inks: part.inks, swPx: layer.dotR * 2, opacity, strokes: part.items.length }
          layerGroups.push(penLayer(id + part.id, name + part.name,
            `<g stroke="none"${part.one ? ` fill="${part.one}"` : ''} opacity="${opacity}">${els.join('')}</g>`,
            { ...facts, desc: describe(layer.id, kind, facts) }))
        }
      }
      if (layer.ghostDots.length > 0) await dotPens(layer.ghostDots, `${modeId}-hidden`, `${modeLabel} · hidden`, 'hidden', ghostOpac * layer.opacity)
      if (layer.visibleDots.length > 0) await dotPens(layer.visibleDots, modeId, modeLabel, 'dots', layer.opacity)
      continue
    }

    /**
     * Folds the segments back into the strokes they were cut from.
     *
     * One terrain line is a single pen stroke, but almost nothing downstream of
     * the builder treats it as one: the geometry is `LineSegments`, so it
     * arrives here as hundreds of independent two-point pieces, and the
     * occlusion walk cuts it again at every visibility transition. Written out
     * one `<line>` each, a plot of them is a plot of hundreds of separate
     * paths — and a plotter lifts the pen between separate paths.
     *
     * Two segments continue the same stroke when the second starts where the
     * first ended and both carry the same ink. The endpoint test is the same
     * `CONNECT_EPS` the dash bookkeeping already trusts. The ink test is not
     * optional: `stroke` is per segment, because a hypsometric layer changes
     * colour along its length, and merging across a colour change would silently
     * repaint part of the line. Contour segments at one level share a colour, so
     * they still join into long runs.
     */
    const joinRuns = async (segs) => {
      const runs = []
      let run = null
      for (let i = 0; i < segs.length; i++) {
        if ((i & STRIDE) === 0 && pacer.due()) await pacer.yield()
        const s = segs[i]
        if (run && run.stroke === s.stroke &&
            Math.hypot(s.x0 - run.x, s.y0 - run.y) <= CONNECT_EPS) {
          run.pts.push(s.x1, s.y1)
        } else {
          if (run) runs.push(run)
          run = { stroke: s.stroke, pts: [s.x0, s.y0, s.x1, s.y1] }
        }
        run.x = s.x1; run.y = s.y1
      }
      if (run) runs.push(run)
      return runs
    }

    // `one` is the layer's only ink, written once on the group and not on every
    // element: a third of a one-pen file was the same colour repeated.
    const buildLineEls = async (segs, one = null, pen = null) => {
      if (!dashSizes) {
        // Simplify and drop short strokes first: neither depends on the order.
        const raw = await joinRuns(segs)
        const written = { runs: routeRuns(raw, { key: routeKey(pen, one), penMm: pen?.width ?? penTipMm, measure: true }) }
        return mapPaced(written.runs, ({ pts, stroke }) => {
          // A run of one is still a `<line>`: it is shorter than the equivalent
          // two-point polyline, and it keeps the element every plotter and
          // editor handles most simply.
          if (pts.length === 4) {
            return `<line x1="${(pts[0]-vx).toFixed(1)}" y1="${(pts[1]-vy).toFixed(1)}" x2="${(pts[2]-vx).toFixed(1)}" y2="${(pts[3]-vy).toFixed(1)}"${one ? '' : ` stroke="${stroke}"`}/>`
          }
          let d = ''
          for (let i = 0; i < pts.length; i += 2) {
            d += `${i ? ' ' : ''}${(pts[i]-vx).toFixed(1)},${(pts[i+1]-vy).toFixed(1)}`
          }
          return `<polyline points="${d}"${one ? '' : ` stroke="${stroke}"`}/>`
        }, segs.length)
      }
      // A dashed segment expands to however many on-pieces the pattern gives it,
      // so this maps to arrays and flattens rather than one-for-one. The plot
      // tally counts it as solid and the panel says so: the pieces are built as
      // strings here, and re-measuring them would mean parsing back what was
      // just written.
      // With a pen, round dots are taps and are counted; dashes still are not.
      if (!(pen && dashSizes.dots)) plot.dashed = true
      /*
       * Round dots: a filled circle at every spacing step along the stroke,
       * phased by the same running offset the dashes use, so they flow evenly
       * across the joints between segments. The diameter is the stroke width
       * this layer writes; the spacing keeps the viewport's ratio to it.
       */
      if (dashSizes.dots) {
        const r = (layer.weight * 0.25).toFixed(2)
        const step = dotSpacing(layer.weight, layer.dotStep) * 0.5
        // Walked stroke by stroke rather than in list order: builders emit
        // segments in scan order, and a phase reset at every non-neighbour
        // put a dot at the start of each one. Endpoints agree to 0.1 px.
        const flat = new Float64Array(segs.length * 4)
        segs.forEach((g, i) => { flat[i * 4] = g.x0; flat[i * 4 + 1] = g.y0; flat[i * 4 + 2] = g.x1; flat[i * 4 + 3] = g.y1 })
        const { order, flip, start } = chainSegments(flat, 2, 10)
        const els = []
        const taps = []
        let carry = 0
        for (let k = 0; k < order.length; k++) {
          if ((k & STRIDE) === 0 && pacer.due()) await pacer.yield()
          const g = segs[order[k]]
          const [ax, ay, bx, by] = flip[k] ? [g.x1, g.y1, g.x0, g.y0] : [g.x0, g.y0, g.x1, g.y1]
          const len = Math.hypot(bx - ax, by - ay)
          if (start[k]) carry = 0
          let t = carry
          for (; t <= len; t += step) {
            const u = len > 0 ? t / len : 0
            if (pen) { const x = ax + (bx - ax) * u, y = ay + (by - ay) * u; taps.push({ pts: [x, y, x, y] }); continue }
            els.push(`<circle cx="${(ax + (bx - ax) * u - vx).toFixed(1)}" cy="${(ay + (by - ay) * u - vy).toFixed(1)}" r="${r}"${one ? '' : ` fill="${g.stroke}"`} stroke="none"/>`)
          }
          carry = t - len
        }
        // A tap each, in the pen's dot size. The group's width is the dot's.
        if (pen) return [(await tapBody(taps, pen, 1)).replace(/^<g [^>]*>|<\/g>$/g, '')]
        return els
      }
      const pattern = dashPattern(dashSizes)
      const perSeg = await mapPaced(segs, ({ x0, y0, x1, y1, stroke, dashOffset }) =>
        splitDashSegment(x0, y0, x1, y1, dashOffset, pattern).map((s) =>
          `<line x1="${(s.x0-vx).toFixed(1)}" y1="${(s.y0-vy).toFixed(1)}" x2="${(s.x1-vx).toFixed(1)}" y2="${(s.y1-vy).toFixed(1)}"${one ? '' : ` stroke="${stroke}"`}/>`).join(''))
      return perSeg
    }

    /*
     * The hidden pass gets a pen layer of its own.
     *
     * It used to be a second `<g>` inside the visible layer's, which reads as one
     * pen with two opacities. It is not: hidden strokes carry their own colour
     * and their own opacity by definition — that is the whole point of the ghost
     * — so on paper they are a different pen, or a pass to delete before
     * plotting. Either decision needs them separable, and a nested group is not.
     *
     * `fill="none"` is load-bearing now that these groups can hold a
     * `<polyline>`: a line has no interior, but a polyline does, and the initial
     * fill is black, so every joined stroke would paint as a solid.
     */
    const linePens = async (segs, id, name, kind, opacity) => {
      for (const part of inkParts(segs, (g) => g.stroke)) {
        const t0 = tally()
        const pen = penOfPart(layer.id, part)
        // With a pen every stroke takes its ink, so no element writes its own.
        const els = await buildLineEls(part.items, pen ? pen.color : part.one, pen)
        // Round dots are filled circles, so their one ink is the fill. With a
        // pen they are taps: a stroke in the pen's dot size.
        const dots = Boolean(dashSizes?.dots)
        const paint = pen
          ? `fill="none" stroke="${pen.color}"`
          : `fill="${dots && part.one ? part.one : 'none'}"${part.one && !dots ? ` stroke="${part.one}"` : ''}`
        const lineSwPx = pen ? penPx(dots ? pen.dot : pen.width) : swPx
        const lineOpacity = penOpacity(opacity, name, pen)
        const facts = { inks: part.inks, swPx: lineSwPx, penId: pen?.id, dash: layer.dash ?? 'solid', opacity: lineOpacity, ...since(t0) }
        layerGroups.push(penLayer(id + part.id, name + part.name,
          `<g ${paint} stroke-width="${pen ? lineSwPx.toFixed(3) : sw}" opacity="${lineOpacity}" stroke-linecap="round" stroke-linejoin="round">${els.join('')}</g>`,
          { ...facts, desc: describe(layer.id, kind, facts) }))
      }
    }
    if (layer.ghostSegs.length > 0) await linePens(layer.ghostSegs, `${modeId}-hidden`, `${modeLabel} · hidden`, 'hidden', ghostOpac * layer.opacity)
    if (layer.visibleSegs.length > 0) await linePens(layer.visibleSegs, modeId, modeLabel, 'lines', layer.opacity)
  }

  const pColor = screenInkHex(particleColor)
  // The viewport sprite is a soft radial falloff; an SVG circle is a flat disc,
  // so the export already only approximates it. Carrying the opacity across at
  // least keeps a deliberately faint field faint on paper.
  const pOpac = particleOpacity ?? 1
  // A disc or streak at opacity 0 is not drawn, so it is not written either.
  const shown = ({ visible }) => (visible ? pOpac : ghostOpac) > 0
  const circleEls = projectedParticles.filter(shown).map(({ cx, cy, r, visible }) => `<circle cx="${(cx-vx).toFixed(1)}" cy="${(cy-vy).toFixed(1)}" r="${r.toFixed(2)}" fill="${visible ? pColor : ghostInk}" opacity="${(visible ? pOpac : ghostOpac).toFixed(3)}"/>`)
  const shadowEls = (particleShadowOpacity ?? 0.35) <= 0 ? [] : projectedShadows.map(({ cx, cy, r }) =>
    `<circle cx="${(cx-vx).toFixed(1)}" cy="${(cy-vy).toFixed(1)}" r="${r.toFixed(2)}"/>`)
  const shadowInk = screenInkHex(particleShadowColor)
  const shadowGroup = shadowEls.length > 0
    ? [docLayer('flock-shadow', 'Flock shadow',
        `<g fill="${shadowInk}" stroke="none" opacity="${(particleShadowOpacity ?? 0.35).toFixed(3)}">${shadowEls.join('')}</g>`,
        { inks: [shadowInk], desc: `Shadows the flock casts on the ground, ${shadowEls.length.toLocaleString('en-US')} discs. A tone, not a pen stroke.` })]
    : []
  // Its own Inkscape layer, unlike the dots: a plotter run is sorted by layer,
  // and streaks are the pen-drawn half of the flock.
  const trailStroke = Math.max(0.3, (particleSize ?? 4) * 0.15)
  const trailEls = projectedTrails.filter(({ visible }) => (visible ? 0.75 * pOpac : ghostOpac) > 0).map(({ x0, y0, x1, y1, visible }) =>
    `<line x1="${(x0-vx).toFixed(1)}" y1="${(y0-vy).toFixed(1)}" x2="${(x1-vx).toFixed(1)}" y2="${(y1-vy).toFixed(1)}" stroke="${visible ? pColor : ghostInk}" opacity="${(visible ? 0.75 * pOpac : ghostOpac).toFixed(3)}"/>`)
  const trailGroup = trailEls.length > 0
    ? [docLayer('flock', 'Flock', `<g fill="none" stroke-width="${trailStroke.toFixed(2)}" stroke-linecap="round">${trailEls.join('')}</g>`,
        { inks: [pColor], swPx: trailStroke, pen: true, desc: `Flight streaks of the flock, ${trailEls.length.toLocaleString('en-US')} strokes. Pen ${penWidth(trailStroke)}. Ink ${pColor}.` })]
    : []
  const dotGroup = circleEls.length > 0
    ? [docLayer('particles', 'Particles', `<g stroke="none">${circleEls.join('')}</g>`,
        { inks: [pColor], desc: `Particles as filled discs, ${circleEls.length.toLocaleString('en-US')} of them. Ink ${pColor}.` })]
    : []
  /*
   * With pens the flock is drawn as a pen draws it: particles are taps and
   * streaks are strokes in the pen's width. The shadows are a tone and not a
   * stroke, so they are left out, and the plot view says so.
   */
  let flockLayers = [...shadowGroup, ...trailGroup, ...dotGroup]
  const flockPen = penOf && (trailEls.length > 0 || circleEls.length > 0) ? penOf(pColor) : null
  if (flockPen) {
    flockLayers = []
    const trails = projectedTrails.filter(({ visible }) => (visible ? 0.75 * pOpac : ghostOpac) > 0)
    if (trails.length > 0) {
      const t0 = tally()
      const runs = trails.map(({ x0, y0, x1, y1 }) => ({ pts: [x0, y0, x1, y1] }))
      const st = routeStats(runs)
      plot.ink += st.ink; plot.travelAsBuilt += st.travel; plot.travelOrdered += st.travel
      plot.strokes += runs.length
      const els = runs.map(({ pts }) => `<line x1="${(pts[0]-vx).toFixed(1)}" y1="${(pts[1]-vy).toFixed(1)}" x2="${(pts[2]-vx).toFixed(1)}" y2="${(pts[3]-vy).toFixed(1)}"/>`)
      const facts = { inks: [pColor], swPx: penPx(flockPen.width), penId: flockPen.id, ...since(t0) }
      flockLayers.push(penLayer('flock', 'Flock', `<g fill="none" stroke="${flockPen.color}" stroke-width="${penPx(flockPen.width).toFixed(3)}" stroke-linecap="round">${els.join('')}</g>`,
        { ...facts, desc: `Flight streaks of the flock, ${runs.length.toLocaleString('en-US')} strokes.` }))
    }
    const birds = projectedParticles.filter(shown)
    if (birds.length > 0) {
      const t0 = tally()
      const body = await tapBody(birds.map(({ cx, cy }) => ({ pts: [cx, cy, cx, cy] })), flockPen, 1)
      const facts = { inks: [pColor], swPx: penPx(flockPen.dot), penId: flockPen.id, ...since(t0) }
      flockLayers.push(penLayer('particles', 'Particles', body,
        { ...facts, desc: `Particles as taps, ${birds.length.toLocaleString('en-US')} of them.` }))
    }
  }
  const useBgGrad = bgGradient && bgGradientStops?.length > 1
  // Everything that is ink, in plot order. Grouped by ink, each ink becomes one
  // top layer holding the layers drawn in it; with pens, each pen does.
  const inkLayers = [...layerGroups, ...flockLayers,
    ...sheetMarkGroup(marks, sheetMarkColor, vx, vy, docLayer, {
      byInk: groupBy === 'ink' && !pens,
      pens: pens && { ofInk: penOf, pxPerMm: strokePxPerMm, paper: bgColor, cross: pens.cross ?? 'auto' },
    })]
  const penned = pens ? penTree(inkLayers, pens) : null
  const tree = penned ? penned.groups : groupBy === 'ink' ? inkTree(inkLayers) : null
  // A pen change is a change of ink now, which the plot estimate counts.
  if (tree) plot.pens = tree.length
  plot.lighter = [...lighter].map(([name, opacity]) => ({ name, opacity }))
  if (penned) {
    const none = { ink: 0, travel: 0, strokes: 0, taps: 0 }
    // A pen switched off is not in the file, so what it would draw leaves the totals.
    for (const { pen, off } of penned.pens) {
      const b = off && plot.byPen[pen.id]
      if (!b) continue
      plot.ink -= b.ink; plot.strokes -= b.strokes; plot.taps -= b.taps
      plot.travelAsBuilt -= b.asBuilt; plot.travelOrdered -= b.ordered
    }
    plot.penList = penned.pens.map(({ pen, slot, off }) => ({ ...pen, slot, off, ...(plot.byPen[pen.id] ?? none) }))
    plot.slotClashes = penned.clashes
    plot.slotOverflow = penned.overflow
    plot.flockShadowsLeftOut = shadowEls.length
  }
  // One eye of an anaglyph is a complete drawing that is not a document: the
  // caller assembles both into one. Returned before the header is written, so
  // there is exactly one `<svg>` element and one background in the result.
  if (partsOnly) {
    onStats?.({ ...plot, bytes: 0, width: vw, height: vh })
    return {
      parts: layerGroups, vx, vy, vw, vh,
      // What a plain export draws after the line layers. The anaglyph writes it
      // once, from the left pass: particles are not doubled on screen either.
      extras: [...shadowGroup, ...trailGroup, ...dotGroup],
      background: useBgGrad
        ? [`<defs><linearGradient id="bg-grad" x1="0" y1="0" x2="0" y2="1">${bgGradientStops.map(s => `<stop offset="${Math.round(s.pos*100)}%" stop-color="${s.color}"/>`).join('')}</linearGradient></defs>`,
           paperLayer('url(#bg-grad)', bgGradientStops.map((g) => g.color))]
        : [paperLayer(bgColor, [bgColor])],
    }
  }

  const svg = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    // The page in millimetres, in the viewBox's own proportion (see `pageSize`).
    // With a frame the sheet's proportion is the whole point: frame.js stores
    // the ISO ratios exactly, and a rounded height would land an A4 page at
    // 1:1.4147 instead of 1:1.41421.
    `<svg ${SVG_NS} ${pageSize(vw, vh, sheetMm)} viewBox="0 0 ${vw.toFixed(1)} ${vh.toFixed(1)}">`,
    ...docHead({ title: baseName ?? 'heightmap', attribution, sheetMm, layers: tree ? tree.length : count(), plot: { ...plot, pxPerMm: strokePxPerMm } }),
    // OpenStreetMap data is ODbL: wherever it goes, the credit goes with it. A
    // comment rather than drawn text, so it survives being opened in Inkscape
    // without appearing on the plot.
    ...(attribution ? [`<!-- ${xmlAttr(attribution)} -->`] : []),
    // The whole parameter set, one line, above the first mark. `presetComment`
    // has already escaped it so nothing inside can close the comment early.
    ...(preset ? [preset] : []),
    ...(useBgGrad ? [`<defs><linearGradient id="bg-grad" x1="0" y1="0" x2="0" y2="1">${bgGradientStops.map(s => `<stop offset="${Math.round(s.pos*100)}%" stop-color="${s.color}"/>`).join('')}</linearGradient></defs>`] : []),
    paperLayer(useBgGrad ? 'url(#bg-grad)' : bgColor, useBgGrad ? bgGradientStops.map((g) => g.color) : [bgColor]),
    // The line layers, then, matching the viewport's render order, the flock:
    // a shadow falls *on* the terrain, so it darkens the marks drawn there
    // rather than hiding beneath them. Last, and over everything, the sheet
    // marks: annotation on the sheet rather than part of the picture.
    ...(tree ?? inkLayers),
    `</svg>`,
  ].join('\n')

  // Last breath before the file exists, so Cancel is honoured right up to the
  // point where honouring it still means "nothing was written".
  await pacer.yield()
  report(PHASE.build, 1, BUILD_LABEL)
  // The plot tally goes out either way: an export that has just written a file
  // is the cheapest possible moment to learn what plotting it will cost.
  onStats?.({ ...plot, bytes: svg.length, width: vw, height: vh })
  if (output === 'string') return { svg, stats: { ...plot, bytes: svg.length, width: vw, height: vh, pxPerMm: strokePxPerMm } }
  if (measureOnly) return 'measured'
  download(svg, `${baseName ?? 'heightmap'}.svg`, 'image/svg+xml')
  return 'done'
}

/**
 * The scale bar and north arrow as one SVG layer.
 *
 * The third renderer over `sheetMarks`' shapes — the PNG compositor strokes them
 * onto a 2D context and the viewport writes DOM. Offsets by the viewBox origin
 * because a framed export cuts its page out of the canvas, and these were laid
 * out in canvas pixels like everything else here.
 */
function sheetMarkGroup(marks, color, vx, vy, docLayer, { byInk = false, pens = null } = {}) {
  if (!marks) return []
  // As picked: the viewport draws the marks as HTML and the PNG strokes them
  // on a 2D canvas, and neither passes through the tone curve.
  const ink = (color || '#000000').toLowerCase()
  if (pens) return penMarkLayers(marks, ink, vx, vy, docLayer, pens)
  const stroke = Math.max(0.4, (marks.textSize ?? marks.texts[0]?.size ?? 12) * 0.08)
  // Each element with the ink it is drawn in. A legend swatch, sample or label
  // carries its own colour; the rest is the sheet ink.
  const inkOf = (c) => (c || ink).toLowerCase()
  const els = [
    ...marks.rects.map(([x, y, w, h, c]) => [inkOf(c),
      `<rect x="${(x - vx).toFixed(1)}" y="${(y - vy).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}"${c ? ` fill="${c.toLowerCase()}"` : ''}/>`]),
    ...marks.lines.map(([x0, y0, x1, y1, c, sw]) => [inkOf(c),
      `<line x1="${(x0 - vx).toFixed(1)}" y1="${(y0 - vy).toFixed(1)}" x2="${(x1 - vx).toFixed(1)}" y2="${(y1 - vy).toFixed(1)}" fill="none" stroke="${inkOf(c)}" stroke-width="${(sw ?? stroke).toFixed(2)}"/>`]),
    // A single-line face arrives as strokes, which a pen draws in one pass.
    ...(marks.strokes ?? []).map((st) => [inkOf(st.color),
      `<polyline points="${st.pts.map((v, i) => (v - (i % 2 ? vy : vx)).toFixed(2)).join(' ')}" fill="none" stroke="${inkOf(st.color)}" stroke-width="${st.w.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"/>`]),
    ...marks.texts.map((t) => [inkOf(t.color),
      `<text x="${(t.x - vx).toFixed(1)}" y="${(t.y - vy).toFixed(1)}" font-family="${xmlText(marks.font ?? 'sans-serif')}" font-size="${t.size.toFixed(1)}" text-anchor="${t.anchor}" fill="${inkOf(t.color)}" stroke="none">${xmlText(t.text)}</text>`]),
  ]
  if (!byInk) {
    return [docLayer('sheet-marks', 'Scale and north', `<g fill="${ink}">${els.map(([, e]) => e).join('')}</g>`,
      { inks: [ink], desc: `Scale bar, north arrow and legend, drawn over the plate. Ink ${ink}.` })]
  }
  // By ink, one layer per ink, so each legend sample lands under its own pen.
  // The sheet ink comes first and keeps the plain name.
  const by = new Map([[ink, []]])
  for (const [k, e] of els) {
    if (!by.has(k)) by.set(k, [])
    by.get(k).push(e)
  }
  return [...by].filter(([, list]) => list.length).map(([k, list]) => k === ink
    ? docLayer('sheet-marks', 'Scale and north', `<g fill="${k}">${list.join('')}</g>`,
      { inks: [k], desc: `Scale bar, north arrow and legend, drawn over the plate. Ink ${k}.` })
    : docLayer(`sheet-marks-${xmlId(k.replace('#', ''))}`, 'Legend', `<g fill="${k}">${list.join('')}</g>`,
      { inks: [k], desc: `The legend's marks in ink ${k}.` }))
}

/**
 * The sheet marks drawn with pens: each element goes to the pen of its ink, at
 * that pen's width, in one layer per pen. A filled block, such as a scale bar
 * segment or a legend swatch, keeps its outline and is hatched from the pen,
 * as the areas are. Text that is not in the Line font stays text: it does not
 * plot, and the plot view says so.
 */
function penMarkLayers(marks, ink, vx, vy, docLayer, { ofInk, pxPerMm, paper, cross }) {
  const inkOf = (c) => (c || ink).toLowerCase()
  const by = new Map()
  const add = (hex, el) => {
    const pen = ofInk(hex)
    if (!pen) return
    if (!by.has(pen.id)) by.set(pen.id, { pen, inks: new Set(), els: [] })
    const g = by.get(pen.id)
    g.inks.add(hex)
    g.els.push(el)
  }
  const f = (v) => v.toFixed(1)
  for (const [x, y, w, h, c] of marks.rects) {
    const hex = inkOf(c)
    const pen = ofInk(hex)
    if (!pen) continue
    const x0 = x - vx, y0 = y - vy, x1 = x0 + w, y1 = y0 + h
    let d = `M${f(x0)},${f(y0)}H${f(x1)}V${f(y1)}H${f(x0)}Z`
    const plan = penHatchPlan(hex, pen, paper, cross)
    if (plan) {
      const pitch = Math.max(0.05, plan.pitchMm * pxPerMm)
      for (let yy = y0 + pitch / 2; yy < y1; yy += pitch) d += `M${f(x0)},${f(yy)}H${f(x1)}`
      if (plan.cross) for (let xx = x0 + pitch / 2; xx < x1; xx += pitch) d += `M${f(xx)},${f(y0)}V${f(y1)}`
    }
    add(hex, `<path d="${d}"/>`)
  }
  for (const [x0, y0, x1, y1, c] of marks.lines) {
    add(inkOf(c), `<line x1="${f(x0 - vx)}" y1="${f(y0 - vy)}" x2="${f(x1 - vx)}" y2="${f(y1 - vy)}"/>`)
  }
  for (const st of marks.strokes ?? []) {
    add(inkOf(st.color), `<polyline points="${st.pts.map((v, i) => (v - (i % 2 ? vy : vx)).toFixed(2)).join(' ')}"/>`)
  }
  for (const t of marks.texts) {
    const pen = ofInk(inkOf(t.color))
    add(inkOf(t.color), `<text x="${f(t.x - vx)}" y="${f(t.y - vy)}" font-family="${xmlText(marks.font ?? 'sans-serif')}" font-size="${t.size.toFixed(1)}" text-anchor="${t.anchor}" fill="${pen?.color ?? inkOf(t.color)}" stroke="none">${xmlText(t.text)}</text>`)
  }
  return [...by.values()].map(({ pen, inks, els }) => docLayer(
    by.size === 1 ? 'sheet-marks' : `sheet-marks-${xmlId(pen.id)}`, 'Scale and north',
    `<g fill="none" stroke="${pen.color}" stroke-width="${(pen.width * pxPerMm).toFixed(3)}" stroke-linecap="round" stroke-linejoin="round">${els.join('')}</g>`,
    { inks: [...inks].slice(0, 1), penId: pen.id,
      desc: `Scale bar, north arrow and legend, drawn with ${pen.name}. Filled blocks are hatched.` }))
}

/*
 * The pen layers regrouped by ink: one top layer per ink, in the order its
 * first layer plots, and the layers of that ink inside it as sublayers. A
 * plotter driver that plots by top layer then makes one pen change per ink.
 * A sublayer loses its leading plot number, which now belongs to its ink. A
 * layer of several inks, such as a graded ramp, goes in a last group.
 */
export function inkTree(layers) {
  const by = new Map()
  for (const l of layers) {
    const head = l.slice(0, l.indexOf('>'))
    const ink = head.match(/ data-ink="([^"]+)"/)?.[1] ?? null
    const sub = l.replace(/(inkscape:label=")\d+ · /, '$1').replace(/(<title>)\d+ · /, '$1')
    if (!by.has(ink)) by.set(ink, [])
    by.get(ink).push(sub)
  }
  const inks = [...by.keys()].filter((k) => k !== null)
  if (by.has(null)) inks.push(null)
  return inks.map((ink, i) => {
    const subs = by.get(ink)
    const label = `${String(i + 1).padStart(2, '0')} · ${ink ?? 'Several inks'}`
    const id = ink ? `ink-${xmlId(ink.replace('#', ''))}` : 'ink-several'
    const desc = ink
      ? `${subs.length} ${subs.length === 1 ? 'layer' : 'layers'} in ink ${ink}. Plot them with one pen.`
      : `${subs.length} ${subs.length === 1 ? 'layer' : 'layers'} that hold more than one ink.`
    return `<g id="${id}" inkscape:groupmode="layer" inkscape:label="${xmlAttr(label)}"${ink ? ` data-ink="${ink}"` : ''} data-name="${xmlAttr(ink ?? 'Several inks')}">` +
      `<title>${xmlText(label)}</title><desc>${xmlText(desc)}</desc>${subs.join('')}</g>`
  })
}

/**
 * The SVG's layers grouped by pen: one top layer per pen, numbered with its
 * carousel slot, and the layers it draws inside it without their own numbers.
 *
 * The label is in the order a plotter driver reads: slot, ink, speed, width, then the
 * pen's name — `03 · #16161a · 10 cm/s · 0.30 mm · Fineliner 0.3 black`.
 * A driver takes the first number as the slot and the first match of each
 * unit, so a number in the pen's name must come last.
 *
 * A layer names its pen in `data-pen`. One without (the sheet marks) takes the
 * pen of its ink.
 *
 * @param {string[]} layers the pen layers, in plot order
 * A pen in `off` keeps its slot and its place in `pens`, but has no group:
 * the file leaves it out, so it can be plotted another time.
 *
 * @param {{library: object[], map?: object, slots?: object, off?: object}} pens
 * @returns {{ groups: string[], pens: Array<{pen: object, slot: number, off: boolean}>, clashes: number[], overflow: boolean }}
 */
export function penTree(layers, { library, map = {}, slots = {}, off = {} }) {
  const by = new Map()
  for (const l of layers) {
    const head = l.slice(0, l.indexOf('>'))
    const id = head.match(/ data-pen="([^"]+)"/)?.[1]
    const ink = head.match(/ data-ink="([^"]+)"/)?.[1] ?? '#000000'
    const pen = (id && library.find((q) => q.id === id)) || penOfInk(ink, map, library)
    if (!pen) continue
    const sub = l.replace(/(inkscape:label=")\d+ · /, '$1').replace(/(<title>)\d+ · /, '$1')
    if (!by.has(pen.id)) by.set(pen.id, { pen, subs: [] })
    by.get(pen.id).subs.push(sub)
  }
  // A pen switched off keeps its slot, so the others do not move when it is off.
  const { slot, clashes, overflow } = slotsOf([...by.keys()], slots)
  const order = [...by.values()].sort((a, b) => slot.get(a.pen.id) - slot.get(b.pen.id))
  return {
    groups: order.filter(({ pen }) => !off[pen.id]).map(({ pen, subs }) => {
      const label = penLabel(pen, slot.get(pen.id))
      const desc = `${subs.length} ${subs.length === 1 ? 'layer' : 'layers'} drawn with ${pen.name}: ` +
        `${pen.width.toFixed(2)} mm lines, ${pen.dot.toFixed(2)} mm taps, ${pen.speed} cm/s.`
      return `<g id="pen-${xmlId(pen.id)}" inkscape:groupmode="layer" inkscape:label="${xmlAttr(label)}" ` +
        `data-ink="${pen.color}" data-pen="${xmlAttr(pen.id)}" data-name="${xmlAttr(pen.name)}">` +
        `<title>${xmlText(label)}</title><desc>${xmlText(desc)}</desc>${subs.join('')}</g>`
    }),
    pens: order.map(({ pen }) => ({ pen, slot: slot.get(pen.id), off: !!off[pen.id] })),
    clashes, overflow,
  }
}

/** A pen layer's label, in the driver's order: slot, ink, speed, width, name. */
export function penLabel(pen, slot) {
  const speed = Number.isInteger(pen.speed) ? pen.speed : Number(pen.speed).toFixed(1)
  return `${String(slot).padStart(2, '0')} · ${pen.color} · ${speed} cm/s · ${pen.width.toFixed(2)} mm · ${pen.name}`
}

function download(content, filename, mime) {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = Object.assign(document.createElement('a'), { href: url, download: filename })
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
