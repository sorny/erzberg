import { describe, expect, it } from 'vitest'
import { drawInkSheet, parseInkSheet, splitPasses, subpaths } from '../../src/utils/inkSheet'
import { multipassRuns } from '../../src/utils/penRoute'

const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50" width="100mm" height="50mm">` +
  `<metadata><path d="M0,0L9,9"/></metadata><rect width="100%" height="100%" fill="#ffffff"/>${body}</svg>`

describe('the ink sheet', () => {
  it('reads every stroke a pen draws, in plot order, with the ink and width of its group', () => {
    const { strokes, viewBox, skipped } = parseInkSheet(svg(
      '<g id="pen-a"><title>01 · a</title><g fill="none" stroke="#101014" stroke-width="0.5">' +
        '<path d="M1,1L10,1M1,2L10,2Z"/><polyline points="0,0 5,5 9,0"/></g></g>' +
      '<g stroke="#C8202C" stroke-width="0.4"><line x1="0" y1="0" x2="3" y2="4"/>' +
        '<path d="M5,5h0M6,6h0" stroke-width="0.3"/></g>' +
      '<g fill="#000"><circle cx="1" cy="1" r="1"/><text>no</text></g>'))
    expect(viewBox).toEqual([0, 0, 100, 50])
    expect(strokes.map((s) => [s.color, s.width, s.tap, s.closed])).toEqual([
      ['#101014', 0.5, false, false],
      ['#101014', 0.5, false, true],
      ['#101014', 0.5, false, false],
      ['#c8202c', 0.4, false, false],
      ['#c8202c', 0.3, true, false],
      ['#c8202c', 0.3, true, false],
    ])
    expect(strokes[2].pts).toEqual([0, 0, 5, 5, 9, 0])
    // The circle and the text are not pen strokes, and the metadata is not drawn.
    expect(skipped).toBe(2)
  })

  it('reads the path commands the exporter writes', () => {
    expect(subpaths('M1,2L3,4L5,6ZM7,8h0M0,0H4V3')).toEqual([
      { pts: [1, 2, 3, 4, 5, 6], closed: true },
      { pts: [7, 8, 7, 8], closed: false },
      { pts: [0, 0, 4, 0, 4, 3], closed: false },
    ])
  })

  it('counts the passes the exporter drew, so each one darkens the ink', () => {
    const run = { pts: [0, 0, 5, 0, 5, 5, 9, 9] }
    for (const n of [1, 2, 3, 4]) {
      const [out] = multipassRuns([run], n)
      expect(splitPasses(out.pts)).toEqual({ first: run.pts, passes: n })
    }
    // A stroke that turns back once but does not repeat is one pass.
    expect(splitPasses([0, 0, 5, 0, 0, 0, 0, 7]).passes).toBe(1)
    const two = parseInkSheet(svg(`<g stroke="#000" stroke-width="1"><polyline points="${multipassRuns([run], 2)[0].pts.join(' ')}"/></g>`))
    expect(two.strokes[0]).toMatchObject({ pts: run.pts, passes: 2 })
  })

  it('draws each stroke on its own, and each pass again', () => {
    const calls = []
    const props = {}
    const ctx = new Proxy({}, {
      get: (_, k) => (k in props ? props[k] : (...a) => calls.push([k, ...a])),
      set: (_, k, v) => { props[k] = v; if (k === 'globalCompositeOperation') calls.push(['mode', v]); return true },
    })
    const sheet = parseInkSheet(svg('<g stroke="#000" stroke-width="1"><path d="M0,0L9,0M0,0L0,9M50,50h0"/>' +
      `<polyline points="${multipassRuns([{ pts: [0, 0, 5, 5] }], 3)[0].pts.join(' ')}"/></g>`))
    expect(drawInkSheet(ctx, sheet, { scale: 2, x: 0, y: 0, multiply: true })).toBe(4)
    expect(calls).toContainEqual(['mode', 'multiply'])
    expect(calls.filter(([k]) => k === 'stroke')).toHaveLength(2 + 3)
    expect(calls.filter(([k]) => k === 'arc')).toHaveLength(1)
    // Outside the visible part nothing is drawn.
    expect(drawInkSheet(ctx, sheet, { scale: 2, x: 0, y: 0, multiply: true, view: [60, 60, 90, 90] })).toBe(0)
  })
})
