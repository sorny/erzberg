import { describe, expect, it } from 'vitest'
import { PAPER_SIZES, marginFraction, marginMm, sheetKeys, sheetOf } from '../../src/utils/frame'
import { DEFAULT_PLOTTER, readPlotter, sanitizePlotter, writePlotter } from '../../src/utils/plotterProfile'
import { DEFAULT_PENS, penOfLayer } from '../../src/utils/penLibrary'

const memory = () => {
  const m = new Map()
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }
}

describe('the sheet', () => {
  it('is the canvas shape without a paper frame', () => {
    expect(sheetOf({ showFrame: false, plotWidthMm: 297 }, 2)).toEqual({ id: 'canvas', w: 297, h: 148.5 })
  })

  it('names A3 portrait from the ISO shape and a 297 mm width', () => {
    const s = sheetOf({ showFrame: true, framePaper: 'iso', frameLandscape: false, plotWidthMm: 297 })
    expect(s.id).toBe('a3')
    expect(s.h).toBeCloseTo(420, 0)
  })

  it('names A4 landscape from the same shape turned and the long side as width', () => {
    const keys = sheetKeys('a4', true)
    expect(keys).toEqual({ showFrame: true, framePaper: 'iso', plotWidthMm: 297 })
    const s = sheetOf({ ...keys, frameLandscape: true })
    expect(s.id).toBe('a4')
    expect(s.h).toBeCloseTo(210, 0)
  })

  it('gives US Letter its own shape, and a width that matches no size is custom', () => {
    const s = sheetOf({ ...sheetKeys('letter', false), frameLandscape: false })
    expect(s.id).toBe('letter')
    expect(s.h).toBeCloseTo(279.4, 1)
    expect(sheetOf({ showFrame: true, framePaper: 'iso', plotWidthMm: 250 }).id).toBe('custom')
  })

  it('turns the margin between millimetres and the fraction the frame stores', () => {
    const a4 = sheetOf({ ...sheetKeys('a4', false), frameLandscape: false })
    const f = marginFraction(15, a4)
    expect(f).toBeCloseTo(15 / 210, 6)
    expect(marginMm({ frameMargin: f }, a4)).toBeCloseTo(15, 6)
    // The frame holds at most a quarter of the shorter side.
    expect(marginFraction(500, a4)).toBe(0.25)
  })

  it('lists every size short side first', () => {
    for (const s of PAPER_SIZES) expect(s.short).toBeLessThan(s.long)
  })
})

describe('the plotter profile', () => {
  it('opens on typical values, not a person\'s measured plotter', () => {
    expect(readPlotter(memory())).toEqual({ ...DEFAULT_PLOTTER })
    expect(DEFAULT_PLOTTER).toEqual({ name: 'Pen plotter', downSpeed: 100, upSpeed: 400, liftSeconds: 0.1 })
  })

  it('keeps what was stored, in range', () => {
    const store = memory()
    writePlotter({ name: 'Mine', upSpeed: 5000, liftSeconds: 0.2, downSpeed: 'x' }, store)
    expect(readPlotter(store)).toEqual({ name: 'Mine', upSpeed: 1000, liftSeconds: 0.2, downSpeed: DEFAULT_PLOTTER.downSpeed })
  })

  it('cleans a broken entry', () => {
    expect(sanitizePlotter(null)).toEqual({ ...DEFAULT_PLOTTER })
  })
})

describe('the pen of a layer', () => {
  it('takes a pen set for the layer, else the pen of its ink', () => {
    const stabilo = DEFAULT_PENS.find((p) => p.id === 'felt-08')
    expect(penOfLayer('lines', '#000000', {}, DEFAULT_PENS).id).toBe(DEFAULT_PENS[0].id)
    expect(penOfLayer('lines', '#000000', { 'layer:lines': stabilo.id }, DEFAULT_PENS).id).toBe(stabilo.id)
    expect(penOfLayer('lines', '#000000', {}, [])).toBeNull()
  })
})
