import { describe, expect, it } from 'vitest'
import {
  DEFAULT_PENS, PENS_KEY, nearestPen, nominalFor, penOfInk, penResponse, readPens, sanitizePen, slotsOf, writePens,
} from '../../src/utils/penLibrary'
import { penHatchPlan } from '../../src/utils/hatchFill'
import { penLabel, penTree } from '../../src/utils/svgExport'

const memory = () => {
  const m = new Map()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }
}
// A measured pen, as a person's library holds it: the starting pens are not measured.
const iso03 = { id: 'black-03', name: 'Black 0.3', color: '#101014', width: 0.3, dot: 0.33, speed: 10, solid: 0.9, measured: true }

describe('the pen library', () => {
  it('starts with the generic pens, and reads back what it stored', () => {
    const s = memory()
    expect(readPens(s).map((p) => p.id)).toEqual(DEFAULT_PENS.map((p) => p.id))
    writePens([{ id: 'red', name: 'Red', color: '#CC0000', width: 0.4, speed: 20 }], s)
    const [red] = readPens(s)
    expect(red).toMatchObject({ id: 'red', color: '#cc0000', width: 0.4, dot: 0.4, speed: 20, solid: null })
    expect(s.getItem(PENS_KEY)).toContain('Red')
  })

  it('ships no measured pen: a person\'s pens come from their setup file', () => {
    expect(DEFAULT_PENS.every((p) => !p.measured && p.solid == null)).toBe(true)
    // A stored library is the person's own, and the starting pens do not join it.
    const s = memory()
    writePens([iso03], s)
    expect(readPens(s).map((p) => p.id)).toEqual(['black-03'])
  })

  it('maps red, green and blue inks to the coloured starting pens', () => {
    expect(nearestPen('#ff0000', DEFAULT_PENS).id).toBe('fineliner-03-red')
    expect(nearestPen('#00a000', DEFAULT_PENS).id).toBe('fineliner-03-green')
    expect(nearestPen('#0000ff', DEFAULT_PENS).id).toBe('fineliner-03-blue')
    expect(nearestPen('#000000', DEFAULT_PENS).id).toBe('fineliner-03')
  })

  it('keeps every number in a range the plotter can use', () => {
    const p = sanitizePen({ name: '', color: 'blue', width: -1, dot: 9, speed: 500, solid: 7 })
    expect(p).toMatchObject({ name: 'Pen', color: '#16181c', width: 0.05, dot: 3, speed: 60, solid: 2 })
  })

  it('maps an ink to the nearest pen, and a set pen wins', () => {
    const pens = [iso03, { ...iso03, id: 'felt', color: '#1b1b1f', width: 0.8 }, { ...iso03, id: 'red', name: 'Red', color: '#d01010' }]
    expect(nearestPen('#000000', pens).id).toBe('black-03')
    expect(nearestPen('#ff3020', pens).id).toBe('red')
    expect(penOfInk('#000000', { '#000000': 'felt' }, pens).id).toBe('felt')
    // A pen no longer in the library falls back to the nearest.
    expect(penOfInk('#000000', { '#000000': 'gone' }, pens).id).toBe('black-03')
  })
})

describe('slots', () => {
  it('gives free slots in plot order and keeps the ones that are set', () => {
    const { slot, clashes, overflow } = slotsOf(['a', 'b', 'c'], { b: 1 })
    expect([slot.get('a'), slot.get('b'), slot.get('c')]).toEqual([2, 1, 3])
    expect(clashes).toEqual([])
    expect(overflow).toBe(false)
  })
  it('says when two pens share a slot or the carousel is full', () => {
    expect(slotsOf(['a', 'b'], { a: 4, b: 4 }).clashes).toEqual([4])
    const nine = slotsOf(['1', '2', '3', '4', '5', '6', '7', '8', '9'])
    expect(nine.overflow).toBe(true)
    expect(nine.clashes).toEqual([1])
  })
})

