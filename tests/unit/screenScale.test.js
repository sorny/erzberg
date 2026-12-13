import { describe, expect, it } from 'vitest'
import { NOMINAL_PX_PER_MM, SCREEN_KEY, currentScreen, readScreen, screenPxPerMm, writeScreen } from '../../src/utils/screenScale'

const memory = () => {
  const m = new Map()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }
}
const win = (dpr, w = 1512, h = 982) => ({ devicePixelRatio: dpr, screen: { width: w, height: h } })

describe('the screen measure', () => {
  it('uses the browser\'s guess until the screen is measured', () => {
    expect(screenPxPerMm(null, currentScreen(win(2)))).toEqual({ pxPerMm: NOMINAL_PX_PER_MM, measured: false, otherScreen: false })
  })

  it('stays true at any browser zoom, because it is kept in device pixels', () => {
    const s = memory()
    // Measured at 100 %: a 14-inch Mac shows about 5 CSS pixels per mm.
    writeScreen(5, currentScreen(win(2)), s)
    expect(JSON.parse(s.getItem(SCREEN_KEY))).toEqual({ devicePxPerMm: 10, screen: '3024x1964' })
    const saved = readScreen(s)
    expect(screenPxPerMm(saved, currentScreen(win(2))).pxPerMm).toBeCloseTo(5)
    // At 125 % zoom the browser reports a ratio of 2.5 and a smaller screen in
    // CSS pixels: the same screen, and a CSS pixel is larger.
    const zoomed = currentScreen(win(2.5, 1512 / 1.25, 982 / 1.25))
    expect(zoomed.key).toBe('3024x1964')
    expect(screenPxPerMm(saved, zoomed)).toEqual({ pxPerMm: 4, measured: true, otherScreen: false })
  })

  it('does not apply on another screen, and can be forgotten', () => {
    const s = memory()
    writeScreen(5, currentScreen(win(2)), s)
    expect(screenPxPerMm(readScreen(s), currentScreen(win(1, 1920, 1080)))).toEqual({ pxPerMm: NOMINAL_PX_PER_MM, measured: false, otherScreen: true })
    writeScreen(null, currentScreen(win(2)), s)
    expect(readScreen(s)).toBeNull()
  })
})
