/**
 * The plotter: the values that belong to the machine, not to a plate.
 *
 * They were plot settings of each plate, so every plate opened with the guessed
 * defaults again, and a measured lift time had to be entered once per plate.
 * Like the pen library, the profile now belongs to the person and lives in
 * localStorage. A project or a preset does not carry it.
 *
 * The defaults are typical of a small pen plotter: a tenth of a second for a
 * pen-down and lift, 400 mm/s with the pen up and 100 mm/s with it down. With
 * pens, each pen's own speed applies instead. A person's measured values
 * travel in their setup file (utils/plotterSetup.js).
 */

export const PLOTTER_KEY = 'erzberg.plotter.v1'

export const DEFAULT_PLOTTER = Object.freeze({
  name: 'Pen plotter',
  downSpeed: 100,
  upSpeed: 400,
  liftSeconds: 0.1,
})

const num = (v, lo, hi, fallback) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback
}

/** A stored or typed profile, with every value in range. */
export function sanitizePlotter(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}
  return {
    name: typeof r.name === 'string' && r.name.trim() ? r.name.trim().slice(0, 60) : DEFAULT_PLOTTER.name,
    downSpeed: num(r.downSpeed, 10, 500, DEFAULT_PLOTTER.downSpeed),
    upSpeed: num(r.upSpeed, 50, 1000, DEFAULT_PLOTTER.upSpeed),
    liftSeconds: num(r.liftSeconds, 0, 2, DEFAULT_PLOTTER.liftSeconds),
  }
}

/** The stored profile, or the defaults. */
export function readPlotter(storage = globalThis.localStorage) {
  try {
    const raw = JSON.parse(storage?.getItem(PLOTTER_KEY) ?? 'null')
    if (raw) return sanitizePlotter(raw)
  } catch { /* fall through to the defaults */ }
  return { ...DEFAULT_PLOTTER }
}

/** Store the profile. False when the browser refuses. */
export function writePlotter(profile, storage = globalThis.localStorage) {
  try { storage.setItem(PLOTTER_KEY, JSON.stringify(sanitizePlotter(profile))); return true } catch { return false }
}
