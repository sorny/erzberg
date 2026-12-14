/**
 * Growth: Venation, Coral.
 *
 * Both grow a line on the ground instead of tracing a field: veins toward the
 * wet ground, and one closed curve that folds until it fills a region. Split
 * out like the other builder files: geometryBuilders.js keeps the dispatcher
 * and re-exports the public API.
 */
import { sampleBilinear } from '../terrain'
import { d8Accumulation } from '../drainage'
import { F32List, drapeEdge, mulberry32 } from './shared.js'

// ─── Venation ────────────────────────────────────────────────────────────────

/**
 * A leaf-vein network that grows up the valleys from their outlets.
 *
 * Space colonization (Runions et al., 2005). Attractor points are scattered
 * over the ground, denser where it is wet. Every attractor pulls on the vein
 * node nearest to it, within `reach`. Each node with a pull grows one step
 * toward the mean direction of its attractors, and an attractor dies when a
 * vein comes within a step of it. The veins stop when no attractor is left in
 * reach of any of them.
 *
 * Wetness is the topographic wetness index ln(a / tan β): a is the area that
 * drains through a cell, by D8 on a blurred grid as Watershed does, and β is
 * the slope. The veins therefore climb the valley floors first and reach the
 * slopes last, and the roots sit at the outlets that drain the most ground.
 *
 * The nearest node of each attractor is kept, and a new node updates only the
 * attractors round it. A search over every node for every attractor at every
 * step costs thousands of times more on a full raster. A new node closer than
 * half a step to an old one is dropped, so a vein cannot grow in place.
 */
