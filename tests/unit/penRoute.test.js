/**
 * The pen's route, measured rather than admired.
 *
 * Reordering strokes is invisible on paper by construction — that is the whole
 * licence the optimiser operates under — so nothing about the drawing can tell
 * you whether it worked. The only evidence is the travel figure, and the only
 * way a reorder can be *wrong* is by losing a stroke, duplicating one, or
 * changing the ink laid down. Every test here is one of those four things.
 */
import { describe, expect, it } from 'vitest'
import { bridgeRuns, dedupeRuns, dropShortRuns, multipassRuns, orderRuns, plotEstimate, recommendPlot, AS_DRAWN, reloopRuns, routeStats, simplifyRuns, cleanupFor } from '../../src/utils/penRoute'
import { VIEW_DEF } from '../../src/defaults'

/** A horizontal stroke of length `len` starting at (x, y). */
const stroke = (x, y, len = 10) => ({ pts: [x, y, x + len, y] })

/** Deterministic pseudo-random strokes, so a failure is reproducible. */
function scatter(n) {
  let seed = 12345
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
  return Array.from({ length: n }, () => {
    const x = rnd() * 1000, y = rnd() * 1000
    return { pts: [x, y, x + rnd() * 30 - 15, y + rnd() * 30 - 15] }
  })
}

describe('routeStats', () => {
  it('separates the ink from the air', () => {
    // Two 10-long strokes, 90 apart end to start.
    const s = routeStats([stroke(0, 0), stroke(100, 0)])
    expect(s.ink).toBeCloseTo(20, 9)
    expect(s.travel).toBeCloseTo(90, 9)
    expect(s.strokes).toBe(2)
  })

  it('charges no travel for the first stroke', () => {
    expect(routeStats([stroke(500, 500)]).travel).toBe(0)
  })

  it('measures a polyline along its own bends', () => {
    expect(routeStats([{ pts: [0, 0, 3, 4, 3, 14] }]).ink).toBeCloseTo(15, 9)
  })
})

describe('orderRuns', () => {
  it('leaves the drawing exactly as it was, stroke for stroke', () => {
    const runs = scatter(400)
    const out = orderRuns(runs)
    expect(out).toHaveLength(runs.length)
    // Every stroke present once, whichever way round it is drawn.
    const key = ({ pts }) => {
      const a = `${pts[0].toFixed(6)},${pts[1].toFixed(6)}`
      const b = `${pts[2].toFixed(6)},${pts[3].toFixed(6)}`
      return a < b ? `${a}|${b}` : `${b}|${a}`
    }
    expect(new Set(out.map(key))).toEqual(new Set(runs.map(key)))
    // And the same ink: reversing a stroke does not change its length.
    expect(routeStats(out).ink).toBeCloseTo(routeStats(runs).ink, 6)
  })

  it('takes the same route as a plain nearest-end search, ties and grid rebuilds included', () => {
    // Strokes on a coarse lattice, so many ends sit at exactly the same
    // distance, plus a dense cluster, so the grid is rebuilt several times.
    const runs = []
    for (let i = 0; i < 300; i++) {
      const x = (i % 20) * 5, y = Math.floor(i / 20) * 5
      runs.push({ pts: i % 3 ? [x, y, x + 5, y] : [x + 5, y + 5, x, y + 5] })
    }
    for (let i = 0; i < 200; i++) runs.push({ pts: [200 + (i % 10), 200 + (i % 7), 201 + (i % 10), 200 + (i % 7)] })
    const brute = (rs) => {
      const used = new Array(rs.length).fill(false), out = []
      let px = Infinity, py = Infinity
      for (const { pts } of rs) {
        px = Math.min(px, pts[0], pts[pts.length - 2]); py = Math.min(py, pts[1], pts[pts.length - 1])
      }
      for (let k = 0; k < rs.length; k++) {
        let best = -1, bestD = Infinity
        for (let id = 0; id < 2 * rs.length; id++) {
          if (used[id >> 1]) continue
          const pts = rs[id >> 1].pts, o = id & 1 ? pts.length - 2 : 0
          const d = Math.hypot(pts[o] - px, pts[o + 1] - py)
          if (d < bestD) { bestD = d; best = id }
        }
        used[best >> 1] = true
        const pts = rs[best >> 1].pts
        const drawn = best & 1 ? [pts[2], pts[3], pts[0], pts[1]] : pts
        out.push(drawn)
        px = drawn[2]; py = drawn[3]
      }
      return out
    }
    expect(orderRuns(runs).map((r) => r.pts)).toEqual(brute(runs))
  })

  it('cuts the travel it exists to cut', () => {
    const runs = scatter(400)
    const before = routeStats(runs).travel
    const after = routeStats(orderRuns(runs)).travel
    expect(after).toBeLessThan(before * 0.35)
  })

  it('draws a stroke backwards when its tail is the nearer end', () => {
    // Three strokes on a line, the middle one written right-to-left. A route
    // that could not reverse would cross the gap twice.
    const runs = [
      { pts: [0, 0, 10, 0] },
      { pts: [40, 0, 20, 0] },
      { pts: [50, 0, 60, 0] },
    ]
    const out = orderRuns(runs)
    expect(routeStats(out).travel).toBeCloseTo(20, 6)   // 10→20, 40→50
    expect(out[1].pts).toEqual([20, 0, 40, 0])          // reversed
  })

  it('is deterministic, because a plot has to be repeatable', () => {
    const runs = scatter(200)
    expect(orderRuns(runs).map((r) => r.pts.join())).toEqual(
      orderRuns(runs).map((r) => r.pts.join()))
  })

  it('carries every other field on a stroke through untouched', () => {
    // `stroke` is the ink, and it is per run: a hypsometric layer changes colour
    // along its length, so losing it would repaint the drawing.
    const runs = [
      { pts: [0, 0, 1, 0], stroke: '#ff0000' },
      { pts: [50, 0, 51, 0], stroke: '#00ff00' },
      { pts: [9, 0, 8, 0], stroke: '#0000ff' },
    ]
    const out = orderRuns(runs)
    expect(new Set(out.map((r) => r.stroke))).toEqual(new Set(['#ff0000', '#00ff00', '#0000ff']))
  })

  it('leaves a list too short to reorder alone', () => {
    const two = [stroke(0, 0), stroke(5, 5)]
    expect(orderRuns(two)).toBe(two)
    expect(orderRuns([])).toEqual([])
  })

  it('survives strokes that all sit on one point', () => {
    // A degenerate grid — zero width and height — must not divide by zero or
    // loop forever.
    const same = Array.from({ length: 20 }, () => ({ pts: [7, 7, 7, 7] }))
    expect(orderRuns(same)).toHaveLength(20)
  })
})

