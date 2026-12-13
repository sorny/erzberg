/**
 * The screen's real scale, so the plot view's 1:1 shows the sheet at its true
 * size.
 *
 * The browser assumes 96 CSS pixels per inch, which few screens have: on a Mac
 * display, 1:1 by that guess is often a quarter too small or too large. The
 * person measures the screen once with a ruler or a bank card (ScreenMeasure).
 *
 * The measure is stored in device pixels per mm, not CSS pixels. A browser zoom
 * changes how many device pixels one CSS pixel covers, and the browser reports
 * that as `devicePixelRatio`, so a measure in device pixels stays true at any
 * zoom. It is kept with the size of the screen it was taken on: on another
 * screen it does not apply. Like the plotter profile, it belongs to the
 * person's machine and lives in localStorage, not in a plate.
 */

export const SCREEN_KEY = 'erzberg.screen.v1'

/** CSS pixels per mm at the browser's nominal 96 pixels per inch. */
export const NOMINAL_PX_PER_MM = 96 / 25.4

/** The range of the measure, in CSS pixels per mm at 100 % zoom. */
export const MEASURE_MIN = 2
export const MEASURE_MAX = 10

/** The screen as the browser reports it, in device pixels. */
export function currentScreen(win = globalThis.window) {
  const dpr = win?.devicePixelRatio || 1
  const s = win?.screen
  return {
    dpr,
    key: s ? `${Math.round(s.width * dpr)}x${Math.round(s.height * dpr)}` : 'unknown',
  }
}

/** The stored measure, or null. */
export function readScreen(storage = globalThis.localStorage) {
  try {
    const raw = JSON.parse(storage?.getItem(SCREEN_KEY) ?? 'null')
    if (raw && Number.isFinite(raw.devicePxPerMm) && raw.devicePxPerMm > 0 && typeof raw.screen === 'string') {
      return { devicePxPerMm: raw.devicePxPerMm, screen: raw.screen }
    }
  } catch { /* no measure */ }
  return null
}

/**
 * Store a measure taken now, in CSS pixels per mm, or forget it with null.
 * False when the browser refuses.
 */
export function writeScreen(cssPxPerMm, screen = currentScreen(), storage = globalThis.localStorage) {
  try {
    if (cssPxPerMm == null) storage.removeItem(SCREEN_KEY)
    else storage.setItem(SCREEN_KEY, JSON.stringify({ devicePxPerMm: cssPxPerMm * screen.dpr, screen: screen.key }))
    return true
  } catch { return false }
}

/**
 * CSS pixels per mm for 1:1 now.
 *
 * @returns {{pxPerMm: number, measured: boolean, otherScreen: boolean}}
 *   `measured` when a measure of this screen applies; `otherScreen` when there
 *   is a measure, but of another screen, so the nominal scale is used
 */
export function screenPxPerMm(saved, screen = currentScreen()) {
  if (!saved) return { pxPerMm: NOMINAL_PX_PER_MM, measured: false, otherScreen: false }
  if (saved.screen !== screen.key) return { pxPerMm: NOMINAL_PX_PER_MM, measured: false, otherScreen: true }
  return { pxPerMm: saved.devicePxPerMm / screen.dpr, measured: true, otherScreen: false }
}