export function buildVenation(terrain, p, o) {
  const { grid, gridMask, rows, cols, scl, unit = scl, gridSlopes, maxSlope } = terrain
  const n = rows * cols
  const sMask = terrain.hasNoData ? gridMask : null
  const rng = mulberry32(Math.round(o.seed ?? 1))

  const { next, acc } = d8Accumulation(grid, gridMask, rows, cols, 2)

  const wet = new Float32Array(n)
  const vals = []
  const tanRef = (maxSlope || 1) * 0.01
  for (let i = 0; i < n; i++) {
    if (!gridMask[i]) continue
    wet[i] = Math.log(acc[i] / Math.max(tanRef, gridSlopes[i]))
    if ((i & 7) === 0) vals.push(wet[i])
  }
  if (!vals.length) return null
  vals.sort((a, b) => a - b)
  const wLo = vals[Math.floor(vals.length * 0.3)], wHi = vals[Math.floor(vals.length * 0.99)]
  const gamma = Math.max(0.2, o.gamma ?? 1.2)

  // Attractors, by rejection against the wetness.
  const count = Math.max(100, Math.min(40000, Math.round(o.count ?? 6000)))
  const ax = new Float32Array(count), ay = new Float32Array(count)
  let na = 0
  for (let t = 0; t < count * 40 && na < count; t++) {
    const x = rng() * (cols - 1), y = rng() * (rows - 1), i = Math.round(y) * cols + Math.round(x)
    if (!gridMask[i]) continue
    const w = Math.min(1, Math.max(0.12, (wet[i] - wLo) / ((wHi - wLo) || 1))) ** gamma
    if (rng() < w) { ax[na] = x; ay[na] = y; na++ }
  }

  const D = Math.max(0.75, (o.spacing ?? 3) / unit)
  const reach = Math.max(6 * D, 2.5 * Math.sqrt((rows * cols) / Math.max(1, na)))
  const kill = 1.5 * D

  // Roots: the sinks that drain the most ground, a reach apart.
  const sinks = []
  for (let i = 0; i < n; i++) if (gridMask[i] && next[i] < 0 && acc[i] > 1) sinks.push(i)
  sinks.sort((a, b) => acc[b] - acc[a])
  const nx = [], ny = [], par = []
  const roots = Math.max(1, Math.min(40, Math.round(o.roots ?? 6)))
  for (const i of sinks) {
    const x = i % cols, y = (i / cols) | 0
    if (nx.every((v, q) => Math.hypot(v - x, ny[q] - y) > reach)) { nx.push(x); ny.push(y); par.push(-1) }
    if (nx.length >= roots) break
  }
  if (!nx.length) return null

  // Attractors bucketed by the reach, for the node-to-attractor updates.
  const B = reach, bw = Math.ceil(cols / B) + 1, bh = Math.ceil(rows / B) + 1
  const abuck = Array.from({ length: bw * bh }, () => [])
  for (let a = 0; a < na; a++) abuck[Math.floor(ay[a] / B) * bw + Math.floor(ax[a] / B)].push(a)
  const near = new Int32Array(na).fill(-1), nearD = new Float32Array(na).fill(Infinity)
  const alive = new Uint8Array(na).fill(1)
  const seeNode = (q) => {
    const bi = Math.floor(nx[q] / B), bj = Math.floor(ny[q] / B)
    for (let y = bj - 1; y <= bj + 1; y++) {
      if (y < 0 || y >= bh) continue
      for (let x = bi - 1; x <= bi + 1; x++) {
        if (x < 0 || x >= bw) continue
        for (const a of abuck[y * bw + x]) {
          if (!alive[a]) continue
          const d = Math.hypot(ax[a] - nx[q], ay[a] - ny[q])
          if (d < kill) { alive[a] = 0; continue }
          if (d < reach && d < nearD[a]) { nearD[a] = d; near[a] = q }
        }
      }
    }
  }
  for (let q = 0; q < nx.length; q++) seeNode(q)

  // Every node, bucketed by the step. A node pulled the same way at each step
  // would grow a new child on top of the last one, again and again, and on a
  // full raster that ran to hundreds of thousands of nodes on a few veins.
  const nbw = Math.ceil(cols / D) + 1, nodeAt = new Map()
  const addNode = (q) => {
    const k = Math.floor(ny[q] / D) * nbw + Math.floor(nx[q] / D)
    const l = nodeAt.get(k)
    l ? l.push(q) : nodeAt.set(k, [q])
  }
  const crowded = (x, y) => {
    const bi = Math.floor(x / D), bj = Math.floor(y / D)
    for (let v = bj - 1; v <= bj + 1; v++) {
      for (let u = bi - 1; u <= bi + 1; u++) {
        for (const q of nodeAt.get(v * nbw + u) || []) if (Math.hypot(nx[q] - x, ny[q] - y) < 0.5 * D) return true
      }
    }
    return false
  }
  for (let q = 0; q < nx.length; q++) addNode(q)

  const maxNodes = 80000, maxIter = Math.ceil(6 * (rows + cols) / D)
  for (let it = 0; it < maxIter && nx.length < maxNodes; it++) {
    const pull = new Map()
    for (let a = 0; a < na; a++) {
      if (!alive[a] || near[a] < 0) continue
      const q = near[a], d = nearD[a] || 1
      const v = pull.get(q)
      if (v) { v[0] += (ax[a] - nx[q]) / d; v[1] += (ay[a] - ny[q]) / d }
      else pull.set(q, [(ax[a] - nx[q]) / d, (ay[a] - ny[q]) / d])
    }
    if (!pull.size) break
    const first = nx.length
    for (const [q, [dx, dy]] of pull) {
      let m = Math.hypot(dx, dy)
      // Pulled equally from opposite sides: a small kick, or the node sits still.
      const jx = m < 1e-6 ? rng() - 0.5 : dx, jy = m < 1e-6 ? rng() - 0.5 : dy
      m = Math.hypot(jx, jy) || 1
      const x = nx[q] + jx / m * D, y = ny[q] + jy / m * D
      const i = Math.round(y) * cols + Math.round(x)
      if (x < 0 || y < 0 || x > cols - 1 || y > rows - 1 || !gridMask[i] || crowded(x, y)) continue
      nx.push(x); ny.push(y); par.push(q)
      addNode(nx.length - 1)
    }
    if (nx.length === first) break
    for (let q = first; q < nx.length; q++) seeNode(q)
  }

  const out = { positions: new F32List(), colors: new F32List() }
  for (let q = 0; q < nx.length; q++) {
    const a = par[q]
    if (a < 0) continue
    drapeEdge(out, terrain, p, sMask, nx[a], ny[a], nx[q], ny[q], Math.atan2(ny[q] - ny[a], nx[q] - nx[a]))
  }
  return { positions: out.positions.toArray(), colors: out.colors.toArray(), note: { nodes: nx.length } }
}

