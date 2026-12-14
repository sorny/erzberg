import { test } from '@playwright/test'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

/**
 * Performance sweep: every preset and every draw mode on one large raster.
 *
 * Opt-in, because it runs for many minutes and needs a raster that is not in
 * the repo. Put any GeoTIFF at tests/testdata/large.tif (git ignores it), then:
 *
 *   SWEEP=1 npx playwright test tests/perf-sweep.spec.js
 *
 * `SWEEP_APP=url` measures another server, such as a production build.
 * `SWEEP_ONLY=presets` or `SWEEP_ONLY=modes` runs one half. `SWEEP_MATCH=text`
 * keeps the presets or modes whose name contains that text. `SWEEP_LABEL=name`
 * names the result file, so a run before a change and one after it can be
 * compared: test-results/perf-sweep-<label>.json.
 *
 * Each row times what a person waits for:
 * - build: the geometry worker's own time, for each build the change caused;
 * - settle: from the change to a still plate, less the 600 ms quiet window;
 * - block: the longest main-thread frame while the plate settled;
 * - drag: the median and the worst frame while the camera is dragged.
 */
const FIXTURE = 'tests/testdata/large.tif'
// The dev server by default. `SWEEP_APP=http://localhost:4173` measures a
// production build under `vite preview`, with the raster linked into dist/.
const APP = process.env.SWEEP_APP ?? 'http://localhost:5173'
const QUIET = 600

const ON = process.env.SWEEP === '1' && existsSync(FIXTURE)
const LABEL = process.env.SWEEP_LABEL ?? 'run'
const ONLY = process.env.SWEEP_ONLY ?? null
const MATCH = (process.env.SWEEP_MATCH ?? '').toLowerCase()

