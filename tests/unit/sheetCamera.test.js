import { describe, expect, it } from 'vitest'
import { placeShot, shotCovers, shotFor, zoomAt } from '../../src/utils/sheetCamera'

const view = { w: 1000, h: 800 }
const page = { w: 300, h: 200 }

describe('the sheet camera', () => {
  it('draws the whole sheet once when it fits, so no drag draws it again', () => {
    const cam = { scale: 3, x: 50, y: 100 }
    const shot = shotFor(view, page, cam, 2)
    expect(shot).toMatchObject({ left: 50, top: 100, w: 900, h: 600 })
    for (const [dx, dy] of [[0, 0], [300, -250], [-700, 400]]) {
      expect(shotCovers(shot, view, page, { ...cam, x: cam.x + dx, y: cam.y + dy }, 2)).toBe(true)
    }
  })

  it('draws past the view when enlarged, and again once a drag leaves that', () => {
    const cam = { scale: 30, x: -3000, y: -2000 }
    const shot = shotFor(view, page, cam, 1)
    expect(shot).toMatchObject({ left: -250, top: -200, w: 1500, h: 1200 })
    expect(shotCovers(shot, view, page, { ...cam, x: cam.x + 240 }, 1)).toBe(true)
    expect(shotCovers(shot, view, page, { ...cam, x: cam.x + 260 }, 1)).toBe(false)
    expect(shotCovers(shot, view, page, { ...cam, scale: 31 }, 1)).toBe(false)
    expect(shotCovers(shot, view, page, cam, 2)).toBe(false)
    expect(shotCovers(null, view, page, cam, 1)).toBe(false)
  })

  it('stays inside the view when the drawing would be very large', () => {
    const shot = shotFor({ w: 2560, h: 1440 }, page, { scale: 30, x: -3000, y: -2000 }, 2)
    expect(shot).toMatchObject({ left: 0, top: 0, w: 2560, h: 1440 })
  })

  it('draws nothing when the sheet is out of view', () => {
    const cam = { scale: 3, x: 2000, y: 0 }
    expect(shotFor(view, page, cam, 1)).toBeNull()
    expect(shotCovers(null, view, page, cam, 1)).toBe(true)
  })

  it('keeps a shot on the sheet it shows while the camera zooms', () => {
    const cam = { scale: 30, x: -3000.4, y: -2000.7 }
    const shot = shotFor(view, page, cam, 2)
    // At rest the shot lies on whole device pixels, where it was drawn.
    expect(placeShot(shot, cam)).toEqual({ x: shot.left, y: shot.top, f: 1 })
    const next = zoomAt(cam, 1.5, 400, 300)
    const at = placeShot(shot, next)
    // The same millimetre of the sheet, through the shot and through the camera.
    const mm = (shot.left - cam.x) / cam.scale
    expect(at.x).toBeCloseTo(next.x + mm * next.scale, 6)
    expect(at.f).toBeCloseTo(1.5, 9)
  })

  it('zooms about the pointer, within its limits', () => {
    const cam = { scale: 3, x: 50, y: 100 }
    const next = zoomAt(cam, 2, 350, 400)
    expect((350 - next.x) / next.scale).toBeCloseTo((350 - cam.x) / cam.scale, 9)
    expect(zoomAt(cam, 1e6, 0, 0).scale).toBe(60)
    expect(zoomAt(cam, 1e-6, 0, 0).scale).toBe(0.2)
  })
})
