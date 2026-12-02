/**
 * The wireframe's edge split. Drawn once each, the shared edges at the blended
 * opacity and the rest at the plain one, must cover exactly the edges the
 * triangles have, so the picture matches the plain wireframe.
 */
import { describe, it, expect } from 'vitest'
import { meshEdges } from '../../src/utils/meshEdges'

/** Quads as buildSurfaceGeometry writes them: (tl, bl, tr) and (tr, bl, br). */
function grid(rows, cols, skip = () => false) {
  const out = []
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      if (skip(r, c)) continue
      const tl = r * cols + c, tr = tl + 1, bl = tl + cols, br = bl + 1
      out.push(tl, bl, tr, tr, bl, br)
    }
  }
  return new Uint32Array(out)
}

/** Every triangle edge, counted by its unordered pair. */
function naive(indices) {
  const m = new Map()
  for (let t = 0; t < indices.length; t += 3) {
    for (let e = 0; e < 3; e++) {
      const a = indices[t + e], b = indices[t + (e + 1) % 3]
      const k = `${Math.min(a, b)}-${Math.max(a, b)}`
      m.set(k, (m.get(k) ?? 0) + 1)
    }
  }
  return m
}

const pairs = (arr) => {
  const out = []
  for (let i = 0; i < arr.length; i += 2) out.push(`${Math.min(arr[i], arr[i + 1])}-${Math.max(arr[i], arr[i + 1])}`)
  return out.sort()
}

describe('meshEdges', () => {
  it('splits a full grid into shared and border edges', () => {
    const idx = grid(4, 5)
    const { twice, once } = meshEdges(idx, 5, 20)
    const m = naive(idx)
    expect(pairs(twice)).toEqual([...m].filter(([, n]) => n === 2).map(([k]) => k).sort())
    expect(pairs(once)).toEqual([...m].filter(([, n]) => n === 1).map(([k]) => k).sort())
    // The border of a 4 × 5 grid: 2 × 4 across plus 2 × 3 down.
    expect(once.length / 2).toBe(14)
  })

  it('treats a hole edge as a border', () => {
    const idx = grid(5, 5, (r, c) => r === 1 && c === 2)
    const { twice, once } = meshEdges(idx, 5, 25)
    const m = naive(idx)
    expect(pairs(twice)).toEqual([...m].filter(([, n]) => n === 2).map(([k]) => k).sort())
    expect(pairs(once)).toEqual([...m].filter(([, n]) => n === 1).map(([k]) => k).sort())
  })

  it('handles mirrored copies with flipped winding', () => {
    const base = grid(3, 4)
    const copy = new Uint32Array(base.length)
    for (let i = 0; i < base.length; i += 3) {
      copy[i] = base[i] + 12; copy[i + 1] = base[i + 2] + 12; copy[i + 2] = base[i + 1] + 12
    }
    const idx = new Uint32Array([...base, ...copy])
    const { twice, once } = meshEdges(idx, 4, 24)
    const m = naive(idx)
    expect(pairs(twice)).toEqual([...m].filter(([, n]) => n === 2).map(([k]) => k).sort())
    expect(pairs(once)).toEqual([...m].filter(([, n]) => n === 1).map(([k]) => k).sort())
  })

  it('gives up on an edge that is not on the grid', () => {
    expect(meshEdges(new Uint32Array([0, 1, 7]), 5, 20)).toBeNull()
    expect(meshEdges(new Uint32Array(0), 5, 20)).toBeNull()
  })
})
