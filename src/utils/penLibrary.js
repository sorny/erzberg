/**
 * The pen library: the real pens a plot is drawn with.
 *
 * A pen is what it leaves on paper, measured on the plotter, not read off the
 * barrel:
 *
 *  - `width`  the line width on paper, in mm;
 *  - `dot`    the diameter of one tap, in mm;
 *  - `speed`  the pen-down speed that draws clean, in cm/s;
 *  - `solid`  the nominal coverage at which hatching with the pen looks solid,
 *             or null when it was not measured.
 *
 * The library belongs to the person, not to a plate, so it is stored apart
 * from the session, in the browser. The repository ships only a generic
 * starting library; a person's measured pens travel as a setup file
 * (utils/plotterSetup.js), which they export and import.
 */
import { hexToRgb } from './colorUtils'

export const PENS_KEY = 'erzberg.pens.v1'

/** A carousel of eight slots. Layer N goes in slot 1 + (N − 1) mod 8. */
export const PEN_SLOTS = 8

/** The range of the solid point the editor offers. */
export const SOLID_MIN = 0.1
export const SOLID_MAX = 2

/**
 * The starting library: common pens with typical values, none measured. Line
 * and tap are the nib size; a felt tip is drawn faster. Measure your own pens
 * and replace these, or import your setup file.
 */
export const DEFAULT_PENS = [
  { id: 'fineliner-03', name: 'Fineliner 0.3 black', color: '#16161a', width: 0.3, dot: 0.3, speed: 10, solid: null, measured: false },
  { id: 'fineliner-05', name: 'Fineliner 0.5 black', color: '#16161a', width: 0.5, dot: 0.5, speed: 10, solid: null, measured: false },
  { id: 'felt-08', name: 'Felt tip 0.8 black', color: '#1b1b1f', width: 0.8, dot: 0.8, speed: 30, solid: null, measured: false },
  { id: 'fineliner-03-red', name: 'Fineliner 0.3 red', color: '#c8202c', width: 0.3, dot: 0.3, speed: 10, solid: null, measured: false },
  { id: 'fineliner-03-green', name: 'Fineliner 0.3 green', color: '#1a8a3e', width: 0.3, dot: 0.3, speed: 10, solid: null, measured: false },
  { id: 'fineliner-03-blue', name: 'Fineliner 0.3 blue', color: '#1f44a8', width: 0.3, dot: 0.3, speed: 10, solid: null, measured: false },
]

const clamp = (v, lo, hi, fallback = lo) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback
}

let counter = 0

/** A new pen, with values a plotter can use. */
export function newPen(overrides = {}) {
  counter += 1
  return sanitizePen({
    id: `pen-${Date.now().toString(36)}-${counter}`,
    name: 'New pen', color: '#16181c', width: 0.3, dot: 0.3, speed: 10, solid: null, measured: false,
    ...overrides,
  })
}

/** A pen as the editor may store it: every number inside a range the plotter can use. */
export function sanitizePen(pen) {
  return {
    id: typeof pen?.id === 'string' && pen.id ? pen.id : `pen-${Date.now().toString(36)}-${++counter}`,
    name: String(pen?.name ?? '').slice(0, 60) || 'Pen',
    color: /^#[0-9a-f]{6}$/i.test(pen?.color ?? '') ? pen.color.toLowerCase() : '#16181c',
    width: clamp(pen?.width, 0.05, 3, 0.3),
    dot: clamp(pen?.dot ?? pen?.width, 0.05, 3, 0.3),
    speed: clamp(pen?.speed, 1, 60, 10),
    solid: Number.isFinite(pen?.solid) && pen.solid > 0 ? clamp(pen.solid, SOLID_MIN, SOLID_MAX) : null,
    measured: !!pen?.measured,
  }
}

/** The library as stored, or the starting library when there is none or it cannot be read. */
export function readPens(storage = globalThis.localStorage) {
  try {
    const list = JSON.parse(storage?.getItem(PENS_KEY) ?? 'null')
    if (Array.isArray(list) && list.length > 0) return list.map(sanitizePen)
  } catch { /* fall through to the defaults */ }
  return DEFAULT_PENS.map((p) => ({ ...p }))
}

/** Store the library. False when the browser refuses. */
export function writePens(list, storage = globalThis.localStorage) {
  try { storage.setItem(PENS_KEY, JSON.stringify(list)); return true } catch { return false }
}

/* ─── Colour ─────────────────────────────────────────────────────────────── */

function lab(hex) {
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  const [r, g, b] = hexToRgb(hex || '#000000').map(lin)
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116)
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))]
}

/** The distance of two inks in CIE Lab (ΔE 1976). */
export function inkDistance(a, b) {
  const p = lab(a), q = lab(b)
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
}