// ─── Coral ───────────────────────────────────────────────────────────────────

/**
 * Closed lines that grow until they fill the ground above a level.
 *
 * Differential growth. Each node pulls toward the midpoint of its two
 * neighbours on the curve, and pushes away every other node within a radius.
 * An edge longer than about half the local radius splits in two, so the
 * curve lengthens and has to fold to keep its gap, which gives the brain-coral
 * maze. The radius is `spacing`, and it shrinks by up to half on the steepest
 * ground, so the folds pack tight on steep slopes and loosen on the flats. The
 * split length shrinks with it: with a fixed one, the nodes on steep ground sit
 * farther apart than the radius, stop pushing, and the curve stops growing.
 *
 * The region is a hard wall: a node that would step out of it stays where it
 * is. Each patch of ground above the level gets its own curve, a small ring at
 * the patch's highest point, so a second massif fills as the first does. A
 * large patch gets more rings, on its high ground and 16 gaps apart, which meet
 * like coral heads: one ring would need a step for every fiftieth of a gap it
 * grows across the patch. A patch too small for two gaps across gets none. The
 * curves grow together until
 * they have `nodes` nodes between them, run out of steps, or stop. A curve never
 * crosses itself or another, because two strands closer than the radius always
 * push apart.
 *
 * An edge splits only where it has room: no node of another strand within
 * three quarters of the radius of either end. The outer folds move at most a
 * fifth of the radius a step, and without the gate the curve grew faster than
 * that everywhere, packed the new length into the middle as a solid mass, and
 * hit the node limit with a fifth of the region still bare. The forces are
 * also taken at a tenth: at full strength nearly every node hit the step limit
 * at every step and shook in place instead of settling. A node whose
 * neighbourhood did not move in the last step sleeps: it still pushes, but it
 * is not moved, and it wakes when a node near it moves. Most of a grown coral
 * is asleep, so a step costs the growing edge, not the whole curve. The growth
 * stops when every node sleeps, when no edge split for 50 steps after the
 * first split, or when the curves grew by less than 1% in 250 steps.
 *
 * `crowd` keeps the old growth, for plates made before format 11: one curve
 * from the highest point, every long edge splits, every node moves at every
 * step, and only the limits stop it.
 */