describe('the pen response', () => {
  it('rises from the measured width to solid black at the solid point', () => {
    const R = penResponse(iso03)
    expect(R(0)).toBe(0)
    expect(R(0.9)).toBe(1)
    expect(R(0.45)).toBeGreaterThan(0.45)
    expect(nominalFor(1, iso03)).toBeCloseTo(0.9, 6)
    expect(R(nominalFor(0.5, iso03))).toBeCloseTo(0.5, 4)
  })
  it('is the identity for a pen without a solid point', () => {
    expect(nominalFor(0.4, { solid: null })).toBeCloseTo(0.4, 6)
  })
})

describe('hatch from the pen', () => {
  it('draws an area in the pen\'s own ink at the solid point, in one direction', () => {
    const plan = penHatchPlan(iso03.color, iso03, '#ffffff')
    expect(plan.cross).toBe(false)
    expect(plan.pitchMm).toBeCloseTo(0.3 / 0.9, 4)
  })
  it('hatches a lighter tint more openly, and crosses the dark half', () => {
    const mid = penHatchPlan('#777777', iso03, '#ffffff')
    const light = penHatchPlan('#cccccc', iso03, '#ffffff')
    expect(light.cross).toBe(false)
    expect(light.pitchMm).toBeGreaterThan(1)
    expect(mid.cross).toBe(true)
    expect(mid.tone).toBeGreaterThan(0.5)
    expect(penHatchPlan('#777777', iso03, '#ffffff', 'never').cross).toBe(false)
  })
  it('leaves the paper colour and a pen as light as the paper unhatched', () => {
    expect(penHatchPlan('#ffffff', iso03, '#ffffff')).toBeNull()
    expect(penHatchPlan('#000000', { ...iso03, color: '#ffffff' }, '#ffffff')).toBeNull()
  })
})

describe('the pen tree', () => {
  const layer = (no, name, ink, pen) =>
    `<g id="layer-${name}" inkscape:groupmode="layer" inkscape:label="${no} · ${name} · ${ink}"` +
    ` data-ink="${ink}"${pen ? ` data-pen="${pen}"` : ''} data-name="${name}"><title>${no} · ${name}</title><path d="M0 0L1 1"/></g>`
  const library = [iso03, { ...iso03, id: 'red', name: 'Red 0.5', color: '#d01010', width: 0.5, speed: 15 }]

  it('makes one top layer per pen, numbered with its slot, in label order', () => {
    const { groups, pens } = penTree([
      layer('01', 'Contours', '#000000', 'black-03'), layer('02', 'Rivers', '#ff0000', 'red'),
      layer('03', 'Marks', '#000000', null),
    ], { library, slots: { red: 1 } })
    const labels = groups.map((g) => g.match(/inkscape:label="([^"]+)"/)[1])
    expect(labels).toEqual(['01 · #d01010 · 15 cm/s · 0.50 mm · Red 0.5', '02 · #101014 · 10 cm/s · 0.30 mm · Black 0.3'])
    expect(pens.map((p) => p.slot)).toEqual([1, 2])
    // The sheet marks had no pen and joined the black pen by their ink.
    expect(groups[1]).toContain('inkscape:label="Marks · #000000"')
    expect(groups[1]).toContain('inkscape:label="Contours · #000000"')
  })

  it('writes labels that read as slot, speed and width', () => {
    const label = penLabel({ ...iso03, name: 'Fineliner 0.3 mm 25 cm/s' }, 3)
    // A driver's reading: the first number, then a number before each unit.
    expect(label.match(/\d+/)[0]).toBe('03')
    expect(label.match(/(\d+(?:\.\d+)?)\s*cm\/s(?![\w/])/)[1]).toBe('10')
    expect(label.match(/(\d+(?:\.\d+)?)\s*mm(?![\w/])/)[1]).toBe('0.30')
  })
})