/** Inks closer than this in ΔE count as one colour when a pen is chosen. */
const SAME_INK = 10

/**
 * The pen whose ink is nearest to `hex`. Pens within `SAME_INK` of the nearest
 * count as one colour, and the first of them in the library wins: four black
 * fineliners differ by a few ΔE, and that difference must not decide which one
 * draws a blue area. So the library order is the preference.
 */
export function nearestPen(hex, pens) {
  if (!pens?.length) return null
  const d = pens.map((p) => inkDistance(hex, p.color))
  const best = Math.min(...d)
  return pens[d.findIndex((v) => v <= best + SAME_INK)]
}

/**
 * The pen an ink plots with: the one mapped to it, else the nearest by colour.
 * A mapping to a pen no longer in the library falls back to the nearest too.
 */
export function penOfInk(hex, map, pens) {
  const id = map?.[String(hex).toLowerCase()]
  return (id && pens.find((p) => p.id === id)) || nearestPen(hex, pens)
}

/**
 * The pen a drawn layer plots with. A layer in many colours is one pen, set by
 * hand under `layer:<id>`; any other layer plots with the pen of its ink.
 */
export function penOfLayer(layerId, hex, map, pens) {
  if (!pens?.length) return null
  const id = map?.[`layer:${layerId}`]
  return (id && pens.find((p) => p.id === id)) || penOfInk(hex, map, pens)
}

/**
 * The carousel slot of each pen in use.
 *
 * A slot the person set is kept. The other pens take the free slots, in the
 * order they first plot. Past eight pens the slots wrap around, so a ninth pen
 * shares a slot with the first: the plot then needs a pen change by hand.
 *
 * @param {string[]} ids   pen ids, in plot order, without repeats
 * @param {Object<string, number>} chosen  pen id → slot, as set in the plot view
 * @returns {{ slot: Map<string, number>, clashes: number[], overflow: boolean }}
 */
export function slotsOf(ids, chosen = {}) {
  const slot = new Map()
  const used = new Map()
  for (const id of ids) {
    const s = Math.round(Number(chosen?.[id]))
    if (s >= 1 && s <= PEN_SLOTS) {
      slot.set(id, s)
      used.set(s, (used.get(s) ?? 0) + 1)
    }
  }
  let next = 1
  for (const id of ids) {
    if (slot.has(id)) continue
    while (next <= PEN_SLOTS && used.has(next)) next++
    // Past the carousel: the next number, which wraps to a used slot.
    const s = next <= PEN_SLOTS ? next : PEN_SLOTS + slot.size + 1
    slot.set(id, s)
    used.set(s, (used.get(s) ?? 0) + 1)
    next++
  }
  const wrapped = (s) => 1 + ((s - 1) % PEN_SLOTS)
  const perSlot = new Map()
  for (const s of slot.values()) perSlot.set(wrapped(s), (perSlot.get(wrapped(s)) ?? 0) + 1)
  const clashes = [...perSlot.entries()].filter(([, n]) => n > 1).map(([s]) => s).sort((a, b) => a - b)
  return { slot, clashes, overflow: ids.length > PEN_SLOTS }
}

/* ─── Coverage ───────────────────────────────────────────────────────────── */

/**
 * R(n) of a pen that looks solid at nominal coverage s: nominal to real
 * coverage: a cubic in x = n / s with slope 1 at
 * 0 (single lines cover their measured width), R(s) = 1 and slope 0 there.
 * Without a solid point, R(n) = n up to 1.
 */
export function penResponse(pen) {
  const s = pen?.solid
  if (!(Number.isFinite(s) && s > 0)) return (n) => Math.min(1, Math.max(0, n))
  const k = Math.min(3, Math.max(SOLID_MIN, s))
  return (n) => {
    if (n <= 0) return 0
    const x = n / k
    if (x >= 1) return 1
    return -2 * x * x * x + 3 * x * x + k * (x * x * x - 2 * x * x + x)
  }
}

/** The nominal coverage at which a pen looks solid: its solid point, or 1. */
export function solidOf(pen) {
  const s = pen?.solid
  return Number.isFinite(s) && s > 0 ? Math.min(3, Math.max(SOLID_MIN, s)) : 1
}

/**
 * The smallest nominal coverage that gives real coverage `c`. R only rises,
 * so bisection finds it, also where R is flat at 1.
 */
export function nominalFor(c, pen) {
  if (!(c > 0)) return 0
  const R = penResponse(pen)
  const top = solidOf(pen)
  if (c >= 1) return top
  let lo = 0, hi = top
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (R(mid) < c) lo = mid
    else hi = mid
  }
  return hi
}