describe('plotEstimate', () => {
  it('needs the one fact only the operator has', () => {
    expect(plotEstimate({ ink: 1000, travel: 500, widthPx: 1000, widthMm: 0 })).toBeNull()
    expect(plotEstimate({ ink: 1000, travel: 500, widthPx: 0, widthMm: 297 })).toBeNull()
  })

  it('converts by the sheet width and counts the lifts', () => {
    // 1 000 px across 300 mm of paper: 0.3 mm a pixel. 1 000 px of ink is 300 mm
    // at 120 mm/s — two and a half seconds — and 500 px of air is 150 mm at
    // 250 mm/s, another 0.6.
    const e = plotEstimate({ ink: 1000, travel: 500, widthPx: 1000, widthMm: 300, strokes: 0 })
    expect(e.inkMm).toBeCloseTo(300, 6)
    expect(e.travelMm).toBeCloseTo(150, 6)
    expect(e.minutes * 60).toBeCloseTo(300 / 120 + 150 / 250, 6)
  })

  it('makes the lift cost visible, because on a stipple field it is the plot', () => {
    // Forty thousand dots: the carriage has travelled almost nowhere and the
    // machine has still been running for hours.
    const dots = plotEstimate({ ink: 0, travel: 0, widthPx: 1000, widthMm: 300, strokes: 40_000 })
    expect(dots.minutes).toBeCloseTo(40_000 * 0.3 / 60, 6)
    expect(dots.minutes).toBeGreaterThan(180)
  })

  it('charges for a pen change', () => {
    const one = plotEstimate({ ink: 0, travel: 0, widthPx: 1, widthMm: 1, penChanges: 1 })
    expect(one.minutes).toBeCloseTo(0.5, 6)
  })

  it('reads the plotter speeds the panel sets', () => {
    const e = plotEstimate({ ink: 1000, travel: 500, widthPx: 1000, widthMm: 300, strokes: 10,
      downSpeed: 60, upSpeed: 500, liftSeconds: 1 })
    expect(e.minutes * 60).toBeCloseTo(300 / 60 + 150 / 500 + 10, 6)
  })

  it('leaves the plotter out of the plate: its speeds belong to the plotter profile', () => {
    expect([VIEW_DEF.plotDownSpeed, VIEW_DEF.plotUpSpeed, VIEW_DEF.plotLiftSeconds]).toEqual([undefined, undefined, undefined])
  })
})

