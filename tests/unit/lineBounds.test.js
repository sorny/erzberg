import * as THREE from 'three'
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js'
import { describe, expect, it } from 'vitest'
import { sphereOfPositions } from '../../src/utils/lineBounds'

describe('sphereOfPositions', () => {
  it('gives the sphere three.js computes for the same segments', () => {
    const p = new Float32Array(600)
    for (let i = 0; i < p.length; i++) p[i] = Math.sin(i * 12.9898) * 437.5 + (i % 3) * 20
    const geo = new LineSegmentsGeometry().setPositions(p)
    const [x, y, z, r] = sphereOfPositions(p)
    const s = geo.boundingSphere
    expect(s.center.distanceTo(new THREE.Vector3(x, y, z))).toBeLessThan(1e-4)
    expect(r).toBeCloseTo(s.radius, 4)
  })

  it('gives an empty sphere for no positions', () => {
    expect(sphereOfPositions(new Float32Array(0))).toEqual([0, 0, 0, 0])
  })
})