test.describe('performance sweep', () => {
  test.skip(!ON, `opt-in: SWEEP=1 and ${FIXTURE} present`)
  test.describe.configure({ retries: 0 })

  /** Opens the app, loads the raster once, returns a page ready for rows. */
  async function open(page) {
    const perf = []
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('crash', () => errors.push('the page crashed'))
    page.on('console', (m) => {
      const t = m.text()
      const hit = /^\[Perf\] Terrain ready Main: (\d+)ms/.exec(t)
      if (hit) perf.push(Number(hit[1]))
    })
    await page.goto(`${APP}/?automation`)
    await page.waitForFunction(() => window.erzberg?.version === 1, null, { timeout: 60_000 })
    const t0 = Date.now()
    const size = await page.evaluate((url) => window.erzberg.loadRaster('large.tif', url), `${APP}/${FIXTURE}`)
    const loadMs = Date.now() - t0
    const gpu = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2')
      const ext = gl?.getExtension('WEBGL_debug_renderer_info')
      return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown'
    })
    return { perf, errors, size, loadMs, gpu }
  }

  /** Applies one change and measures the settle, then a camera drag. */
  async function row(page, meta, name, change) {
    const { perf, errors } = meta
    perf.length = 0
    errors.length = 0
    const settle = await page.evaluate(async (args) => {
      const [kind, value, quiet] = args
      const gaps = []
      let last = performance.now(), running = true
      const tick = () => { const now = performance.now(); gaps.push(now - last); last = now; if (running) requestAnimationFrame(tick) }
      requestAnimationFrame(tick)
      const t0 = performance.now()
      let error = null
      try {
        if (kind === 'preset') await window.erzberg.applyPreset(`${value}.json`, `/presets/${encodeURIComponent(value)}.json`)
        else window.erzberg.setModes([value], true)
        await window.erzberg.settle({ quietMs: quiet })
      } catch (e) { error = String(e?.message ?? e) }
      running = false
      const ms = performance.now() - t0 - quiet
      return { ms, block: Math.max(0, ...gaps), error, heapMb: performance.memory ? performance.memory.usedJSHeapSize / 1e6 : null }
    }, [change.kind, change.value, QUIET])
    const builds = [...perf]
    const base = {
      name, kind: change.kind,
      buildMs: builds, settleMs: Math.round(settle.ms), blockMs: Math.round(settle.block),
      heapMb: settle.heapMb && Math.round(settle.heapMb),
    }

    // A drag across the canvas, as a hand would orbit the plate. A change that
    // takes the canvas away is a finding, not a reason to wait for ever.
    const box = await page.locator('canvas').first().boundingBox({ timeout: 10_000 }).catch(() => null)
    if (!box) {
      return { ...base, dragMedianMs: null, dragWorstMs: null, dragBuilds: 0, lost: true,
        error: [settle.error, 'no canvas after the change', ...errors].filter(Boolean).join('; ') }
    }
    const cx = box.x + box.width / 2, cy = box.y + box.height / 2
    await page.evaluate(() => {
      window.__gaps = []
      let last = performance.now()
      window.__dragRun = true
      const tick = () => { const now = performance.now(); window.__gaps.push(now - last); last = now; if (window.__dragRun) requestAnimationFrame(tick) }
      requestAnimationFrame(tick)
    })
    await page.mouse.move(cx, cy)
    await page.mouse.down()
    for (let i = 1; i <= 40; i++) {
      await page.mouse.move(cx + i * 6, cy + Math.sin(i / 6) * 20)
      await page.waitForTimeout(16)
    }
    await page.mouse.up()
    const drag = await page.evaluate(() => {
      window.__dragRun = false
      const g = window.__gaps.slice(1).sort((a, b) => a - b)
      return { median: g[Math.floor(g.length / 2)] ?? 0, worst: g[g.length - 1] ?? 0, frames: g.length }
    })
    const dragBuilds = perf.length - builds.length
    // Let any rebuild the drag started finish before the next row.
    await page.evaluate(() => window.erzberg.settle({ quietMs: 300 })).catch(() => {})
    return {
      ...base, dragMedianMs: Math.round(drag.median), dragWorstMs: Math.round(drag.worst), dragBuilds,
      error: [settle.error, ...errors].filter(Boolean).join('; ') || null,
    }
  }

  /** Runs the rows, printing each as it lands; reopens the page after a lost canvas. */
  async function sweep(page, meta, items) {
    const rows = []
    for (const [name, change] of items) {
      const r = await row(page, meta, name, change)
      rows.push(r)
      console.log(`  ${String(r.settleMs).padStart(6)} ms  ${name}${r.error ? `  ERROR ${r.error}` : ''}`)
      if (r.lost) Object.assign(meta, await open(page))
    }
    return rows
  }

  function report(kind, meta, rows) {
    mkdirSync('test-results', { recursive: true })
    const file = path.join('test-results', `perf-sweep-${LABEL}-${kind}.json`)
    writeFileSync(file, JSON.stringify({ ...meta, rows }, null, 1))
    const sorted = [...rows].sort((a, b) => b.settleMs - a.settleMs)
    console.log(`\n${kind}: ${rows.length} rows on ${meta.size.width}×${meta.size.height}, load ${meta.loadMs} ms, GPU ${meta.gpu}`)
    console.log('settle  block  drag(med/worst)  builds  name')
    for (const r of sorted) {
      console.log(`${String(r.settleMs).padStart(6)} ${String(r.blockMs).padStart(6)} ${String(r.dragMedianMs ?? '-').padStart(6)}/${String(r.dragWorstMs ?? '-').padEnd(6)} ` +
        `${(r.buildMs.join('+') || '-').padStart(10)}${r.dragBuilds ? ` (+${r.dragBuilds} on drag)` : ''}  ${r.name}${r.error ? `  ERROR ${r.error}` : ''}`)
    }
    console.log(`written to ${file}`)
  }

  test('every preset', async ({ page }) => {
    test.skip(ONLY === 'modes')
    test.setTimeout(3 * 60 * 60_000)
    const meta = await open(page)
    const names = (await page.evaluate(() => window.erzberg.catalog().presets))
      .filter((n) => n.toLowerCase().includes(MATCH))
    const rows = await sweep(page, meta, names.map((n) => [n, { kind: 'preset', value: n }]))
    report('presets', meta, rows)
  })

  test('every draw mode', async ({ page }) => {
    test.skip(ONLY === 'presets')
    test.setTimeout(3 * 60 * 60_000)
    const meta = await open(page)
    const modes = (await page.evaluate(() => window.erzberg.catalog().modes))
      .filter((m) => `${m.id} ${m.label}`.toLowerCase().includes(MATCH))
    const rows = await sweep(page, meta, modes.map((m) => [`${m.label} (${m.id})`, { kind: 'mode', value: m.id }]))
    report('modes', meta, rows)
  })
})