describe('stroke clean-up', () => {
  const run = (pts, stroke = '#000') => ({ stroke, pts })

  it('simplifyRuns drops points closer than the tolerance to the line', () => {
    // A straight stroke with one 0.3 px wobble and one real 5 px corner.
    const [out] = simplifyRuns([run([0, 0, 10, 0.3, 20, 0, 30, 5, 40, 0])], 1)
    expect(out.pts).toEqual([0, 0, 20, 0, 30, 5, 40, 0])
    // Off at 0, and a two-point stroke is never touched.
    const same = [run([0, 0, 10, 0.3, 20, 0])]
    expect(simplifyRuns(same, 0)).toBe(same)
    expect(simplifyRuns([run([0, 0, 5, 5])], 10)[0].pts).toEqual([0, 0, 5, 5])
  })

  it('simplifyRuns keeps a closed loop closed', () => {
    const square = [0, 0, 10, 0, 10, 10, 0, 10, 0, 0]
    const [out] = simplifyRuns([run(square)], 0.5)
    expect(out.pts.slice(0, 2)).toEqual([0, 0])
    expect(out.pts.slice(-2)).toEqual([0, 0])
    expect(out.pts.length).toBe(square.length)
  })

  it('dropShortRuns leaves out strokes below the length and counts them', () => {
    const { runs, dropped } = dropShortRuns([run([0, 0, 1, 0]), run([0, 0, 3, 4]), run([0, 0, 0, 0.5, 0, 1])], 2)
    expect(dropped).toBe(2)
    expect(runs.map((r) => r.pts)).toEqual([[0, 0, 3, 4]])
    expect(dropShortRuns([run([0, 0, 1, 0])], 0).dropped).toBe(0)
  })

  it('bridgeRuns joins near ends of the same ink, and only those', () => {
    const { runs, joined } = bridgeRuns([
      run([0, 0, 10, 0]),
      run([10.4, 0, 20, 0]),          // 0.4 from the last end: joined
      run([20.2, 0, 30, 0], '#f00'),  // near, but another ink: not joined
      run([50, 0, 60, 0], '#f00'),    // far: not joined
    ], 0.5)
    expect(joined).toBe(1)
    expect(runs.map((r) => r.pts)).toEqual([[0, 0, 10, 0, 10.4, 0, 20, 0], [20.2, 0, 30, 0], [50, 0, 60, 0]])
  })

  it('bridgeRuns does not change the strokes it was given', () => {
    const input = [run([0, 0, 1, 0]), run([1, 0, 2, 0])]
    bridgeRuns(input, 1)
    expect(input[0].pts).toEqual([0, 0, 1, 0])
  })
})

describe('reloopRuns', () => {
  // A square loop written from its top-left corner, and a pen that ends at its
  // bottom-right: entered there, the loop costs no travel.
  const square = { stroke: '#000', pts: [0, 0, 10, 0, 10, 10, 0, 10, 0, 0] }
  const lead = { stroke: '#000', pts: [20, 20, 11, 11] }

  it('enters a closed stroke at the vertex nearest the pen', () => {
    const [, loop] = reloopRuns([lead, square], 1)
    expect(loop.pts.slice(0, 2)).toEqual([10, 10])
    expect(loop.pts.slice(-2)).toEqual([10, 10])
    expect(routeStats(reloopRuns([lead, square], 1)).travel).toBeLessThan(routeStats([lead, square]).travel)
  })

  it('draws the same loop, and leaves open strokes alone', () => {
    const [, loop] = reloopRuns([lead, square], 1)
    expect(routeStats([loop]).ink).toBeCloseTo(routeStats([square]).ink, 9)
    const open = { stroke: '#000', pts: [0, 0, 10, 0, 10, 10] }
    expect(reloopRuns([lead, open], 1)[1]).toBe(open)
  })
})

describe('AS_DRAWN', () => {
  it('turns off every value recommendPlot sets, except the hatch pitch', () => {
    const keys = Object.keys(recommendPlot({ penMm: 0.3 })).filter((k) => k !== 'plotHatchPitch')
    for (const k of keys) expect(AS_DRAWN[k], k).toBe(k === 'plotPenOrder' ? false : 0)
    expect(AS_DRAWN.plotPasses).toBe(1)
  })
})

