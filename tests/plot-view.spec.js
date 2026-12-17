/**
 * The plot view: the sheet as the plotter will draw it, with real pens.
 *
 * The unit suite holds the hatch rule, the slots and the label format. This
 * holds the join: the view shows the file the exporter writes, and with pens
 * on that file has one layer per pen in the pen label order, areas hatched
 * and not filled, and dots as taps and not circles.
 */
import { test, expect } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'fs'
import path from 'path'
import { openStage, resetToDefaults } from './helpers.js'

const PAGE = 'http://localhost:5173'
const OUT = path.join(process.cwd(), 'test-results')
test.beforeAll(() => mkdirSync(OUT, { recursive: true }))

async function setSwitch(page, term, label, on) {
  await page.fill('[data-testid="panel-filter"]', term)
  await page.waitForTimeout(450)
  const input = label === 'Enabled' ? 'input[data-enable]' : `input[type=checkbox][aria-label="${label}"]`
  await page.locator(`${input}:visible`).first()
    .evaluate((el, want) => { if (el.checked !== want) el.click() }, on)
  await page.waitForTimeout(350)
  await page.fill('[data-testid="panel-filter"]', '')
  await page.waitForTimeout(250)
}

async function boot(page) {
  await page.goto(PAGE)
  await page.waitForSelector('text=Grid:', { state: 'attached', timeout: 30_000 })
  await resetToDefaults(page)
}

/** Open the view with its key and wait for a sheet. */
async function openPlot(page) {
  await page.locator('body').click({ position: { x: 20, y: 300 } })
  await page.keyboard.press('KeyP')
  await expect(page.locator('[data-testid="plot-view"]')).toBeVisible()
  await expect(page.locator('[data-testid="plot-preview"]')).toBeVisible({ timeout: 60_000 })
  await expect(page.locator('[data-testid="preflight-readout"]')).toContainText('pen up', { timeout: 60_000 })
}

async function exportFromView(page) {
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 180_000 }),
    page.click('[data-testid="plot-export-svg"]'),
  ])
  const chunks = []
  for await (const c of await dl.createReadStream()) chunks.push(c)
  return Buffer.concat(chunks).toString('utf-8')
}

/** The top layers of an SVG: their labels, in order. */
const topLabels = (svg) => {
  const out = []
  let depth = 0
  for (const m of svg.matchAll(/<g\b([^>]*)>|<\/g>/g)) {
    if (m[0] === '</g>') { depth--; continue }
    const label = /inkscape:label="([^"]*)"/.exec(m[1])?.[1]
    if (depth === 0 && label != null) out.push(label)
    // A self-closing group opens nothing.
    if (!m[1].endsWith('/')) depth++
  }
  return out
}

test('P opens the plot view on the sheet, and Escape closes it', async ({ page }) => {
  await boot(page)
  await openPlot(page)
  await expect(page.locator('[data-testid="plot-status"]')).toContainText('mm')
  await expect(page.locator('[data-testid="plot-status"]')).toContainText('the plate\'s inks')
  // The sidebar section is only the way there.
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-testid="plot-view"]')).toHaveCount(0)
  await openStage(page, 'output')
  const section = page.locator('[data-testid="section-plot"]')
  if ((await section.getAttribute('aria-expanded')) !== 'true') await section.click()
  await page.click('[data-testid="plot-open"]')
  await expect(page.locator('[data-testid="plot-view"]')).toBeVisible()
})