export function buildCoral(terrain, p, o) {
  const { grid, gridMask, rows, cols, scl, unit = scl, gridSlopes, maxSlope } = terrain
  const sMask = terrain.hasNoData ? gridMask : null
  const rng = mulberry32(Math.round(o.seed ?? 1))
  const r0 = Math.max(1, (o.spacing ?? 4) / unit)

  let lo = Infinity, hi = -Infinity, top = -1
  for (let i = 0; i < grid.length; i++) {
    if (!gridMask[i]) continue
    if (grid[i] < lo) lo = grid[i]
    if (grid[i] > hi) { hi = grid[i]; top = i }
  }
  if (top < 0 || !(hi > lo)) return null
  const level = lo + Math.max(0, Math.min(0.99, o.level ?? 0.3)) * (hi - lo)
  const inside = (x, y) => {
    if (x < 0 || y < 0 || x > cols - 1 || y > rows - 1) return false
    if (!gridMask[Math.round(y) * cols + Math.round(x)]) return false
    return sampleBilinear(grid, sMask, rows, cols, y, x) >= level
  }
  const slopeAt = (x, y) => gridSlopes[Math.round(y) * cols + Math.round(x)] / (maxSlope || 1)

  // A seed ring: small, inside the region, round a top.
  const seedRing = (cx, cy) => {
    for (let ring = 3 * r0; ring >= 0.5; ring *= 0.5) {
      const m = Math.max(8, Math.round(2 * Math.PI * ring / (0.2 * r0)))
      const px = [], py = []
      for (let q = 0; q < m; q++) { px.push(cx + Math.cos(q / m * 2 * Math.PI) * ring); py.push(cy + Math.sin(q / m * 2 * Math.PI) * ring) }
      if (px.every((x, q) => inside(x, py[q]))) return [px, py]
    }
    return null
  }

  const crowd = !!o.crowd
  const maxNodes = Math.max(200, Math.min(crowd ? 60000 : 400000, Math.round(o.nodes ?? 12000)))
  const steps = Math.max(10, Math.min(20000, Math.round(o.steps ?? 3000)))
  const radiusAt = (x, y) => r0 * (1 - 0.5 * slopeAt(x, y))
  const opts = { r0, rows, cols, maxNodes, steps, radiusAt, inside, rng }
  let rings
  if (crowd) {
    const seed = seedRing(top % cols, (top / cols) | 0)
    if (!seed) return null
    rings = [growCrowded(seed[0], seed[1], opts)]
  } else {
    const seeds = []
    for (const i of patchSeeds(grid, gridMask, rows, cols, level, 4 * r0 * r0, 16 * r0)) {
      const seed = seedRing(i % cols, (i / cols) | 0)
      if (seed) seeds.push(seed)
    }
    if (!seeds.length) return null
    rings = growRoom(seeds, opts)
  }

  const out = { positions: new F32List(), colors: new F32List() }
  let nodes = 0
  for (const [xs, ys] of rings) {
    nodes += xs.length
    for (let q = 0; q < xs.length; q++) {
      const b = q < xs.length - 1 ? q + 1 : 0
      drapeEdge(out, terrain, p, sMask, xs[q], ys[q], xs[b], ys[b], Math.atan2(ys[b] - ys[q], xs[b] - xs[q]))
    }
  }
  return { positions: out.positions.toArray(), colors: out.colors.toArray(), note: { nodes, curves: rings.length } }
}

/**
 * Seed cells for the patches of ground at or above `level`: each patch of at
 * least `minArea` cells gets its highest cell, and a large patch also gets the
 * highest cell of each part of it that lies `apart` cells or more from every
 * seed already on that patch. Patches join at edges, not at corners, by a flood
 * fill over the grid. Highest first.
 */
export function patchSeeds(grid, gridMask, rows, cols, level, minArea, apart) {
  const n = rows * cols, label = new Int32Array(n).fill(-1), stack = new Int32Array(n), area = []
  for (let i0 = 0; i0 < n; i0++) {
    if (label[i0] >= 0 || !gridMask[i0] || grid[i0] < level) continue
    const id = area.length
    let sp = 0, a = 0
    stack[sp++] = i0; label[i0] = id
    while (sp) {
      const i = stack[--sp], x = i % cols
      a++
      const nb = [x > 0 ? i - 1 : -1, x < cols - 1 ? i + 1 : -1, i - cols, i + cols]
      for (const j of nb) {
        if (j < 0 || j >= n || label[j] >= 0 || !gridMask[j] || grid[j] < level) continue
        label[j] = id; stack[sp++] = j
      }
    }
    area.push(a)
  }
  // The highest cell of each patch in each block of half the spacing.
  const C = Math.max(1, Math.floor(apart / 2)), cw = Math.ceil(cols / C)
  const best = new Map()
  for (let i = 0; i < n; i++) {
    const id = label[i]
    if (id < 0 || area[id] < minArea) continue
    const key = (Math.floor((i / cols) / C) * cw + Math.floor((i % cols) / C)) * area.length + id
    const b = best.get(key)
    if (b === undefined || grid[i] > grid[b]) best.set(key, i)
  }
  const picked = []
  for (const i of [...best.values()].sort((a, b) => grid[b] - grid[a])) {
    const x = i % cols, y = (i / cols) | 0
    if (picked.some((j) => label[j] === label[i] && Math.hypot((j % cols) - x, ((j / cols) | 0) - y) < apart)) continue
    picked.push(i)
  }
  return picked
}

