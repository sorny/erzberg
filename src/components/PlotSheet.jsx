/**
 * The sheet of the plot view: the file as an image, to enlarge and to move.
 *
 * It is a component of its own so that a move renders this and not the column
 * of settings beside it.
 *
 * A plot can hold hundreds of thousands of strokes, so nothing here draws them
 * while the sheet moves. Two pictures lie over each other:
 *
 *  - the image, laid out once at the size that fits the view. Its transform
 *    enlarges it, so the browser moves a finished picture and keeps its strokes
 *    as they are. Enlarged, it is soft.
 *  - the shot over it, a canvas with the part in view drawn sharp. It moves
 *    with the image, and is drawn again once the sheet rests.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { isDarkBackground } from '../utils/colorUtils'
import { drawInkSheet, parseInkSheet } from '../utils/inkSheet'
import { placeShot, shotCovers, shotFor, zoomAt } from '../utils/sheetCamera'
import { readScreen, screenPxPerMm, writeScreen } from '../utils/screenScale'
import ScreenMeasure from './ScreenMeasure'
import { ACCENT, GLASS_BG, GLASS_BORDER, GLASS_TEXT, MUTED, TEXT, VEIL } from './panel/ui'

const viewOf = (el) => { const r = el.getBoundingClientRect(); return { w: r.width, h: r.height } }
const at = (x, y, f) => `translate(${x}px, ${y}px) scale(${f})`

export default function PlotSheet({ preview, page, paper, penOn, busy, pct, error }) {
  const wrapRef = useRef(null)
  const imgRef = useRef(null)
  const canvasRef = useRef(null)
  const dragRef = useRef(null)
  const [cam, setCam] = useState(null)   // { scale: CSS px per mm, x, y }
  const [base, setBase] = useState(1)    // the scale the image is laid out at
  const svg = preview?.svg

  // The file, with one line of CSS for the screen, which the saved file does
  // not have. Every layer is at full ink, because a pen cannot draw lighter.
  // Each pen layer multiplies onto what the pens before it drew: an ink is a
  // dye, a coloured filter on the paper, so red over green turns dark brown
  // and any colour over black stays black. Multiplying gives the same colour
  // in either order, as two transparent inks do. A pigment or gel ink would
  // cover what is under it, and this would not be right for it.
  const url = useMemo(() => {
    if (!svg) return null
    const css = isDarkBackground(paper)
      ? '<style>svg g { opacity: 1 }</style>'
      : '<style>svg g { opacity: 1 } svg > g { mix-blend-mode: multiply }</style>'
    return URL.createObjectURL(new Blob([svg.replace(/(<svg[^>]*>)/, `$1${css}`)], { type: 'image/svg+xml' }))
  }, [svg, paper])
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  const [loaded, setLoaded] = useState(null)   // the url the image has finished loading

  // With pens the shot draws the strokes one at a time with multiply: where
  // a pen crosses its own line, overlaps it or draws it again (Passes), the
  // ink darkens as transparent ink does. The image cannot show that, because
  // it paints each pen layer flat. Only with pens, which is what the plotter
  // draws, and on light paper, where ink darkens it. Else the shot is the image.
  const inkSheet = useMemo(() => {
    if (!svg || isDarkBackground(paper) || !/ data-pen="/.test(svg)) return null
    return parseInkSheet(svg)
  }, [svg, paper])

  // A change marks the sheet stale at once; the build starts half a second
  // later. Both count as updating, so a pen change shows from the first moment.
  const updating = !!preview && (busy || !!preview.stale)

  // Scaling the page in the browser changes the pixel ratio and fires a resize:
  // read the screen's scale again, and draw the part a larger view now shows.
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const on = () => setTick((t) => t + 1)
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])

  /* ── The shot ──────────────────────────────────────────────────────────── */

  const [shot, setShot] = useState(null)
  const source = inkSheet ?? (loaded === url ? url : null)
  const shown = !!shot && !!source && shot.source === source && !updating
  useEffect(() => {
    const el = canvasRef.current, wrap = wrapRef.current
    if (!source || !el || !wrap || !cam || !page || updating) return undefined
    const dpr = window.devicePixelRatio || 1
    if (shotCovers(shot?.source === source ? shot : null, viewOf(wrap), page, cam, dpr)) return undefined
    // Drawing a large file takes a moment, so it waits longer for the sheet to
    // rest: a pause between two turns of the wheel does not start it.
    const t = setTimeout(() => {
      const next = shotFor(viewOf(wrap), page, cam, dpr)
      if (!next) return
      el.width = Math.round(next.w * dpr)
      el.height = Math.round(next.h * dpr)
      const ctx = el.getContext('2d')
      const x = (cam.x - next.left) * dpr, y = (cam.y - next.top) * dpr
      const w = page.w * cam.scale * dpr, h = page.h * cam.scale * dpr
      ctx.fillStyle = paper
      ctx.fillRect(x, y, w, h)
      if (inkSheet) {
        const [vx, vy, vw] = inkSheet.viewBox
        const k = w / vw
        el.dataset.drawn = String(drawInkSheet(ctx, inkSheet, {
          scale: k, x, y, multiply: true,
          view: [vx - x / k, vy - y / k, vx + (el.width - x) / k, vy + (el.height - y) / k],
        }))
      } else {
        ctx.drawImage(imgRef.current, x, y, w, h)
      }
      // In the same frame as the pixels: the new drawing never shows at the old place.
      flushSync(() => setShot({ ...next, source }))
    }, Math.min(450, 140 + svg.length / 1e5))
    return () => clearTimeout(t)
  }, [source, inkSheet, svg, shot, cam, page, paper, updating, tick])

  /* ── The camera ────────────────────────────────────────────────────────── */

  const centred = (r, scale) => ({ scale, x: (r.w - page.w * scale) / 2, y: (r.h - page.h * scale) / 2 })
  const fit = () => {
    const el = wrapRef.current
    if (!el || !page) return
    const r = viewOf(el)
    const scale = Math.max(0.01, Math.min((r.w - 64) / page.w, (r.h - 96) / page.h))
    setBase(scale)
    setCam(centred(r, scale))
  }
  // Real size: from the person's measure of this screen, else the browser's
  // guess of 96 pixels per inch, which few screens have.
  const [screenSaved, setScreenSaved] = useState(() => readScreen())
  const [measuring, setMeasuring] = useState(false)
  const real = screenPxPerMm(screenSaved)
  const trueSize = (pxPerMm = real.pxPerMm) => {
    const el = wrapRef.current
    if (el && page) setCam(centred(viewOf(el), pxPerMm))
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
    const r = wrapRef.current.getBoundingClientRect()
    const mx = e.clientX - r.left, my = e.clientY - r.top
    const k = Math.exp(-e.deltaY * 0.0015)
    setCam((c) => c && zoomAt(c, k, mx, my))
  }
  const onDown = (e) => {
    // A press on a button of the toolbar is a click, not a drag: capturing the
    // pointer sent the click to the sheet, and Fit and 1:1 did nothing.
    if (!cam || e.target.closest('button')) return
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = { x: e.clientX, y: e.clientY }
  }
  // By the step since the last event, so a turn of the wheel during a drag holds.
  const onMove = (e) => {
    const d = dragRef.current
    if (!d) return
    const dx = e.clientX - d.x, dy = e.clientY - d.y
    dragRef.current = { x: e.clientX, y: e.clientY }
    setCam((c) => ({ ...c, x: c.x + dx, y: c.y + dy }))
  }
  const onUp = () => { dragRef.current = null }

  const ready = url && page && cam
  const place = shot && cam ? placeShot(shot, cam) : null

  return (
    <>
      <div ref={wrapRef} data-testid="plot-sheet" onWheel={onWheel}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        style={{ position: 'relative', flex: 1, minWidth: 0, overflow: 'hidden', cursor: cam ? 'grab' : 'default', touchAction: 'none' }}>
        {ready && (
          // The paper and its shadow, apart from the image: the image's
          // transform would enlarge the shadow with it.
          <div aria-hidden="true" style={{
            position: 'absolute', left: cam.x, top: cam.y, width: page.w * cam.scale, height: page.h * cam.scale,
            background: paper, boxShadow: '0 6px 30px rgba(0,0,0,.35)',
            opacity: updating ? 0.45 : 1, transition: 'opacity .2s',
          }} />
        )}
        {ready && (
          <img ref={imgRef} src={url} alt="The SVG as the plotter will draw it" data-testid="plot-preview" draggable={false}
            onLoad={() => setLoaded(url)}
            style={{
              position: 'absolute', left: 0, top: 0, width: page.w * base, height: page.h * base,
              transform: at(cam.x, cam.y, cam.scale / base), transformOrigin: '0 0',
              // Keeps the picture as it is drawn at `base`. Without it the
              // browser draws every stroke again at each step of a zoom.
              willChange: 'transform', userSelect: 'none',
              // The global sheet caps every image at the width of its box.
              maxWidth: 'none', maxHeight: 'none',
              opacity: updating ? 0.45 : 1, transition: 'opacity .2s',
            }} />
        )}
        <canvas ref={canvasRef} data-testid="plot-ink-canvas" aria-hidden="true"
          style={{
            position: 'absolute', left: 0, top: 0, width: shot?.w ?? 0, height: shot?.h ?? 0,
            transform: place ? at(place.x, place.y, place.f) : undefined, transformOrigin: '0 0',
            willChange: 'transform', pointerEvents: 'none', visibility: shown ? 'visible' : 'hidden',
          }} />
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
    </>
  )
}
