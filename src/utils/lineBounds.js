/**
 * The bounding sphere of flat xyz positions: centred on the box, as three.js
 * makes it. `setPositions` reads every vertex through attribute accessors,
 * twice; on a plate with contour labels that was 266 ms on the main thread.
 * This reads the array once for the box and once for the radius.
 */
export function sphereOfPositions(p) {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i], y = p[i + 1], z = p[i + 2]
    if (x < x0) x0 = x; if (x > x1) x1 = x
    if (y < y0) y0 = y; if (y > y1) y1 = y
    if (z < z0) z0 = z; if (z > z1) z1 = z
  }
  if (!(x0 <= x1)) return [0, 0, 0, 0]
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2
  let r2 = 0
  for (let i = 0; i < p.length; i += 3) {
    const dx = p[i] - cx, dy = p[i + 1] - cy, dz = p[i + 2] - cz
    const d = dx * dx + dy * dy + dz * dz
    if (d > r2) r2 = d
  }
  return [cx, cy, cz, Math.sqrt(r2)]
}