/**
 * Coral's old growth, kept as it was for `crowdCoral`: every long edge splits,
 * every node moves at every step.
 */
function growCrowded(xs, ys, { r0, rows, cols, maxNodes, steps, radiusAt, inside, rng }) {
  const cap = 0.2 * r0
  const B = r0, bw = Math.ceil(cols / B) + 1, bh = Math.ceil(rows / B) + 1
  for (let it = 0; it < steps && xs.length < maxNodes; it++) {
    const m = xs.length
    // Counting sort of the nodes into buckets, rebuilt every step.
    const head = new Int32Array(bw * bh + 1), order = new Int32Array(m), cell = new Int32Array(m)
    for (let q = 0; q < m; q++) { cell[q] = Math.floor(ys[q] / B) * bw + Math.floor(xs[q] / B); head[cell[q] + 1]++ }
    for (let b = 0; b < bw * bh; b++) head[b + 1] += head[b]
    const fill = head.slice()
    for (let q = 0; q < m; q++) order[fill[cell[q]]++] = q
    const fx = new Float64Array(m), fy = new Float64Array(m)
    for (let q = 0; q < m; q++) {
      const a = q ? q - 1 : m - 1, b = q < m - 1 ? q + 1 : 0, x = xs[q], y = ys[q]
      fx[q] += ((xs[a] + xs[b]) / 2 - x) * 0.3
      fy[q] += ((ys[a] + ys[b]) / 2 - y) * 0.3
      const rr = radiusAt(x, y)
      const bi = Math.floor(x / B), bj = Math.floor(y / B)
      for (let v = bj - 1; v <= bj + 1; v++) {
        if (v < 0 || v >= bh) continue
        for (let u = bi - 1; u <= bi + 1; u++) {
          if (u < 0 || u >= bw) continue
          const c = v * bw + u
          for (let s = head[c]; s < head[c + 1]; s++) {
            const w = order[s]
            if (w === q || w === a || w === b) continue
            const dx = x - xs[w], dy = y - ys[w], d = Math.hypot(dx, dy)
            if (d > 0 && d < rr) { const f = (1 - d / rr) * 0.5 * rr; fx[q] += dx / d * f; fy[q] += dy / d * f }
          }
        }
      }
    }
    for (let q = 0; q < m; q++) {
      const f = Math.hypot(fx[q], fy[q]), k = f > cap ? cap / f : 1
      const x = xs[q] + fx[q] * k, y = ys[q] + fy[q] * k
      if (inside(x, y)) { xs[q] = x; ys[q] = y }
    }
    const nx = [], ny = []
    for (let q = 0; q < m; q++) {
      nx.push(xs[q]); ny.push(ys[q])
      const b = q < m - 1 ? q + 1 : 0
      if (Math.hypot(xs[b] - xs[q], ys[b] - ys[q]) > 0.42 * radiusAt((xs[q] + xs[b]) / 2, (ys[q] + ys[b]) / 2)) {
        const x = (xs[q] + xs[b]) / 2 + (rng() - 0.5) * 0.02 * r0, y = (ys[q] + ys[b]) / 2 + (rng() - 0.5) * 0.02 * r0
        if (inside(x, y)) { nx.push(x); ny.push(y) }
      }
    }
    xs = nx; ys = ny
  }
  return [xs, ys]
}