describe('recommendPlot', () => {
  it('scales the clean-up with the pen tip', () => {
    expect(recommendPlot({ penMm: 0.3 })).toEqual({
      plotPenOrder: true, plotSimplifyMm: 0.05, plotJoinGapMm: 0.3, plotMinLengthMm: 0.3, plotDedupeMm: 0.15, plotHatchPitch: 0.3,
    })
    // Two round pen ends one line width apart already touch: the join gap is the width.
    expect(recommendPlot({ penMm: 0.8 }).plotJoinGapMm).toBe(0.8)
  })

  it('fits each pen on its own, and decides strays from the layer\'s own strokes', () => {
    expect(cleanupFor(0.3)).toMatchObject({ simplifyMm: 0.05, joinGapMm: 0.3, dedupeMm: 0.15, minLengthMm: 0.3 })
    expect(cleanupFor(0.6)).toMatchObject({ simplifyMm: 0.1, joinGapMm: 0.6, dedupeMm: 0.3, minLengthMm: 0.6 })
    const ticks = Array.from({ length: 100 }, (_, i) => (i < 90 ? 0.2 : 1))
    expect(cleanupFor(0.3, ticks).minLengthMm).toBe(0)
  })

  it('keeps short strokes when they are the drawing', () => {
    // Hachures: most of the ink is in ticks shorter than the pen.
    const ticks = Array.from({ length: 100 }, (_, i) => (i < 90 ? 0.2 : 1))
    expect(recommendPlot({ penMm: 0.3, lengthsMm: ticks }).plotMinLengthMm).toBe(0)
    // Contours: many short blips, but almost none of the ink.
    const strays = Array.from({ length: 100 }, (_, i) => (i < 40 ? 0.1 : 5))
    expect(recommendPlot({ penMm: 0.3, lengthsMm: strays }).plotMinLengthMm).toBe(0.3)
  })
})

describe('dedupeRuns', () => {
  const line = (pts) => ({ stroke: '#000', pts })
  it('removes a stroke drawn twice, and keeps the one before it', () => {
    const a = line([0, 0, 100, 0]), b = line([100, 0.2, 0, 0.2])
    const { runs, removed } = dedupeRuns([a, b], 1)
    expect(runs).toHaveLength(1)
    expect(routeStats(runs).ink).toBeCloseTo(100, 6)
    expect(removed).toBeCloseTo(100, 0)
  })

  it('cuts only the shared part of a stroke', () => {
    // b runs along a for 50 and then leaves it.
    const a = line([0, 0, 50, 0]), b = line([0, 0, 50, 0, 50, 50])
    const { runs } = dedupeRuns([a, b], 1)
    const ink = routeStats(runs).ink
    expect(ink).toBeGreaterThan(98)
    expect(ink).toBeLessThan(103)
  })

  it('does not cut a line where another crosses it', () => {
    const a = line([0, 50, 100, 50]), b = line([50, 0, 50, 100])
    expect(dedupeRuns([a, b], 1).runs).toHaveLength(2)
  })

  it('leaves a short shared stretch inside a stroke, which would cost a lift', () => {
    const a = line([40, 0, 42, 0]), b = line([0, 0.2, 100, 0.2])
    expect(dedupeRuns([a, b], 1, 10).runs).toHaveLength(2)
    expect(dedupeRuns([a, b], 1, 10).runs[1].pts).toEqual(b.pts)
  })

  it('does not cut pieces that meet end to end, or a closed loop', () => {
    const pieces = [line([0, 0, 10, 0]), line([10, 0, 20, 0]), line([20, 0, 30, 0])]
    expect(routeStats(dedupeRuns(pieces, 1).runs).ink).toBeCloseTo(30, 6)
    const loop = line([0, 0, 10, 0, 10, 10, 0, 10, 0, 0])
    expect(dedupeRuns([loop], 1).runs[0].pts).toEqual(loop.pts)
  })
})

describe('multipassRuns', () => {
  it('draws each stroke back and forth with the pen down', () => {
    const [run] = multipassRuns([{ stroke: '#000', pts: [0, 0, 10, 0] }], 3)
    expect(run.pts).toEqual([0, 0, 10, 0, 0, 0, 10, 0])
    expect(multipassRuns([{ pts: [0, 0, 1, 1] }], 1)[0].pts).toEqual([0, 0, 1, 1])
  })
})

describe('one route per pen', () => {
  const stroke = (x, y) => ({ pts: [x, y, x + 10, y] })

  it('starts where the pen stopped, not at the corner', () => {
    const runs = [stroke(0, 0), stroke(100, 0), stroke(200, 0)]
    // From the far end, the far stroke comes first, drawn backwards.
    const out = orderRuns(runs, { x: 220, y: 0 })
    expect(out[0].pts).toEqual([210, 0, 200, 0])
    // A single stroke is turned to start at the nearer end.
    expect(orderRuns([stroke(0, 0)], { x: 20, y: 0 })[0].pts).toEqual([10, 0, 0, 0])
  })

  it('drops a line that an earlier layer of the same pen drew', () => {
    const grid = new Map()
    const first = dedupeRuns([{ pts: [0, 0, 100, 0] }], 1, 1, grid)
    expect(first.removed).toBe(0)
    const second = dedupeRuns([{ pts: [0, 0.2, 100, 0.2] }], 1, 1, grid)
    expect(second.runs).toHaveLength(0)
    // Without the shared grid the second layer keeps its line.
    expect(dedupeRuns([{ pts: [0, 0.2, 100, 0.2] }], 1, 1).runs).toHaveLength(1)
  })
})
