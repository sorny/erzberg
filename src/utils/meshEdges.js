/**
 * The edges of a grid surface, each once, split by how many triangles share it.
 *
 * A wireframe material draws all three edges of every triangle, so an edge two
 * triangles share is drawn twice. At a translucent opacity `a` the two passes
 * blend to `1 − (1 − a)²`, and on a dense surface they double the line count
 * for nothing. With the edges split here, the shared ones are drawn once at
 * that blended opacity and the rest once at `a`, which paints the same pixels.
 *
 * The surface keeps vertex index equal to grid index (see buildSurfaceGeometry),
 * so every edge is from a vertex `v` to `v + 1`, `v + cols` or `v + cols − 1`.
 * An edge is counted in a slot `3v + kind`, with no hash. Mirrored copies only
 * offset `v`, so they fit the same scheme.
 *
 * Returns `{ twice, once }` as Uint32Array vertex pairs, or null when an edge
 * does not fit the grid. The caller then draws the plain wireframe.
 */
export function meshEdges(indices, cols, vertexTotal) {
  if (!indices?.length || !(cols > 1) || !(vertexTotal > 0)) return null
  const count = new Uint8Array(vertexTotal * 3)
  const kindOf = (d) => (d === 1 ? 0 : d === cols ? 1 : d === cols - 1 ? 2 : -1)
  let nTwice = 0, nOnce = 0
  for (let t = 0; t < indices.length; t += 3) {
    for (let e = 0; e < 3; e++) {
      const a = indices[t + e], b = indices[t + (e === 2 ? 0 : e + 1)]
      const lo = a < b ? a : b
      const k = kindOf(a < b ? b - a : a - b)
      if (k < 0) return null
      const s = lo * 3 + k
      const c = count[s]
      if (c >= 2) return null   // three triangles on one edge: not a grid sheet
      count[s] = c + 1
      if (c === 0) nOnce++
      else { nOnce--; nTwice++ }
    }
  }
  const step = [1, cols, cols - 1]
  const twice = new Uint32Array(nTwice * 2), once = new Uint32Array(nOnce * 2)
  let it = 0, io = 0
  for (let s = 0; s < count.length; s++) {
    const c = count[s]
    if (!c) continue
    const v = (s / 3) | 0, w = v + step[s - v * 3]
    if (c === 2) { twice[it++] = v; twice[it++] = w }
    else { once[io++] = v; once[io++] = w }
  }
  return { twice, once }
}