/**
 * Coral's growth with room and sleep, for one or more closed curves. See
 * `buildCoral`.
 *
 * The same forces and splits as the old growth, on buffers that are made once:
 * a step can at most double the line, so two buffers of twice the node limit
 * hold every step. The curves sit one after another in the buffers, and
 * `start` and `end` give each curve's run, so a node's two neighbours wrap
 * within its own curve. `hot` lists the buckets where a node moved or was made
 * in the last step, and `wake` is those buckets and their eight neighbours, so
 * a node checks one bucket to know whether it sleeps.
 */
function growRoom(seeds, { r0, rows, cols, maxNodes, steps, radiusAt, inside, rng }) {
  const cap = 0.2 * r0, room = 0.75, near = 8, still = 0.002 * r0, gain = 0.1
  const B = r0, bw = Math.ceil(cols / B) + 1, bh = Math.ceil(rows / B) + 1, nb = bw * bh
  const nr = seeds.length
  let m = seeds.reduce((t, [px]) => t + px.length, 0)
  const size = 2 * maxNodes + m
  let xs = new Float64Array(size), ys = new Float64Array(size)
  let xn = new Float64Array(size), yn = new Float64Array(size)
  let ring = new Int32Array(size), rn = new Int32Array(size)
  let start = new Int32Array(nr), end = new Int32Array(nr)
  const startN = new Int32Array(nr), endN = new Int32Array(nr)
  for (let r = 0, at = 0; r < nr; r++) {
    const [px, py] = seeds[r]
    xs.set(px, at); ys.set(py, at); ring.fill(r, at, at + px.length)
    start[r] = at; at += px.length; end[r] = at
  }
  const head = new Int32Array(nb + 1), fill = new Int32Array(nb + 1)
  const order = new Int32Array(size), cell = new Int32Array(size)
  const fx = new Float64Array(size), fy = new Float64Array(size)
  // 1 where a node has no room to split, or sleeps.
  const tight = new Uint8Array(size)
  const wake = new Uint8Array(nb).fill(1), isHot = new Uint8Array(nb)
  let hot = new Int32Array(nb), nHot = 0, prevHot = new Int32Array(nb), nPrev = 0
  let lastSplit = -1, mark = m
  const heat = (x, y) => {
    const c = Math.floor(y / B) * bw + Math.floor(x / B)
    if (!isHot[c]) { isHot[c] = 1; hot[nHot++] = c }
  }
  for (let it = 0; it < steps && m < maxNodes; it++) {
    head.fill(0)
    for (let q = 0; q < m; q++) { cell[q] = Math.floor(ys[q] / B) * bw + Math.floor(xs[q] / B); head[cell[q] + 1]++ }
    for (let b = 0; b < nb; b++) head[b + 1] += head[b]
    fill.set(head)
    for (let q = 0; q < m; q++) order[fill[cell[q]]++] = q
    fx.fill(0, 0, m); fy.fill(0, 0, m); tight.fill(0, 0, m)
    for (let q = 0; q < m; q++) {
      if (!wake[cell[q]]) { tight[q] = 1; continue }
      const r = ring[q], s0 = start[r], e0 = end[r], len = e0 - s0
      const a = q > s0 ? q - 1 : e0 - 1, b = q < e0 - 1 ? q + 1 : s0, x = xs[q], y = ys[q]
      fx[q] = ((xs[a] + xs[b]) / 2 - x) * 0.3
      fy[q] = ((ys[a] + ys[b]) / 2 - y) * 0.3
      const rr = radiusAt(x, y), rr2 = rr * rr, tr2 = room * room * rr2
      const bi = Math.floor(x / B), bj = Math.floor(y / B)
      for (let v = Math.max(0, bj - 1); v <= Math.min(bh - 1, bj + 1); v++) {
        for (let u = Math.max(0, bi - 1); u <= Math.min(bw - 1, bi + 1); u++) {
          const c = v * bw + u
          for (let s = head[c]; s < head[c + 1]; s++) {
            const w = order[s]
            if (w === q || w === a || w === b) continue
            const dx = x - xs[w], dy = y - ys[w], d2 = dx * dx + dy * dy
            if (!(d2 > 0 && d2 < rr2)) continue
            const d = Math.sqrt(d2), f = (1 - d / rr) * 0.5 * rr
            fx[q] += dx / d * f; fy[q] += dy / d * f
            // Another strand: another curve, or this one away from its own
            // next nodes along it.
            if (d2 < tr2 && !tight[q]) {
              if (ring[w] !== r) tight[q] = 1
              else { const di = Math.abs(w - q); if (Math.min(di, len - di) > near) tight[q] = 1 }
            }
          }
        }
      }
    }
    for (let q = 0; q < m; q++) {
      if (!fx[q] && !fy[q]) continue
      const gx = fx[q] * gain, gy = fy[q] * gain
      const f = Math.hypot(gx, gy), k = f > cap ? cap / f : 1
      const x = xs[q] + gx * k, y = ys[q] + gy * k
      if (inside(x, y)) {
        xs[q] = x; ys[q] = y
        if (f * k > still) heat(x, y)
      }
    }
    let n = 0
    for (let r = 0; r < nr; r++) {
      const s0 = start[r], e0 = end[r]
      startN[r] = n
      for (let q = s0; q < e0; q++) {
        xn[n] = xs[q]; yn[n] = ys[q]; rn[n] = r; n++
        const b = q < e0 - 1 ? q + 1 : s0
        if (tight[q] || tight[b]) continue
        if (Math.hypot(xs[b] - xs[q], ys[b] - ys[q]) > 0.42 * radiusAt((xs[q] + xs[b]) / 2, (ys[q] + ys[b]) / 2)) {
          const x = (xs[q] + xs[b]) / 2 + (rng() - 0.5) * 0.02 * r0, y = (ys[q] + ys[b]) / 2 + (rng() - 0.5) * 0.02 * r0
          if (inside(x, y)) { xn[n] = x; yn[n] = y; rn[n] = r; n++; heat(x, y) }
        }
      }
      endN[r] = n
    }
    ;[xs, xn] = [xn, xs]; [ys, yn] = [yn, ys]; [ring, rn] = [rn, ring]
    start.set(startN); end.set(endN)
    const grew = n > m
    m = n
    if (grew) lastSplit = it
    // The seed rings stretch for a while before the first split. Once the
    // curves add less than 1% in 250 steps, the rest is a trickle of splits
    // where curves meet, and it kept a few thousand nodes awake for thousands
    // of steps. The seeds sit close enough that no curve has to squeeze through
    // a long neck to reach its ground.
    if (it > 50 && (!nHot || (lastSplit >= 0 && it - lastSplit > 50))) break
    if (it > 0 && it % 250 === 0) {
      if (lastSplit >= 0 && m < mark * 1.01) break
      mark = m
    }
    // The next step wakes the hot buckets and their neighbours.
    if (it === 0) wake.fill(0)
    else for (let h = 0; h < nPrev; h++) {
      const c = prevHot[h], bi = c % bw, bj = (c / bw) | 0
      for (let v = Math.max(0, bj - 1); v <= Math.min(bh - 1, bj + 1); v++) {
        for (let u = Math.max(0, bi - 1); u <= Math.min(bw - 1, bi + 1); u++) wake[v * bw + u] = 0
      }
    }
    for (let h = 0; h < nHot; h++) {
      const c = hot[h], bi = c % bw, bj = (c / bw) | 0
      isHot[c] = 0
      for (let v = Math.max(0, bj - 1); v <= Math.min(bh - 1, bj + 1); v++) {
        for (let u = Math.max(0, bi - 1); u <= Math.min(bw - 1, bi + 1); u++) wake[v * bw + u] = 1
      }
    }
    ;[hot, prevHot] = [prevHot, hot]; nPrev = nHot; nHot = 0
  }
  const out = []
  for (let r = 0; r < nr; r++) out.push([Array.from(xs.subarray(start[r], end[r])), Array.from(ys.subarray(start[r], end[r]))])
  return out
}
