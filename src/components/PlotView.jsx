/**
 * The plot view: the sheet as the plotter will draw it.
 *
 * The viewport shows the plate. This shows the file: the SVG the exporter
 * writes, after occlusion, the frame, the clean-up and the hatch, drawn in the
 * pens it will be plotted with — their colours, their line widths on paper and
 * their tap sizes. It is the exact string the SVG button would save, shown as
 * an image, so what is seen here is what the plotter is given.
 *
 * The column beside it holds every setting that only a plot needs: which pen
 * draws each ink and in which carousel slot, the pen library, the clean-up,
 * the area fill and the plotter's speeds, with what the plot will cost.
 *
 * The 3D canvas stays mounted under the view: the exporter projects through
 * its camera. The preview is rebuilt by the App, half a second after a change.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { pensOf } from '../utils/pens'
import { DEFAULT_PENS, PEN_SLOTS, nearestPen, newPen, penOfInk, sanitizePen, slotsOf } from '../utils/penLibrary'
import { penHatchPlan } from '../utils/hatchFill'
import { AS_DRAWN, cleanupFor, plotEstimate, recommendPlot } from '../utils/penRoute'
import { isDarkBackground } from '../utils/colorUtils'
import { drawInkSheet, parseInkSheet } from '../utils/inkSheet'
import { PAPER_SIZES, marginFraction, marginMm, sheetKeys, sheetOf } from '../utils/frame'
import { DEFAULT_PLOTTER } from '../utils/plotterProfile'
import { readScreen, screenPxPerMm, writeScreen } from '../utils/screenScale'
import { readSetupFile, setupFile } from '../utils/plotterSetup'
import ScreenMeasure from './ScreenMeasure'
import {
  ACCENT, ACCENT_TEXT, BG, BORDER, Btn, DESK, DIM, FONT, Fold, GLASS_BG, GLASS_BORDER, GLASS_TEXT,
  InlineSl, Key, MONO, MUTED, SegGroup, SegRow, Select, SelectRow, SURF, TEXT, Tog, VEIL, WARN,
} from './panel/ui'

const COLUMN_W = 312
/** A carousel pen change is automatic and takes a few seconds. */
const CAROUSEL_CHANGE_SECONDS = 5

/** The inks the plate draws, as the rows the pen table maps: one per ink, one per layer in many inks. */
function inkEntries(rows) {
  const out = new Map()
  for (const r of rows) {
    if (r.kind === 'mixed') {
      const key = `layer:${r.id}`
      out.set(key, { key, inks: r.inks, names: [r.name], mixed: true, areas: false })
      continue
    }
    for (const ink of r.inks) {
      const e = out.get(ink) ?? { key: ink, inks: [ink], names: [], mixed: false, areas: false }
      if (!e.names.includes(r.name)) e.names.push(r.name)
      if (r.kind === 'areas') e.areas = true
      out.set(ink, e)
    }
  }
  return [...out.values()]
}

const metres = (mm) => `${(mm / 1000).toFixed(mm < 10000 ? 2 : 1)} m`
const minutes = (m) => (m < 1 ? '<1 min' : m < 90 ? `${Math.round(m)} min` : `${(m / 60).toFixed(1)} h`)

function Swatch({ hex, size = 12, ramp }) {
  return (
    <span aria-hidden="true" style={{
      width: ramp ? 2 * size : size, height: size, borderRadius: 3, flexShrink: 0,
      background: ramp ? `linear-gradient(90deg, ${ramp.join(', ')})` : hex,
      boxShadow: `inset 0 0 0 1px ${BORDER}`,
    }} />
  )
}

function Group({ title, children, testId }) {
  return (
    <section data-testid={testId} style={{ borderTop: `1px solid ${BORDER}`, padding: '10px 14px 8px' }}>
      <h3 style={{ margin: '0 0 6px', fontSize: 11, fontWeight: 600, color: DIM, letterSpacing: '.02em' }}>{title}</h3>
      {children}
    </section>
  )
}

const small = { fontSize: 11, color: MUTED, lineHeight: 1.5 }
const numInput = {
  width: '100%', minWidth: 0, background: SURF, color: TEXT, border: `1px solid ${BORDER}`, borderRadius: 3,
  fontSize: 11, padding: '2px 4px', fontFamily: MONO, boxSizing: 'border-box',
}

/** The pen library, as a list of small editable rows. */
function PenLibraryEditor({ pens, setPens }) {
  const update = (id, patch) => setPens(pens.map((p) => (p.id === id ? sanitizePen({ ...p, ...patch, measured: false }) : p)))
  // A text field that takes a number: the browser's spin arrows took half of
  // a narrow number field, and a value such as 0.33 was cut off.
  const num = (pen, key, scale = 1) => (
    <input type="text" inputMode="decimal" aria-label={`${pen.name} ${key}`} data-testid={`pen-${pen.id}-${key}`}
      defaultValue={pen[key] == null ? '' : String(+(pen[key] * scale).toFixed(3))}
      key={`${pen.id}-${key}-${pen[key]}`}
      onBlur={(e) => {
        const v = e.target.value.trim().replace(',', '.')
        const n = Number(v)
        if (v !== '' && !Number.isFinite(n)) { e.target.value = pen[key] == null ? '' : String(+(pen[key] * scale).toFixed(3)); return }
        update(pen.id, { [key]: v === '' ? null : n / scale })
      }}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
      style={{ ...numInput, textAlign: 'right' }} />
  )
  // The four values share the row's width; the name and colour sit above them.
  const cols = 'repeat(4, minmax(0, 1fr)) 16px'
  return (
    <div data-testid="pen-library">
      <div style={{ display: 'grid', gridTemplateColumns: cols, gap: 4, ...small, marginBottom: 2, textAlign: 'right' }}>
        <span title="Line width on paper, mm">line mm</span><span title="Tap diameter on paper, mm">tap mm</span>
        <span title="Pen-down speed, cm/s">cm/s</span><span title="Coverage at which hatching first looks solid, %">solid %</span><span />
      </div>
      {pens.map((pen) => (
        <div key={pen.id} style={{ marginBottom: 6 }}>
          <div style={{ display: 'flex', gap: 4, alignItems: 'center', marginBottom: 2 }}>
            <input type="color" className="hmc" value={pen.color} aria-label={`${pen.name} colour`}
              onChange={(e) => update(pen.id, { color: e.target.value })} />
            <input type="text" defaultValue={pen.name} key={`${pen.id}-name-${pen.name}`} aria-label="Pen name"
              onBlur={(e) => update(pen.id, { name: e.target.value })}
              style={{ ...numInput, fontFamily: FONT, flex: 1 }} />
            {pen.measured && <span title="Measured on a test plot" style={{ fontSize: 10, color: ACCENT_TEXT }}>measured</span>}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: cols, gap: 4, alignItems: 'center' }}>
            {num(pen, 'width')}{num(pen, 'dot')}{num(pen, 'speed')}{num(pen, 'solid', 100)}
            <button type="button" aria-label={`Remove ${pen.name}`} title="Remove the pen"
              disabled={pens.length <= 1}
              onClick={() => setPens(pens.filter((p) => p.id !== pen.id))}
              style={{ background: 'none', border: 'none', color: MUTED, cursor: 'pointer', fontSize: 13, padding: 0 }}>×</button>
          </div>
        </div>
      ))}
      <div style={{ display: 'flex', gap: 4, marginTop: 4 }}>
        <Btn block data-testid="pen-add" onClick={() => setPens([...pens, newPen()])}>Add pen</Btn>
        <Btn block data-testid="pen-reset"
          onClick={() => {
            if (window.confirm('Replace your pens with the starting pens? Export your setup first to keep them.')) setPens(DEFAULT_PENS.map((p) => ({ ...p })))
          }}
          title="Replace the library with the generic starting pens">Starting pens</Btn>
      </div>
      <div style={{ ...small, marginTop: 6 }}>
        Line and tap are widths on paper in mm: measure them on a test plot. Solid is the coverage, in % of
        the line width per line spacing, at which hatching with the pen first looks solid. It sets the hatch:
        an area in the pen's own colour is hatched exactly as close as the pen needs to look solid.
      </div>
    </div>
  )
}