test('with pens, the file has a layer per pen, hatched areas and taps', async ({ page }) => {
  await boot(page)
  await setSwitch(page, 'Mode: Indexed', 'Enabled', true)
  await setSwitch(page, 'Mode: Flashbulb', 'Enabled', true)
  await page.waitForTimeout(3500)
  await openPlot(page)

  const before = await exportFromView(page)
  // Without pens: the plate's own layers, its fills and its circles.
  expect(before).toMatch(/<circle /)
  expect(before).toMatch(/<g fill="#[0-9a-f]{6}" fill-rule="evenodd"/)

  await page.locator('[data-testid="plot-pens-on"]').check()
  await expect(page.locator('[data-testid="plot-status"]')).toContainText('drawn with the pens', { timeout: 60_000 })
  await expect(page.locator('[data-testid="plot-per-pen"]')).toBeVisible({ timeout: 60_000 })
  // Every area ink says how its pen hatches it.
  expect(await page.locator('[data-testid="plot-hatch-readout"]').count()).toBeGreaterThan(0)
  await page.screenshot({ path: path.join(OUT, 'plot-view-pens.png') })

  const svg = await exportFromView(page)
  writeFileSync(path.join(OUT, 'plot-view-pens.svg'), svg)
  const labels = topLabels(svg).filter((l) => !l.startsWith('%'))
  expect(labels.length).toBeGreaterThan(0)
  for (const l of labels) expect(l).toMatch(/^\d\d · #[0-9a-f]{6} · [\d.]+ cm\/s · \d+\.\d\d mm · \S/)
  // The library's colours are near-black, so the slots run from 1 without a gap.
  expect(labels.map((l) => Number(l.slice(0, 2)))).toEqual(labels.map((_, i) => i + 1))
  // Areas are strokes now: no filled group is left, and dots are taps.
  expect(svg).not.toMatch(/<g fill="#[0-9a-f]{6}" fill-rule="evenodd"/)
  expect(svg).not.toMatch(/<circle /)
  expect(svg).toMatch(/M[\d.]+,[\d.]+h0/)
})

test('a pen set by hand and a slot set by hand reach the file', async ({ page }) => {
  await boot(page)
  await openPlot(page)
  await page.locator('[data-testid="plot-pens-on"]').check()
  const row = page.locator('[data-testid="plot-ink-rows"] li').first()
  await row.locator('select').selectOption('felt-08')
  await expect(page.locator('[data-testid="plot-slot-felt-08"]')).toBeVisible()
  await page.locator('[data-testid="plot-slot-felt-08"]').selectOption('5')
  await expect(page.locator('[data-testid="plot-per-pen"]')).toContainText('5 · Felt tip', { timeout: 60_000 })
  const svg = await exportFromView(page)
  expect(topLabels(svg)).toContain('05 · #1b1b1f · 30 cm/s · 0.80 mm · Felt tip 0.8 black')
})

/*
 * The 3D view lays its paper frame, its veil and its marks over the canvas.
 * Under the plot view they drew the viewport's paper outline across the sheet,
 * where it read as a plottable area the file did not have. And a change to the
 * pens showed nothing until the new sheet came: it now says so at once.
 */
test('nothing of the 3D view lies over the sheet, and a change shows as updating', async ({ page }) => {
  await boot(page)
  await page.fill('[data-testid="panel-filter"]', 'Paper frame')
  await page.waitForTimeout(450)
  await page.locator('input[type=checkbox][aria-label="Paper frame"]:visible').first()
    .evaluate((el) => { if (!el.checked) el.click() })
  await page.fill('[data-testid="panel-filter"]', '')
  await page.waitForTimeout(1500)
  await openPlot(page)
  await page.waitForTimeout(800)
  const hits = await page.evaluate(() => {
    const sheet = document.querySelector('[data-testid="plot-sheet"]').getBoundingClientRect()
    const out = []
    for (const fx of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      for (const fy of [0.1, 0.5, 0.9]) {
        const el = document.elementFromPoint(sheet.left + sheet.width * fx, sheet.top + sheet.height * fy)
        out.push(!!el?.closest('[data-testid="plot-view"]'))
      }
    }
    return out
  })
  expect(hits.every(Boolean), 'every point of the sheet area belongs to the plot view').toBe(true)

  await page.locator('[data-testid="plot-pens-on"]').check()
  await expect(page.locator('[data-testid="plot-updating"]')).toBeVisible({ timeout: 1_000 })
  await expect(page.locator('[data-testid="plot-updating"]')).toHaveCount(0, { timeout: 60_000 })
  await expect(page.locator('[data-testid="preflight-readout"]')).toContainText('pen up')
})

/*
 * The scroll wheel enlarges the sheet about the pointer. A global rule caps
 * every image at the width of its box, and past that width the sheet stopped
 * growing while the zoom still moved its corner: it slid away to the left.
 */
test('the wheel enlarges the sheet and keeps the point under the pointer', async ({ page }) => {
  await boot(page)
  await openPlot(page)
  await page.waitForTimeout(500)
  const img = page.locator('[data-testid="plot-preview"]')
  const box = async () => img.evaluate((el) => {
    const r = el.getBoundingClientRect()
    return { left: r.left, top: r.top, w: r.width, h: r.height }
  })
  const start = await box()
  const px = start.left + start.w * 0.4, py = start.top + start.h * 0.6
  await page.mouse.move(px, py)
  for (let i = 0; i < 4; i++) {
    await page.mouse.wheel(0, -400)
    await page.waitForTimeout(150)
  }
  const end = await box()
  expect(end.w, 'the sheet grew past the width of its box').toBeGreaterThan(start.w * 5)
  expect((px - end.left) / end.w).toBeCloseTo(0.4, 2)
  expect((py - end.top) / end.h).toBeCloseTo(0.6, 2)
})

/*
 * A plot of 270 000 strokes moved at 5 frames a second: each event laid the
 * image out again, and the browser drew every stroke again. A move must only
 * place pictures that are already drawn, and draw the sharp one at rest.
 */
test('a move places the drawn sheet, and only a rest draws it again', async ({ page }) => {
  await boot(page)
  await openPlot(page)
  const canvas = page.locator('[data-testid="plot-ink-canvas"]')
  await expect(canvas).toBeVisible({ timeout: 30_000 })
  const read = () => page.evaluate(() => {
    const img = document.querySelector('[data-testid="plot-preview"]')
    const c = document.querySelector('[data-testid="plot-ink-canvas"]')
    const r = img.getBoundingClientRect(), q = c.getBoundingClientRect()
    return { x: r.left, y: r.top, w: r.width, laidOut: img.offsetWidth, pixels: c.width, sharp: c.width / q.width, cx: q.left, cy: q.top }
  })
  await page.evaluate(() => {
    window.__draws = 0
    const draw = CanvasRenderingContext2D.prototype.drawImage
    CanvasRenderingContext2D.prototype.drawImage = function (...a) {
      if (this.canvas.dataset?.testid === 'plot-ink-canvas') window.__draws++
      return draw.apply(this, a)
    }
  })
  const draws = () => page.evaluate(() => window.__draws)
  const start = await read()
  const px = start.x + start.w / 2, py = start.y + 60

  // A drag moves both pictures by its own length. The whole sheet is drawn, so nothing is drawn again.
  await page.mouse.move(px, py)
  await page.mouse.down()
  await page.mouse.move(px + 120, py + 40, { steps: 20 })
  await page.mouse.up()
  await page.waitForTimeout(700)
  const moved = await read()
  expect([moved.x - start.x, moved.y - start.y].map(Math.round)).toEqual([120, 40])
  expect([moved.cx - start.cx, moved.cy - start.cy].map(Math.round)).toEqual([120, 40])
  expect(await draws()).toBe(0)

  // A zoom keeps the image as it was laid out, and draws the sharp part once, after it.
  for (let i = 0; i < 12; i++) await page.mouse.wheel(0, -100)
  await expect.poll(draws, { timeout: 5_000 }).toBe(1)
  await page.waitForTimeout(700)
  expect(await draws()).toBe(1)
  const near = await read()
  expect(near.w).toBeGreaterThan(start.w * 4)
  expect(near.laidOut).toBe(start.laidOut)
  expect(near.sharp, 'one canvas pixel per screen pixel').toBeCloseTo(1, 2)
})

/*
 * The paper is a real sheet now: a size sets the frame's shape and the sheet
 * width together, and the margin is in millimetres. With pens, the sheet marks
 * plot too: the north arrow lands in its pen's layer, at the pen's width.
 */
test('a paper size makes the page that sheet, and the north arrow plots with a pen', async ({ page }) => {
  test.setTimeout(240_000)
  await boot(page)
  // The north arrow needs ground to measure: the georeferenced fixture, seen from above.
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-testid="load-geotiff"]')])
  await chooser.setFiles('tests/testdata/geotiff.tif')
  await page.waitForFunction(
    () => /Elevation:\s*\d/.test(document.querySelector('[data-testid="panel-stats"]')?.textContent ?? ''),
    { timeout: 30_000 })
  await setSwitch(page, 'North arrow', 'North arrow', true)
  await page.waitForTimeout(1500)
  await openPlot(page)
  await page.locator('[data-testid="plot-paper-size"]').selectOption('a4')
  await expect(page.locator('[data-testid="plot-paper-readout"]')).toContainText('A4 portrait, 210 × 297 mm')
  await page.locator('[data-testid="plot-margin"]').fill('10')
  await expect(page.locator('[data-testid="plot-paper-readout"]')).toContainText('drawing area 190 × 277 mm')
  await page.locator('[data-testid="plot-pens-on"]').check()
  await expect(page.locator('[data-testid="plot-updating"]')).toHaveCount(0, { timeout: 60_000 })
  await expect(page.locator('[data-testid="plot-status"]')).toContainText('210 × 297 mm')

  const svg = await exportFromView(page)
  writeFileSync(path.join(OUT, 'plot-view-paper.svg'), svg)
  expect(svg).toMatch(/<svg[^>]* width="210\.000mm" height="297\.\d+mm"/)
  // The marks sit inside a pen layer, stroked in the pen's ink, with no fill.
  const marks = /<g id="layer-sheet-marks"[^>]*>.*?<g fill="none" stroke="(#[0-9a-f]{6})" stroke-width="([\d.]+)"/s.exec(svg)
  expect(marks, 'the sheet marks are written as a pen layer').not.toBeNull()
  const owner = svg.slice(0, svg.indexOf('id="layer-sheet-marks"')).match(/<g id="pen-[^"]+"[^>]*data-pen="([^"]+)"/g)
  expect(owner?.length, 'inside a pen layer').toBeGreaterThan(0)
  expect(marks[1]).toBe('#16161a')
})

/*
 * A pen draws at full ink: it cannot draw a line at 40 %. The view showed a
 * layer set lighter as the 3D view does, lighter than the plot. It now shows
 * every layer at full ink, mixed as transparent ink mixes, and says which
 * layers were set lighter.
 */
test('a layer set lighter plots at full ink, and inks mix where they cross', async ({ page }) => {
  test.setTimeout(240_000)
  await page.goto(`${PAGE}/?automation`)
  await page.waitForFunction(() => window.erzberg?.version === 1, null, { timeout: 60_000 })
  await page.evaluate(async () => {
    window.erzberg.setParams({
      enabledLines: true, colorLines: '#000000', opacityLines: 0.4,
      enabledCross: true, colorCross: '#c8202c', opacityCross: 1, angleCross: 60,
      enabledContours: true, colorContours: '#1a8a3e', opacityContours: 0.7,
      plotPens: true, bgColor: '#ffffff',
    })
    await window.erzberg.settle()
  })
  await openPlot(page)
  await expect(page.locator('[data-testid="plot-per-pen"]')).toBeVisible({ timeout: 60_000 })
  const warn = page.locator('[data-testid="plot-warnings"]')
  await expect(warn).toContainText('Lines (40 %)')
  await expect(warn).toContainText('Contours')
  await expect(warn).toContainText('plot darker than in the 3D view')

  // The file: every pen layer at full ink.
  const svg = await exportFromView(page)
  expect(svg).not.toMatch(/opacity="0\.\d+"/)
  // The sheet: full ink, and each pen multiplies onto the pens before it.
  const shown = await page.evaluate(async () => (await fetch(document.querySelector('[data-testid="plot-preview"]').src)).text())
  expect(shown).toContain('svg g { opacity: 1 } svg > g { mix-blend-mode: multiply }')
  // Red over green is darker than either ink: a dark brown, as dye inks mix.
  const mixed = await page.evaluate(async (src) => {
    const img = new Image()
    img.src = src
    await img.decode()
    const c = document.createElement('canvas')
    c.width = 1200; c.height = Math.round(1200 * img.naturalHeight / img.naturalWidth)
    const g = c.getContext('2d')
    g.drawImage(img, 0, 0, c.width, c.height)
    const d = g.getImageData(0, 0, c.width, c.height).data
    let redish = 0, darkWarm = 0
    for (let i = 0; i < d.length; i += 4) {
      const [r, gr, b] = [d[i], d[i + 1], d[i + 2]]
      if (r > 150 && gr < 90 && b < 90) redish++
      if (r < 70 && gr < 50 && b < 40 && r > b) darkWarm++
    }
    return { redish, darkWarm }
  }, await page.locator('[data-testid="plot-preview"]').getAttribute('src'))
  expect(mixed.redish, 'red ink shows on its own').toBeGreaterThan(0)
  expect(mixed.darkWarm, 'red over green turns dark brown').toBeGreaterThan(0)
  await page.screenshot({ path: path.join(OUT, 'plot-view-inks.png') })
})

/*
 * The image paints each pen layer flat, so a pen crossing its own line looked
 * no darker. Transparent ink does get darker there: the sheet now draws every
 * stroke on its own, with multiply.
 */
test('the same ink darkens where it crosses itself', async ({ page }) => {
  test.setTimeout(240_000)
  await page.goto(`${PAGE}/?automation`)
  await page.waitForFunction(() => window.erzberg?.version === 1, null, { timeout: 60_000 })
  await page.evaluate(async () => {
    window.erzberg.setParams({
      enabledLines: true, colorLines: '#000000', opacityLines: 1,
      enabledCross: true, colorCross: '#000000', opacityCross: 1, angleCross: 60,
      plotPens: true, plotPenMap: JSON.stringify({ '#000000': 'fineliner-03-blue' }), bgColor: '#ffffff',
    })
    await window.erzberg.settle()
  })
  await openPlot(page)
  const canvas = page.locator('[data-testid="plot-ink-canvas"]')
  await expect(canvas).toBeVisible({ timeout: 60_000 })
  await expect.poll(async () => Number(await canvas.getAttribute('data-drawn')), { timeout: 30_000 }).toBeGreaterThan(100)
  const px = await canvas.evaluate((el) => {
    const d = el.getContext('2d').getImageData(0, 0, el.width, el.height).data
    let single = 0, crossed = 0
    for (let i = 0; i < d.length; i += 4) {
      const [r, g, b] = [d[i], d[i + 1], d[i + 2]]
      // The pen's blue, #1f44a8, once; and twice, about #04126e.
      if (Math.abs(r - 31) < 12 && Math.abs(g - 68) < 14 && Math.abs(b - 168) < 14) single++
      if (r < 14 && g < 34 && b > 80 && b < 135) crossed++
    }
    return { single, crossed }
  })
  expect(px.single, 'one layer of ink is the pen colour').toBeGreaterThan(0)
  expect(px.crossed, 'two layers of the same ink are darker').toBeGreaterThan(0)
})

// Plotting one pen at a time: a pen switched off leaves the file and the
// totals, and keeps its slot.
test('a pen switched off leaves the file and keeps its slot', async ({ page }) => {
  test.setTimeout(240_000)
  await page.goto(`${PAGE}/?automation`)
  await page.waitForFunction(() => window.erzberg?.version === 1, null, { timeout: 60_000 })
  await page.evaluate(async () => {
    window.erzberg.setParams({
      enabledLines: true, colorLines: '#000000', opacityLines: 1,
      enabledCross: true, colorCross: '#c8202c', opacityCross: 1, angleCross: 60,
      plotPens: true, plotPenMap: '{}', plotPensOff: '{}', bgColor: '#ffffff',
    })
    await window.erzberg.settle()
  })
  await openPlot(page)
  const readout = page.locator('[data-testid="preflight-readout"]')
  const perPen = page.locator('[data-testid="plot-per-pen"]')
  await expect(perPen).toContainText('Fineliner 0.3 red', { timeout: 60_000 })
  const strokes = async () => Number(/([\d,]+) strokes/.exec(await readout.textContent())[1].replace(/,/g, ''))
  const both = await strokes()
  const all = await exportFromView(page)
  const red = topLabels(all).find((l) => l.includes('Fineliner 0.3 red'))
  expect(red).toBeTruthy()

  await page.locator('[data-testid="plot-pen-on-fineliner-03"]').uncheck()
  await expect(perPen.locator('tr', { hasText: 'Fineliner 0.3 black' })).toContainText('off', { timeout: 60_000 })
  await expect(page.locator('[data-testid="plot-updating"]')).toHaveCount(0, { timeout: 60_000 })
  expect(await strokes()).toBeLessThan(both)
  const one = await exportFromView(page)
  const labels = topLabels(one).filter((l) => !l.startsWith('%'))
  // Only the red pen is left, in the slot it had.
  expect(labels).toEqual([red])
  expect(one).not.toContain('data-pen="fineliner-03"')

  await page.locator('[data-testid="plot-pen-on-fineliner-03"]').check()
  await expect(page.locator('[data-testid="plot-updating"]')).toHaveCount(0, { timeout: 60_000 })
  await expect.poll(strokes, { timeout: 60_000 }).toBe(both)
})

/*
 * 1:1 assumed 96 pixels per inch, which few screens have. The screen is now
 * measured once with a ruler, and 1:1 uses that measure from then on.
 */
test('a measured screen makes 1:1 real size, and Escape closes only the measure', async ({ page }) => {
  test.setTimeout(240_000)
  await boot(page)
  await page.evaluate(() => localStorage.removeItem('erzberg.screen.v1'))
  await openPlot(page)
  const status = page.locator('[data-testid="plot-status"]')
  // The view fits each new sheet once: wait for the last one before 1:1.
  await expect(page.locator('[data-testid="plot-updating"]')).toHaveCount(0, { timeout: 60_000 })
  await expect(status).toContainText('of real size')
  await page.waitForTimeout(1000)
  await page.locator('[data-testid="plot-true-size"]').click()
  await expect(status).toContainText('100 % of real size (screen not measured)')

  await page.locator('[data-testid="plot-measure-screen"]').click()
  const dialog = page.locator('[data-testid="screen-measure"]')
  await expect(dialog).toBeVisible()
  await expect(page.locator('[data-testid="screen-bar-end"]')).toBeFocused()
  // Escape closes the measure, and the plot view stays open.
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(page.locator('[data-testid="plot-view"]')).toBeVisible()

  // A screen of 5 CSS pixels per mm: the 100 mm bar is 500 pixels long.
  await page.locator('[data-testid="plot-measure-screen"]').click()
  const end = page.locator('[data-testid="screen-bar-end"]')
  const now = Number(await end.getAttribute('aria-valuenow'))
  for (let i = 0; i < Math.floor((500 - now) / 10); i++) await end.press('Shift+ArrowRight')
  for (let i = 0; i < 500 - now - 10 * Math.floor((500 - now) / 10); i++) await end.press('ArrowRight')
  await expect(end).toHaveAttribute('aria-valuenow', '500')
  await expect(page.locator('[data-testid="screen-ppi"]')).toContainText('127 pixels per inch')
  await page.locator('[data-testid="screen-save"]').click()
  await expect(dialog).toHaveCount(0)

  // 1:1 now draws the sheet at 5 pixels per mm.
  await expect(status).toContainText(/100 % of real size · /)
  await expect(page.locator('[data-testid="plot-measure-screen"]')).toHaveText('Screen ✓')
  const sheetMm = Number(/(\d+) ×/.exec(await status.textContent())[1])
  const width = await page.locator('[data-testid="plot-preview"]').evaluate((el) => el.getBoundingClientRect().width)
  expect(width / sheetMm).toBeCloseTo(5, 1)

  // The measure belongs to the screen, so it is still there after a reload.
  await page.reload()
  await page.waitForSelector('text=Grid:', { state: 'attached', timeout: 30_000 })
  await openPlot(page)
  await expect(page.locator('[data-testid="plot-updating"]')).toHaveCount(0, { timeout: 60_000 })
  await page.waitForTimeout(1000)
  await page.locator('[data-testid="plot-true-size"]').click()
  await expect(status).toContainText(/100 % of real size · /)
  await page.evaluate(() => localStorage.removeItem('erzberg.screen.v1'))
})

/*
 * The plotter and the pens belong to the person, so the repository ships only
 * generic ones. A setup file carries a person's own: export, then import.
 */
test('a setup file carries the plotter and the pens out and back in', async ({ page }) => {
  test.setTimeout(240_000)
  await boot(page)
  await openPlot(page)
  await page.locator('[data-testid="plot-pens-on"]').check()
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('[data-testid="plot-setup-export"]').click(),
  ])
  expect(dl.suggestedFilename()).toBe('erzberg-plotter-setup.json')
  const chunks = []
  for await (const c of await dl.createReadStream()) chunks.push(c)
  const exported = JSON.parse(Buffer.concat(chunks).toString('utf-8'))
  expect(exported).toMatchObject({ format: 'erzberg-plotter-setup', version: 1, plotter: { name: 'Pen plotter' } })
  expect(exported.pens.map((q) => q.id)).toContain('fineliner-03')

  // A person's own setup replaces both.
  const mine = {
    ...exported,
    plotter: { name: 'My plotter', downSpeed: 100, upSpeed: 400, liftSeconds: 0.104 },
    pens: [{ id: 'mine-03', name: 'My black 0.3', color: '#101014', width: 0.3, dot: 0.33, speed: 10, solid: 0.9, measured: true }],
  }
  await page.locator('[data-testid="plot-setup-file"]').setInputFiles({
    name: 'mine.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(mine)),
  })
  await expect(page.locator('[data-testid="plot-setup-note"]')).toHaveText('Loaded My plotter and 1 pens.')
  await expect(page.locator('[data-testid="plot-plotter-name"]')).toHaveValue('My plotter')
  await expect(page.locator('[data-testid="plot-lift-time"]')).toHaveValue('0.104')
  await expect(page.locator('[data-testid="plot-slot-mine-03"]')).toBeVisible({ timeout: 60_000 })

  // A file that is not a setup changes nothing, and says so.
  await page.locator('[data-testid="plot-setup-file"]').setInputFiles({
    name: 'other.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"other"}'),
  })
  await expect(page.locator('[data-testid="plot-setup-note"]')).toHaveText('The file is not an Erzberg plotter setup. Nothing was changed.')
  await expect(page.locator('[data-testid="plot-plotter-name"]')).toHaveValue('My plotter')

  // Back to the generic setup for the other tests.
  await page.evaluate(() => { localStorage.removeItem('erzberg.pens.v1'); localStorage.removeItem('erzberg.plotter.v1') })
})
