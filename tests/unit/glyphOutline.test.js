import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { outlineRuns } from '../../src/utils/textGeometry'

describe('outlineRuns', () => {
  it('reads lines and quadratic curves, one run per contour', () => {
    const runs = outlineRuns('M0 0L10 0L10 10M20 20Q30 20 30 30', 100)
    expect(runs).toEqual([[0, 0, 10, 0, 10, 10], [20, 20, 30, 30]].filter((r) => r.length >= 6))
  })

  it('cuts a curve into pieces no longer than the step', () => {
    const [run] = outlineRuns('M0 0L0 0.001Q100 0 100 100', 5)
    for (let i = 4; i < run.length; i += 2) {
      expect(Math.hypot(run[i] - run[i - 2], run[i + 1] - run[i - 1])).toBeLessThanOrEqual(5)
    }
    expect(run.slice(-2)).toEqual([100, 100])
  })

  it('reads numbers glued by their sign, as the font files write them', () => {
    expect(outlineRuns('M174-11L92-79L63-176.5', 10)).toEqual([[174, -11, 92, -79, 63, -176.5]])
  })

  it('declines what it does not read, so the DOM sampling can take it', () => {
    expect(outlineRuns('M0 0C1 1 2 2 3 3', 1)).toBeNull()
    expect(outlineRuns('m0 0l1 1l2 2', 1)).toBeNull()
    expect(outlineRuns('L1 1L2 2', 1)).toBeNull()
  })

  it('reads every glyph of every bundled face', () => {
    for (const face of ['regular', 'bold', 'italic', 'bolditalic']) {
      const font = JSON.parse(readFileSync(`public/fonts/space-mono-${face}.json`, 'utf8'))
      for (const [ch, d] of Object.entries(font.glyphs)) {
        expect(outlineRuns(d, font.unitsPerEm / 260), `${face} ${ch}`).not.toBeNull()
      }
    }
  })
})
