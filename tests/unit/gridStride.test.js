import { describe, expect, it } from 'vitest'
import { autoResolution, presetTerrain } from '../../src/utils/gridStride'

describe('autoResolution', () => {
  it('brings the longer side to about 1024 cells', () => {
    expect(autoResolution(1024, 700)).toBe(1)
    expect(autoResolution(1200, 700)).toBe(2)
    expect(autoResolution(8000, 8000)).toBe(8)
    expect(autoResolution(100000, 10)).toBe(20)
  })
})

describe('presetTerrain', () => {
  it('raises a finer preset stride to the raster\'s automatic one', () => {
    expect(presetTerrain({ resolution: 1, blurRadius: 2 }, 8000, 8000)).toEqual({ resolution: 8, blurRadius: 2 })
  })

  it('keeps a coarser preset stride', () => {
    const t = { resolution: 12 }
    expect(presetTerrain(t, 8000, 8000)).toBe(t)
  })

  it('changes nothing on a raster the presets were made for', () => {
    const t = { resolution: 1 }
    expect(presetTerrain(t, 1024, 1024)).toBe(t)
  })

  it('leaves a preset without a stride, or a page without a raster, alone', () => {
    const t = { blurRadius: 1 }
    expect(presetTerrain(t, 8000, 8000)).toBe(t)
    expect(presetTerrain({ resolution: 1 }, 0, 0)).toEqual({ resolution: 1 })
  })
})

describe('terrain unit', () => {
  it('is the stride on a raster up to 1024 px, and the stride over the automatic one above', async () => {
    const { buildTerrain } = await import('../../src/utils/terrain')
    const p = { resolution: 1, blurRadius: 0, gridOffsetX: 0, gridOffsetY: 0, blackPoint: 0, whitePoint: 255, elevScale: 1 }
    const small = buildTerrain(new Float32Array(64 * 64).fill(0.5), new Uint8Array(64 * 64).fill(1), 64, 64, p)
    expect(small.unit).toBe(small.scl)
    const wide = buildTerrain(new Float32Array(3000 * 4).fill(0.5), new Uint8Array(3000 * 4).fill(1), 3000, 4, { ...p, resolution: 3 })
    // 3000 px wide: the automatic stride is 3, so one plate pixel is one cell at stride 3.
    expect(wide.unit).toBe(1)
  })
})

describe('inPlatePixels', () => {
  it('scales icon and label lengths, fills missing ones from the defaults, and leaves the rest', async () => {
    const { inPlatePixels, VECTOR_LAYER_DEF } = await import('../../src/utils/vectorLayers')
    const layers = [{ id: 'a', iconSize: 10, labelSize: 4, labelDx: -2, labelTracking: 0.5 }]
    expect(inPlatePixels(layers, 1)).toBe(layers)
    const [l] = inPlatePixels(layers, 8)
    expect(l).toMatchObject({ id: 'a', iconSize: 80, labelSize: 32, labelDx: -16, labelTracking: 0.5,
      iconLift: VECTOR_LAYER_DEF.iconLift * 8, labelDy: VECTOR_LAYER_DEF.labelDy * 8 })
    expect(layers[0].iconSize).toBe(10)
  })
})
