/**
 * The geometry grid's stride, from the raster's size.
 *
 * `resolution` is the stride: 1 takes every pixel, 8 every eighth. A grid of
 * about 1024 × 1024 keeps a rebuild near a second, so a loaded raster gets the
 * stride that brings its longer side to that size.
 */
export function autoResolution(width, height) {
  return Math.min(20, Math.max(1, Math.ceil(Math.max(width, height) / 1024)))
}

/**
 * The terrain values of a preset, fitted to the raster they land on.
 *
 * Every bundled preset was made on the default heightmap, where stride 1 is
 * also the automatic stride, so each one stores `resolution: 1`. On an
 * 8000 × 8000 raster that is 64 times the grid the raster loaded with: on
 * one plate a preset then took 12 to 84 s to settle, and once the page lost
 * its canvas. A preset may make the grid coarser, never finer than automatic.
 * The Resolution slider still goes finer, by hand.
 */
export function presetTerrain(terrain, width, height) {
  if (!terrain || terrain.resolution == null || !(width > 0) || !(height > 0)) return terrain
  const floor = autoResolution(width, height)
  return terrain.resolution >= floor ? terrain : { ...terrain, resolution: floor }
}