export function PlotView({
  view, sv, style, lineGeo, p, pens: library, setPens, preview, busy, pct, error,
  plotter = DEFAULT_PLOTTER, setPlotter = () => {},
  onRefresh, onExport, onClose, rightInset = 0,
}) {
  const wrapRef = useRef(null)
  const [cam, setCam] = useState(null)   // { scale: CSS px per mm, x, y }
  const dragRef = useRef(null)
  const [recommended, setRecommended] = useState(null)
  const [showLibrary, setShowLibrary] = useState(false)

  const penOn = !!view.plotPens
  const paper = style.bgColor ?? '#ffffff'
  const rows = useMemo(() => pensOf(lineGeo, p).rows, [lineGeo, p])
  const entries = useMemo(() => inkEntries(rows), [rows])
  const map = view.plotPenMap ?? {}

  const penOfEntry = (e) => (e.mixed
    ? (library.find((q) => q.id === map[e.key]) ?? nearestPen(e.inks[0] ?? '#000000', library))
    : penOfInk(e.key, map, library))
  const inUse = []
  for (const e of entries) {
    const pen = penOfEntry(e)
    if (pen && !inUse.some((q) => q.id === pen.id)) inUse.push(pen)
  }
  const slots = slotsOf(inUse.map((q) => q.id), view.plotSlots ?? {})

  const setMap = (key, id) => {
    const next = { ...map }
    if (id) next[key] = id
    else delete next[key]
    sv({ plotPenMap: next })
  }
  // The setup file: the plotter and the pen library, out and in.
  const setupInput = useRef(null)
  const [setupNote, setSetupNote] = useState(null)
  const exportSetup = () => {
    const blob = new Blob([setupFile(plotter, library)], { type: 'application/json' })
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'erzberg-plotter-setup.json' })
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    setSetupNote({ text: `Saved ${plotter.name} and ${library.length} pens.` })
  }
  const importSetup = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const setup = readSetupFile(await file.text())
      setPlotter(setup.plotter)
      setPens(setup.pens)
      setSetupNote({ text: `Loaded ${setup.plotter.name} and ${setup.pens.length} pens.` })
    } catch (err) {
      setSetupNote({ error: true, text: `${err.message} Nothing was changed.` })
    }
  }
  const off = view.plotPensOff ?? {}
  const setOn = (id, on) => {
    const next = { ...off }
    if (on) delete next[id]
    else next[id] = true
    sv({ plotPensOff: next })
  }
  const setSlot = (id, s) => {
    const next = { ...(view.plotSlots ?? {}) }
    if (s) next[id] = Number(s)
    else delete next[id]
    sv({ plotSlots: next })
  }

  /* ── The sheet ─────────────────────────────────────────────────────────── */

  const page = useMemo(() => {
    const m = preview?.svg?.match(/<svg[^>]*\swidth="([\d.]+)mm" height="([\d.]+)mm"/)
    return m ? { w: Number(m[1]), h: Number(m[2]) } : null
  }, [preview])

  // The file, with one line of CSS for the screen, which the saved file does
  // not have. Every layer is at full ink, because a pen cannot draw lighter.
  // Each pen layer multiplies onto what the pens before it drew: an ink is a
  // dye, a coloured filter on the paper, so red over green turns dark brown
  // and any colour over black stays black. Multiplying gives the same colour
  // in either order, as two transparent inks do. A pigment or gel ink would
  // cover what is under it, and this would not be right for it.
  const url = useMemo(() => {
    if (!preview?.svg) return null
    const css = isDarkBackground(paper)
      ? '<style>svg g { opacity: 1 }</style>'
      : '<style>svg g { opacity: 1 } svg > g { mix-blend-mode: multiply }</style>'
    const svg = css ? preview.svg.replace(/(<svg[^>]*>)/, `$1${css}`) : preview.svg
    return URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  }, [preview, paper])
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])

  // Over the image, the same strokes drawn one at a time with multiply: where
  // a pen crosses its own line, overlaps it or draws it again (Passes), the
  // ink darkens as transparent ink does. The image cannot show that, because
  // it paints each pen layer flat. Only with pens, which is what the plotter
  // draws, and on light paper, where ink darkens it.
  // A change marks the sheet stale at once; the build starts half a second
  // later. Both count as updating, so a pen change shows from the first moment.
  const updating = !!preview && (busy || !!preview.stale)
  const inkSheet = useMemo(() => {
    const svg = preview?.svg
    if (!svg || isDarkBackground(paper) || !/ data-pen="/.test(svg)) return null
    return parseInkSheet(svg)
  }, [preview, paper])
  const canvasRef = useRef(null)
  const [inkDrawn, setInkDrawn] = useState(false)
  useEffect(() => {
    setInkDrawn(false)
    const el = canvasRef.current, wrap = wrapRef.current
    if (!inkSheet || !el || !wrap || !cam || !page || updating) return undefined
    // Drawn once the sheet is still: while it moves, the image shows.
    const t = setTimeout(() => {
      const r = wrap.getBoundingClientRect()
      const dpr = window.devicePixelRatio || 1
      el.width = Math.round(r.width * dpr)
      el.height = Math.round(r.height * dpr)
      const ctx = el.getContext('2d')
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, el.width, el.height)
      ctx.fillStyle = paper
      ctx.fillRect(cam.x * dpr, cam.y * dpr, page.w * cam.scale * dpr, page.h * cam.scale * dpr)
      const [vx, vy, vw] = inkSheet.viewBox
      const k = (page.w / vw) * cam.scale
      const drawn = drawInkSheet(ctx, inkSheet, {
        scale: k * dpr, x: cam.x * dpr, y: cam.y * dpr, multiply: true,
        view: [vx - cam.x / k, vy - cam.y / k, vx + (r.width - cam.x) / k, vy + (r.height - cam.y) / k],
      })
      el.dataset.drawn = String(drawn)
      setInkDrawn(true)
    }, 140)
    return () => clearTimeout(t)
  }, [inkSheet, cam, page, paper, updating])

  const fit = () => {
    const el = wrapRef.current
    if (!el || !page) return
    const r = el.getBoundingClientRect()
    const scale = Math.min((r.width - 64) / page.w, (r.height - 96) / page.h)
    setCam({ scale, x: (r.width - page.w * scale) / 2, y: (r.height - page.h * scale) / 2 })
  }
  // Real size: from the person's measure of this screen, else the browser's
  // guess of 96 pixels per inch, which few screens have.
  const [screenSaved, setScreenSaved] = useState(() => readScreen())
  const [measuring, setMeasuring] = useState(false)
  // Scaling the page in the browser changes the pixel ratio and fires a resize: read the scale again.
  const [, setScreenTick] = useState(0)
  useEffect(() => {
    const on = () => setScreenTick((t) => t + 1)
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  const real = screenPxPerMm(screenSaved)
  const trueSize = (pxPerMm = real.pxPerMm) => {
    const el = wrapRef.current
    if (!el || !page) return
    const r = el.getBoundingClientRect()
    const scale = pxPerMm
    setCam({ scale, x: (r.width - page.w * scale) / 2, y: (r.height - page.h * scale) / 2 })
  }
  const saveMeasure = (pxPerMm) => {
    writeScreen(pxPerMm)
    const saved = readScreen()
    setScreenSaved(saved)
    setMeasuring(false)
    trueSize(screenPxPerMm(saved).pxPerMm)
  }
  // Fit once the first sheet arrives, and again when its size changes.
  const pageKey = page ? `${page.w}x${page.h}` : ''
  useEffect(() => { if (page) fit() }, [pageKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const onWheel = (e) => {
    if (!cam) return
    const r = wrapRef.current.getBoundingClientRect()
    const mx = e.clientX - r.left, my = e.clientY - r.top
    const k = Math.exp(-e.deltaY * 0.0015)
    // Up to about sixteen times life size: a 0.3 mm line is then 18 px wide.
    const scale = Math.min(60, Math.max(0.2, cam.scale * k))
    const f = scale / cam.scale
    setCam({ scale, x: mx - (mx - cam.x) * f, y: my - (my - cam.y) * f })
  }
  const onDown = (e) => {
    // A press on a button of the toolbar is a click, not a drag: capturing the
    // pointer sent the click to the sheet, and Fit and 1:1 did nothing.
    if (!cam || e.target.closest('button')) return
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y }
  }
  const onMove = (e) => {
    const d = dragRef.current
    if (!d) return
    setCam((c) => ({ ...c, x: d.cx + e.clientX - d.x, y: d.cy + e.clientY - d.y }))
  }
  const onUp = () => { dragRef.current = null }

  /* ── What the plot costs ───────────────────────────────────────────────── */

  // A sheet from before the last change stays on screen, but its numbers wait.
  const stats = preview && !preview.stale ? preview.stats : null
  const widthMm = view.plotWidthMm ?? 297
  const mmOf = (px) => (stats ? (px * widthMm) / Math.max(1, stats.width) : 0)
  const upSpeed = plotter.upSpeed
  const lift = plotter.liftSeconds
  const setPlot = (patch) => setPlotter({ ...plotter, ...patch })
  // The real sheet: a listed size, a custom width, or the canvas shape when
  // there is no paper frame. The page the preview read is the canvas's shape.
  const sheet = sheetOf(view, page ? page.w / Math.max(1, page.h) : 1.5)
  const sizeOf = PAPER_SIZES.find((q) => q.id === sheet.id)
  const margin = view.showFrame ? marginMm(view, sheet) : 0
  const mmText = (v) => (Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : v.toFixed(1))
  const pickSize = (id) => {
    if (id === 'canvas') sv({ showFrame: false })
    else if (id === 'custom') sv({ showFrame: true })
    else sv(sheetKeys(id, !!view.frameLandscape))
  }
  const pickOrientation = (landscape) => sv({ frameLandscape: landscape, ...(sizeOf ? sheetKeys(sizeOf.id, landscape) : {}) })
  const perPen = penOn && stats?.penList ? stats.penList.map((q) => ({
    ...q,
    est: plotEstimate({
      ink: q.ink, travel: q.travel, widthPx: stats.width, widthMm, strokes: q.strokes,
      downSpeed: q.speed * 10, upSpeed, liftSeconds: lift,
    }),
  })) : null
  const total = (() => {
    if (!stats) return null
    if (perPen) {
      const plotted = perPen.filter((q) => !q.off)
      const m = plotted.reduce((a, q) => a + (q.est?.minutes ?? 0), 0) +
        (Math.max(0, plotted.length - 1) * CAROUSEL_CHANGE_SECONDS) / 60
      return { minutes: m }
    }
    return plotEstimate({
      ink: stats.ink, travel: view.plotPenOrder ? stats.travelOrdered : stats.travelAsBuilt,
      widthPx: stats.width, widthMm, strokes: stats.strokes, penChanges: Math.max(0, stats.pens - 1),
      downSpeed: plotter.downSpeed, upSpeed, liftSeconds: lift,
    })
  })()
  const saved = stats && stats.travelAsBuilt > 0 ? 1 - stats.travelOrdered / stats.travelAsBuilt : 0

  /* ── What will not plot ────────────────────────────────────────────────── */

  // Counted once per sheet: the file can be tens of megabytes.
  const counts = useMemo(() => {
    const svg = preview?.svg ?? ''
    const count = (re) => (svg.match(re) ?? []).length
    return { texts: count(/<text[\s>]/g), circles: count(/<circle[\s>]/g) }
  }, [preview])
  const warnings = (() => {
    const out = []
    const { texts, circles } = counts
    if (texts) out.push(`${texts} text ${texts === 1 ? 'run does' : 'runs do'} not plot. Set the font to Line, which writes strokes.`)
    if (!penOn) {
      if (circles) out.push(`${circles.toLocaleString()} dots are circles, and a plotter draws their outline. Plot with pens to write each dot as one tap.`)
      if ((view.plotAreaFill ?? 'solid') === 'solid' && rows.some((r) => r.kind === 'areas')) {
        out.push('Filled areas plot as their outline only. Set Areas to Hatch, or plot with pens.')
      }
      const mixed = rows.filter((r) => r.kind === 'mixed')
      if (mixed.length) out.push(`${mixed.map((r) => r.name).join(', ')} ${mixed.length === 1 ? 'is' : 'are'} drawn in many colours. One pen cannot draw that. Plot with pens to give each one a pen.`)
    }
    if (penOn && inUse.length && inUse.every((q) => off[q.id])) out.push('Every pen is switched off, so the file has no strokes.')
    if (penOn) {
      if (slots.overflow) out.push(`${inUse.length} pens, and the carousel holds ${PEN_SLOTS}. Pen ${PEN_SLOTS + 1} goes in slot 1, so you change it by hand.`)
      else if (slots.clashes.length) out.push(`Slot ${slots.clashes.join(', ')} holds more than one pen.`)
      if (stats?.flockShadowsLeftOut) out.push(`${stats.flockShadowsLeftOut.toLocaleString()} flock shadows are a tone, not a stroke, and are left out.`)
      const faint = inUse.filter((q) => penHatchPlan(q.color, q, paper) == null)
      if (faint.length) out.push(`${faint.map((q) => q.name).join(', ')} ${faint.length === 1 ? 'is' : 'are'} close to the paper colour and will plot faint.`)
    }
    const lighter = stats?.lighter ?? []
    if (lighter.length) {
      const list = lighter.map((l) => `${l.name} (${Math.round(l.opacity * 100)} %)`).join(', ')
      out.push(`${list} ${lighter.length === 1 ? 'is' : 'are'} set lighter than full ink. A pen draws at full ink, so ${lighter.length === 1 ? 'it plots' : 'they plot'} darker than in the 3D view. The sheet shows ${lighter.length === 1 ? 'it' : 'them'} as plotted. Use a lighter pen to make a layer lighter.`)
    }
    if (view.anaglyph) out.push('Anaglyph: the preview shows one eye, and pens do not apply. The SVG button writes both eyes in their filter inks.')
    return out
  })()

  /* ── Recommended values, from the preview's own strokes ────────────────── */

  // Fitted, every layer is cleaned for its own pen in the exporter, so a plate
  // drawn with a 0.3 and a 0.6 pen gets two clean-ups, not the finest one twice.
  const fitted = (view.plotCleanup ?? 'custom') === 'pen'
  const tipMm = view.plotPenMm ?? 0.3
  const fitPens = penOn && inUse.length ? inUse : [{ id: 'tip', name: `${tipMm.toFixed(2)} mm pen tip`, width: tipMm }]
  const recommend = () => { setRecommended(null); sv({ plotCleanup: 'pen', plotPenOrder: true }) }
  const asDrawn = () => { setRecommended({ asDrawn: true }); sv({ ...AS_DRAWN, plotCleanup: 'custom' }) }
  // From fitted to the sliders: the finest pen's values, to adjust from.
  const byHand = () => {
    const penMm = Math.min(...fitPens.map((q) => q.width))
    const { plotSimplifyMm, plotJoinGapMm, plotMinLengthMm, plotDedupeMm, plotHatchPitch } = recommendPlot({ penMm, lengthsMm: stats?.lengthsMm ?? [] })
    setRecommended({ pen: penMm })
    sv({ plotCleanup: 'custom', plotSimplifyMm, plotJoinGapMm, plotMinLengthMm, plotDedupeMm, ...(penOn ? {} : { plotHatchPitch }) })
  }

  const hasAreas = rows.some((r) => r.kind === 'areas')

  return (
    <div data-testid="plot-view" role="region" aria-label="Plot view"
      // Above everything the 3D view lays over its canvas (the paper frame and
      // its veil at 500, the sheet marks, the guides, the hint at 600), which
      // would otherwise draw the viewport's paper outline over this sheet.
      // Below the panel's slot at 1000 and the toasts, which still report here.
      style={{ position: 'fixed', inset: 0, right: rightInset, zIndex: 900, display: 'flex', background: DESK, fontFamily: FONT }}>

      {/* ── The sheet ─────────────────────────────────────────────────── */}
      <div ref={wrapRef} data-testid="plot-sheet" onWheel={onWheel}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        style={{ position: 'relative', flex: 1, minWidth: 0, overflow: 'hidden', cursor: cam ? 'grab' : 'default', touchAction: 'none' }}>
        {url && page && cam && (
          <img src={url} alt="The SVG as the plotter will draw it" data-testid="plot-preview" draggable={false}
            style={{
              position: 'absolute', left: cam.x, top: cam.y, width: page.w * cam.scale, height: page.h * cam.scale,
              background: paper, boxShadow: '0 6px 30px rgba(0,0,0,.35)', userSelect: 'none',
              // The global sheet caps every image at the width of its box.
              // Past that the sheet stopped growing while the wheel still moved
              // its corner, and the picture slid away to the left.
              maxWidth: 'none', maxHeight: 'none',
              opacity: updating ? 0.45 : 1, transition: 'opacity .2s',
            }} />
        )}
        {inkSheet && (
          <canvas ref={canvasRef} data-testid="plot-ink-canvas" aria-hidden="true"
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none',
              visibility: inkDrawn ? 'visible' : 'hidden' }} />
        )}
        {updating && (
          <div data-testid="plot-updating" role="status" style={{
            position: 'absolute', left: '50%', top: 20, transform: 'translateX(-50%)',
            padding: '8px 14px 9px', borderRadius: 10, fontSize: 12, color: GLASS_TEXT, minWidth: 220,
            background: GLASS_BG, border: `1px solid ${GLASS_BORDER}`, pointerEvents: 'none',
            backdropFilter: 'blur(14px) saturate(1.4)', WebkitBackdropFilter: 'blur(14px) saturate(1.4)',
            boxShadow: '0 4px 18px rgba(0,0,0,.18)',
          }}>
            <div>{busy ? `Updating the sheet… ${pct ?? 0}%` : 'Updating the sheet…'}</div>
            <div aria-hidden="true" style={{ marginTop: 6, height: 3, borderRadius: 3, background: VEIL, overflow: 'hidden' }}>
              <div style={{ width: `${busy ? Math.max(3, pct ?? 0) : 3}%`, height: '100%', background: ACCENT, transition: 'width .2s' }} />
            </div>
          </div>
        )}
        {!preview && (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: MUTED, fontSize: 12 }}>
            {error ? 'The preview could not be built.' : 'Building the sheet…'}
          </div>
        )}
        <div style={{
          position: 'absolute', left: 16, bottom: 16, display: 'flex', alignItems: 'center', gap: 2,
          padding: 3, borderRadius: 10, fontSize: 12, color: GLASS_TEXT,
          background: GLASS_BG, border: `1px solid ${GLASS_BORDER}`,
          backdropFilter: 'blur(14px) saturate(1.4)', WebkitBackdropFilter: 'blur(14px) saturate(1.4)',
        }}>
          {[
            ['Fit', fit, 'plot-fit', 'The whole sheet'],
            ['1:1', () => trueSize(), 'plot-true-size', real.measured
              ? 'Real size, from your measure of this screen'
              : 'Real size by the browser\'s guess of 96 pixels per inch. Measure the screen for the true size.'],
            [real.measured ? 'Screen ✓' : 'Measure screen', () => setMeasuring(true), 'plot-measure-screen',
              'Hold a ruler or a bank card to the screen once, so 1:1 is real size'],
          ].map(([label, fn, id, title]) => (
            <button key={id} type="button" onClick={fn} data-testid={id} title={title} style={{
              background: VEIL, color: TEXT, border: `1px solid ${GLASS_BORDER}`,
              borderRadius: 5, padding: '3px 10px', fontSize: 12, cursor: 'pointer', fontFamily: 'inherit',
            }}>{label}</button>
          ))}
          <span data-testid="plot-status" aria-live="polite" style={{ padding: '3px 9px', fontVariantNumeric: 'tabular-nums' }}>
            {busy ? `Building… ${pct ?? 0}%` : updating ? 'Updating…'
              : page ? `${Math.round(page.w)} × ${Math.round(page.h)} mm · ${cam ? `${Math.round((cam.scale / real.pxPerMm) * 100)} % of real size${real.measured ? '' : real.otherScreen ? ' (measured on another screen)' : ' (screen not measured)'} · ` : ''}${penOn ? 'drawn with the pens' : 'the plate\'s inks'} · scroll to enlarge, drag to move`
              : ''}
          </span>
        </div>
      </div>

      {measuring && (
        <ScreenMeasure start={real.pxPerMm} measured={!!screenSaved && !real.otherScreen}
          onSave={saveMeasure} onClose={() => setMeasuring(false)} />
      )}

      {/* ── The column ────────────────────────────────────────────────── */}
      <aside aria-label="Plot settings" data-testid="plot-column" style={{
        width: COLUMN_W, flexShrink: 0, background: BG, borderLeft: `1px solid ${BORDER}`, overflowY: 'auto', color: TEXT,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 14px 10px' }}>
          <h2 style={{ margin: 0, fontSize: 13, fontWeight: 600, flex: 1 }}>Plot</h2>
          <Btn size="sm" data-testid="plot-close" onClick={onClose} title="Back to the plate and its panel">Close<Key>Esc</Key></Btn>
        </div>

        <Group title="Paper" testId="plot-paper">
          <SelectRow label="Size" testId="plot-paper-size" value={sheet.id} onChange={pickSize}
            help="The sheet the plot is drawn on. A size turns the paper frame on in its shape and sets the sheet width, so the SVG page is that sheet in millimetres. Without a paper frame the page takes the canvas shape, which is not a real sheet.">
            <option value="canvas">Canvas shape (no paper)</option>
            {PAPER_SIZES.map((q) => <option key={q.id} value={q.id}>{`${q.label} · ${mmText(q.short)} × ${mmText(q.long)} mm`}</option>)}
            <option value="custom">Custom width</option>
          </SelectRow>
          {view.showFrame && (
            <SegRow label="Orientation" testIdPrefix="plot-orient"
              options={[['Portrait', false], ['Landscape', true]]}
              value={!!view.frameLandscape} onChange={pickOrientation} />
          )}
          <InlineSl label="Sheet width" testId="plot-width"
            help="How wide the plot is on paper, in millimetres. A paper size sets it. Every physical number reads it: the pen widths, the hatch, the time, and the map ratio in Map Elements."
            min={50} max={1200} step={1} value={widthMm}
            onChange={(v) => sv({ plotWidthMm: Math.round(v) })} fmt={(v) => mmText(v) + ' mm'} />
          {view.showFrame && (
            <InlineSl label="Margin" testId="plot-margin"
              help="The blank border around the drawing. The SVG cuts every stroke at it, so nothing plots closer to the paper's edge."
              min={0} max={40} step={1} value={Math.round(margin)}
              onChange={(v) => sv({ frameMargin: marginFraction(v, sheet) })} fmt={(v) => Math.round(v) + ' mm'} />
          )}
          <div data-testid="plot-paper-readout" style={small}>
            {view.showFrame
              ? `${sizeOf ? sizeOf.label : 'Custom'} ${view.frameLandscape ? 'landscape' : 'portrait'}, ${mmText(sheet.w)} × ${mmText(sheet.h)} mm` +
                (margin >= 0.5 ? `, drawing area ${mmText(sheet.w - 2 * margin)} × ${mmText(sheet.h - 2 * margin)} mm. ` : '. ') +
                'To move or scale the paper over the plate, close this view and open Frame › Paper.'
              : `No paper frame: the sheet is the canvas shape, ${mmText(sheet.w)} × ${mmText(sheet.h)} mm. Pick a size to plot on a real sheet.`}
          </div>
        </Group>

        <Group title="Pens" testId="plot-pens">
          <Tog label="Plot with pens" testId="plot-pens-on"
            help="Draws every ink with a real pen from the library: in its colour and its line width on paper, with dots as single taps and areas hatched from the pen's solid point. The SVG then has one layer per pen, labelled with its carousel slot, speed and width. Off, the SVG keeps the plate's own inks and stroke widths."
            checked={penOn} onChange={(v) => sv({ plotPens: v })} />
          {penOn ? (
            <>
              <ul aria-label="Inks and their pens" data-testid="plot-ink-rows" style={{ listStyle: 'none', margin: '4px 0 0', padding: 0 }}>
                {entries.map((e) => {
                  const pen = penOfEntry(e)
                  const auto = e.mixed ? nearestPen(e.inks[0] ?? '#000000', library) : nearestPen(e.key, library)
                  const plan = e.areas && pen ? penHatchPlan(e.inks[0], pen, paper, view.plotHatchRule ?? 'auto') : null
                  return (
                    <li key={e.key} data-ink={e.key} style={{ padding: '4px 0', borderBottom: `1px solid ${BORDER}` }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Swatch hex={e.inks[0]} ramp={e.mixed ? e.inks : null} />
                        <span title={e.names.join(', ')} style={{ fontSize: 11, color: DIM, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {e.names.join(', ')}
                        </span>
                        <span style={{ fontSize: 10, color: MUTED, fontFamily: MONO }}>{e.mixed ? 'many inks' : e.key}</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3 }}>
                        <span aria-hidden="true" style={{ color: MUTED, fontSize: 11 }}>→</span>
                        <Select value={map[e.key] ?? ''} onChange={(v) => setMap(e.key, v)}
                          label={`Pen for ${e.names.join(', ')}`} testId={`plot-pen-for-${e.key.replace(/[^\w-]/g, '')}`}>
                          <option value="">{`Nearest: ${auto?.name ?? '—'}`}</option>
                          {library.map((q) => <option key={q.id} value={q.id}>{q.name}</option>)}
                        </Select>
                        {pen && <Swatch hex={pen.color} />}
                      </div>
                      {e.areas && (
                        <div style={{ ...small, fontSize: 10, marginTop: 2, fontFamily: MONO }} data-testid="plot-hatch-readout">
                          {plan
                            ? `areas: hatch ${plan.pitchMm.toFixed(2)} mm${plan.cross ? ' × 2 directions' : ''} · tone ${Math.round(plan.tone * 100)}%`
                            : 'areas: outline only (as light as the paper)'}
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
              {entries.length === 0 && <div style={small}>No mark is drawing.</div>}
              <Btn block data-testid="plot-map-nearest" style={{ marginTop: 6 }}
                onClick={() => sv({ plotPenMap: {} })}
                title="Forget the pens set by hand, so each ink plots with the pen nearest its colour">Map by colour</Btn>

              <div style={{ fontSize: 11, color: DIM, fontWeight: 600, margin: '10px 0 4px' }}>Carousel</div>
              <ul aria-label="Pens and their slots" data-testid="plot-slots" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                {inUse.map((q) => (
                  <li key={q.id} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '3px 0' }}>
                    {/* A pen switched off keeps its slot and leaves the sheet and the file. */}
                    <input type="checkbox" checked={!off[q.id]} onChange={(e) => setOn(q.id, e.target.checked)}
                      aria-label={`Plot ${q.name}`} data-testid={`plot-pen-on-${q.id}`}
                      title="Off: left out of the sheet and the file. The pen keeps its slot."
                      style={{ margin: 0, accentColor: ACCENT, cursor: 'pointer' }} />
                    <Swatch hex={q.color} />
                    {/* Name over numbers: on one line the pen name was cut off. */}
                    <span style={{ flex: 1, minWidth: 0, lineHeight: 1.3, opacity: off[q.id] ? 0.55 : 1 }}>
                      <span style={{ display: 'block', fontSize: 11, color: DIM, overflowWrap: 'anywhere' }}>{q.name}</span>
                      <span style={{ display: 'block', color: MUTED, fontFamily: MONO, fontSize: 10 }}>
                        {off[q.id] ? 'off · not in the file' : `${q.width.toFixed(2)} mm · ${q.speed} cm/s`}
                      </span>
                    </span>
                    <Select value={String(view.plotSlots?.[q.id] ?? '')} onChange={(v) => setSlot(q.id, v)}
                      label={`Slot of ${q.name}`} testId={`plot-slot-${q.id}`} style={{ flex: '0 0 84px' }}>
                      <option value="">{`auto: ${slots.slot.get(q.id)}`}</option>
                      {Array.from({ length: PEN_SLOTS }, (_, i) => <option key={i} value={i + 1}>{`slot ${i + 1}`}</option>)}
                    </Select>
                  </li>
                ))}
              </ul>
              {inUse.length > 1 && (
                <div style={{ ...small, marginTop: 2 }}>
                  Untick a pen to leave it out of the sheet and the file, for example to plot one pen at a time. It keeps its slot.
                </div>
              )}
            </>
          ) : (
            <div style={small}>
              The SVG keeps the plate's inks and widths. Switch on to map each ink to a real pen, see it drawn as
              that pen draws it, and write one layer per pen.
            </div>
          )}
          <Fold title="Pen library" readout={`${library.length} pens`} testId="plot-library" defaultOpen={showLibrary}>
            <PenLibraryEditor pens={library} setPens={(list) => { setShowLibrary(true); setPens(list) }} />
          </Fold>
        </Group>

        <Group title="Strokes" testId="plot-strokes">
          <div style={{ display: 'flex', gap: 4, marginBottom: 4 }}>
            <Btn onClick={recommend} data-testid="plot-recommend" style={{ flex: 2 }}
              on={fitted}
              title="Plotter order on, and every layer cleaned for its own pen: what the pen cannot show is removed, nothing it can show is changed.">
              Recommended values
            </Btn>
            <Btn onClick={asDrawn} data-testid="plot-as-drawn" style={{ flex: 1 }}
              title="Turns plotter order and all clean-up off, and sets passes to 1. The SVG then has the strokes as the plate draws them.">
              As drawn
            </Btn>
          </div>
          <div data-testid="plot-recommend-note" style={{ fontSize: 10, color: MUTED, lineHeight: 1.45, marginBottom: 8 }}>
            {fitted
              ? `Fitted to ${penOn ? 'each pen' : 'the pen tip'}: plotter order on, each pen continues where it stopped, lines drawn twice are drawn once, and hatched areas are joined into meanders along their edge.`
              : recommended?.asDrawn
              ? 'Clean-up off. The SVG has the strokes as the plate draws them.'
              : recommended
              ? `Set by hand, from the values for a ${recommended.pen.toFixed(2)} mm pen.`
              : `Recommended values fits plotter order and the clean-up to ${penOn ? 'each pen' : 'the pen tip'}. As drawn turns them all off.`}
          </div>
          {fitted && !penOn && (
            <InlineSl label="Pen tip" testId="plot-view-pen"
              help="The width your pen draws on paper. The clean-up is fitted to it. With Plot with pens on, each ink uses its own pen's width instead."
              min={0.05} max={2} step={0.05} value={tipMm}
              onChange={(v) => sv({ plotPenMm: v })} fmt={(v) => v.toFixed(2) + ' mm'} />
          )}
          {fitted && (
            <div data-testid="plot-fit-table" style={{ marginBottom: 8 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: MONO, fontSize: 10, color: MUTED, fontVariantNumeric: 'tabular-nums' }}>
                <thead>
                  <tr style={{ color: DIM, textAlign: 'right' }}>
                    <th style={{ textAlign: 'left', fontWeight: 400 }}>mm</th>
                    <th style={{ fontWeight: 400 }} title="Join gap">join</th>
                    <th style={{ fontWeight: 400 }} title="Dedupe">dedupe</th>
                    <th style={{ fontWeight: 400 }} title="Simplify">simplify</th>
                    <th style={{ fontWeight: 400 }} title="Min length, where short strokes are strays">min*</th>
                  </tr>
                </thead>
                <tbody>
                  {fitPens.map((q) => {
                    const c = cleanupFor(q.width)
                    return (
                      <tr key={q.id} style={{ textAlign: 'right' }}>
                        <td style={{ textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 110 }} title={q.name}>{q.name}</td>
                        <td>{c.joinGapMm.toFixed(2)}</td>
                        <td>{c.dedupeMm.toFixed(2)}</td>
                        <td>{c.simplifyMm.toFixed(2)}</td>
                        <td>{c.minLengthMm.toFixed(2)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              <div style={{ fontSize: 10, color: MUTED, lineHeight: 1.45, marginTop: 3 }}>
                * Off in a layer whose short strokes are the drawing, such as hachures or ticks.
              </div>
              <Btn size="xs" onClick={byHand} data-testid="plot-cleanup-custom" style={{ marginTop: 4 }}>Adjust by hand</Btn>
            </div>
          )}
          {!penOn && (
            <SegRow label="Layers" testIdPrefix="plot-group"
              help="How the SVG's layers are arranged. By layer gives one top layer per pen layer: each mode, copy, vector layer and ink. By ink gives one top layer per ink, with the layers drawn in that ink inside it, so a plotter that plots by layer changes the pen once per ink. With pens on, the SVG has one top layer per pen."
              options={[['By layer', 'layer'], ['By ink', 'ink']]}
              value={view.plotGroupBy ?? 'layer'} onChange={(v) => sv({ plotGroupBy: v })} />
          )}
          <Tog label="Plotter order" testId="plot-order" small
            help="Re-orders the strokes and taps inside each pen layer so the carriage travels less, drawing any stroke backwards if its far end is nearer. Where two strokes of different colours cross, the order decides which ink is on top, so it is your call. Filled areas are never reordered."
            checked={!!view.plotPenOrder} onChange={(v) => sv({ plotPenOrder: v })} />
          {!fitted && (<>
          <InlineSl label="Join gap" testId="plot-join-gap"
            help="Joins a stroke to the next one of the same ink when the gap between them on paper is this small or smaller, so the pen stays down across it. Best with Plotter order on. Off at 0."
            min={0} max={2} step={0.05} value={view.plotJoinGapMm ?? 0}
            onChange={(v) => sv({ plotJoinGapMm: v })} fmt={(v) => (v > 0 ? v.toFixed(2) + ' mm' : 'off')} />
          <InlineSl label="Min length" testId="plot-min-length"
            help="Leaves out strokes shorter than this on paper. Each one costs a pen lift and adds almost nothing to the picture. Off at 0."
            min={0} max={5} step={0.05} value={view.plotMinLengthMm ?? 0}
            onChange={(v) => sv({ plotMinLengthMm: v })} fmt={(v) => (v > 0 ? v.toFixed(2) + ' mm' : 'off')} />
          <InlineSl label="Simplify" testId="plot-simplify"
            help="Removes points that lie closer than this on paper to the line through their neighbours, so the SVG is smaller. A pen cannot draw the difference at 0.05 mm. Off at 0."
            min={0} max={0.5} step={0.01} value={view.plotSimplifyMm ?? 0}
            onChange={(v) => sv({ plotSimplifyMm: v })} fmt={(v) => (v > 0 ? v.toFixed(2) + ' mm' : 'off')} />
          <InlineSl label="Dedupe" testId="plot-dedupe"
            help="Leaves out ink that another stroke of the same pen layer already draws within this distance on paper, such as the border two areas share. The first stroke is kept. Off at 0."
            min={0} max={1} step={0.05} value={view.plotDedupeMm ?? 0}
            onChange={(v) => sv({ plotDedupeMm: v })} fmt={(v) => (v > 0 ? v.toFixed(2) + ' mm' : 'off')} />
          </>)}
          <InlineSl label="Passes" testId="plot-passes"
            help="Draws every stroke this many times, back and forth with the pen down, for an ink too light to cover in one pass. The pen lifts no more often."
            min={1} max={4} step={1} value={view.plotPasses ?? 1}
            onChange={(v) => sv({ plotPasses: Math.round(v) })} fmt={(v) => `${Math.round(v)}×`} />
        </Group>

        {hasAreas && (
          <Group title="Areas" testId="plot-area-fill">
            {!penOn && (
              <SegGroup label="Filled areas in the SVG" options={[['Fill', 'solid'], ['Hatch', 'hatch']]}
                testIdOf={(m) => `plot-fill-${m}`} value={view.plotAreaFill ?? 'solid'}
                onChange={(m) => sv({ plotAreaFill: m })} style={{ marginBottom: 8 }} />
            )}
            {!penOn && view.plotAreaFill === 'hatch' && !fitted && (
              <InlineSl label="Pitch" testId="plot-hatch-pitch"
                help="Distance between hatch lines on paper, for an ink at full contrast with the paper. A lighter ink is hatched more openly, and the darkest inks are cross-hatched. With pens on, each pen sets its own pitch."
                min={0.2} max={5} step={0.05} value={view.plotHatchPitch ?? 0.8}
                onChange={(v) => sv({ plotHatchPitch: v })} fmt={(v) => v.toFixed(2) + ' mm'} />
            )}
            {(penOn || view.plotAreaFill === 'hatch') && (
              <InlineSl label="Angle" testId="plot-hatch-angle" min={0} max={180} step={1} value={view.plotHatchAngle ?? 45}
                onChange={(v) => sv({ plotHatchAngle: Math.round(v) })} fmt={(v) => `${Math.round(v)}°`} />
            )}
            {penOn && (
              <SegRow label="Cross" testIdPrefix="plot-cross"
                help="Whether an area gets a second direction of lines at a right angle. Auto crosses the areas darker than half tone, which gives an even dark tone. An area in the pen's own colour stays one direction at the solid point, because a second direction adds ink and no tone."
                options={[['Auto', 'auto'], ['Never', 'never'], ['Always', 'always']]}
                value={view.plotHatchRule ?? 'auto'} onChange={(v) => sv({ plotHatchRule: v })} />
            )}
            {penOn && (
              <div style={small}>
                Each area is hatched with its pen. The pitch follows the pen's line width and solid point, and the
                area's tone between the paper and the pen's ink.
              </div>
            )}
          </Group>
        )}

        <Group title="Plotter" testId="plot-speeds">
          <input type="text" defaultValue={plotter.name} key={`plotter-${plotter.name}`} aria-label="Plotter name"
            data-testid="plot-plotter-name" onBlur={(e) => setPlot({ name: e.target.value })}
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
            style={{ width: '100%', boxSizing: 'border-box', background: SURF, color: TEXT, border: `1px solid ${BORDER}`,
              borderRadius: 3, fontSize: 11, padding: '3px 6px', fontFamily: FONT, marginBottom: 4 }} />
          <div style={{ ...small, marginBottom: 6 }}>These values belong to your plotter: every plate uses them.</div>
          {!penOn && (
            <InlineSl label="Pen-down speed" testId="plot-down-speed"
              help="How fast the pen moves while it draws, in millimetres per second. With pens on, each pen's own speed applies."
              min={10} max={500} step={5} value={plotter.downSpeed}
              onChange={(v) => setPlot({ downSpeed: Math.round(v) })} fmt={(v) => Math.round(v) + ' mm/s'} />
          )}
          <InlineSl label="Pen-up speed" testId="plot-up-speed"
            help="How fast the carriage travels between strokes with the pen raised, in millimetres per second. Only the time estimate reads it."
            min={50} max={1000} step={5} value={upSpeed}
            onChange={(v) => setPlot({ upSpeed: Math.round(v) })} fmt={(v) => Math.round(v) + ' mm/s'} />
          <InlineSl label="Lift time" testId="plot-lift-time"
            help="The seconds one pen lift and drop take together. Every stroke and every tap costs one. To measure it, time a plot of 1,000 taps and divide by 1,000."
            min={0} max={2} step={0.001} value={lift}
            onChange={(v) => setPlot({ liftSeconds: v })} fmt={(v) => v.toFixed(3) + ' s'} />
          <Btn size="sm" data-testid="plot-plotter-reset" onClick={() => setPlotter({ ...DEFAULT_PLOTTER, name: plotter.name })}
            title="Speeds and lift time back to typical values">Typical values</Btn>

          {/* The plotter and the pens as one file: to keep them, and to take them to another browser. */}
          <div style={{ fontSize: 11, color: DIM, fontWeight: 600, margin: '12px 0 4px' }}>Setup file</div>
          <div style={{ display: 'flex', gap: 4 }}>
            <Btn block data-testid="plot-setup-export" onClick={exportSetup}
              title="Save the plotter values and the pen library as one JSON file">Export setup</Btn>
            <Btn block data-testid="plot-setup-import" onClick={() => setupInput.current?.click()}
              title="Load a setup file: it replaces the plotter values and the pen library">Import setup</Btn>
            <input ref={setupInput} type="file" accept=".json,application/json" data-testid="plot-setup-file"
              onChange={importSetup} style={{ display: 'none' }} />
          </div>
          {setupNote && (
            <div data-testid="plot-setup-note" role="status" style={{ ...small, marginTop: 4, color: setupNote.error ? WARN : MUTED }}>
              {setupNote.text}
            </div>
          )}
          <div style={{ ...small, marginTop: 4 }}>
            The plotter and your pens are kept in this browser. Export them to keep a copy, or to load them in another browser.
          </div>
        </Group>

        <Group title="Result" testId="plot-result">
          <div data-testid="preflight-readout" style={{ ...small, lineHeight: 1.6 }}>
            {!stats ? (busy || preview?.stale ? 'Building the sheet…' : 'No sheet yet.') : (<>
              <div>{`${stats.strokes.toLocaleString()} strokes${stats.taps ? ` (${stats.taps.toLocaleString()} taps)` : ''} · ${stats.pens} pen${stats.pens === 1 ? '' : 's'}`}</div>
              <div>{`ink ${metres(mmOf(stats.ink))} · pen up ${metres(mmOf(view.plotPenOrder ? stats.travelOrdered : stats.travelAsBuilt))}`}</div>
              <div style={{ color: DIM }}>
                {total ? `about ${total.minutes < 1 ? '<1' : Math.round(total.minutes)} min${penOn ? ' at each pen\'s speed' : ` at ${plotter.downSpeed} mm/s`}` : ''}
              </div>
              {!view.plotPenOrder && saved > 0.02 && (
                <div style={{ color: ACCENT_TEXT }}>{`Plotter order would cut the pen-up travel by ${Math.round(saved * 100)}%`}</div>
              )}
              {(stats.joined > 0 || stats.dropped > 0 || stats.dedupedPx > 0) && (
                <div data-testid="preflight-cleanup">
                  {[stats.joined > 0 && `${stats.joined.toLocaleString()} joined`,
                    stats.dropped > 0 && `${stats.dropped.toLocaleString()} short strokes left out`,
                    stats.dedupedPx > 0 && `${metres(mmOf(stats.dedupedPx))} drawn twice left out`]
                    .filter(Boolean).join(' · ')}
                </div>
              )}
              {stats.dashed && <div>a dashed layer is counted as solid, and is not cleaned up</div>}
            </>)}
          </div>
          {perPen && (
            <table data-testid="plot-per-pen" style={{ width: '100%', borderCollapse: 'collapse', marginTop: 6, fontSize: 10, color: DIM, fontFamily: MONO, fontVariantNumeric: 'tabular-nums' }}>
              <thead>
                <tr style={{ color: MUTED, textAlign: 'right' }}>
                  <th style={{ textAlign: 'left', fontWeight: 500 }}>slot · pen</th><th style={{ fontWeight: 500 }}>ink</th>
                  <th style={{ fontWeight: 500 }}>lifts</th><th style={{ fontWeight: 500 }}>time</th>
                </tr>
              </thead>
              <tbody>
                {perPen.map((q) => (
                  <tr key={q.id} style={{ textAlign: 'right', color: q.off ? MUTED : undefined }}>
                    <td style={{ textAlign: 'left', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 120 }} title={q.name}>
                      {`${q.slot} · ${q.name}`}
                    </td>
                    {q.off
                      ? <td colSpan={3} title="Switched off in Carousel: not in this file">off</td>
                      : (<>
                        <td>{metres(mmOf(q.ink))}</td>
                        <td>{q.strokes.toLocaleString()}</td>
                        <td>{q.est ? minutes(q.est.minutes) : '—'}</td>
                      </>)}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <div style={{ display: 'flex', gap: 4, marginTop: 8 }}>
            <Btn block onClick={onRefresh} disabled={busy} data-testid="preflight">Refresh</Btn>
            <Btn block variant="primary" onClick={onExport} data-testid="plot-export-svg">Export SVG</Btn>
          </div>
        </Group>

        {warnings.length > 0 && (
          <Group title="Will not plot as shown" testId="plot-warnings">
            <ul style={{ margin: 0, paddingLeft: 16, fontSize: 11, color: WARN, lineHeight: 1.5 }}>
              {warnings.map((w) => <li key={w}>{w}</li>)}
            </ul>
          </Group>
        )}
      </aside>
    </div>
  )
}
