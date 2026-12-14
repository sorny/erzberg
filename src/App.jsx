/**
 * Root component — erzberg
 *
 * All tweakable params live in plain React state (no Leva).
 * The custom <Sidebar> renders the right-hand control panel.
 */
import { version } from '../package.json'
import { Canvas, useThree } from '@react-three/fiber'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ElevationProfile } from './components/ElevationProfile'
import { Scene } from './components/Scene'
import { Sidebar } from './components/Sidebar'
import { autoResolution, presetTerrain } from './utils/gridStride'
import { reachError } from './utils/netError'
import { ACCENT_TEXT, BG, BORDER, DANGER, DANGER_BORDER, DANGER_TEXT, DIM, FONT, GLASS, GLASS_BG, GLASS_BORDER, GLASS_TEXT, MUTED, SCRIM, STRONG, SURF, TEXT, VEIL, W as PANEL_W } from './components/panel/ui'
import { useHeightmap } from './hooks/useHeightmap'
import { useSoundscape } from './hooks/useSoundscape'
import { useFlockAudio } from './hooks/useFlockAudio'
import { CenterGuides, FrameOverlay } from './components/FrameOverlay'
import { SheetMarks } from './components/SheetMarks'
import { legendEntries } from './utils/legend'
import { loadTextFont, singleLineKey } from './utils/textGeometry'
import { ShortcutsOverlay } from './components/ShortcutsOverlay'
import { FeatureTooltip } from './components/FeatureTooltip'
import { useTerrainGeometry } from './hooks/useTerrainGeometry'
import { useVectorIcons } from './hooks/useVectorIcons'
import { useVectorLabels } from './hooks/useVectorLabels'
import { useTextLayers } from './hooks/useTextLayers'
import { useHistory } from './hooks/useHistory'
import { usePresetShelf } from './hooks/usePresetShelf'
import { useDraftHistory } from './hooks/useDraftHistory'
import { adoptTextLayers } from './utils/textLayers'
import { useContourLabels } from './hooks/useContourLabels'
import { useScaleLabels } from './hooks/useScaleLabels'
import { flattenSvg } from './utils/svgFlatten'
import { clipLikeRaster, useStore } from './store/useStore'
import { holdCamera } from './utils/viewLock'
import { POINTS_DEF, STYLE_DEF, TERRAIN_DEF, VIEW_DEF } from './defaults'
import { clearSession, loadSession, saveSession, withDefaults } from './utils/session'
import { bboxToWgs84, featureCoverage, geoToPixel, gridValueToMetres, isProjectable } from './utils/geoCoords'
import { layerStyle } from './utils/builders/shared'
import { sheetFacts } from './utils/sheetFacts'
// Static: the profile chart imports it at load anyway.
import { routeProfile } from './utils/routeProfile'
import { isDarkBackground } from './utils/colorUtils'
import { gradientTexture, multipliesOnPaper } from './utils/bgTexture'
import { needsSurfaceShading } from './utils/geometryBuilders'
import { gpxToSource } from './utils/gpxParser'
import { parseGeoJson } from './utils/geoJsonParser'
import { vectorImporterFor } from './utils/vectorImport'
import { inPlatePixels, layersFromSource, moveLayer, sourceRings } from './utils/vectorLayers'
import { GRADIENT_PRESETS } from './utils/gradientPresets'
import { describeEdit, effectiveBounds } from './utils/heightmapEdit'
import { exportGeoTiff, exportHeightmap } from './utils/heightmapExport'
import { isRecording, startWebM, stopWebM } from './utils/webmRecorder'
import { clearOsmCache } from './utils/osmFetch'
import { workAttribution } from './utils/attribution'
import { GROUP_OF, presetStyle } from './params'
import { PANEL_MODES } from './components/panel/sectionSummary'
import { AUTOMATION, useAutomation } from './automation'

/** Every tweakable key, from the index that already enumerates them. */
const PARAM_KEYS = [...GROUP_OF.keys()]
import { buildPreset, migrateOcclusion, migrateStrokeBias, parsePreset, readPresetFile } from './utils/presetFile'
import { isProjectFile, readProject, writeProject } from './utils/projectFile'
import { ZIP_CANCELLED, zip } from './utils/zipWrite'
import { classifyDrop, dragHasFiles, explainDrop } from './utils/dropRoute'
import { alignCover, classBit, decodeCover, effectiveClasses, parseCover, suggestInks } from './utils/coverPlate'
import { createMask, duplicateMask, MAX_MASKS, maskFromImageData, reserveMaskIds, uniqueMaskName, withUniqueMaskIds } from './utils/maskLayers'
import { fetchImagery, findScenes, searchBboxFor } from './utils/imageryFetch'
import { toneFor } from './utils/imageryTone'
import { describeChange } from './utils/historyLabel'
import { paramsForSection } from './components/panel/sectionParams'
import { parseDate, solarPosition, sunTimes } from './utils/solar'
import { isTyping } from './utils/shortcuts'
import { readPens, writePens } from './utils/penLibrary'
import { readPlotter, writePlotter } from './utils/plotterProfile'
import { tileDrape, parseWorldFile, worldImageDrape, auxSrs } from './utils/imageDrape'

// ── BgSync: keeps WebGL clear colour in sync; transparent when gradient is on ─
// A gradient is CSS behind the canvas, except under a multiplied layer, which
// needs the paper in the frame to darken it. See utils/bgTexture.js.
function BgSync({ color, gradient, stops, multiply }) {
  const { gl, scene, invalidate } = useThree()
  useEffect(() => {
    if (gradient) gl.setClearColor(0, 0)
    else          gl.setClearColor(color, 1)
  }, [gl, color, gradient])
  const key = gradient && multiply ? JSON.stringify(stops) : null
  useEffect(() => {
    if (!key) return
    const tex = gradientTexture(JSON.parse(key))
    scene.background = tex
    invalidate()
    return () => { scene.background = null; tex.dispose(); invalidate() }
  }, [scene, key, invalidate])
  return null
}

// ── DprGuard: keeps the drawing buffer within what the GPU will actually give ─
// A browser that cannot afford the requested WebGL drawing buffer clamps it
// silently: canvas.width keeps reporting the requested size while the real
// framebuffer is smaller, and Three goes on setting a viewport for the size it
// asked for. The scene is then drawn past the edge of the buffer that exists and
// lands off-centre and cropped — which is what Supersampling 2× did on a large
// Retina display (10240×5760 requested, 7680×4320 delivered).
//
// The ceiling is not a constant that can be hardcoded: it depends on the live
// context's own state, and an offscreen canvas with identical attributes probes
// clean well past where the displayed one clamps. So measure it the moment it
// bites and report the usable pixel budget upward, which caps Supersampling to
// whatever the display can honestly deliver instead of breaking the view.
function DprGuard({ onClamp }) {
  const gl   = useThree((s) => s.gl)
  const size = useThree((s) => s.size)
  const dpr  = useThree((s) => s.viewport.dpr)
  useEffect(() => {
    const canvas = gl.domElement
    const ctx = gl.getContext()
    if (!ctx || !canvas.width || !canvas.height) return
    if (ctx.drawingBufferWidth < canvas.width || ctx.drawingBufferHeight < canvas.height) {
      onClamp(ctx.drawingBufferWidth * ctx.drawingBufferHeight)
    }
  }, [gl, size.width, size.height, dpr, onClamp])
  return null
}

// ── Loading overlay ───────────────────────────────────────────────────────────
/**
 * `progress` and `onCancel` are optional: without them this renders exactly as it
 * always did, so the loading and computing overlays are unchanged. The SVG and
 * STL exports pass both — they are the two that run long enough to be worth
 * reporting on, or abandoning.
 */
function LoadingOverlay({ msg, progress = null, onCancel = null }) {
  const pct = progress == null ? null : Math.round(Math.min(1, Math.max(0, progress)) * 100)
  return (
    <div data-testid="loading-overlay" role="status" aria-live="polite" aria-busy="true" style={{
      position:'fixed', inset:0, background: SCRIM,
      backdropFilter:'blur(3px)', WebkitBackdropFilter:'blur(3px)',
      display:'flex', alignItems:'center', justifyContent:'center', zIndex:4000,
    }}>
      <div style={{
        display:'flex', flexDirection:'column', alignItems:'center', gap:14,
        ...GLASS, borderRadius:10, padding:'28px 40px',
        minWidth: pct == null ? 0 : 260,
      }}>
        <div aria-hidden="true" className="hm-spin" style={{
          width:32, height:32, border:`3px solid ${BORDER}`,
          borderTopColor:TEXT, borderRadius:'50%',
          animation:'hm-spin .7s linear infinite',
        }} />
        <span style={{ fontSize:13, color:TEXT, fontFamily: FONT }}>{msg}</span>
        {pct != null && (
          <>
            {/* Same shape as the spectrogram analyser's bar in the panel. */}
            <div role="progressbar" aria-label={msg} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}
                 style={{ width:'100%', height:4, background:BORDER, borderRadius:3, overflow:'hidden' }}>
              <div data-testid="export-progress-fill"
                   style={{ height:'100%', width:`${pct}%`, background:TEXT, transition:'width .1s' }} />
            </div>
            {/* Hidden from the live region: the bar states the value, and a
                spoken "41%, 42%, 43%" would drown out everything else. */}
            <span data-testid="export-progress" data-pct={pct} aria-hidden="true"
                  style={{ fontSize:11, color:MUTED, fontFamily:'system-ui,sans-serif' }}>{pct}%</span>
          </>
        )}
        {onCancel && (
          <button data-testid="export-cancel" onClick={onCancel} style={{
            background:'none', border:`1px solid ${BORDER}`, borderRadius:5, cursor:'pointer',
            color:DIM, fontSize:11, padding:'4px 14px', fontFamily:'system-ui,sans-serif',
          }}>Cancel</button>
        )}
      </div>
      <style>{`@keyframes hm-spin { to { transform:rotate(360deg) } }
        @media (prefers-reduced-motion: reduce) { .hm-spin { animation:none !important } }`}</style>
    </div>
  )
}

// How long the settings must hold still before they are written, and the longest
// a stream of changes may postpone that write. See the effect that uses them.
const SAVE_DEBOUNCE_MS = 400
const SAVE_MAX_WAIT_MS = 2000

/** Extension and human name per export kind, for the line that reports one. */
const EXPORT_KINDS = {
  svg:      ['svg', 'SVG'],
  stl:      ['stl', 'STL'],
  glb:      ['glb', 'glTF'],
  '3mf':    ['3mf', '3MF'],
  project:  ['erzberg', 'Project'],
  // Not an export, but the same overlay: a big project takes seconds to read.
  projectOpen: [null, 'Project'],
  png:      ['png', 'PNG'],
  // `-alpha.png`, not `.alpha.png`: this string is joined to the base name and
  // has to match what pngExport.js actually writes, or the one message whose
  // whole job is to name the file names a file that is not there.
  pngAlpha: ['-alpha.png', 'Transparent PNG'],
  // Not a file, and the message at the end says so. A preflight runs the whole
  // SVG pipeline and throws the file away, which is the only honest way to
  // measure what a plot will cost.
  preflight: [null, 'Preflight'],
  // The plot view's sheet: the SVG as a string, shown and not saved. It says
  // nothing when it ends; the view shows the sheet.
  preview: [null, 'Plot preview'],
}

/**
 * The line a failed export leaves: what failed, the reason in the error's own
 * words, and the one change that most often gets the file out.
 */
function exportFailure(name, err) {
  const raw = String(err?.message || '').trim().replace(/\.$/, '')
  const memory = err instanceof RangeError || /memory|allocation|array length/i.test(raw)
  const reason = memory ? 'it ran out of memory' : raw || 'the writer stopped'
  const next = name.includes('PNG')
    ? 'Try again, or reload the page if the view went blank.'
    : 'Lower Resolution or switch off a dense mark, then try again.'
  return `${name} export failed: ${reason}. ${next}`
}

// ── Floating chrome ───────────────────────────────────────────────────────────
/** A key, drawn as a key. */
function Kbd({ children }) {
  return (
    <kbd style={{
      display:'inline-block', minWidth:16, padding:'1px 5px', borderRadius:3,
      background: VEIL, border:`1px solid ${GLASS_BORDER}`,
      borderBottomWidth:2, fontFamily:'inherit', fontSize:10, lineHeight:'14px',
      color:TEXT, textAlign:'center',
    }}>{children}</kbd>
  )
}

// ── Toast ─────────────────────────────────────────────────────────────────────
/**
 * One line at the foot of the screen, optionally with something to click.
 *
 * Two jobs, and they are the same shape. Exports used to end with the overlay
 * simply vanishing — the app renames every file after the source raster, which
 * is a genuinely careful touch it never got to mention. And a reset used to be
 * unrecoverable, which an offered Undo fixes better than a confirm dialog: a
 * dialog taxes the deliberate case to protect the accidental one.
 */
function Toast({ toast, onDismiss }) {
  // Held open while the pointer or the keyboard is in it. Nine seconds is long
  // enough to read and click, and not long enough to Tab to from the panel:
  // a toast that closes under a keyboard user's focus takes its Undo with it.
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (!toast || held || toast.sticky) return
    const t = setTimeout(onDismiss, toast.action ? 9000 : 4500)
    return () => clearTimeout(t)
  }, [toast, onDismiss, held])
  useEffect(() => { setHeld(false) }, [toast])
  if (!toast) return null
  return (
    <>
    {/* Beside the toast, not in it: inside, the keyframes were part of what
        the live region read out. */}
    <style>{`@keyframes hm-rise { from { opacity:0; transform:translate(-50%, 8px) } to { opacity:1; transform:translate(-50%, 0) } }
      @media (prefers-reduced-motion: reduce) { [data-testid="toast"] { animation:none !important } }`}</style>
    <div data-testid="toast" role="status" aria-live="polite"
      onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setHeld(false) }}
      style={{
      position:'fixed', bottom:24, left:'50%', transform:'translateX(-50%)',
      ...GLASS, borderRadius:10,
      padding:'9px 10px 9px 16px', zIndex:4500, display:'flex', alignItems:'center', gap:12,
      maxWidth:480, fontSize:13, color:TEXT,
      animation:'hm-rise .28s cubic-bezier(.2,.8,.2,1)',
    }}>
      <span style={{ flex:1 }}>{toast.msg}</span>
      {toast.action && (
        // Paper on iron, like the panel's primary buttons: an action, not a state.
        <button data-testid="toast-action" onClick={() => { toast.onAction?.(); onDismiss() }} style={{
          background: STRONG, border:'none', borderRadius:5, cursor:'pointer',
          color: BG, fontSize:12, fontWeight:600, padding:'5px 12px', fontFamily:'inherit',
          whiteSpace:'nowrap',
        }}>{toast.action}</button>
      )}
      {/* Both Undo toasts (Reset all, a section reset) are history steps, so
          the app's own undo key takes them back from anywhere — said here,
          because it is the way back that needs no Tab at all. */}
      {toast.action === 'Undo' && <span style={{ fontSize:11, color: MUTED, whiteSpace:'nowrap' }}>or <Kbd>⌘Z</Kbd></span>}
      <button onClick={onDismiss} aria-label="Dismiss" style={{
        background:'none', border:'none', color:MUTED, cursor:'pointer',
        fontSize:13, lineHeight:1, padding:'6px 7px', borderRadius:5,
      }}>✕</button>
    </div>
    </>
  )
}

// ── Viewport hint ─────────────────────────────────────────────────────────────
const HINT_KEY = 'erzberg.viewportHint.seen'

/**
 * What the 3D view can be done to, said once.
 *
 * Two thirds of the screen is a live scene that presents itself as a picture,
 * and orbit/pan/zoom are the primary interaction of the whole tool. Edit Mode
 * has had a bar like this all along — the main view is being held to the
 * standard the app already set for itself.
 *
 * It goes away for good the first time someone orbits, because at that point it
 * has been read; the dismiss button is for people who would rather not.
 */
function ViewportHint({ onDismiss, onKeys }) {
  return (
    <div data-testid="viewport-hint" style={{
      // Top-left, not bottom-left where Edit Mode puts its bar: the axis gizmo
      // lives down there, and the toast and the error banner both come up the
      // middle. Nothing else claims this corner.
      position:'fixed', left:16, top:16, zIndex:600,
      display:'flex', alignItems:'center', gap:2, padding:3,
      ...GLASS, borderRadius:10, fontSize:12, color:DIM,
    }}>
      <span style={{ padding:'4px 9px', display:'flex', alignItems:'center', gap:6, whiteSpace:'nowrap' }}>
        <span style={{ color:TEXT }}>Drag</span> to orbit
        <span style={{ color: MUTED }}>·</span>
        <span style={{ color:TEXT }}>Scroll</span> to zoom
        <span style={{ color: MUTED }}>·</span>
        <span style={{ color:TEXT }}>Right-drag</span> to pan
      </span>
      <span aria-hidden="true" style={{ width:1, height:16, background: GLASS_BORDER, margin:'0 2px' }} />
      {/* The way in to the rest of them. A `?` card nobody can find is a card
          that does not exist, and this hint is already the one place in the app
          that talks about input at all. */}
      <button onClick={onKeys} data-testid="hint-keys" aria-label="Show the keyboard shortcuts"
        className="hm-glassbtn" style={{
          background:'none', border:'none', borderRadius:5, cursor:'pointer',
          // The glass's own text colour: MUTED is set for the panel's opaque
          // surface, and over a light plate behind the glass it read 3.4 : 1.
          color: GLASS_TEXT, fontSize:12, padding:'3px 8px', fontFamily:'inherit',
          display:'flex', alignItems:'center', gap:6,
        }}><Kbd>?</Kbd> Shortcuts</button>
      <button onClick={onDismiss} aria-label="Dismiss the viewport hint" className="hm-glassbtn" style={{
        background:'none', border:'none', borderRadius:5, cursor:'pointer',
        color: GLASS_TEXT, fontSize:12, lineHeight:1, padding:'6px 8px',
      }}>✕</button>
      <style>{`.hm-glassbtn { transition:background .15s, color .15s }
        .hm-glassbtn:hover { background:var(--hm-veil-strong) !important; color:var(--hm-strong) !important }`}</style>
    </div>
  )
}

/**
 * What the window will do with the file currently over it.
 *
 * Named formats rather than "drop files here": the routing is not obvious —
 * a PNG is a heightmap or a whole preset depending on what is inside it — and
 * the moment somebody is holding a file over the window is the moment that is
 * worth one line to say.
 *
 * `pointerEvents: none` throughout. This is drawn over the drop target, and an
 * overlay that intercepted the drop would be an overlay that swallowed it.
 */
function DropTarget() {
  return (
    <div data-testid="drop-target" style={{
      position:'fixed', inset:0, zIndex:3800, pointerEvents:'none',
      display:'flex', alignItems:'center', justifyContent:'center',
      background: SCRIM, backdropFilter:'blur(2px)',
      fontFamily: FONT,
    }}>
      <div style={{
        ...GLASS, border:`2px dashed ${MUTED}`, borderRadius:10,
        padding:'26px 38px', textAlign:'center',
      }}>
        <div style={{ fontSize:13, color:TEXT, marginBottom:8 }}>Drop to open</div>
        <div style={{ fontSize:12, color:MUTED, lineHeight:1.7 }}>
          PNG or GeoTIFF heightmap · GPX, GeoJSON, KML or zipped Shapefile overlay<br />
          a preset, or any plate this app exported
        </div>
      </div>
    </div>
  )
}

/**
 * The two-tier progress signal, both tiers in one place.
 *
 * Bottom right of the view, clear of the panel, the hint at top left, the toast
 * up the middle and the gizmo at bottom left. Tier 1 is the quiet pill. Tier 2
 * used to be a full-screen dim with a modal card, which put the way out of a
 * slow mark — its switch, or Undo — behind the very thing that was slow. It
 * stays out of the way now and grows a clock and an Undo instead: a change
 * that arrives while a build overruns its budget terminates that build, so
 * Undo is the cancel.
 */
function ComputingPill({ tier, right = 14, onUndo = null, label = 'Computing' }) {
  const [secs, setSecs] = useState(0)
  useEffect(() => {
    if (tier < 2) { setSecs(0); return }
    const t0 = performance.now()
    const id = setInterval(() => setSecs(Math.round((performance.now() - t0) / 1000) + 1), 500)
    return () => clearInterval(id)
  }, [tier])
  const loud = tier >= 2
  return (
    <div data-testid="computing-pill" data-tier={tier} role="status" style={{
      position:'fixed', right, bottom:14, zIndex:3600, pointerEvents:'none',
      display:'flex', alignItems:'center', gap:7,
      ...GLASS, borderRadius:999,
      padding: loud && onUndo ? '4px 4px 4px 10px' : '6px 13px 6px 10px',
      fontSize:12, color: loud ? TEXT : MUTED,
    }}>
      <span aria-hidden="true" className="hm-spin" style={{
        width:10, height:10, border:`2px solid ${BORDER}`,
        borderTopColor: loud ? TEXT : MUTED, borderRadius:'50%',
        animation:'hm-spin .7s linear infinite',
      }} />
      {label}
      {loud && <span style={{ fontVariantNumeric:'tabular-nums', color: MUTED }}>{secs} s</span>}
      {loud && onUndo && (
        <button type="button" data-testid="computing-undo" onClick={onUndo} style={{
          pointerEvents:'auto', marginLeft:4,
          background:'none', border:`1px solid ${BORDER}`, borderRadius:999, cursor:'pointer',
          color: TEXT, fontSize:11, fontFamily: FONT, padding:'3px 10px',
        }} title="Undo the last change (⌘Z). The slow build stops.">Undo</button>
      )}
      <style>{`@keyframes hm-spin { to { transform:rotate(360deg) } }
        @media (prefers-reduced-motion: reduce) { .hm-spin { animation:none !important } }`}</style>
    </div>
  )
}

// ── Root ─────────────────────────────────────────────────────────────────────
/*
 * Loaded on first use. Edit Mode and Mask Studio are whole views of their own
 * that most sessions never open, so their code stays out of the first load and
 * arrives the first time one is opened. Named exports, so each is unwrapped.
 */
/** Edit Mode's tool keys, matching the Mask Studio's one-letter scheme. */
const EDIT_TOOL_KEYS = { KeyC: 'crop', KeyO: 'ellipse', KeyL: 'lasso', KeyP: 'polygon', KeyF: 'features' }

const MaskStudio = lazy(() => import('./components/MaskStudio').then((m) => ({ default: m.MaskStudio })))
const HeightmapEditor = lazy(() => import('./components/HeightmapEditor').then((m) => ({ default: m.HeightmapEditor })))
const EditPanel = lazy(() => import('./components/EditPanel').then((m) => ({ default: m.EditPanel })))
const PlotView = lazy(() => import('./components/PlotView').then((m) => ({ default: m.PlotView })))

/** Which style keys a terrain pick writes, as [x fraction, y fraction]. */
const PICK_KEYS = {
  Isochrone: ['originXIsochrone', 'originYIsochrone'],
  Viewshed:  ['originXViewshed', 'originYViewshed'],
  RouteA:    ['startXRoute', 'startYRoute'],
  RouteB:    ['endXRoute', 'endYRoute'],
  Panorama:  ['originXPanorama', 'originYPanorama'],
  Geodesic:  ['originXGeodesic', 'originYGeodesic'],
  Waveform:  ['originXWaveform', 'originYWaveform'],
}

/** What else a pick sets: a picked Waveform point is read through. */
const PICK_ALSO = { Waveform: { lineWaveform: 'point' } }

export default function App() {
  const { load, loadFromPicker, loadGeoTiff, loadGeoTiffFromPicker, loadDem, isLoading, loadingMsg, loadError, clearError, showError } = useHeightmap()
  const heightmapPixels   = useStore((s) => s.heightmapPixels)
  const heightmapWidth    = useStore((s) => s.heightmapWidth)
  const heightmapHeight   = useStore((s) => s.heightmapHeight)
  const heightmapFilename = useStore((s) => s.heightmapFilename)
  const srcPixels         = useStore((s) => s.srcPixels)
  const srcMask           = useStore((s) => s.srcMask)
  const srcWidth          = useStore((s) => s.srcWidth)
  const srcHeight         = useStore((s) => s.srcHeight)
  const edit              = useStore((s) => s.edit)
  const setEdit           = useStore((s) => s.setEdit)
  const textureImage      = useStore((s) => s.textureImage)
  const setTextureImage   = useStore((s) => s.setTextureImage)
  const geoTiffElevMin    = useStore((s) => s.geoTiffElevMin)
  const geoTiffElevMax    = useStore((s) => s.geoTiffElevMax)
  const geoTiffBbox       = useStore((s) => s.geoTiffBbox)
  const geoTiffCRS        = useStore((s) => s.geoTiffCRS)
  // The file's own extent, before any Edit Mode clip. Masks are authored
  // against the source raster, so features have to be projected against the
  // source extent too — the cropped one would put them in the wrong place the
  // moment a clip existed.
  const geoTiffBboxSrc    = useStore((s) => s.geoTiffBboxSrc)
  const geoTiffCRSName    = useStore((s) => s.geoTiffCRSName)
  const terrainProvenance = useStore((s) => s.terrainProvenance)

  const soundscape = useSoundscape()
  // The flock's own track. Separate from Soundscapes on purpose: that hook's job
  // is to *become* the terrain, and wanting the birds to react to music is not
  // wanting the raster replaced by a spectrogram. Falls back to a playing
  // Soundscape so the same file never has to be loaded twice.
  const flockAudio = useFlockAudio(soundscape.liveRef)

  const vectorSources      = useStore((s) => s.vectorSources)
  const addVectorSource    = useStore((s) => s.addVectorSource)
  const removeVectorSource = useStore((s) => s.removeVectorSource)
  const clearVectorSources = useStore((s) => s.clearVectorSources)
  const setVectorSources   = useStore((s) => s.setVectorSources)
  const cover              = useStore((s) => s.cover)
  const setCover           = useStore((s) => s.setCover)
  const srcMasks           = useStore((s) => s.srcMasks)
  const setMasks           = useStore((s) => s.setMasks)
  const imagery            = useStore((s) => s.imagery)
  const setImagery         = useStore((s) => s.setImagery)

  // The style half of the vector layers. Coordinates live in the store; these
  // are params like any other, which is what keeps recolouring one off the
  // worker's rebuild path entirely.
  const [vectorLayers, setVectorLayers] = useState([])
  const [vectorError,  setVectorError]  = useState(null)
  // Pointing at the terrain to name what is under the cursor. On by default;
  // the escape hatch matters because a pick is O(segments) and a dense fetch is
  // hundreds of thousands of them.
  const [vectorIdentify, setVectorIdentify] = useState(true)

  /**
   * Adds an imported source and the layer records that go with it, on top of the
   * stack — the newest thing loaded is the thing you want to see, and index 0 is
   * the front of the scene.
   */
  const adoptVectorSource = useCallback((source) => {
    addVectorSource(source)
    setVectorLayers((prev) => [...layersFromSource(source), ...prev])
    setVectorError(null)
  }, [addVectorSource])

  /** Drops a whole source — its layers go with it, since nothing else uses it. */
  const dropVectorSource = useCallback((sourceId) => {
    removeVectorSource(sourceId)
    setVectorLayers((prev) => prev.filter((l) => l.sourceId !== sourceId))
  }, [removeVectorSource])

  /**
   * Removes one layer, and the source too once its last layer is gone —
   * otherwise a fetch's coordinates would stay resident and keep being posted to
   * the worker with nothing left to draw from them.
   */
  const removeVectorLayer = useCallback((id) => {
    // Computed outside the updater rather than inside it: a state updater has to
    // stay pure, and React is entitled to run it twice.
    const gone = vectorLayers.find((l) => l.id === id)
    const next = vectorLayers.filter((l) => l.id !== id)
    setVectorLayers(next)
    if (gone && !next.some((l) => l.sourceId === gone.sourceId)) removeVectorSource(gone.sourceId)
  }, [vectorLayers, removeVectorSource])

  const patchVectorLayer = useCallback((id, patch) => {
    setVectorLayers((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)))
  }, [])

  /**
   * Moves a layer within the stack. Pure state: the geometry the worker holds is
   * the same geometry at either end of the list, so this never reaches it — see
   * `vectorBuildSignature`.
   */
  const reorderVectorLayer = useCallback((id, toIndex) => {
    setVectorLayers((prev) => moveLayer(prev, id, toIndex))
  }, [])

  /** Everything vector goes away — a new raster is a different place. */
  const dropVectors = useCallback(() => {
    clearVectorSources()
    setVectorLayers([])
    setVectorError(null)
    // Including the Overpass responses those layers came from. They are keyed on
    // the old raster's extent, so they can never be hit again from here — and an
    // entry is the raw JSON of a whole valley, which is not something to hold on
    // to for a place that is no longer open.
    clearOsmCache()
  }, [clearVectorSources])

  /**
   * Re-applies a preset's saved vector styling to whatever is currently loaded.
   *
   * Matched on `bucket`, so a preset made against one OSM fetch styles the next
   * fetch of the same area; layers the preset does not mention are left alone.
   * A preset written before vector layers existed carries the old flat `*Gpx`
   * params instead, and those are honoured for GPX layers so old preset files
   * keep doing what they did.
   */
  const applyVectorStyles = useCallback((preset) => {
    const byBucket = new Map((preset.vectorStyles ?? []).map((v) => [v.bucket, v]))
    const legacy = preset.style?.colorGpx != null ? {
      color:   preset.style.colorGpx,
      weight:  preset.style.weightGpx,
      opacity: preset.style.opacityGpx,
      dash:    preset.style.dashGpx,
    } : null
    if (!byBucket.size && !legacy) return

    setVectorLayers((prev) => {
      const styled = prev.map((l) => {
        const saved = byBucket.get(l.bucket)
        if (saved) return { ...l, ...saved, id: l.id, sourceId: l.sourceId, count: l.count }
        if (legacy && l.sourceKind === 'gpx') return { ...l, ...legacy }
        return l
      })
      if (!byBucket.size) return styled

      // Order is part of the look, and it travels for free: `vectorStyles` is
      // written in stack order, so a preset made after arranging the stack puts
      // it back. Buckets the preset never saw keep their order relative to each
      // other and settle underneath — a preset that knows about three of forty
      // layers has nothing to say about where the other forty go.
      //
      // Only for presets that say so. Before the stack existed the same array
      // was written in *paint* order, ground cover first, and reading one of
      // those as a stack order turns the picture inside out — landuse in front,
      // roads behind. An old preset never meant anything by its order, so the
      // honest thing is to take its styles and leave the arrangement alone.
      if (!preset.vectorStackOrder) return styled

      const rank = new Map([...byBucket.keys()].map((b, i) => [b, i]))
      return styled
        .map((l, i) => [l, rank.get(l.bucket) ?? rank.size + i])
        .sort((a, b) => a[1] - b[1])
        .map(([l]) => l)
    })
  }, [])

  const loadVectorFile = useCallback((accept, parse) => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept })
    input.onchange = async (e) => {
      const file = e.target.files[0]; if (!file) return
      setVectorError(null)
      try {
        adoptVectorSource(parse(await file.text(), file.name))
      } catch (err) {
        console.error('[Vector] Parse error:', err)
        setVectorError(err?.message || `Could not read ${file.name}.`)
      }
    }
    input.click()
  }, [adoptVectorSource])

  /**
   * Replaces one layer's icon with an uploaded SVG.
   *
   * Flattened at import rather than at draw time, so a file that cannot be read
   * says so here — while the user is looking at the file picker — instead of
   * becoming a layer that silently draws nothing.
   */
  const loadIconSvg = useCallback((layerId) => {
    const input = Object.assign(document.createElement('input'),
      { type: 'file', accept: '.svg,image/svg+xml' })
    input.onchange = async (e) => {
      const file = e.target.files[0]; if (!file) return
      setVectorError(null)
      try {
        const geo = flattenSvg(await file.text())
        // Only the icon: the glyph is drawn with the icon's own stroke width,
        // so there is no longer a dot's diameter to thin out of the way. This
        // used to reach into the layer and set `weight` to 1.5, which is the
        // same hack the picker carried and is gone for the same reason.
        patchVectorLayer(layerId, { icon: 'custom', iconCustom: { name: file.name, geo } })
      } catch (err) {
        console.error('[icons] Could not read', file.name, err)
        setVectorError(`${file.name}: ${err?.message || 'could not be read as an icon.'}`)
      }
    }
    input.click()
  }, [patchVectorLayer])

  const loadGpxFromPicker = useCallback(
    () => loadVectorFile('.gpx', gpxToSource), [loadVectorFile])
  const loadGeoJsonFromPicker = useCallback(
    () => loadVectorFile('.geojson,.json,application/geo+json', parseGeoJson), [loadVectorFile])

  const exportBaseName = heightmapFilename
    ? heightmapFilename.replace(/\.[^.]+$/, '')
    : 'heightmap'
  /*
   * A drawing (SVG, PNG, WebM) also carries the preset it started from, because
   * five looks of one terrain all landed as `Heightmap.svg`, `Heightmap (1).svg`
   * and on, and a plotter queue cannot tell them apart. The raster, the STL and
   * the profile depend on the terrain only, so they keep the raster's name.
   */
  const [lookName, setLookName] = useState(null)
  const lookSlug = lookName
    ? lookName.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    : ''
  const plateBaseName = lookSlug ? `${exportBaseName}-${lookSlug}` : exportBaseName

  // ── Update document title ─────────────────────────────────────────────────
  useEffect(() => {
    const isDefault = heightmapFilename === 'Heightmap.png'
    document.title = (heightmapFilename && !isDefault) ? `erzberg - ${heightmapFilename}` : 'erzberg'
  }, [heightmapFilename])

  // ── All tweakable state ───────────────────────────────────────────────────
  /**
   * Read once, at mount, before the first render.
   *
   * Lazy state, not `useRef(loadSession(…))`: a ref's argument is evaluated on
   * every render and thrown away, which parsed storage and stringified every
   * default on each slider step and orbit sync. Nothing re-reads it: it seeds
   * the values below and answers "was there a session?" for the panel note.
   */
  // A scripted run starts from the defaults, never from somebody's stored work.
  const [restored] = useState(() => AUTOMATION ? null : loadSession({
    terrain: TERRAIN_DEF, style: STYLE_DEF, points: POINTS_DEF, view: VIEW_DEF,
    gradientStops: GRADIENT_PRESETS['Jet'],
    bgGradientStops: [{ pos: 0, color: '#ffffff' }, { pos: 1, color: '#cccccc' }],
  }))
  const [terrain, setTerrain] = useState(() => withDefaults(TERRAIN_DEF, restored?.terrain))
  const [style,   setStyle]   = useState(() => withDefaults(STYLE_DEF,   restored?.style))
  /**
   * The plate as the rest of the app sees it: its classes with the panel's ink
   * overrides applied (`coverInks`). Everything that shows or draws a class
   * colour reads this, so a swatch edited in the panel reaches the legend, the
   * modes, Ink by land class and the SVG's pen names in one step.
   */
  const coverInks = style.coverInks
  const coverView = useMemo(() => {
    if (!cover) return null
    const classes = effectiveClasses(cover.classes, coverInks)
    return { ...cover, classes, classColors: classes.map((c) => c.color) }
  }, [cover, coverInks])
  const [points,  setPoints]  = useState(() => withDefaults(POINTS_DEF,  restored?.points))
  const [view,    setViewState] = useState(() => withDefaults(VIEW_DEF,    restored?.view))
  // Every write to `view` passes here, so with the view lock on, no path can
  // move the camera: a preset, undo, Reset all, a new terrain's fit, a key.
  const viewLocked = useStore((s) => s.viewLocked)
  const setView = useCallback((next) => setViewState((prev) => {
    const v = typeof next === 'function' ? next(prev) : next
    return useStore.getState().viewLocked ? holdCamera(prev, v) : v
  }), [])
  // Auto-rotate turns the camera, so the lock stops it.
  useEffect(() => {
    if (viewLocked) setViewState((prev) => (prev.autoRotate ? { ...prev, autoRotate: false } : prev))
  }, [viewLocked])
  /*
   * Free text placed in the scene.
   *
   * Beside the vector layers rather than inside `style`, for the same reasons
   * those are: there is an unbounded number of them, they are created at
   * runtime, and each carries its own ink. `adoptTextLayers` re-seeds the id
   * counter from what came back, so a text added after a restore cannot be
   * handed an id the session is already using — two layers sharing one would
   * collide in `layerStyle` and in React's keys at once.
   */
  const [textLayers, setTextLayers] = useState(() => adoptTextLayers(restored?.textLayers ?? []))
  // Cleared by the first Reset all, so the note stops claiming a session that
  // is no longer what is on screen.

  const [sessionRestored, setSessionRestored] = useState(() => restored != null)
  /*
   * The opening look, held back until it is drawn. The first frames were bare
   * defaults (black Lines, "1 layer · 1 ink"), and the plate then changed by
   * itself when First Light landed, which read as a glitch. `waiting` until the
   * panel applies it, `applied` until the rebuild it caused is drawn, then null.
   */
  const [opening, setOpening] = useState(() => (restored == null && !AUTOMATION ? 'waiting' : null))
  // Largest drawing buffer this context has been observed to actually deliver.
  // Infinity until DprGuard catches a clamp; only ever ratchets downward.
  const [maxBufferPx, setMaxBufferPx] = useState(Infinity)
  const handleBufferClamp = useCallback((px) => {
    setMaxBufferPx((prev) => Math.min(prev, px))
  }, [])
  // The affordable pixel ratio depends on the window size, so it has to be
  // reactive — shrinking the window can make a previously clamped setting fit.
  const [winSize, setWinSize] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }))
  useEffect(() => {
    const onResize = () => setWinSize({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  const [gradientStops,   setGradientStops]   = useState(() => restored?.gradientStops ?? GRADIENT_PRESETS['Jet'])
  const [bgGradientStops, setBgGradientStops] = useState(() => restored?.bgGradientStops
    ?? [{ pos: 0, color: '#ffffff' }, { pos: 1, color: '#cccccc' }])

  /*
   * Undo and redo, over everything the panel can change.
   *
   * The whole tracked set in one list, in a fixed order, because the history
   * takes it as its own dependency array — a fresh array of the same references
   * does not count as a change, which is exactly the identity test a snapshot
   * history wants.
   *
   * `vectorSources` is in here with the rest. It is the heaviest thing in the
   * list and the one most obviously "data rather than settings", but leaving it
   * out would make undo lie: fetch a province, press undo, and the layer records
   * would go while the geometry they name stayed. Reset all already restores
   * both together for the same reason.
   *
   * The masks too. They live in the store rather than here, and were left out,
   * so the ✕ on a mask row deleted painted pixels for good while the same ✕ on
   * a text or vector row could be undone. The list holds references to the
   * mask planes, not copies, so a step costs an array, not a raster.
   */
  const historyState = [terrain, style, points, view, gradientStops, bgGradientStops,
                        textLayers, vectorLayers, vectorSources, srcMasks]
  const restoreHistory = useCallback((s) => {
    setTerrain(s[0]); setStyle(s[1]); setPoints(s[2]); setView(s[3])
    setGradientStops(s[4]); setBgGradientStops(s[5])
    setTextLayers(s[6]); setVectorLayers(s[7]); setVectorSources(s[8])
    setMasks(s[9])
  }, [setVectorSources, setMasks, setView])
  /*
   * The names, derived rather than declared.
   *
   * Stable, because the history holds it across the life of the app and a fresh
   * identity every render would be a new option object on every push. It closes
   * over nothing but the module-level key list.
   */
  const describeHistory = useCallback(
    (before, after) => describeChange(before, after, PARAM_KEYS), [])
  const { undo, redo, undoTo, redoTo, clear: clearHistory, tag: tagHistory, labels: historyLabels,
          canUndo, canRedo } = useHistory(historyState, restoreHistory, { describe: describeHistory })

  // ── Keep the session ──────────────────────────────────────────────────────
  /**
   * Debounced, with a ceiling, and not on the way in.
   *
   * Debounced because a slider drag is a stream of state changes and this is a
   * synchronous write: at 400 ms it lands once the hand stops.
   *
   * The ceiling is what a plain debounce got wrong. Auto-rotate syncs the camera
   * into `view` every 150 ms, and 150 < 400, so every re-run cleared the pending
   * timer and set a new one — the write was rescheduled forever and nothing was
   * ever stored while the plate was spinning, which is exactly the unattended
   * hour this feature exists to protect. `SAVE_MAX_WAIT_MS` bounds how long a
   * continuous stream can hold the write off.
   *
   * And the mount pass is skipped, or opening the app would store a session
   * nobody made — so the *next* visit would announce that settings had been
   * restored when all that came back were the defaults it would have used anyway.
   */
  const savePendingSince = useRef(0)
  const skipNextSave = useRef(true)   // the mount pass
  // Set once when the browser refuses the session. It never goes back, so the
  // note below shows once and not on every refused save after it.
  const [sessionRefused, setSessionRefused] = useState(false)
  useEffect(() => {
    if (skipNextSave.current) { skipNextSave.current = false; return }
    if (!savePendingSince.current) savePendingSince.current = Date.now()
    const waited = Date.now() - savePendingSince.current
    const delay = Math.max(0, Math.min(SAVE_DEBOUNCE_MS, SAVE_MAX_WAIT_MS - waited))
    const t = setTimeout(() => {
      savePendingSince.current = 0
      if (!saveSession({ terrain, style, points, view, gradientStops, bgGradientStops, textLayers })) setSessionRefused(true)
    }, delay)
    return () => clearTimeout(t)
  }, [terrain, style, points, view, gradientStops, bgGradientStops, textLayers])
  const [webmDuration, setWebmDuration]   = useState(5)
  const [externalPresets, setExternalPresets] = useState({})
  // Intrinsic elevation scale derived from GeoTIFF metadata (metres / pixel ratio).
  // terrain.elevScale is a signed offset (0 = use GeoTIFF-derived scale as-is).
  const [baseElevScale, setBaseElevScale] = useState(1)
  // Zoom fit calculated on load; view.zoom is the user-facing multiplier (1 = 100%).
  const [baseZoom, setBaseZoom] = useState(1)

  // ── The keyboard card ─────────────────────────────────────────────────────
  const [showKeys, setShowKeys] = useState(false)

  // ── Elevation profile ─────────────────────────────────────────────────────
  const [profileMode,   setProfileMode]   = useState(false)
  // A point picked on the terrain for a mode, through the same raycast the
  // profile uses: 'Isochrone', 'Viewshed', 'Panorama', 'Geodesic', or 'RouteA' then 'RouteB'.
  const [pick, setPick] = useState(null)
  // Which mode's guide the panel asks for, while that mode's section is open.
  const [guide, setGuide] = useState(null)
  const [profileClicks, setProfileClicks] = useState([])
  const [profileData,   setProfileData]   = useState(null)
  // Where the section was taken, kept for as long as the chart is up so the
  // scene can show the line it describes. Cleared with the chart, not with the
  // mode — leaving profile mode is not the same as being done with the result.
  const [profileAnchors, setProfileAnchors] = useState(null)

  const sampleProfile = useCallback((uv0, uv1) => {
    if (!heightmapPixels || !heightmapWidth || !heightmapHeight) return
    const N = 200
    const pts = []
    let minV = Infinity, maxV = -Infinity
    for (let i = 0; i < N; i++) {
      const t  = i / (N - 1)
      const u  = uv0.x + (uv1.x - uv0.x) * t
      const v  = uv0.y + (uv1.y - uv0.y) * t
      const px = u * (heightmapWidth - 1)
      const py = (1 - v) * (heightmapHeight - 1)
      const x0 = Math.floor(px), y0 = Math.floor(py)
      const x1 = Math.min(x0 + 1, heightmapWidth - 1)
      const y1 = Math.min(y0 + 1, heightmapHeight - 1)
      const dx = px - x0, dy = py - y0
      const val = heightmapPixels[y0 * heightmapWidth + x0] * (1 - dx) * (1 - dy)
                + heightmapPixels[y0 * heightmapWidth + x1] * dx       * (1 - dy)
                + heightmapPixels[y1 * heightmapWidth + x0] * (1 - dx) * dy
                + heightmapPixels[y1 * heightmapWidth + x1] * dx       * dy
      pts.push(val)
      if (val < minV) minV = val
      if (val > maxV) maxV = val
    }
    setProfileData({ points: pts, elevMin: minV, elevMax: maxV })
    setProfileAnchors([uv0, uv1])
    setProfileMode(false)
    setProfileClicks([])
  }, [heightmapPixels, heightmapWidth, heightmapHeight])

  const handleProfileClick = useCallback((uv) => {
    if (pick) {
      const keys = PICK_KEYS[pick]
      setStyle((s) => ({ ...s, [keys[0]]: uv.x, [keys[1]]: 1 - uv.y, ...PICK_ALSO[pick] }))
      // A route is two clicks: the start, then the end.
      setPick(pick === 'RouteA' ? 'RouteB' : null)
      return
    }
    setProfileAnchors(null)
    setProfileClicks(prev => {
      const next = [...prev, uv]
      if (next.length === 2) {
        sampleProfile(next[0], next[1])
        return []
      }
      return next
    })
  }, [sampleProfile, pick])

  // ── Hypsometric integral ──────────────────────────────────────────────────
  const hypsometricIntegral = useMemo(() => {
    if (!heightmapPixels?.length) return null
    let sum = 0, min = Infinity, max = -Infinity
    for (let i = 0; i < heightmapPixels.length; i++) {
      const v = heightmapPixels[i]
      if (v < min) min = v
      if (v > max) max = v
      sum += v
    }
    return max > min ? (sum / heightmapPixels.length - min) / (max - min) : 0.5
  }, [heightmapPixels])

  // ── Load external presets on mount ────────────────────────────────────────
  useEffect(() => {
    const loadPresets = async () => {
      try {
        const baseUrl = import.meta.env.BASE_URL || '/'
        const res = await fetch(`${baseUrl}presets/manifest.json`)
        const manifest = await res.json()
        /*
         * In parallel, and tolerant of one bad file.
         *
         * These were fetched one after another: 56 sequential round trips,
         * which on a dev server is nothing and on a deployed build is seconds.
         * That window is not merely slow — it is the window in which the panel
         * is already usable and the opening preset has not arrived, which is
         * what let a Reset all be overwritten by Alpine Survey a moment later.
         * The flag in Sidebar makes that harmless; this makes it rare.
         *
         * The browser caps its own concurrency per host, so what this removes
         * is the serialisation rather than the politeness. One unreadable
         * preset now costs its own tile instead of the other fifty-five.
         */
        const entries = await Promise.all(manifest.map(async (file) => {
          try {
            const presRes = await fetch(`${baseUrl}presets/${file}`)
            if (!presRes.ok) throw new Error(`HTTP ${presRes.status}`)
            // Bundled presets are migrated on disk and applied as they are,
            // except for occlusion: one written before format 5 keeps every
            // mode's walls, and one before 6 the old stroke depth test
            // (presetFile.js).
            const json = await presRes.json()
            const f = json.format ?? 1
            const walls = f < 5 ? migrateOcclusion(json) : json
            return [file.replace('.json', ''), f < 6 ? migrateStrokeBias(walls) : walls]
          } catch (err) {
            console.warn('[App] Skipped preset', file, err)
            return null
          }
        }))
        setExternalPresets(Object.fromEntries(entries.filter(Boolean)))
      } catch (e) {
        console.warn('[App] Could not load external presets:', e)
      }
    }
    loadPresets()
  }, [])

  // ── Export triggers ───────────────────────────────────────────────────────
  const [svgTrigger, setSvgTrigger] = useState(0)

  // ── Saying what happened ──────────────────────────────────────────────────
  // A counter in the key so two identical messages in a row still read as two
  // events: exporting the same file twice should restart the toast, not look
  // like nothing happened the second time.
  const [toast, setToast] = useState(null)
  const toastSeq = useRef(0)
  const notify = useCallback((msg, opts = {}) => {
    setToast({ msg, seq: ++toastSeq.current, ...opts })
  }, [])
  useEffect(() => {
    if (sessionRefused) notify('The browser would not store this session, so a reload will not bring it back. Its storage may be full. Save a preset file to keep this look.')
  }, [sessionRefused, notify])

  /**
   * The profile along a line layer: a GPX track's segments in order, or the one
   * line of a layer. Sampled on the raster as the click profile is, with the
   * route's length, ascent and descent beside it.
   */
  const profileRoute = useCallback(async (layer) => {
    const src = useStore.getState().vectorSources.find((x) => x.id === layer.sourceId)
    const b = src?.buckets.find((x) => x.key === layer.bucket)
    if (!b || !heightmapPixels) return
    // The bucket's coordinates are already the rings end to end.
    const lonLat = b.coords.subarray(b.rings[0] * 2, b.rings[b.rings.length - 1] * 2)
    const w = heightmapWidth, h = heightmapHeight
    const valueAt = (lat, lon) => {
      const px = geoToPixel(lat, lon, geoTiffBbox, geoTiffCRS, w, h)
      if (!px || px.col < 0 || px.row < 0 || px.col > w - 1 || px.row > h - 1) return null
      const x0 = Math.floor(px.col), y0 = Math.floor(px.row)
      const x1 = Math.min(x0 + 1, w - 1), y1 = Math.min(y0 + 1, h - 1)
      const dx = px.col - x0, dy = px.row - y0
      return heightmapPixels[y0 * w + x0] * (1 - dx) * (1 - dy) + heightmapPixels[y0 * w + x1] * dx * (1 - dy)
           + heightmapPixels[y1 * w + x0] * (1 - dx) * dy + heightmapPixels[y1 * w + x1] * dx * dy
    }
    const toMetres = (v) => geoTiffElevMin != null ? geoTiffElevMin + v * (geoTiffElevMax - geoTiffElevMin) : v * 100
    const r = routeProfile(lonLat, valueAt, toMetres)
    if (!r) { notify(`${layer.name} does not cross this terrain.`); return }
    setProfileData({ points: r.points, elevMin: r.elevMin, elevMax: r.elevMax,
      route: { name: layer.name, distanceM: r.distanceM, ascent: r.ascent, descent: r.descent,
               metres: geoTiffElevMin != null, off: r.off } })
    setProfileAnchors(null)
  }, [heightmapPixels, heightmapWidth, heightmapHeight, geoTiffBbox, geoTiffCRS, geoTiffElevMin, geoTiffElevMax, notify])

  // The lock is switched by V as well, with the panel shut, so it says so.
  const lockSeen = useRef(viewLocked)
  useEffect(() => {
    if (lockSeen.current === viewLocked) return
    lockSeen.current = viewLocked
    notify(viewLocked ? 'View locked. Press V, or switch Lock view off, to move the camera again.' : 'View unlocked.')
  }, [viewLocked, notify])

  // Shapefile, KML and KMZ: read as binary or through a library, so async,
  // and each may come back with a note that its placement is approximate.
  const importVectorFile = useCallback(async (file) => {
    const read = vectorImporterFor(file.name, { bboxWgs84: geoTiffBbox ? bboxToWgs84(geoTiffBbox, geoTiffCRS) : null })
    if (!read) return false
    setVectorError(null)
    try {
      const { source, note } = await read(file)
      adoptVectorSource(source)
      if (note) notify(note)
    } catch (err) {
      console.error('[Vector] Import error:', err)
      setVectorError(err?.message || `Could not read ${file.name}.`)
    }
    return true
  }, [adoptVectorSource, notify, geoTiffBbox, geoTiffCRS])

  const loadVectorArchive = useCallback((accept) => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept })
    input.onchange = (e) => { const file = e.target.files[0]; if (file) importVectorFile(file) }
    input.click()
  }, [importVectorFile])
  const loadShapefileFromPicker = useCallback(() => loadVectorArchive('.zip,application/zip'), [loadVectorArchive])
  const loadKmlFromPicker = useCallback(
    () => loadVectorArchive('.kml,.kmz,application/vnd.google-earth.kml+xml,application/vnd.google-earth.kmz'), [loadVectorArchive])
  const loadOsmFileFromPicker = useCallback(() => loadVectorArchive('.osm,.pbf'), [loadVectorArchive])
  const dismissToast = useCallback(() => setToast(null), [])

  /**
   * Takes a cover plate, once it has been checked against the ground it claims.
   *
   * The check happens here because this is where the raster's extent is known,
   * and it throws rather than shrugging when the two do not match. That is
   * deliberate: a plate laid over the wrong ground still renders, still looks
   * like a considered drawing, and is wrong in a way nothing downstream can
   * detect. Refusing it at the door is the only place the mistake is visible.
   */
  const adoptCover = useCallback((decoded, filename) => {
    // Checked here and kept in the plate's *own* grid. Laying it onto the
    // raster is a derivation rather than a decision — a crop in Edit Mode
    // changes the raster under it, and a plate flattened onto the old
    // dimensions at load time would go quietly inert the moment that happened.
    // See `coverGrid` below.
    alignCover(decoded, {
      width: heightmapWidth, height: heightmapHeight,
      bbox: geoTiffBbox, crs: geoTiffCRS,
    })
    setCover({
      ...decoded,
      classColors: decoded.classes.map((c) => c.color),
      filename,
    })
    // Overrides are by class index, and a new plate's class 3 is not the old
    // one's, so they go with the plate they were made for.
    setStyle((st) => (st.coverInks ? { ...st, coverInks: '' } : st))
    const pct = decoded.variance != null ? `, ${Math.round(decoded.variance * 100)}% of variance` : ''
    notify(`${decoded.classes.length} land cover classes from ${filename}${pct}`)
  }, [heightmapWidth, heightmapHeight, geoTiffBbox, geoTiffCRS, setCover, notify])

  // ── Masks ──────────────────────────────────────────────────────────────────
  // Which mask the Studio is editing, by id rather than by object: the list is
  // replaced on every commit, and holding the object would pin a stale one.
  const [studioMaskId, setStudioMaskId] = useState(null)
  const [imageryBusy, setImageryBusy] = useState(null)
  // The running imagery or tile fetch, for its Cancel button.
  const imageryAbort = useRef(null)
  const cancelImagery = useCallback(() => imageryAbort.current?.abort(), [])

  /**
   * A new empty mask over the source raster.
   *
   * Sized to the *source* and not to whatever Edit Mode is showing, because a
   * clip can be changed or cleared at any time and a mask authored against one
   * would be the wrong size the moment it was. The store crops it on the way
   * through, exactly as it crops the raster.
   */
  const addMask = useCallback((name) => {
    if (!srcWidth || !srcHeight) { showError('Load a terrain raster before drawing a mask.'); return null }
    if (srcMasks.length >= MAX_MASKS) {
      showError(`A layer's mask selection holds ${MAX_MASKS}, and there are already that many.`)
      return null
    }
    reserveMaskIds(srcMasks)
    const mask = createMask(srcWidth, srcHeight, srcMasks.length, name)
    setMasks([...srcMasks, mask])
    return mask
  }, [srcWidth, srcHeight, srcMasks, setMasks, showError])

  /**
   * Commits whatever the Studio just painted.
   *
   * The brush writes into the plane in place — it has to, or a stroke would
   * allocate a copy of the raster per pointer event — so this replaces the
   * array's identity to tell React and the worker that it moved. The bytes are
   * the same bytes; only the wrapper is new.
   */
  const commitMask = useCallback((id, patch) => {
    const others = srcMasks.filter((m) => m.id !== id)
    // A new name, when the Studio proposes one, must not repeat another row's.
    const named = patch?.name ? { ...patch, name: uniqueMaskName(patch.name.slice(0, 32), others) } : patch
    setMasks(srcMasks.map((m) => (m.id === id ? { ...m, ...named, data: m.data } : m)))
  }, [srcMasks, setMasks])

  /**
   * A copy of a mask, placed under the one it came from.
   *
   * Next to it rather than at the end, because a duplicate is nearly always the
   * start of a variation on its neighbour — and a list of thirty-two would
   * otherwise make you scroll to find what you just made.
   *
   * It does not open the Studio. `addMask` does, because an empty mask is
   * useless until painted; a copy already has everything its source had.
   */
  const copyMask = useCallback((id) => {
    if (srcMasks.length >= MAX_MASKS) {
      showError(`A layer's mask selection holds ${MAX_MASKS}, and there are already that many.`)
      return null
    }
    const at = srcMasks.findIndex((m) => m.id === id)
    if (at < 0) return null
    reserveMaskIds(srcMasks)
    const copy = duplicateMask(srcMasks[at], srcMasks.length,
      uniqueMaskName(`${srcMasks[at].name} copy`, srcMasks))
    setMasks([...srcMasks.slice(0, at + 1), copy, ...srcMasks.slice(at + 1)])
    return copy
  }, [srcMasks, setMasks, showError])

  const patchMask = useCallback((id, patch) => {
    setMasks(srcMasks.map((m) => (m.id === id ? { ...m, ...patch } : m)))
  }, [srcMasks, setMasks])

  const removeMask = useCallback((id) => {
    if (studioMaskId === id) setStudioMaskId(null)
    setMasks(srcMasks.filter((m) => m.id !== id))
  }, [srcMasks, setMasks, studioMaskId])

  /** A mask from an image file — a black-and-white stencil drawn anywhere else. */
  const importMask = useCallback(() => {
    if (!srcWidth || !srcHeight) { showError('Load a terrain raster before importing a mask.'); return }
    const input = Object.assign(document.createElement('input'),
      { type: 'file', accept: 'image/png,image/jpeg,image/webp' })
    input.onchange = async (e) => {
      const file = e.target.files?.[0]
      if (!file) return
      try {
        const bitmap = await createImageBitmap(file)
        const canvas = document.createElement('canvas')
        canvas.width = bitmap.width
        canvas.height = bitmap.height
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        ctx.drawImage(bitmap, 0, 0)
        const image = ctx.getImageData(0, 0, bitmap.width, bitmap.height)
        bitmap.close?.()

        reserveMaskIds(srcMasks)
        const mask = createMask(srcWidth, srcHeight, srcMasks.length,
          file.name.replace(/\.[^.]+$/, '').slice(0, 32))
        mask.data = maskFromImageData(image, srcWidth, srcHeight)
        setMasks([...srcMasks, mask])
        notify(`Imported ${file.name} as a mask`)
      } catch (err) {
        showError(`Could not read ${file.name} as an image: ${err.message}`)
      }
    }
    input.click()
  }, [srcWidth, srcHeight, srcMasks, setMasks, notify, showError])

  /**
   * A band of the open GeoTIFF as the imagery drape or as a mask, not as the
   * ground. See utils/bandUse.js.
   */
  const sendBand = useCallback(async (band, target) => {
    const st = useStore.getState()
    const file = st.geoTiffBands?.file
    if (!file || !st.srcWidth) return
    if (target === 'mask' && srcMasks.length >= MAX_MASKS) {
      showError(`A layer's mask selection holds ${MAX_MASKS}, and there are already that many.`)
      return
    }
    try {
      const { readBand, bandMask, bandRgba } = await import('./utils/bandUse')
      const { values } = await readBand(file, band, st.srcWidth, st.srcHeight)
      const label = `Band ${band + 1} of ${file.name}`
      if (target === 'mask') {
        reserveMaskIds(srcMasks)
        const mask = createMask(st.srcWidth, st.srcHeight, srcMasks.length, uniqueMaskName(`Band ${band + 1}`, srcMasks))
        mask.data = bandMask(values)
        setMasks([...srcMasks, mask])
        setStudioMaskId(mask.id)
        notify(`${label} is a mask, on where it is above the middle of its range. Refine it in Mask Studio.`)
        return
      }
      const clipped = clipLikeRaster(st, values)
      const rgba = bandRgba(clipped.values)
      const canvas = document.createElement('canvas')
      canvas.width = clipped.width
      canvas.height = clipped.height
      canvas.getContext('2d').putImageData(new ImageData(rgba, clipped.width, clipped.height), 0, 0)
      setImagery({ rgba, width: clipped.width, height: clipped.height, url: canvas.toDataURL('image/png'),
                   date: `Band ${band + 1}`, cloud: null, credit: null, source: label })
      setStyle((s) => (s.showImagery ? s : { ...s, showImagery: true }))
      notify(`${label} is the imagery drape.`)
    } catch (err) {
      showError(`Could not read band ${band + 1}: ${err?.message ?? err}`)
    }
  }, [srcMasks, setMasks, setImagery, notify, showError])

  /**
   * Satellite imagery for the extent on screen.
   *
   * On a press and never otherwise, like every other thing here that talks to a
   * server. Sentinel-2 answers CORS, so unlike the cover plates this one does
   * not need a script — see utils/imageryFetch.js for why that difference
   * exists and why this source rather than the prettier ones.
   */
  const fetchSatellite = useCallback(async () => {
    if (!geoTiffBbox || !geoTiffCRS) {
      showError('Satellite imagery needs a georeferenced raster — a GeoTIFF, or one from Terrain → Fetch.')
      return
    }
    const wgs = searchBboxFor(geoTiffBbox, geoTiffCRS)
    if (!wgs) {
      showError(`${geoTiffCRS} cannot be turned into longitude and latitude, so no scene can be found for it.`)
      return
    }
    const ctrl = new AbortController()
    imageryAbort.current = ctrl
    setImageryBusy({ phase: 'search', progress: 0 })
    try {
      const scenes = await findScenes(wgs, { signal: ctrl.signal })
      if (!scenes.length) throw new Error('No Sentinel-2 scene covers this extent.')
      setImageryBusy({ phase: 'fetch', progress: 0 })
      const got = await fetchImagery(scenes[0], {
        bbox: geoTiffBbox, crs: geoTiffCRS,
        width: heightmapWidth, height: heightmapHeight,
      }, { onProgress: (progress) => setImageryBusy({ phase: 'fetch', progress }), signal: ctrl.signal })
      if (ctrl.signal.aborted) return

      // A canvas rather than the raw bytes: the surface shader takes a texture,
      // and this is the one place that knows the bytes are an image.
      const canvas = document.createElement('canvas')
      canvas.width = got.width
      canvas.height = got.height
      canvas.getContext('2d').putImageData(new ImageData(got.rgba, got.width, got.height), 0, 0)
      setImagery({ ...got, url: canvas.toDataURL('image/png') })
      notify(`Sentinel-2, ${got.date} · ${Math.round(got.cloud)}% cloud`)
    } catch (err) {
      if (err?.name !== 'AbortError') showError(`Satellite imagery failed: ${reachError(err, 'the Sentinel-2 archive')}`)
    } finally {
      if (imageryAbort.current === ctrl) imageryAbort.current = null
      setImageryBusy(null)
    }
  }, [geoTiffBbox, geoTiffCRS, heightmapWidth, heightmapHeight, setImagery, notify, showError])

  /**
   * A map drape: web map tiles from a host the user picks, or a picture with
   * its world file. Both end as the same imagery the Sentinel-2 fetch gives.
   * See utils/imageDrape.js.
   */
  const drapeRaster = useCallback(() => (geoTiffBbox && geoTiffCRS && heightmapWidth
    ? { bbox: geoTiffBbox, crs: geoTiffCRS, width: heightmapWidth, height: heightmapHeight } : null),
  [geoTiffBbox, geoTiffCRS, heightmapWidth, heightmapHeight])
  const takeDrape = useCallback((got, meta) => {
    const canvas = document.createElement('canvas')
    canvas.width = got.width
    canvas.height = got.height
    canvas.getContext('2d').putImageData(new ImageData(got.rgba, got.width, got.height), 0, 0)
    setImagery({ rgba: got.rgba, width: got.width, height: got.height, url: canvas.toDataURL('image/png'),
                 date: null, cloud: null, ...meta })
    setStyle((s) => (s.showImagery ? s : { ...s, showImagery: true }))
  }, [setImagery])
  const fetchTileDrape = useCallback(async (source) => {
    const raster = drapeRaster()
    const box = raster && bboxToWgs84(raster.bbox, raster.crs)
    if (!box) { showError('Map tiles need a georeferenced raster whose extent can be turned into longitude and latitude.'); return }
    const ctrl = new AbortController()
    imageryAbort.current = ctrl
    setImageryBusy({ phase: 'fetch', progress: 0 })
    try {
      const got = await tileDrape(source, raster, box, { onProgress: (progress) => setImageryBusy({ phase: 'fetch', progress }), signal: ctrl.signal })
      if (ctrl.signal.aborted) return
      takeDrape(got, { credit: source.credit ?? null, source: `${source.label}, zoom ${got.zoom}` })
      notify(`${source.label}: ${got.tiles - got.failed} tiles at zoom ${got.zoom}${got.failed ? `, ${got.failed} did not arrive` : ''}.`)
    } catch (err) {
      if (err?.name !== 'AbortError') showError(`Map tiles failed: ${reachError(err, source.label)}`)
    } finally {
      if (imageryAbort.current === ctrl) imageryAbort.current = null
      setImageryBusy(null)
    }
  }, [drapeRaster, takeDrape, notify, showError])
  const loadWorldImage = useCallback(() => {
    const input = Object.assign(document.createElement('input'), {
      type: 'file', multiple: true,
      accept: '.png,.jpg,.jpeg,.webp,.pgw,.jgw,.pngw,.jpgw,.wld,.prj,.xml',
    })
    input.onchange = async (e) => {
      const files = [...e.target.files]
      const img = files.find((f) => /\.(png|jpe?g|webp)$/i.test(f.name))
      const wld = files.find((f) => /\.(pgw|jgw|pngw|jpgw|wld)$/i.test(f.name))
      const prj = files.find((f) => /\.prj$/i.test(f.name))
      const aux = files.find((f) => /\.aux\.xml$/i.test(f.name))
      const raster = drapeRaster()
      if (!raster) { showError('A georeferenced image needs a georeferenced raster to lie on.'); return }
      if (!img || !wld) { showError('Pick the image together with its world file (.pgw, .jgw or .wld), and its .prj if it has one.'); return }
      try {
        const world = parseWorldFile(await wld.text())
        if (!world) throw new Error(`${wld.name} is not a world file.`)
        const srs = prj ? await prj.text() : aux ? auxSrs(await aux.text()) : null
        const bmp = await createImageBitmap(img)
        const c = document.createElement('canvas')
        c.width = bmp.width; c.height = bmp.height
        const cx = c.getContext('2d')
        cx.drawImage(bmp, 0, 0)
        const data = cx.getImageData(0, 0, bmp.width, bmp.height)
        const got = worldImageDrape(data, world, srs, raster)
        if (!(got.coverage > 0)) throw new Error(`${img.name} does not lie on this terrain${srs ? '' : ' (no .prj was given, so it was read in the terrain\'s own projection)'}.`)
        takeDrape(got, { credit: null, source: img.name })
        notify(`${img.name} covers ${Math.round(got.coverage * 100)}% of the terrain${srs ? '' : '. No .prj was given, so it was read in the terrain\'s own projection'}.`)
      } catch (err) {
        showError(`Could not lay the image: ${err?.message ?? err}`)
      }
    }
    input.click()
  }, [drapeRaster, takeDrape, notify, showError])

  const studioMask = studioMaskId ? srcMasks.find((m) => m.id === studioMaskId) ?? null : null

  /**
   * The exposure the drape and the Studio backdrop both run under.
   *
   * Resolved once here rather than inside each consumer, because the Studio's
   * copy is a CPU pass over every pixel and a fresh object identity each render
   * would re-run it on every unrelated state change.
   */
  const imageryTone = useMemo(
    () => toneFor(imagery, style),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [imagery, style.imageryAutoLevels, style.imageryBrightness,
     style.imageryContrast, style.imagerySaturation],
  )

  /** Opens a plate through the file dialog, for people who do not drag files. */
  const loadCoverFromPicker = useCallback(() => {
    const input = Object.assign(document.createElement('input'),
      { type: 'file', accept: '.json,application/json' })
    input.onchange = async (e) => {
      const file = e.target.files?.[0]
      if (!file) return
      try {
        const obj = parseCover(await file.text())
        if (!obj) throw new Error(`${file.name} is not a cover plate. Cut one with scripts/embed-window.js.`)
        adoptCover(await decodeCover(obj), file.name)
      } catch (err) { showError(err.message) }
    }
    input.click()
  }, [adoptCover, showError])

  /**
   * "Nothing here came from the user" — hold the next session write.
   *
   * The opening preset is applied by the panel as ordinary state changes, which
   * the save effect cannot tell from somebody moving a slider. Without this a
   * visitor who touched nothing would have a session written for them, and the
   * *next* visit would announce a restore that returned only what the app would
   * have opened with anyway — the exact fault v1.0.1 fixed.
   */
  const markPristine = useCallback(() => {
    setOpening((o) => (o ? 'applied' : o))
    skipNextSave.current = true
    savePendingSince.current = 0
    /*
     * …and not an undo step either, for exactly the reason above.
     *
     * The opening preset is applied by an effect on mount, which is a state
     * change like any other — so the history recorded it and the app booted with
     * undo already lit. Pressing it threw away the look the app opens on and
     * left bare defaults, which is not a step anybody took.
     */
    clearHistory()
  }, [clearHistory])

  /**
   * One export job at a time, whichever writer is running.
   *
   * SVG and STL are the two exports slow enough to need saying something about —
   * both are CPU work over hundreds of thousands of primitives — so they share a
   * single overlay, a single progress channel and a single cancel, rather than
   * each growing its own copy. `kind` is only used to word the overlay.
   */
  const [exportJob, setExportJob] = useState(null)   // { kind, pct, label }

  /**
   * Cancellation travels by ref, not state: the exporter asks on every yield, and
   * a state read would hand it whatever value was captured when the run started.
   */
  const exportCancelRef = useRef(() => false)

  // Held in state only so the overlay's button has something to call.
  const [exportCancel, setExportCancel] = useState(null)

  // Both writers throttle to whole percentage points before calling this (see
  // makeReporter in utils/pacing), so each call here is a bar position that
  // actually changed.
  const handleExportProgress = useCallback((frac, label) => {
    setExportJob((j) => (j ? { ...j, pct: Math.round(frac * 100), label } : j))
  }, [])

  /**
   * Whether the slot is taken, held in a ref because the answer is needed *now*.
   *
   * Reading it from state would not do: a state updater runs during the next
   * render, not at the moment it is called, so two triggers in the same tick
   * would both see an empty slot and both start.
   */
  const exportBusyRef = useRef(false)
  // Which writer holds it, for the same reason: the message at the end names a
  // file, and by then the job state has already been cleared.
  const exportKindRef = useRef(null)
  // The running job's cancel, and an SVG export waiting for a preview to stop.
  const cancelJobRef = useRef(null)
  const pendingSvgRef = useRef(false)
  const beginSvgExportRef = useRef(null)
  // A cancelled sheet asks the plot view to build again.
  const [plotRetry, setPlotRetry] = useState(0)

  // How a scripted export hears that it finished. See src/automation.js.
  const automationDoneRef = useRef(null)
  const finishExport = useCallback((status = 'done', failure = null) => {
    const kind = exportKindRef.current
    if (kind !== 'preview') automationDoneRef.current?.(status)
    const [ext, name] = EXPORT_KINDS[kind] ?? ['file', 'Export']
    exportBusyRef.current = false
    exportKindRef.current = null
    setExportJob(null)
    setExportCancel(null)
    exportCancelRef.current = () => false
    if (kind === 'preview') {
      setPlotPreviewError(status === 'failed' ? (failure ?? true) : null)
      if (status === 'empty') setPlotPreview(null)
      if (status === 'cancelled') setPlotRetry((n) => n + 1)
      if (pendingSvgRef.current) {
        pendingSvgRef.current = false
        setTimeout(() => beginSvgExportRef.current?.(), 0)
      }
      return
    }
    // The app names every export after the source raster, which is worth saying
    // once it has: the overlay used to just vanish and leave the download shelf
    // as the only evidence anything happened.
    if (status === 'cancelled')   notify(`${name} export cancelled.`)
    else if (status === 'failed')  notify(exportFailure(name, failure), {
      // Held until dismissed, and the details one click from a bug report:
      // the console is not a place this panel can send anybody.
      sticky: true,
      action: 'Copy details',
      onAction: () => navigator.clipboard?.writeText(
        `${name} export failed\n${failure?.stack || failure?.message || 'No error detail.'}\nerzberg ${version}`),
    })
    else if (status === 'empty')  notify(`Nothing to write — the scene has no geometry for ${name}.`)
    // An opened project says so itself, with the file's name.
    else if (status === 'opened') { /* nothing more to say */ }
    else if (status === 'measured' || ext === null) notify('Preflight done — see the Export section.')
    else {
      // The solids are named after the terrain, as the STL is; the plates after the look too.
      const base = ['stl', 'glb', '3mf'].includes(ext) ? exportBaseName : plateBaseName
      notify(`Wrote ${base}${ext.startsWith('-') ? '' : '.'}${ext}`)
    }
  }, [notify, exportBaseName, plateBaseName])

  /**
   * Claim the single export slot, or refuse.
   *
   * The re-entry guard matters now in a way it did not before: a synchronous
   * export could not overlap itself, and one that yields can.
   */
  const beginExport = useCallback((kind) => {
    if (exportBusyRef.current) return false
    exportBusyRef.current = true
    exportKindRef.current = kind
    let cancelled = false
    exportCancelRef.current = () => cancelled
    setExportCancel(() => () => { cancelled = true })
    cancelJobRef.current = () => { cancelled = true }
    setExportJob({ kind, pct: 0, label: 'Preparing…' })
    return true
  }, [])

  // A plot view sheet in the making gives way to a real export: it is
  // cancelled, the export runs when the slot is free, and the sheet is built
  // again after it.
  const beginSvgExport = useCallback(() => {
    if (exportKindRef.current === 'preview') {
      pendingSvgRef.current = true
      cancelJobRef.current?.()
      return
    }
    if (beginExport('svg')) setSvgTrigger(n => n + 1)
  }, [beginExport])
  beginSvgExportRef.current = beginSvgExport

  // glTF and 3MF: the scene renders the plate from above, so it does the work.
  const [modelTrigger, setModelTrigger] = useState(null)
  const planCaptureRef = useRef(null)
  const beginModelExport = useCallback((kind) => {
    if (beginExport(kind)) setModelTrigger({ kind, ts: Date.now() })
  }, [beginExport])

  /**
   * What the plot will cost, before a pen touches paper.
   *
   * Runs the SVG exporter with the file-writing step removed, so the figures
   * describe the drawing that would actually be plotted — after occlusion has
   * cut the strokes and the paper frame has clipped them — rather than the
   * geometry the worker built. Cleared whenever the drawing changes, because a
   * stale answer about a different plate is worse than none.
   */
  const [preflightTrigger, setPreflightTrigger] = useState(0)
  const [plotStats, setPlotStats] = useState(null)

  /*
   * The plot view and its sheet. The sheet is the SVG the export would write,
   * built as a string by the same pipeline, so the view shows the file. The
   * pen library is the person's, not the plate's, and has its own storage.
   */
  const [plotOpen, setPlotOpen] = useState(false)
  const [penLibrary, setPenLibraryState] = useState(() => readPens())
  const setPenLibrary = useCallback((list) => { setPenLibraryState(list); writePens(list) }, [])
  // The plotter's speeds and lift time: the person's, like the pens, not the plate's.
  const [plotter, setPlotterState] = useState(() => readPlotter())
  const setPlotter = useCallback((next) => { setPlotterState(next); writePlotter(next) }, [])
  const [plotPreviewTrigger, setPlotPreviewTrigger] = useState(0)
  const [plotPreview, setPlotPreview] = useState(null)
  const [plotPreviewError, setPlotPreviewError] = useState(null)
  // Each change to the plate is a generation. A sheet built from an older one
  // is kept on screen but marked stale, so its numbers are not read as current.
  const plotGenRef = useRef(0)
  const plotRunGenRef = useRef(-1)
  const beginPlotPreview = useCallback(() => {
    const ok = beginExport('preview')
    if (ok) {
      plotRunGenRef.current = plotGenRef.current
      setPlotPreviewTrigger((n) => n + 1)
    }
    return !!ok
  }, [beginExport])
  const handlePlotPreview = useCallback(({ svg, stats }) => {
    setPlotPreview({ svg, stats, stale: plotRunGenRef.current !== plotGenRef.current })
  }, [])

  const beginPreflight = useCallback(() => {
    const ok = beginExport('preflight')
    if (ok) setPreflightTrigger(n => n + 1)
    return !!ok
  }, [beginExport])

  const [pngTrigger,        setPngTrigger]         = useState(0)
  const [pngAlphaTrigger,   setPngAlphaTrigger]    = useState(0)
  /**
   * The 4K capture is a synchronous render, a pixel read and a trim — long
   * enough to feel like nothing happened, which is how a user ends up clicking
   * PNG three times and queueing three captures. It now claims the same export
   * slot as SVG and STL and puts up the same overlay; there is no Cancel because
   * there is nothing to interrupt.
   */
  const beginPngExport = useCallback((alpha) => {
    if (!beginExport(alpha ? 'pngAlpha' : 'png')) return
    if (alpha) setPngAlphaTrigger(n => n + 1)
    else       setPngTrigger(n => n + 1)
  }, [beginExport])
  const [webmActive, setWebmActive] = useState(false)
  const [cameraPreset, setCameraPreset] = useState(null)

  // ── What the viewport says it can do ──────────────────────────────────────
  // `grab` is the resting state, `grabbing` while a drag is live, `crosshair`
  // while the app is waiting to be told where to cut a section. Before this the
  // canvas was the default arrow in every one of those states, which is the same
  // cursor a picture has.
  const [dragging, setDragging] = useState(false)
  useEffect(() => {
    if (!dragging) return
    const end = () => setDragging(false)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
    return () => {
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
    }
  }, [dragging])

  /**
   * Whether the control panel is showing — App's business now, because it
   * decides how wide the picture is.
   *
   * The canvas used to span the whole window with the panel floating over its
   * right-hand 272 px, so the scene was centred in 1440 while only 1168 of it
   * could be seen: every composition sat off-centre and ran under the panel.
   * Insetting the canvas instead of offsetting the camera keeps the projection
   * untouched, which is what lets every exporter keep reading its dimensions
   * from `gl.domElement` and get the framing the user actually composed.
   */
  // Shut under automation, so the canvas is the whole window the script sized.
  const [panelOpen, setPanelOpen] = useState(!AUTOMATION)
  const viewInset = panelOpen ? PANEL_W : 0

  const [showHint, setShowHint] = useState(() => {
    try { return !localStorage.getItem(HINT_KEY) } catch { return true }
  })
  const dismissHint = useCallback(() => {
    setShowHint(false)
    try { localStorage.setItem(HINT_KEY, '1') } catch { /* it just shows again */ }
  }, [])

  /**
   * Every setting back to its default — and a way back from that.
   *
   * The whole previous state is captured before anything moves, so Undo is a
   * restore rather than a re-derivation. Cheap: these are five small plain
   * objects, and the alternative was a control that threw away an hour of work
   * on one click with nothing offered afterwards.
   */
  // `restorePanel` puts back what the panel keeps for itself — the rolls and
  // the lit preset tile — so Undo returns the panel as well as the plate.
  const handleResetAll = useCallback((restorePanel) => {
    /*
     * Everything, which used to mean six state objects.
     *
     * The vectors, the free text, the cover plate, the hand-drawn masks and the
     * satellite drape were none of them among the six, so a reset left a fetched
     * province of roads, an uploaded track, a typed title, a set of land cover
     * classes, a stack of painted stencils and a photograph of the ground
     * sitting on top of bare defaults — the one state the button's own label
     * says it does not produce. They are as much "settings" as a slider is:
     * they came from the panel, they are what is on screen, and nothing else
     * clears them.
     *
     * The Overpass response cache is deliberately *not* cleared with them, which
     * is where this differs from `dropVectors`. That runs when a new raster is
     * loaded, and a cached response is keyed to the old extent and can never be
     * hit again. Here the raster has not moved: the cache is still valid for
     * this place, and keeping it makes fetching the same layers back instant.
     */
    tagHistory('Reset all')
    const before = { terrain, style, points, view, gradientStops, bgGradientStops,
                     vectorLayers, vectorSources, textLayers, cover,
                     masks: srcMasks, imagery }
    setTerrain({ ...TERRAIN_DEF, resolution: autoResolution(heightmapWidth, heightmapHeight) })
    setStyle(STYLE_DEF)
    setPoints(POINTS_DEF)
    setView({ ...VIEW_DEF, zoom: baseZoom })
    setGradientStops(GRADIENT_PRESETS['Jet'])
    setBgGradientStops([{ pos: 0, color: '#ffffff' }, { pos: 1, color: '#cccccc' }])
    setVectorLayers([])
    clearVectorSources()
    setVectorError(null)
    setTextLayers([])
    // The cover plate, the masks and the imagery go with them, and for their
    // reason rather than the raster's: all three are optional data brought in
    // from the panel, every `coverMask*` and `layerMask*` the reset just
    // cleared pointed at the first two, and leaving any of them would put live
    // data on top of bare defaults.
    setCover(null)
    setMasks([])
    setImagery(null)
    // Clearing alone did nothing: the six setState calls above re-run the save
    // effect, which wrote the defaults straight back 400 ms later. The skip is
    // what makes the clear real.
    clearSession()
    skipNextSave.current = true
    savePendingSince.current = 0
    setSessionRestored(false)
    notify('All settings reset.', {
      action: 'Undo',
      onAction: () => {
        setTerrain(before.terrain)
        setStyle(before.style)
        setPoints(before.points)
        setView(before.view)
        setGradientStops(before.gradientStops)
        setBgGradientStops(before.bgGradientStops)
        // The style records and the coordinates they point at, together — one
        // without the other is a layer list drawing nothing, or geometry with
        // no layer to draw it.
        setVectorLayers(before.vectorLayers)
        setVectorSources(before.vectorSources)
        setTextLayers(before.textLayers)
        setCover(before.cover)
        setMasks(before.masks)
        setImagery(before.imagery)
        if (typeof restorePanel === 'function') restorePanel()
      },
    })
  }, [setView, terrain, style, points, view, gradientStops, bgGradientStops,
      vectorLayers, vectorSources, textLayers, clearVectorSources, setVectorSources,
      cover, setCover, srcMasks, setMasks, imagery, setImagery,
      heightmapWidth, heightmapHeight, baseZoom, notify, tagHistory])

  /**
   * What a parameter goes back to.
   *
   * Not simply the four `*_DEF` objects: two keys have a default that depends
   * on the raster rather than on the code. `resolution` is chosen from the
   * pixel count so a 4000 px DEM does not open at a stride of 1, and `zoom` is
   * the fit computed on load. `handleResetAll` has always used both, and the
   * per-section reset has to agree with it — otherwise resetting Terrain and
   * resetting everything leave the panel in two different states.
   *
   * Shared with the panel so the ↺ marks and the reset cannot disagree about
   * what "changed" means.
   */
  const paramDefaults = useMemo(() => ({
    ...TERRAIN_DEF, ...STYLE_DEF, ...POINTS_DEF, ...VIEW_DEF,
    resolution: autoResolution(heightmapWidth, heightmapHeight),
    zoom: baseZoom,
    gradientStops: GRADIENT_PRESETS['Jet'],
  }), [heightmapWidth, heightmapHeight, baseZoom])

  /**
   * One section, back to its defaults.
   *
   * The scope comes from `panel/sectionParams.js`, which a unit suite holds
   * against the panel's own source in both directions — a reset that reached a
   * key the section does not own would throw away work somewhere off screen,
   * and that table is what makes it safe to do this at all.
   *
   * Undo is the same shape `handleResetAll` uses: the whole of the four groups
   * is captured, not just the keys about to move, so the restore is exact even
   * if something else changed in the same tick.
   */
  /**
   * A bundled preset picked in the panel. The panel spreads it itself, so this
   * only names the step and says it happened: a tile click replaces every mark
   * at once, and the work it replaced must be one visible click from coming
   * back, the way Reset all is.
   *
   * The toast waits for the rebuild. Said at the click, it announced a look
   * that was not on screen yet, over a frame with the old marks still in it.
   * The marks the preset switches off are named, because "your edits" did not
   * say what had gone.
   */
  const [pendingPreset, setPendingPreset] = useState(null)
  const presetPicked = useCallback((name, edited, preset) => {
    tagHistory(`Preset · ${name}`)
    const next = preset?.style ? presetStyle(style, preset.style) : null
    const gone = next
      // The panel's own names, as the tiles print them.
      ? PANEL_MODES.filter(([, key]) => style[key] && !next[key]).map(([title]) => title.replace(/^Mode:\s*/, ''))
      : []
    const list = gone.length > 3 ? `${gone.slice(0, 3).join(', ')} and ${gone.length - 3} more` : gone.join(', ')
    const msg = gone.length
      ? `Applied ${name}. Switched off ${list}.`
      : edited ? `Applied ${name}. Your edits are in Undo.` : `Applied ${name}.`
    setPendingPreset({ name, msg, at: performance.now() })
  }, [tagHistory, style])

  const resetSection = useCallback((title) => {
    const keys = paramsForSection(title, PARAM_KEYS)
    if (!keys.length) return
    tagHistory(`Reset ${title.replace(/^Mode:\s*/, '')}`)
    const before = { terrain, style, points, view, gradientStops }
    const patch = { terrain: {}, style: {}, points: {}, view: {} }
    let stops = null
    for (const k of keys) {
      // `gradientStops` is declared in STYLE_DEF and lives in its own state —
      // the picker writes the standalone one, and the copy inside `style` is
      // never read. Writing the default into `style` would reset nothing.
      if (k === 'gradientStops') { stops = paramDefaults.gradientStops; continue }
      const group = GROUP_OF.get(k)
      if (group) patch[group][k] = paramDefaults[k]
    }
    if (Object.keys(patch.terrain).length) setTerrain((p) => ({ ...p, ...patch.terrain }))
    if (Object.keys(patch.style).length)   setStyle((p)   => ({ ...p, ...patch.style }))
    if (Object.keys(patch.points).length)  setPoints((p)  => ({ ...p, ...patch.points }))
    if (Object.keys(patch.view).length)    setView((p)    => ({ ...p, ...patch.view }))
    if (stops) setGradientStops(stops)
    notify(`${title} reset.`, {
      action: 'Undo',
      onAction: () => {
        setTerrain(before.terrain)
        setStyle(before.style)
        setPoints(before.points)
        setView(before.view)
        setGradientStops(before.gradientStops)
      },
    })
  }, [terrain, style, points, view, gradientStops, paramDefaults, notify, tagHistory, setView])

  const orbitRef = useRef()


  // ── Preset helpers ────────────────────────────────────────────────────────
  const savePreset = useCallback(() => {
    let heightmapDataURL = null
    const isDefaultHeightmap = heightmapFilename === 'Heightmap.png'
    if (heightmapPixels && heightmapWidth && heightmapHeight && !isDefaultHeightmap) {
      const c = document.createElement('canvas')
      c.width = heightmapWidth; c.height = heightmapHeight
      const ctx = c.getContext('2d')
      const img = ctx.createImageData(heightmapWidth, heightmapHeight)
      for (let i = 0; i < heightmapPixels.length; i++) {
        const v = Math.round(heightmapPixels[i] * 255)
        img.data[i*4]=v; img.data[i*4+1]=v; img.data[i*4+2]=v; img.data[i*4+3]=255
      }
      ctx.putImageData(img, 0, 0)
      heightmapDataURL = c.toDataURL('image/png')
    }
    /*
     * The same payload every export now carries, plus the raster.
     *
     * `buildPreset` owns the shape — which fields travel, and which parts of a
     * vector layer are style rather than data — because the PNG chunk and the
     * SVG comment write it too, and three descriptions of one object is how the
     * three come to disagree. See utils/presetFile.js for the rules.
     *
     * `heightmapDataURL` stays here and only here. A whole raster as base64 is
     * right in a file somebody deliberately saved and wrong in every plate.
     */
    const payload = buildPreset({
      terrain, style, points, view, gradientStops, bgGradientStops, vectorLayers,
    })
    if (heightmapDataURL) payload.heightmapDataURL = heightmapDataURL
    const data = JSON.stringify(payload, null, 2) + '\n'
    /*
     * A Blob URL, not a data: URI.
     *
     * `heightmapDataURL` is already a base64 PNG of the whole raster, and the
     * previous line ran `encodeURIComponent` over the JSON holding it — percent-
     * encoding a payload that was expanded by a third by base64 already, as one
     * JS string, with the browser then parsing that string as a URL. On a
     * carry-the-heightmap preset from a large raster that is a real allocation
     * spike for nothing, and data: URI length limits vary between browsers.
     *
     * A Blob is handed to the download as bytes. Same three lines, and it is
     * what svgExport's own `download()` has always done.
     */
    const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
    const a = Object.assign(document.createElement('a'),
      { href: url, download: 'heightmap_preset.json' })
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }, [terrain, style, points, view, gradientStops, bgGradientStops, vectorLayers,
      heightmapPixels, heightmapWidth, heightmapHeight, heightmapFilename])

  /**
   * The look every export carries with it.
   *
   * The same object `Preset ⬇` writes, minus the raster, memoised because both
   * exporters read it at the moment a trigger fires and neither should rebuild
   * it — the PNG turns it into a `tEXt` chunk, the SVG into a comment.
   */
  const exportPreset = useMemo(
    () => buildPreset({ terrain, style, points, view, gradientStops, bgGradientStops, vectorLayers }),
    [terrain, style, points, view, gradientStops, bgGradientStops, vectorLayers])

  /**
   * Open a look — from the JSON `Preset ⬇` writes, or from a plate that carries
   * one.
   *
   * Every PNG and SVG erzberg exports has the parameters inside it, so the
   * picture is the project file and there is nothing to remember to save. What
   * comes back is the look and not the ground: a plate carries no raster, which
   * is why the terrain under it is left exactly as it is.
   */
  /**
   * Spread one parsed preset over the live state.
   *
   * Lifted out of the picker so a dropped plate takes exactly the same path —
   * two ways in, one set of writes, and no chance of the drop growing its own
   * slightly different idea of what a preset restores.
   */
  const applyPreset = useCallback((d, name, { keepResolution = false } = {}) => {
    // The one thing a diff cannot recover. Forty parameters across nine
    // sections is `9 sections` to `describeChange`, and `Preset · Blueprint` to
    // anybody reading the list back.
    tagHistory(name ? `Preset · ${name}` : 'Preset')
    // Never finer than the raster's automatic grid: see presetTerrain. A
    // preset that brings its own raster was made for it, and a project's look
    // was saved on its own raster, so both keep their value.
    if (d.terrain) {
      const { heightmapWidth: w, heightmapHeight: h } = useStore.getState()
      const t = d.heightmapDataURL || keepResolution ? d.terrain : presetTerrain(d.terrain, w, h)
      setTerrain(prev => ({ ...prev, ...t }))
    }
    // Over the defaults, not the live look — see `presetStyle`.
    if (d.style)           setStyle(prev   => presetStyle(prev, d.style))
    if (d.points)          setPoints(prev  => ({ ...prev, ...d.points }))
    if (d.view)            setView(prev    => ({ ...prev, ...d.view }))
    if (d.gradientStops)   setGradientStops(d.gradientStops)
    if (d.bgGradientStops) setBgGradientStops(d.bgGradientStops)
    applyVectorStyles(d)
    if (d.heightmapDataURL) load(d.heightmapDataURL)
  }, [load, applyVectorStyles, tagHistory, setView])

  const loadPresetFromFile = useCallback(() => {
    const input = Object.assign(document.createElement('input'),
      { type:'file', accept:'.json,.png,.svg,.erzberg' })
    input.onchange = async (e) => {
      const file = e.target.files[0]; if (!file) return
      // A project holds a look too, and much more: Open takes it whole.
      if (isProjectFile(file.name)) { openProjectRef.current?.(file); return }
      // Everything that fails to load says so in the banner at the foot of the
      // screen; a system dialog on top of a dark tool broke the frame and said
      // nothing about what to check.
      // `readPresetFile` is async, so a bad file rejects rather than throwing —
      // one `.catch` covers every way it can fail, and null is the single
      // answer the branch below needs.
      const d = await readPresetFile(file).catch(() => null)
      if (!d) {
        const png = /\.png$/i.test(file.name), svg = /\.svg$/i.test(file.name)
        showError(png || svg
          ? `That ${png ? 'PNG' : 'SVG'} carries no erzberg preset. Only a plate this app exported does — every PNG and SVG it writes has the settings inside it.`
          : 'That file isn’t an erzberg preset. Open the JSON written by Preset ⬇, or any PNG or SVG this app exported.')
        return
      }
      applyPreset(d, file.name.replace(/\.[^.]+$/, ''))
    }
    input.click()
  }, [applyPreset, showError])
  // Defined below, after the project helpers it needs.
  const openProjectRef = useRef(null)

  // The preset shelf. The thumbnail is drawn from the live canvas: the orbit
  // controls' element when it is the canvas, or the one three.js marks as its own.
  const canvasRef = useMemo(() => ({
    get current() {
      const el = orbitRef.current?.domElement
      return el instanceof HTMLCanvasElement ? el : document.querySelector('canvas[data-engine]')
    },
  }), [])
  const presetShelf = usePresetShelf({ exportPreset, paper: style.bgColor, canvasRef, applyPreset, notify })

  // ── The project file ──────────────────────────────────────────────────────
  /**
   * Everything a plate is drawn from, in one `.erzberg` file: the source
   * raster as loaded and its clip, the georeference, the look with its camera,
   * the vectors, the text, the masks, the land cover and the imagery. See
   * utils/projectFile.js for how it is packed.
   */
  const saveProject = useCallback(async () => {
    const st = useStore.getState()
    if (!st.srcPixels) { notify('There is no terrain to save yet.'); return }
    // The export overlay, with progress and Cancel: a big raster takes seconds
    // to compress, and the page looked frozen while it did.
    if (!beginExport('project')) return
    let status = 'done', failure = null
    try {
      handleExportProgress(0, 'Packing the project…')
      const bytes = await writeProject({
        terrain: {
          srcPixels: st.srcPixels, srcMask: st.srcMask, srcWidth: st.srcWidth, srcHeight: st.srcHeight,
          filename: st.heightmapFilename, edit: st.edit,
          elevMin: st.geoTiffElevMin, elevMax: st.geoTiffElevMax, bboxSrc: st.geoTiffBboxSrc,
          crs: st.geoTiffCRS, crsName: st.geoTiffCRSName, provenance: st.terrainProvenance,
          baseElevScale, baseZoom,
        },
        preset: buildPreset({ terrain, style, points, view, gradientStops, bgGradientStops, vectorLayers }),
        vectorLayers, textLayers,
        vectorSources: st.vectorSources, masks: st.srcMasks, cover: st.cover, imagery: st.imagery,
      }, {
        onProgress: (f) => handleExportProgress(f, 'Packing the project…'),
        shouldCancel: exportCancelRef.current,
      })
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/zip' }))
      const a = Object.assign(document.createElement('a'), { href: url, download: `${plateBaseName}.erzberg` })
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch (err) {
      if (err === ZIP_CANCELLED) status = 'cancelled'
      else { status = 'failed'; failure = err }
    } finally {
      finishExport(status, failure)
    }
  }, [terrain, style, points, view, gradientStops, bgGradientStops, vectorLayers, textLayers,
      baseElevScale, baseZoom, plateBaseName, notify, beginExport, finishExport, handleExportProgress])

  /** Put a project back: the ground first, then the look and the layers over it. */
  const openProject = useCallback(async (file) => {
    if (!beginExport('projectOpen')) return
    let d
    try {
      handleExportProgress(0, `Opening ${file.name}…`)
      d = await readProject(await file.arrayBuffer(), { onProgress: (f) => handleExportProgress(f, `Opening ${file.name}…`) })
    } catch (err) {
      finishExport('opened')
      showError(`Could not open ${file.name}: ${err?.message ?? err}`)
      return
    }
    finishExport('opened')
    if (!d?.terrain?.srcPixels) { showError(`${file.name} is not an erzberg project.`); return }
    soundscape.release()
    tagHistory(`Project · ${file.name.replace(/\.[^.]+$/, '')}`)
    const st = useStore.getState()
    const t = d.terrain
    st.setGeoTiffMeta(t.elevMin ?? null, t.elevMax ?? null, t.bboxSrc ?? null, t.crs ?? null, t.crsName ?? null)
    st.setTerrainProvenance(t.provenance ?? null)
    st.setHeightmap(t.srcPixels, t.srcMask ?? null, t.srcWidth, t.srcHeight, t.filename || file.name)
    // After the raster: a new raster drops the clip, the masks, the cover and the imagery.
    if (t.edit) st.setEdit(t.edit)
    st.setMasks(withUniqueMaskIds(d.masks ?? []))
    st.setCover(d.cover ?? null)
    st.setImagery(d.imagery ?? null)
    st.setVectorSources(d.vectorSources ?? [])
    setBaseElevScale(t.baseElevScale ?? 1)
    setBaseZoom(t.baseZoom ?? 1)
    // Through the preset reader, so a project from an older format is migrated.
    const look = parsePreset(JSON.stringify(d.preset ?? {}))
    if (look) applyPreset(look, null, { keepResolution: true })
    setVectorLayers(d.vectorLayers ?? [])
    setTextLayers(adoptTextLayers(d.textLayers ?? []))
    notify(`Opened ${file.name}`)
  }, [soundscape, tagHistory, applyPreset, showError, notify, beginExport, finishExport, handleExportProgress])

  openProjectRef.current = openProject
  const openProjectFromPicker = useCallback(() => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.erzberg' })
    input.onchange = (e) => { const file = e.target.files[0]; if (file) openProject(file) }
    input.click()
  }, [openProject])

  // ── Keyboard bridge for Controls.jsx ───
  const getParams = useCallback(
    () => ({ ...terrain, ...style, ...points, ...view }),
    [terrain, style, points, view]
  )
  /**
   * Write parameters back into whichever group owns them.
   *
   * Routed by ownership, from the registry in src/params.js — not, as before, by
   * a `startsWith` filter over sixteen name prefixes plus forty explicit
   * branches. That heuristic misrouted nothing, but 73 of the 262 style keys
   * matched no prefix and no branch and were simply undeliverable through here:
   * angleLines, angleCross, every hillshade*, every label*Contours, the seeds,
   * and all six surface-overlay switches. Nothing writes those today, which is
   * the only reason it never showed.
   *
   * One updater per group, so a call carrying keys from three groups is three
   * state updates rather than one per key.
   */
  const setParams = useCallback((vals) => {
    const patches = {}
    for (const [k, value] of Object.entries(vals)) {
      const group = GROUP_OF.get(k)
      if (!group) { console.warn('[setParams] no group owns', k); continue }
      ;(patches[group] ??= {})[k] = value
    }
    const setters = { terrain: setTerrain, style: setStyle, points: setPoints, view: setView }
    for (const [group, patch] of Object.entries(patches)) {
      setters[group]((prev) => ({ ...prev, ...patch }))
    }
  }, [setTerrain, setStyle, setView, setPoints])

  // ── Auto-zoom to fit terrain on load ─────────────────────────────────────
  const autoZoom = useCallback(({ width, height }) => {
    const zoom = Math.max(0.05, Math.min(4, 500 / Math.max(width, height)))
    setBaseZoom(zoom)
    setView(prev => ({ ...prev, zoom }))
  }, [setView])

  // ── Edit Mode ─────────────────────────────────────────────────────────────
  // The draft lives here rather than in the store so Cancel is free: nothing
  // downstream sees a selection until Apply commits it.
  const [editMode,  setEditMode]  = useState(false)
  const [editDraft, setEditDraft] = useState(null)
  const [editTool,  setEditTool]  = useState('crop')
  // Undo inside Edit Mode, over the draft alone. Every change to the draft goes
  // through `editHistory.change`, so each is a step.
  const editHistory = useDraftHistory(editDraft, setEditDraft)
  // Stable, unlike the object around it, so openEditor stays one function.
  const clearEditHistory = editHistory.clear
  // The outline the Features tool would clip to, drawn before it is applied.
  const [editPreview, setEditPreview] = useState(null)
  // What Edit Mode and the Mask Studio are drawn over. One choice for both, so
  // the two views show the same ground — see utils/rasterBackdrop.js.
  const [backdrop, setBackdrop] = useState('auto')
  const [aspectKey, setAspectKey] = useState('free')
  // The editor publishes its key handling here: Escape and Enter mean "cancel
  // the half-drawn shape" / "close it" while one is in progress, and only
  // otherwise mean "leave Edit Mode" / "apply".
  const editKeysRef = useRef(null)

  const aspect = useMemo(() => {
    if (aspectKey === '1:1')  return 1
    if (aspectKey === '4:3')  return 4 / 3
    if (aspectKey === '16:9') return 16 / 9
    if (aspectKey === 'src')  return srcHeight ? srcWidth / srcHeight : null
    return null
  }, [aspectKey, srcWidth, srcHeight])

  const fitToRaster = useCallback((width, height) => {
    autoZoom({ width, height })
    setTerrain(prev => ({ ...prev, resolution: autoResolution(width, height) }))
  }, [autoZoom])

  const openEditor = useCallback(() => {
    if (!srcPixels) return
    // A streamed soundscape would redraw the picture under the cursor 30×/s.
    soundscape.pause()
    setEditDraft(edit ?? { rect: { x: 0, y: 0, w: srcWidth, h: srcHeight }, shape: null, feather: 0 })
    clearEditHistory()
    setEditMode(true)
  }, [srcPixels, srcWidth, srcHeight, edit, soundscape, clearEditHistory])

  const applyEditDraft = useCallback(() => {
    const b = effectiveBounds(editDraft, srcWidth, srcHeight)
    if (!b) return   // an empty selection would leave nothing on screen
    // A full-extent rect with no shape and no feather is not a clip; storing it
    // as one would copy the whole raster on every soundscape frame for nothing.
    const isNoop = !editDraft?.shape && !(editDraft?.feather > 0)
      && b.x === 0 && b.y === 0 && b.w === srcWidth && b.h === srcHeight
    setEdit(isNoop ? null : editDraft)
    setEditMode(false)
    // Refit exactly as a fresh load does: a crop is a different picture, and
    // keeping the old zoom shows a quarter-sized terrain a quarter of the size.
    fitToRaster(b.w, b.h)
  }, [editDraft, srcWidth, srcHeight, setEdit, fitToRaster])

  const clearEdit = useCallback(() => {
    setEdit(null)
    setEditDraft({ rect: { x: 0, y: 0, w: srcWidth, h: srcHeight }, shape: null, feather: 0 })
    if (srcWidth && srcHeight) fitToRaster(srcWidth, srcHeight)
  }, [setEdit, srcWidth, srcHeight, fitToRaster])

  // ── Soundscapes ───────────────────────────────────────────────────────────
  // A streamed spectrogram window is small (512×512) and must render at
  // resolution 1 — decimating it further would throw away frequency rows. The
  // whole-track projections reach further: a 1024² disc is twice the cell count
  // of the widest frozen spectrogram, and at resolution 1 the line modes grind
  // through it slowly enough to look like a hang.
  //
  // Cell count, not the longest side, is what costs: 1024×512 and 768×768 are
  // the same amount of work despite looking very different. The budget is set
  // just above the frozen spectrogram, which has always rendered undecimated, so
  // only the genuinely larger projections step up.
  const fitSoundscape = useCallback(({ width, height }) => {
    autoZoom({ width, height })
    setBaseElevScale(1)
    setTerrain(prev => ({
      ...prev,
      resolution: Math.max(1, Math.ceil(Math.sqrt((width * height) / 600000))),
      elevScale: 0,
    }))
    dropVectors()
  }, [autoZoom, dropVectors])

  /*
   * What every raster load ends with.
   *
   * Named and shared because there are now two ways in to each — the picker and
   * a drop — and these four moves are the difference between a loaded raster and
   * a usable one. Inlined twice, a drop would sooner or later fit the camera and
   * forget the stride.
   */
  const afterRaster = useCallback(({ width, height, dataWidth, dataHeight }) => {
    autoZoom({ width: dataWidth, height: dataHeight })
    setBaseElevScale(1)
    setTerrain(prev => ({ ...prev, resolution: autoResolution(width, height), elevScale: 0 }))
    dropVectors()
  }, [autoZoom, dropVectors])

  // No `dropVectors`: a GeoTIFF is georeferenced, so an overlay already on the
  // ground may well belong on this one too. Same reasoning as the picker path.
  const afterGeoTiff = useCallback(({ width, height, dataWidth, dataHeight, suggestedElevScale }) => {
    autoZoom({ width: dataWidth, height: dataHeight })
    setBaseElevScale(suggestedElevScale ?? 1)
    setTerrain(prev => ({ ...prev, resolution: autoResolution(width, height), elevScale: 0 }))
  }, [autoZoom])

  // Loading a raster takes the heightmap slot, so stop any audio still driving it.
  const loadPngAndFit = useCallback(() => {
    soundscape.release()
    loadFromPicker(afterRaster)
  }, [soundscape, loadFromPicker, afterRaster])

  /**
   * Take a DEM the app fetched for a typed place.
   *
   * The same three moves every other loader ends with — fit the camera, take the
   * exaggeration the raster's own ground pixel suggests, pick a grid stride —
   * because a fetched DEM is a georeferenced raster and deserves no special
   * case. The vectors go, unlike on a GeoTIFF load: a *named place* is by
   * definition somewhere else, and last valley's roads over this one's ground is
   * not an overlay, it is a mistake with a legend.
   */
  const fetchTerrainAndFit = useCallback((dem, name) => {
    soundscape.release()
    const r = loadDem(dem, name)
    autoZoom({ width: r.dataWidth, height: r.dataHeight })
    setBaseElevScale(r.suggestedElevScale ?? 1)
    setTerrain(prev => ({ ...prev, resolution: autoResolution(r.width, r.height), elevScale: 0 }))
    dropVectors()
  }, [soundscape, loadDem, autoZoom, dropVectors])

  const loadGeoTiffAndFit = useCallback(() => {
    soundscape.release()
    loadGeoTiffFromPicker(afterGeoTiff)
  }, [soundscape, loadGeoTiffFromPicker, afterGeoTiff])

  // Another band of the open GeoTIFF: the same file, read again on that band.
  // One area of a GeoTIFF, for the atlas. Fits like any other load.
  const loadGeoTiffArea = useCallback((file, area) => {
    soundscape.release()
    return loadGeoTiff(file, 0, area).then((r) => { if (r) afterGeoTiff(r); return r })
  }, [soundscape, loadGeoTiff, afterGeoTiff])

  const loadGeoTiffBand = useCallback((band) => {
    const bands = useStore.getState().geoTiffBands
    if (!bands?.file) return
    loadGeoTiff(bands.file, band).then((r) => { if (r) afterGeoTiff(r) })
  }, [loadGeoTiff, afterGeoTiff])

  // ── Drop ──────────────────────────────────────────────────────────────────
  /**
   * One file, onto the window.
   *
   * Six buttons take files and none of them was reachable by dragging one in,
   * which is the gesture anybody tries first with a tool that opens terrain.
   * The routing lives in `utils/dropRoute.js`; this is the half that has to
   * touch state, and it does it through the same functions the buttons use —
   * `applyPreset`, `afterRaster`, `afterGeoTiff`, `adoptVectorSource` — so a
   * drop cannot end up doing three quarters of what a click does.
   *
   * Routes are tried in order and the first that takes the file wins. Only two
   * extensions ever have a second route, and in both cases the first is decided
   * from the content rather than guessed.
   */
  const handleDroppedFile = useCallback(async (file) => {
    const routes = classifyDrop(file.name)
    for (const route of routes) {
      if (route === 'project') { await openProject(file); return }
      if (route === 'preset') {
        const d = await readPresetFile(file).catch(() => null)
        if (!d) continue
        applyPreset(d, file.name.replace(/\.[^.]+$/, ''))
        notify(`Applied the preset in ${file.name}`)
        return
      }
      if (route === 'raster') {
        soundscape.release()
        const r = await load(file)
        if (r) afterRaster(r)          // null means the banner is already up
        return
      }
      if (route === 'geotiff') {
        soundscape.release()
        const r = await loadGeoTiff(file)
        if (r) afterGeoTiff(r)
        return
      }
      if (route === 'cover') {
        const obj = parseCover(await file.text().catch(() => ''))
        if (!obj) continue
        try {
          adoptCover(await decodeCover(obj), file.name)
        } catch (err) {
          showError(err.message)
        }
        return
      }
      if (route === 'vector') {
        await importVectorFile(file)
        return
      }
      if (route === 'gpx' || route === 'geojson') {
        const parse = route === 'gpx' ? gpxToSource : parseGeoJson
        try {
          adoptVectorSource(parse(await file.text(), file.name))
          return
        } catch {
          // A `.json` that is neither a preset nor GeoJSON lands here with both
          // routes spent, so fall through to the explanation rather than
          // reporting a parse error for a format the file never claimed.
          if (route === routes[routes.length - 1]) break
        }
      }
    }
    showError(explainDrop(file.name, routes))
  }, [applyPreset, load, loadGeoTiff, afterRaster, afterGeoTiff, adoptVectorSource,
      adoptCover, soundscape, showError, notify, importVectorFile, openProject])

  /**
   * The highlight, and the two events that are harder than they look.
   *
   * `dragleave` fires every time the pointer crosses into a child element, so
   * a naive pair of handlers flickers the overlay across the whole window. The
   * usual fix is a depth counter, and it is the one used here: enter increments,
   * leave decrements, and the overlay is up while the count is above zero. Drop
   * and a drag that ends outside the window both reset it outright.
   *
   * `dragover` must call `preventDefault` on every single event or the browser
   * keeps the default action, which for a dropped PNG is *navigating to it* —
   * the app unloads and the file opens as a page.
   */
  const [dragDepth, setDragDepth] = useState(0)
  useEffect(() => {
    const onOver = (e) => { if (dragHasFiles(e.dataTransfer)) e.preventDefault() }
    const onEnter = (e) => { if (dragHasFiles(e.dataTransfer)) setDragDepth((d) => d + 1) }
    const onLeave = () => setDragDepth((d) => Math.max(0, d - 1))
    const onDrop = (e) => {
      setDragDepth(0)
      if (!dragHasFiles(e.dataTransfer)) return
      e.preventDefault()
      // One file. A drop of several would race four loaders for the heightmap
      // slot, and there is no order that makes that mean anything.
      const [file] = e.dataTransfer.files
      if (!file) return
      if (e.dataTransfer.files.length > 1) {
        notify(`Took ${file.name} — a drop is one file at a time.`)
      }
      handleDroppedFile(file)
    }
    // `dragend` catches the release outside the window, which fires no drop.
    const onEnd = () => setDragDepth(0)
    window.addEventListener('dragover', onOver)
    window.addEventListener('dragenter', onEnter)
    window.addEventListener('dragleave', onLeave)
    window.addEventListener('drop', onDrop)
    window.addEventListener('dragend', onEnd)
    return () => {
      window.removeEventListener('dragover', onOver)
      window.removeEventListener('dragenter', onEnter)
      window.removeEventListener('dragleave', onLeave)
      window.removeEventListener('drop', onDrop)
      window.removeEventListener('dragend', onEnd)
    }
  }, [handleDroppedFile, notify])

  // ── Export keyboard shortcuts ─────────────────────────────────────────────
  /**
   * One callback for both ways a recording ends.
   *
   * The duration timer lives inside the recorder and calls `stopWebM` with
   * whatever callback it was handed at the start — so wrapping the notification
   * around the *manual* stop meant the ordinary case, letting it run out, wrote
   * a file and said nothing at all.
   */
  /**
   * Every credit this session owes, or null.
   *
   * ODbL for OpenStreetMap features and CC-BY for a land cover plate, both
   * decided by whether the data is in *this* picture rather than by whether it
   * is loaded. `utils/attribution.js` owns that judgement for all four
   * exporters, because asking it four ways is how the SVG came to be the only
   * one that credited anything.
   *
   * Hoisted rather than computed inside the toggle so the recorder and the
   * notice cannot disagree about whether one is owed.
   */
  // `style.vectorLayers` was the wrong address: the layer records are their own
  // state, and STYLE_DEF has never held a key by that name — so this asked an
  // undefined for its contents and every recording went out uncredited.
  const workCredit = workAttribution({ vectorLayers, style, cover })

  const handleWebmState = useCallback((active) => {
    setWebmActive(active)
    if (!active) notify(`Wrote ${plateBaseName}.webm`)
  }, [plateBaseName, notify])

  const handleWebmToggle = useCallback(() => {
    const canvas = document.querySelector('canvas')
    if (!canvas) return
    if (isRecording()) {
      stopWebM(handleWebmState)
    } else if (startWebM(canvas, webmDuration, handleWebmState, plateBaseName, workCredit)) {
      // Said out loud as well as written into the file. A Matroska tag is read
      // by ffprobe and by nothing a viewer is likely to open, so for video —
      // unlike an SVG or a PNG somebody edits — the metadata alone is a weak
      // way to make anyone aware of where the data came from.
      notify(workCredit
        ? `Recording — ${webmDuration}s, or press 5 to stop. Credit ${workCredit.replace(/\n/g, ' · ')} when you publish it.`
        : `Recording — ${webmDuration}s, or press 5 to stop.`)
    } else {
      notify('Could not start recording — this browser refused the canvas stream.')
    }
  }, [webmDuration, plateBaseName, notify, handleWebmState, workCredit])

  // ── Canvas pixel ratio ────────────────────────────────────────────────────
  // The canvas fills the window, so its CSS size is the window size. Supersampling
  // multiplies the device ratio, capped to whatever buffer DprGuard has found this
  // context will actually hand back — asking for more than that renders off-centre.
  const canvasDpr = useMemo(() => {
    const desired = Math.min(window.devicePixelRatio || 1, 2) * (view.renderScale ?? 1)
    const area = (winSize.w - viewInset) * winSize.h
    if (!Number.isFinite(maxBufferPx) || !area) return desired
    /*
     * Quantised, not just clamped.
     *
     * √(budget / area) is an irrational number, and a fractional ratio times a
     * CSS width leaves three and the GL viewport rounding the same buffer to
     * different integers — a one-pixel disagreement that means the scene is
     * drawn through a viewport its framebuffer does not cover. Snapping the
     * clamped ratio down to quarter steps lands the buffer on whole pixels for
     * any sane canvas size, and costs a few percent of linear resolution in the
     * rare case where the clamp engages at all.
     */
    const fitted = Math.sqrt(maxBufferPx / area)
    return Math.min(desired, Math.max(0.5, Math.floor(fitted * 4) / 4))
  }, [view.renderScale, maxBufferPx, winSize, viewInset])

  /**
   * Where the sun really is, when the panel is set to ask.
   *
   * Null in Convention mode, which is the default and is not a fallback: 315°/45°
   * is a bearing the sky never offers at any latitude this tool has been pointed
   * at, and it is still the right default because light from the upper left is
   * what stops a ridge reading as a gully. The almanac is a second setting beside
   * it rather than a correction to it.
   *
   * Computed here, once, and read by both the shader and the panel — the same
   * object, so the picture and the readout beside it cannot disagree about what
   * hour it is. A GeoTIFF answers the latitude and longitude from its own
   * bounding box; a plain PNG has no location at all, which is what the two
   * fallback parameters are for.
   */
  const sun = useMemo(() => {
    if (!style.hillshadeAlmanac) return null
    const when = parseDate(style.hillshadeDate)
    if (!when) return null
    const wgs = bboxToWgs84(geoTiffBbox, geoTiffCRS)
    const lat = wgs ? (wgs[1] + wgs[3]) / 2 : (style.hillshadeLat ?? 0)
    const lon = wgs ? (wgs[0] + wgs[2]) / 2 : (style.hillshadeLon ?? 0)
    const at = { lat, lon, ...when, utcOffset: style.hillshadeZone ?? 0 }
    return {
      ...solarPosition({ ...at, hours: style.hillshadeHour ?? 12 }),
      times: sunTimes(at),
      lat, lon, fromRaster: !!wgs,
    }
  }, [style.hillshadeAlmanac, style.hillshadeDate, style.hillshadeHour, style.hillshadeZone,
      style.hillshadeLat, style.hillshadeLon, geoTiffBbox, geoTiffCRS])

  /**
   * The plate laid onto the raster as it is *now*.
   *
   * Derived rather than stored, because the raster moves under it: an Edit Mode
   * crop changes both the dimensions and the extent, and the aligned arrays have
   * to follow or every mask silently stops applying — the picture stays
   * plausible and is simply no longer stencilled, which is the worst way for
   * this to fail.
   *
   * Re-cut on the plate, the dimensions and the extent, and nothing else. The
   * cost is one nearest-neighbour pass over the raster, and none of those four
   * moves during a slider drag.
   */
  const { grid: coverAligned, error: coverError } = useMemo(() => {
    if (!cover) return { grid: null, error: null }
    try {
      const aligned = alignCover(cover, {
        width: heightmapWidth, height: heightmapHeight,
        bbox: geoTiffBbox, crs: geoTiffCRS,
      })
      return { grid: aligned, error: null }
    } catch (err) {
      // Surfaced in the Land Cover section rather than thrown: the plate loaded
      // cleanly once, so this is the raster having changed out from under it,
      // and that is a thing to report where the plate is rather than a failure
      // to render.
      return { grid: null, error: err.message }
    }
  }, [cover, heightmapWidth, heightmapHeight, geoTiffBbox, geoTiffCRS])
  // The inks on top, apart from the alignment: editing a class colour must not
  // resample the plate onto the raster again.
  const coverGrid = useMemo(
    () => (coverAligned ? { ...coverAligned, classColors: coverView.classColors } : null),
    [coverAligned, coverView])

  // ── Merged params ─────────────────────────────────────────────────────────
  // elevScale: intrinsic GeoTIFF scale + user offset. view.zoom is the raw effective zoom.
  //
  // A fresh object every render, deliberately: it is the app's param bus, and
  // every consumer reads fields off it rather than holding it. A useCallback
  // that lists `p` therefore makes a new function on every render. The export
  // handlers that go to the Sidebar read `pRef.current` instead, because the
  // Sidebar is memoized and a new handler would render it again at every
  // progress step of an export. Wrapping this in useMemo would mean memoizing
  // the whole state merge, so no hook lists `p` as a dependency.
  const p = { ...terrain, ...style, ...points, ...view, gradientStops,
    elevScale: baseElevScale + terrain.elevScale,
    /*
     * The almanac overrides the two sliders rather than writing to them.
     *
     * Written through here, the sliders keep the convention pair they were left
     * at and simply are not what is lighting the scene — switch back and the
     * plate you had returns untouched. Writing the computed pair into `style`
     * instead would overwrite the user's own numbers, put an entry in the undo
     * history for every tick of a clock, and make an ephemeris look like an edit.
     *
     * Clamped at the horizon. Below it there is no direct light at all, and the
     * honest render is a black plate — but a black plate reads as a broken app,
     * so the shading grazes at zero and the panel says *below the horizon* in
     * words. See the readout in the Hillshade section.
     */
    // Copied, not converted. Both are true bearings now: `hillshadeAzimuth` was a
    // quarter turn from a compass until v1.14.0, and this line carried the
    // correction that the migration made unnecessary.
    ...(sun ? {
      hillshadeAzimuth: sun.azimuth,
      hillshadeAltitude: Math.max(0, sun.altitude),
    } : null),
    vectorLayers, textLayers, vectorIdentify, geoTiffBbox, geoTiffCRS,
    // Metres, for Isochrones: the walking time needs real heights.
    geoTiffElevMin, geoTiffElevMax,
    imageWidth: heightmapWidth, imageHeight: heightmapHeight,
    profileMode: profileMode || !!pick,
    // Data rather than settings, carried on the bus for the same reason
    // `vectorLayers` and `geoTiffBbox` are: the exporters run off `p` and the
    // credit a plate carries has to reach them, and the geometry worker runs
    // off `p` and the classes have to reach that.
    cover: coverView, coverGrid,
    imagery,
  }
  const pRef = useRef(p)
  pRef.current = p

  // Surface normals and UVs exist only for the terrain shader. STL export
  // computes its own facet normals and SVG only needs positions/indices, so
  // when no fill layer is on they are pure waste — ~8 ms of every rebuild.
  //
  // Read off the merged `p`, not the individual state blocks: the fill flags are
  // split across style and view, and sourcing them by hand silently yields
  // undefined for any that move between the two.
  p.needsSurfaceShading = needsSurfaceShading(p)

  // Keep the click handler in a ref so SurfaceMesh can read it without it
  // entering the postMessage-serialized p object sent to the Web Worker.
  const profileClickRef = useRef(handleProfileClick)
  profileClickRef.current = handleProfileClick

  // ── Terrain geometry (lifted so Sidebar can read stats) ───────────────────
  const { terrain: terrainData, lineGeo: workerGeo, surfaceGeo, isComputing, resultCount,
          lastBuildMs, error: geometryError } = useTerrainGeometry(p, { stream: !!soundscape.isPlaying })

  // A failed rebuild leaves the previous picture on screen, which is exactly what
  // a successful-but-subtle one looks like. Eight other failure paths already say
  // something here; this was the one that went to the console alone.
  useEffect(() => {
    if (geometryError) notify(geometryError.msg)
  }, [geometryError, notify])

  // Point layers that asked for an icon get one here, in place of their dots.
  // Downstream of the worker on purpose: flattening an SVG needs the DOM, and
  // building it on this side is what makes size, lift and orientation a frame
  // rather than a rebuild — and what lets the icons follow the camera at all.
  // Their sizes and offsets are plate pixels, as the marks' are (see inPlatePixels).
  const plateScale = style.rasterPixelUnits ? 1 : autoResolution(heightmapWidth || 1, heightmapHeight || 1)
  const plateVectorLayers = useMemo(() => inPlatePixels(vectorLayers, plateScale), [vectorLayers, plateScale])
  const { lineGeo: iconGeo, overflowed: iconOverflow } =
    useVectorIcons(workerGeo, plateVectorLayers, view.tilt, view.rotation)

  // …and their names and heights go on top of that. Appended rather than
  // substituted, and anchored on the worker's own dots rather than on whatever
  // the icon pass left behind, which is the only place one segment per feature
  // still exists.
  const { lineGeo: vectorLabelled, overflowed: labelOverflow, dropped: labelDropped } =
    useVectorLabels(iconGeo, workerGeo, plateVectorLayers, vectorSources, view.tilt, view.rotation, terrainData)

  // Contour labels are lettered here for the same reason the vector ones are:
  // the worker reserved the gaps and knows where the numbers go, but it has no
  // fonts and no idea what the raster's brightness means in metres.
  const contourLabelled = useContourLabels(vectorLabelled, style, geoTiffElevMin, geoTiffElevMax,
                                           terrain.blackPoint, terrain.whitePoint, plateScale)

  // Free text goes on last, which is what puts it in front of the drawing it
  // annotates. Nothing derives it, so unlike every other label it needs no
  // features, no raster and no worker — only a face and a place to stand.
  // Map Grid's edge scale numbers, the same split again.
  const scaleLabelled = useScaleLabels(contourLabelled)

  const { lineGeo, overflowed: textOverflow } =
    useTextLayers(scaleLabelled, textLayers, terrainData, view.tilt, view.rotation)

  /**
   * One mark per land-cover class, in one press.
   *
   * The sheet this imitates is older than the app: a surveyor does not shade
   * scree and forest with the same stroke, because they are not the same thing.
   * Until now erzberg could not make that distinction at all — every mode chose
   * its mark from gradient, so identical slopes got identical marks whatever
   * was standing on them.
   *
   * The ordering is by measured mean slope and nothing else. It would be easy to
   * label the classes "forest" and "water" and assign marks from that, and it
   * would be a guess: the plate's classes are unnamed and its colour axes carry
   * no fixed meaning. Slope is a number this app already computed. Every
   * assignment it makes is a starting point the user re-points afterwards, which
   * is why this deals marks rather than hard-wiring them.
   */
  const inkByClass = useCallback(() => {
    if (!coverView?.classes?.length || !terrainData?.gridClass) return
    const { gridClass, gridSlopes, gridMask } = terrainData
    const count = coverView.classes.length
    const sum = new Float64Array(count), seen = new Int32Array(count)
    for (let i = 0; i < gridClass.length; i++) {
      const c = gridClass[i]
      if (!gridMask[i] || c >= count) continue
      sum[c] += gridSlopes[i]; seen[c]++
    }
    const meanSlope = {}
    for (const c of coverView.classes) meanSlope[c.index] = seen[c.index] ? sum[c.index] / seen[c.index] : 0

    const plan = suggestInks(coverView.classes, meanSlope)
    const patch = {}
    for (const { mode, classIndex, color } of plan) {
      patch[`enabled${mode}`] = true
      patch[`coverMask${mode}`] = classBit(classIndex)
      patch[`color${mode}`] = color
    }
    setStyle((s) => ({ ...s, ...patch }))
    notify(`${plan.length} layers inked by land cover class, steepest first`)
  }, [coverView, terrainData, notify])

  // A preflight describes one drawing seen from one camera. Both of those are
  // objects that change identity whenever anything inside them does, which makes
  // this the whole staleness rule in one line.
  useEffect(() => { setPlotStats(null) }, [lineGeo, view])

  /*
   * The plot view's sheet follows the plate. It is built again half a second
   * after the last change; while another export holds the slot, it waits for it.
   */
  useEffect(() => {
    if (!plotOpen) return
    plotGenRef.current++
    setPlotPreview((prev) => (prev && !prev.stale ? { ...prev, stale: true } : prev))
    let timer = setTimeout(function build() {
      if (!beginPlotPreview()) timer = setTimeout(build, 400)
    }, 500)
    return () => clearTimeout(timer)
  }, [plotOpen, plotRetry, lineGeo, view, style, penLibrary, bgGradientStops, beginPlotPreview])

  // The overlay means "nothing has come back for a while", not "a build is in
  // flight". Keying it on isComputing alone breaks under a continuous stream:
  // rebuild requests queue back to back, isComputing never falls, and the
  // overlay latches on permanently even though frames are arriving 30× a second.
  // Including resultCount restarts the timer on every delivered frame, so the
  // overlay appears only when the terrain genuinely stops updating.
  /*
   * Two tiers, because one threshold cannot serve both cases.
   *
   * At a second of silence the app looked frozen and said nothing. But the
   * overlay is a full-screen dim with a modal card, and flashing *that* at
   * every 300 ms rebuild is worse than the silence — the screen strobes while
   * you drag a slider.
   *
   * So: a small pill in the corner at 250 ms, which is about where a pause
   * stops reading as responsiveness and starts reading as a hang; and the
   * louder pill — a clock and an Undo — once nothing has come back for 1.2 s.
   * It does not cover the screen: the way out of a slow build is the panel.
   *
   * Both timers restart on `resultCount`. Rebuild requests queue back to back,
   * so `isComputing` never falls under a continuous stream and keying on it
   * alone latches the overlay on permanently while frames arrive 30× a second.
   */
  // The preset toast, once the rebuild it caused is drawn. A preset that moves
  // no geometry (a colour, a background) starts no rebuild, so the wait gives
  // up after a moment and says it anyway.
  const presetBuildSeen = useRef(false)
  useEffect(() => {
    if (!pendingPreset) { presetBuildSeen.current = false; return }
    if (isComputing) { presetBuildSeen.current = true; return }
    const say = () => {
      notify(pendingPreset.msg, { action: 'Undo', onAction: undo })
      setPendingPreset(null)
    }
    if (presetBuildSeen.current) { say(); return }
    const t = setTimeout(say, 1200)
    return () => clearTimeout(t)
  }, [pendingPreset, isComputing, resultCount, notify, undo])

  // The veil lifts once the opening's own rebuild is drawn, after a moment if
  // it started none, and in any case after 15 s, so a stalled fetch never
  // leaves the plate covered.
  const openingBuildSeen = useRef(false)
  const openingOn = opening != null
  useEffect(() => {
    if (!openingOn) return
    const cap = setTimeout(() => setOpening(null), 15000)
    return () => clearTimeout(cap)
  }, [openingOn])
  useEffect(() => {
    if (opening !== 'applied') return
    if (isComputing) { openingBuildSeen.current = true; return }
    if (openingBuildSeen.current) { setOpening(null); return }
    const t = setTimeout(() => setOpening(null), 1200)
    return () => clearTimeout(t)
  }, [opening, isComputing, resultCount])

  const [computingTier, setComputingTier] = useState(0)
  useEffect(() => {
    if (!isComputing) { setComputingTier(0); return }
    setComputingTier(0)
    const pill = setTimeout(() => setComputingTier(1), 250)
    const full = setTimeout(() => setComputingTier(2), 1200)
    return () => { clearTimeout(pill); clearTimeout(full) }
  }, [isComputing, resultCount])

  // ── Vector layer coverage ─────────────────────────────────────────────────
  // Whether the loaded features and the loaded raster actually describe the same
  // place. GPX and GeoJSON are WGS84 by definition and OSM was queried for this
  // very extent, so a mismatch is always the GeoTIFF's projection or its extent —
  // and both fail the same silent way, by dropping every point as out-of-bounds.
  // Cheap enough to redo whenever either changes: one forward projection per
  // vertex, and only on load, not per frame.
  const vectorCoverage = useMemo(() => {
    const rings = vectorSources.flatMap(sourceRings)
    return featureCoverage(rings, geoTiffBbox, geoTiffCRS, heightmapWidth, heightmapHeight)
  }, [vectorSources, geoTiffBbox, geoTiffCRS, heightmapWidth, heightmapHeight])

  // ── Export handlers ───────────────────────────────────────────────────────
  const handleStl = useCallback(() => {
    if (!beginExport('stl')) return
    // A tick before the work starts, so the overlay is on screen rather than
    // queued behind it — the same reason the SVG trigger defers.
    setTimeout(async () => {
      let status = 'done', failure = null
      try {
        // On demand, for the same reason as the SVG exporter above it.
        const { exportSTL } = await import('./utils/stlExport')
        status = await exportSTL({
          surfaceGeo, terrain: terrainData, vectorSources, geoTiffBbox, geoTiffCRS, p: pRef.current,
          baseName: exportBaseName,
          onProgress: handleExportProgress,
          shouldCancel: exportCancelRef.current,
        })
      } catch (err) {
        console.error('[STL] Export failed:', err)
        status = 'failed'
        failure = err
      } finally {
        // finally, not after: a throw here would otherwise leave the overlay up
        // with no way to dismiss it.
        finishExport(status, failure)
      }
    }, 0)
  }, [surfaceGeo, terrainData, vectorSources, geoTiffBbox, geoTiffCRS, exportBaseName,
      beginExport, finishExport, handleExportProgress])


  const handleHeightmapExport = useCallback(() => {
    const written = exportHeightmap(terrainData, exportBaseName)
    if (written) notify(`Wrote ${written}`)
    else notify('Nothing to write — no terrain is loaded.')
  }, [terrainData, exportBaseName, notify])

  const handleGeoTiffExport = useCallback(async () => {
    const st = useStore.getState()
    try {
      const written = await exportGeoTiff({
        pixels: st.heightmapPixels, mask: st.nodataMask, width: st.heightmapWidth, height: st.heightmapHeight,
        bbox: st.geoTiffBbox, crs: st.geoTiffCRS, elevMin: st.geoTiffElevMin, elevMax: st.geoTiffElevMax,
      }, exportBaseName)
      if (!written) notify('A GeoTIFF needs a georeferenced raster in metres. Use Heightmap for a PNG.')
      else notify(written.codeless
        ? `Wrote ${written.filename}. The file defined its own projection, so it carries no EPSG code.`
        : `Wrote ${written.filename}`)
    } catch (err) {
      notify(`Could not write the GeoTIFF: ${err?.message ?? err}`)
    }
  }, [exportBaseName, notify])

  /**
   * The plate as a georeferenced picture, drawn from straight above: a GeoTIFF
   * in the raster's projection, a PNG with its world file, or a KMZ that
   * Google Earth lays on the ground. See utils/plateGeo.js.
   */
  const handlePlateGeoExport = useCallback(async (kind) => {
    const st = useStore.getState()
    const bbox = st.geoTiffBbox, crs = st.geoTiffCRS
    if (!bbox || !isProjectable(crs, bbox)) { notify('A georeferenced picture needs a GeoTIFF with a known projection.'); return }
    const cap = planCaptureRef.current?.(4096, { transparent: kind !== 'world' })
    if (!cap) { notify('Nothing to draw yet: the plate has no surface.'); return }
    try {
      const geo = await import('./utils/plateGeo')
      const a = geo.plateAffine(cap, {
        bbox, width: p.imageWidth ?? st.heightmapWidth, height: p.imageHeight ?? st.heightmapHeight,
        peakOff: Math.floor(terrain.gridOffsetX ?? 0), lineOff: Math.floor(terrain.gridOffsetY ?? 0),
      })
      const rgba = cap.canvas.getContext('2d').getImageData(0, 0, a.width, a.height).data
      const base = plateBaseName ?? exportBaseName ?? 'plate'
      const save = (bytes, name, type) => {
        const url = URL.createObjectURL(new Blob([bytes], { type }))
        const link = Object.assign(document.createElement('a'), { href: url, download: name })
        document.body.appendChild(link); link.click(); document.body.removeChild(link)
        setTimeout(() => URL.revokeObjectURL(url), 10_000)
      }
      const png = async (canvas) => new Uint8Array(await (await new Promise((r) => canvas.toBlob(r, 'image/png'))).arrayBuffer())
      if (kind === 'geotiff') {
        const { buffer, codeless } = await geo.plateGeoTiff(new Uint8Array(rgba.buffer, rgba.byteOffset, rgba.byteLength), a, crs)
        save(buffer, `${base}-plate.tif`, 'image/tiff')
        notify(codeless
          ? `Wrote ${base}-plate.tif. The file defined its own projection, so it carries no EPSG code.`
          : `Wrote ${base}-plate.tif`)
      } else if (kind === 'world') {
        const files = [
          { name: `${base}.png`, data: await png(cap.canvas) },
          { name: `${base}.pgw`, data: geo.worldFile(a) },
        ]
        const aux = geo.auxXml(crs)
        if (aux) files.push({ name: `${base}.png.aux.xml`, data: aux })
        save(await zip(files), `${base}-georeferenced.zip`, 'application/zip')
        notify(`Wrote ${base}-georeferenced.zip: the PNG, its world file${aux ? ' and its projection' : ''}.`)
      } else {
        const box = bboxToWgs84(bbox, crs)
        const pic = geo.toLonLatPicture(rgba, a, crs, box, Math.min(4096, a.width))
        const c = document.createElement('canvas')
        c.width = pic.width; c.height = pic.height
        c.getContext('2d').putImageData(new ImageData(pic.rgba, pic.width, pic.height), 0, 0)
        save(await zip([
          { name: 'doc.kml', data: geo.groundOverlayKml(base, 'plate.png', box) },
          { name: 'plate.png', data: await png(c) },
        ]), `${base}.kmz`, 'application/vnd.google-earth.kmz')
        notify(`Wrote ${base}.kmz`)
      }
    } catch (err) {
      console.error('[PlateGeo] Export failed:', err)
      notify(`Could not write the picture: ${err?.message ?? err}`)
    }
  }, [notify, terrain.gridOffsetX, terrain.gridOffsetY, plateBaseName, exportBaseName, p.imageWidth, p.imageHeight])

  /**
   * The ground marks as GeoJSON, in the raster's own projection. Heights come
   * from the raster under each point, so a contour carries its level.
   */
  // The sheet's own facts, for the title block, magnetic north and a grid in
  // degrees. Rebuilt only when one of the facts or switches changes.
  const sheetBase = useMemo(() => sheetFacts(p, {
    filename: heightmapFilename, crs: geoTiffCRS, crsName: geoTiffCRSName, provenance: terrainProvenance,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [view.frameTitle, view.frameTitleText, view.frameTitleFacts, view.frameNorth, view.frameMagnetic,
       view.frameGrid, view.frameGridUnits, style.enabledContours, style.intervalContours, p.elevScale,
       terrain.blackPoint, terrain.whitePoint, geoTiffBbox, geoTiffCRS, geoTiffCRSName,
       geoTiffElevMin, geoTiffElevMax, heightmapFilename, terrainProvenance])
  // The legend reads nearly every ink on the plate, so it has its own memo over
  // the whole style rather than a list of keys that would drift.
  const legend = useMemo(() => (view.legendOn ? legendEntries(p, { cover, vectorLayers }, { steps: view.legendSteps ?? 7 }) : null),
  // eslint-disable-next-line react-hooks/exhaustive-deps
    [view.legendOn, view.legendParts, view.legendSteps, view.legendHide, view.legendLineTitle, view.legendOrder, view.legendNames, style, gradientStops, cover, vectorLayers,
     geoTiffElevMin, geoTiffElevMax, terrain.blackPoint, terrain.whitePoint, p.elevScale])
  // A single-line face for the sheet marks, fetched when one is picked.
  const [markStrokeFont, setMarkStrokeFont] = useState(null)
  const markLineFont = view.frameMarkFont === 'line' ? (view.frameMarkLineFont || 'HersheySans1') : null
  useEffect(() => {
    if (!markLineFont) return undefined
    let live = true
    loadTextFont(singleLineKey(markLineFont)).then((f) => { if (live) setMarkStrokeFont(f) })
    return () => { live = false }
  }, [markLineFont])
  const strokeFont = markLineFont && markStrokeFont?.key === singleLineKey(markLineFont) ? markStrokeFont : null
  const sheet = useMemo(() => ({ ...sheetBase, legend, strokeFont }), [sheetBase, legend, strokeFont])

  const handleGeoJsonExport = useCallback(async () => {
    const st = useStore.getState()
    if (!terrainData || !st.geoTiffBbox || !isProjectable(st.geoTiffCRS, st.geoTiffBbox)) {
      notify('GeoJSON needs a georeferenced raster. Load a GeoTIFF or fetch terrain first.')
      return 'failed'
    }
    const { linesToGeoJson } = await import('./utils/geoJsonExport')
    const { heightmapPixels: px, heightmapWidth: w, heightmapHeight: h } = st
    const metresAt = (col, row) => {
      const c = Math.min(w - 1, Math.max(0, Math.round(col))), r = Math.min(h - 1, Math.max(0, Math.round(row)))
      if (st.nodataMask && !st.nodataMask[r * w + c]) return null
      return gridValueToMetres(px[r * w + c], st.geoTiffElevMin, st.geoTiffElevMax)
    }
    const { geojson, lines, layers } = linesToGeoJson(lineGeo, {
      halfW: terrainData.halfW, halfH: terrainData.halfH,
      peakOff: Math.floor(terrain.gridOffsetX ?? 0), lineOff: Math.floor(terrain.gridOffsetY ?? 0),
      width: w, height: h, bbox: st.geoTiffBbox, crs: st.geoTiffCRS,
      metresAt, nameOf: (id) => layerStyle(id, pRef.current).name,
    })
    if (!lines) { notify('Nothing to write: charts, pillars and the panorama have no place on the ground.'); return 'empty' }
    const url = URL.createObjectURL(new Blob([JSON.stringify(geojson)], { type: 'application/geo+json' }))
    const a = Object.assign(document.createElement('a'), { href: url, download: `${plateBaseName}.geojson` })
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
    notify(`Wrote ${plateBaseName}.geojson: ${lines.toLocaleString()} lines in ${layers} layer${layers === 1 ? '' : 's'}`)
    return 'done'
  }, [terrainData, lineGeo, terrain.gridOffsetX, terrain.gridOffsetY, plateBaseName, notify])

  // The page as a script drives it. Installed only under `?automation`; see
  // src/automation.js. Below every callback it hands on, so none is undefined.
  automationDoneRef.current = useAutomation({
    p, lineGeo, isComputing, isLoading, lastBuildMs, loadError, plotStats, externalPresets,
    heightmapFilename, heightmapWidth, heightmapHeight,
    handleDroppedFile, applyPreset, setParams, fetchTerrainAndFit, loadGeoTiffArea,
    beginSvgExport, beginPngExport, beginPreflight, handleStl, beginModelExport, planCaptureRef, handleGeoJsonExport,
    geoTiffBbox, geoTiffCRS, terrainGrid: { gridOffsetX: terrain.gridOffsetX, gridOffsetY: terrain.gridOffsetY },
  })

  // ── Camera presets ────────────────────────────────────────────────────────
  const handleCameraPreset = useCallback((name) => {
    const presets = {
      top:   { tilt: 0,  rotation: 0, cameraRoll: 0, turntable: 0 },
      front: { tilt: 90, rotation: 0, cameraRoll: 0, turntable: 0 },
      iso:   { tilt: 45, rotation: -45, cameraRoll: 0, turntable: 0 },
      reset: { tilt: 50, rotation: 0, cameraRoll: 0, turntable: 0, zoom: 0.75, fov: 60, panX: 0, panY: 0, panZ: 0 },
    }
    // The scene moves the camera on its own when it hears of a preset.
    if (useStore.getState().viewLocked) return
    const p = presets[name] || presets.reset
    setView(prev => ({ ...prev, ...p }))
    setCameraPreset({ name, ts: Date.now() })
  }, [setView])


  useEffect(() => {
    const onKey = (e) => {
      if (isTyping(e.target)) return

      /*
       * The one chord, and why it is the exception.
       *
       * Everything below is a bare key, because a chord belongs to the browser
       * or the OS — see the note under the guard. Undo is the case where that
       * reasoning runs the other way: ⌘Z means undo *in the application* on
       * every platform and in every editor, and a tool that ignored it would be
       * the thing behaving oddly.
       *
       * The text-field guard above is what keeps it honest. Inside the text
       * layer's box, ⌘Z is the browser's own text undo and this never sees it.
       */
      const meta = e.metaKey || e.ctrlKey
      // Edit Mode and the Studio answer ⌘Z themselves: a clip draft and a mask
      // plane are not in this history. Edit Mode's is here, the Studio's is its own.
      if (meta && editMode && (e.code === 'KeyZ' || e.code === 'KeyY')) {
        e.preventDefault()
        if (e.code === 'KeyZ' && !e.shiftKey) editHistory.undo(); else editHistory.redo()
        return
      }
      if (meta && e.code === 'KeyZ' && !editMode && !studioMaskId) {
        e.preventDefault()
        if (e.shiftKey) redo(); else undo()
        return
      }
      if (meta && e.code === 'KeyY' && !editMode && !studioMaskId) {   // the Windows spelling
        e.preventDefault()
        redo()
        return
      }
      // Bare keys only. Every shortcut below is a single unmodified key, so a
      // chord belongs to the browser or the OS: on macOS Cmd+1 switches tab and
      // would otherwise also write an SVG, and Cmd+5 would start a recording the
      // user cannot see beginning.
      if (e.metaKey || e.ctrlKey || e.altKey) return

      /*
       * The card, and the two keys that close it.
       *
       * Tested on `e.key` rather than `e.code`, alone among these: `?` sits on
       * Shift+/ on a US layout, Shift+' on a UK one and Shift+ß on a German
       * one, so the code is a different key on each and the character is the
       * same on all three. Shift is not excluded by the guard above for exactly
       * this reason.
       *
       * It answers before Edit Mode's early return, and before Escape reaches
       * the profile tool: a card over the screen is the thing Escape means
       * while it is up, whatever else that key does underneath.
       */
      if (e.key === '?') {
        e.preventDefault()
        // On a control with its own help, `?` opens that help: the help
        // buttons left the Tab order, where each cost a stop on every row.
        if (!showKeys) {
          let row = document.activeElement?.closest?.('#hm-panel-body') ? document.activeElement : null
          for (let i = 0; row && i < 4; i++, row = row.parentElement) {
            const helps = row.querySelectorAll('.hmi')
            if (helps.length === 1) { helps[0].click(); return }
            if (helps.length > 1) break
          }
        }
        setShowKeys((v) => !v)
        return
      }
      if (showKeys) {
        if (e.code === 'Escape') { e.preventDefault(); setShowKeys(false) }
        return
      }
      // Edit Mode owns the keyboard while it is open — the export shortcuts
      // would otherwise fire on a terrain the user cannot currently see.
      if (editMode) {
        if (e.code === 'Escape' && !editKeysRef.current?.escape?.()) setEditMode(false)
        if (e.code === 'Enter') {
          // Mid-shape, Enter closes the ring; otherwise it applies the clip.
          if (editKeysRef.current?.drawing?.()) editKeysRef.current.closeShape()
          else applyEditDraft()
        }
        // One letter per tool, as in the Mask Studio.
        const tool = EDIT_TOOL_KEYS[e.code]
        if (tool && !e.altKey) setEditTool(tool)
        return
      }
      // The Mask Studio owns the keyboard the same way, and answers its own
      // keys. Without this, E toggled its eraser *and* opened Edit Mode on top
      // of it, and 1–7 exported a terrain nobody could see.
      if (studioMaskId) return
      // The plot view: P opens and closes it, and Escape closes it first.
      if (e.code === 'KeyP') { setPlotOpen((v) => !v); return }
      if (plotOpen && e.code === 'Escape') { setPlotOpen(false); return }
      if (e.code === 'Escape') { setProfileMode(false); setProfileClicks([]); setPick(null) }
      if (e.code === 'KeyE')   openEditor()
      // A slider with focus ignores digits, so a stray one there was a whole
      // export: the panel is where hands rest, and the files stay a click away.
      if (e.code === 'Digit1' && e.target?.type === 'range') return
      if (e.code === 'Digit1') beginSvgExport()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // beginSvgExport belongs here for the same reason handleStl does: both claim
    // the single export slot, and a stale copy would not see it taken.
  }, [handleWebmToggle, handleStl, editMode, applyEditDraft, openEditor, beginSvgExport,
      beginPngExport, handleHeightmapExport, handleGeoTiffExport, undo, redo, showKeys, studioMaskId, editHistory, plotOpen])

  // ── Load default heightmap on mount ───────────────────────────────────────
  // Mount-only by intent, and the empty dep array is the whole mechanism: this is
  // the sample plate the app opens with, so it must load exactly once. `load` is a
  // useCallback whose identity tracks the store setters, and listing it would
  // re-fetch the default over whatever the user had opened in the meantime.
  useEffect(() => {
    const baseUrl = import.meta.env.BASE_URL || '/'
    load(`${baseUrl}Heightmap.png`)
      .then((r) => {
        // load() resolves null when it failed (the error banner is already shown).
        if (!r) { console.warn('[App] Default heightmap not found — use Load Heightmap.'); return }
        setTerrain(prev => ({ ...prev, resolution: autoResolution(r.width, r.height) }))
      })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const bgColor   = style.bgColor || '#ffffff'
  const bgCss     = style.bgGradient && bgGradientStops?.length > 1
    ? `linear-gradient(to bottom, ${bgGradientStops.map(s => `${s.color} ${Math.round(s.pos * 100)}%`).join(', ')})`
    : bgColor
  const noHmap    = !heightmapPixels

  // Picking a section is a click, not a drag, and it wants the cursor that says so.
  const canvasCursor = profileMode || pick ? 'crosshair' : (dragging ? 'grabbing' : 'grab')

  // Stable handlers for the Sidebar. It is memoized, so an inline arrow here
  // would render all of it again on every App render, for example at every
  // progress step of an export.
  const clearCover = useCallback(() => setCover(null), [setCover])
  const clearImagery = useCallback(() => setImagery(null), [setImagery])
  const exportPng = useCallback(() => beginPngExport(false), [beginPngExport])
  const exportPngAlpha = useCallback(() => beginPngExport(true), [beginPngExport])
  const openPlot = useCallback(() => setPlotOpen(true), [])
  const chooseProfileMode = useCallback((v) => { setProfileMode(v); setProfileClicks([]); setPick(null) }, [])
  const choosePick = useCallback((v) => { setPick(v); setProfileMode(false); setProfileClicks([]) }, [])
  const editSummary = describeEdit(edit, srcWidth, srcHeight)

  return (
    <div className="w-full h-full" style={{ background: bgCss, position: 'relative' }}>

      {/* ── Canvas ──────────────────────────────────────────────────────────
          Inset to the panel rather than sliding under it. Snapped rather than
          transitioned: animating the width would reallocate the drawing buffer
          every frame of the 220 ms slide, and the strip it briefly uncovers is
          the same background the scene sits on. */}
      <div style={{ position:'absolute', top:0, left:0, bottom:0, right: viewInset }}>
      <Canvas
        frameloop="demand"
        dpr={canvasDpr}
        gl={{ preserveDrawingBuffer: true, antialias: true, alpha: true }}
        camera={{ position: [0, 400, 500], fov: 60, near: 5, far: 50000 }}
        style={{ width:'100%', height:'100%', cursor: canvasCursor }}
        onPointerDown={() => { setDragging(true); dismissHint() }}
        // The picture is the app's output; naming it is the difference between
        // "canvas" and knowing what is on screen without seeing it.
        aria-label={`3D view of ${heightmapFilename || 'the terrain'} — drag to orbit, scroll to zoom`}
        role="application"
      >
        <BgSync color={bgColor} gradient={style.bgGradient && bgGradientStops?.length > 1} stops={bgGradientStops}
          multiply={multipliesOnPaper(style, view, isDarkBackground(bgColor))} />
        <DprGuard onClamp={handleBufferClamp} />
        <Scene
          terrain={terrainData}
          lineGeo={lineGeo}
          surfaceGeo={surfaceGeo}
          p={p}
          profileClickRef={profileClickRef}
          profileAnchors={profileAnchors ?? (profileClicks.length ? profileClicks : null)}
          guide={guide}
          getParams={getParams}
          setParams={setParams}
          orbitRef={orbitRef}
          svgTrigger={svgTrigger}
          preflightTrigger={preflightTrigger}
          onPlotStats={setPlotStats}
          plotPreviewTrigger={plotPreviewTrigger}
          onPlotPreview={handlePlotPreview}
          penLibrary={penLibrary}
          onSvgDone={finishExport}
          onSvgProgress={handleExportProgress}
          svgCancelRef={exportCancelRef}
          pngTrigger={pngTrigger}
          pngAlphaTrigger={pngAlphaTrigger}
          onPngDone={finishExport}
          bgGradientStops={bgGradientStops}
          exportPreset={exportPreset}
          cameraPreset={cameraPreset}
          webmRecording={webmActive}
          exportBaseName={plateBaseName}
          audioLive={flockAudio.liveRef}
          sheet={sheet}
          modelTrigger={modelTrigger}
          planCaptureRef={planCaptureRef}
          onModelDone={finishExport}
        />
      </Canvas>
      </div>

      {/* ── Mask Studio ──────────────────────────────────────────────────
          A separate view from Edit Mode, because the two answer different
          questions: a clip changes the raster for everything, a mask changes
          one layer and leaves the rest alone. */}
      {/* One boundary for the three on-demand views. Nothing is shown while one
          loads: it is a few kilobytes, and a spinner would only flash. */}
      <Suspense fallback={null}>
      {studioMask && (
        <MaskStudio
          srcPixels={srcPixels} srcMask={srcMask}
          srcWidth={srcWidth}   srcHeight={srcHeight}
          imagery={imagery}     tone={imageryTone}  mask={studioMask}
          style={style}         ss={(v) => setStyle((prev) => ({ ...prev, ...v }))}
          onCommit={(patch) => commitMask(studioMask.id, patch)}
          vectorLayers={vectorLayers} vectorSources={vectorSources}
          featureRaster={{ bbox: geoTiffBboxSrc, crs: geoTiffCRS, width: srcWidth, height: srcHeight }}
          elevMin={geoTiffElevMin} elevMax={geoTiffElevMax}
          onClose={() => setStudioMaskId(null)}
          rightInset={PANEL_W}
          backdrop={backdrop}   setBackdrop={setBackdrop}
        />
      )}

      {/* ── The plot view ──────────────────────────────────────────────────
          Over the canvas and beside the panel: the plate can still be
          changed, and the sheet follows. */}
      {plotOpen && !editMode && !studioMask && (
        <PlotView
          view={view} sv={(v) => setView((prev) => ({ ...prev, ...v }))}
          style={style} lineGeo={lineGeo} p={p}
          pens={penLibrary} setPens={setPenLibrary}
          plotter={plotter} setPlotter={setPlotter}
          preview={plotPreview} error={plotPreviewError}
          busy={exportJob?.kind === 'preview'} pct={exportJob?.kind === 'preview' ? exportJob.pct : null}
          onRefresh={beginPlotPreview} onExport={beginSvgExport}
          onClose={() => setPlotOpen(false)}
        />
      )}

      {/* ── Edit Mode ────────────────────────────────────────────────────── */}
      {editMode && (
        <HeightmapEditor
          srcPixels={srcPixels} srcMask={srcMask}
          srcWidth={srcWidth}   srcHeight={srcHeight}
          edit={editDraft}      onChange={editHistory.change}
          tool={editTool}       aspect={aspect}   previewRings={editPreview}
          rightInset={PANEL_W}  keysRef={editKeysRef}
          imagery={imagery}     tone={imageryTone}  backdrop={backdrop}
        />
      )}

      {editMode && (
        <EditPanel
          filename={heightmapFilename}
          srcWidth={srcWidth} srcHeight={srcHeight}
          edit={editDraft}    onChange={editHistory.change}
          tool={editTool}     setTool={setEditTool}
          onPreview={setEditPreview}
          onUndo={editHistory.undo} onRedo={editHistory.redo}
          canUndo={editHistory.canUndo} canRedo={editHistory.canRedo}
          backdrop={backdrop} setBackdrop={setBackdrop} hasImagery={!!imagery?.rgba}
          imagery={imagery}   style={style} ss={(v) => setStyle((prev) => ({ ...prev, ...v }))}
          aspect={aspectKey}  setAspect={setAspectKey}
          onApply={applyEditDraft}
          onCancel={() => setEditMode(false)}
          onReset={() => editHistory.change({ rect: { x: 0, y: 0, w: srcWidth, h: srcHeight }, shape: null, feather: 0 })}
          vectorLayers={vectorLayers} vectorSources={vectorSources}
          bboxSrc={geoTiffBboxSrc} crs={geoTiffCRS} onError={showError}
        />
      )}
      </Suspense>

      {/* ── Sidebar ──────────────────────────────────────────────────────── */}
      {/* Hidden rather than unmounted while editing: every section's open/closed
          state and the erosion settings live in Sidebar's own state, and
          unmounting silently reset all of them on the way back. `contents` keeps
          the wrapper out of the layout — the panel positions itself. */}
      <div style={{ display: (editMode || studioMask) ? 'none' : 'contents' }}>
      <Sidebar
        open={panelOpen} onOpenChange={setPanelOpen}
        onPristine={markPristine}
        terrain={terrain}   setTerrain={setTerrain}
        style={style}       setStyle={setStyle}
        points={points}     setPoints={setPoints}
        view={view}         setView={setView}
        gradientStops={gradientStops}         setGradientStops={setGradientStops}
        bgGradientStops={bgGradientStops}     setBgGradientStops={setBgGradientStops}
        heightmapPixels={heightmapPixels}
        heightmapFilename={heightmapFilename}
        legend={legend}
        textureImage={textureImage}
        setTextureImage={setTextureImage}
        loadFromPicker={loadPngAndFit}
        loadGeoTiffFromPicker={loadGeoTiffAndFit}
        onFetchTerrain={fetchTerrainAndFit}
        soundscape={soundscape}
        flockAudio={flockAudio}
        onSoundscapeFit={fitSoundscape}
        geoTiffElevMin={geoTiffElevMin}
        geoTiffElevMax={geoTiffElevMax}
        geoTiffCRS={geoTiffCRS}
        geoTiffCRSName={geoTiffCRSName}
        geoTiffBbox={geoTiffBbox}
        sun={sun}
        loadGpxFromPicker={loadGpxFromPicker}
        loadGeoJsonFromPicker={loadGeoJsonFromPicker}
        loadShapefileFromPicker={loadShapefileFromPicker}
        loadKmlFromPicker={loadKmlFromPicker}
        loadOsmFileFromPicker={loadOsmFileFromPicker}
        vectorSources={vectorSources}
        vectorLayers={vectorLayers}
        textLayers={textLayers}
        setTextLayers={setTextLayers}
        textOverflow={textOverflow}
        onUndo={undo}
        onPresetPicked={presetPicked} pendingPreset={pendingPreset?.name ?? null}
        onLookChange={setLookName} plateName={plateBaseName}
        onUndoTo={undoTo}
        onRedoTo={redoTo}
        historyLabels={historyLabels} onRedo={redo} canUndo={canUndo} canRedo={canRedo}
        vectorCoverage={vectorCoverage}
        vectorError={vectorError}
        onPatchVectorLayer={patchVectorLayer}
        onReorderVectorLayer={reorderVectorLayer}
        onRemoveVectorLayer={removeVectorLayer}
        onRemoveVectorSource={dropVectorSource}
        onAdoptVectorSource={adoptVectorSource}
        cover={coverView} coverError={coverError} onLoadCover={loadCoverFromPicker}
        onClearCover={clearCover} onInkByClass={inkByClass}
        masks={srcMasks} onAddMask={addMask} onPatchMask={patchMask} onCopyMask={copyMask}
        onRemoveMask={removeMask} onImportMask={importMask}
        onEditMask={setStudioMaskId}
        imagery={imagery} imageryBusy={imageryBusy} onCancelImagery={cancelImagery}
        onFetchImagery={fetchSatellite} onClearImagery={clearImagery}
        onFetchTiles={fetchTileDrape} onLoadWorldImage={loadWorldImage}
        onVectorError={setVectorError}
        vectorIdentify={vectorIdentify}
        onVectorIdentify={setVectorIdentify}
        onCustomIcon={loadIconSvg}
        iconOverflow={iconOverflow}
        labelOverflow={labelOverflow}
        labelDropped={labelDropped}
        onCameraPreset={handleCameraPreset}
        onSvg={beginSvgExport}
        onPng={exportPng}
        onPngAlpha={exportPngAlpha}
        onStl={handleStl}
        onHeightmap={handleHeightmapExport}
        onGeoTiff={handleGeoTiffExport}
        onPlateGeo={handlePlateGeoExport}
        onGeoJson={handleGeoJsonExport}
        onModel={beginModelExport}
        onRouteProfile={profileRoute}
        onGeoTiffBand={loadGeoTiffBand}
        onSendBand={sendBand}
        onWebmToggle={handleWebmToggle}
        webmActive={webmActive}
        webmDuration={webmDuration}  setWebmDuration={setWebmDuration}
        onOpenPlot={openPlot}
        penLibrary={penLibrary}
        covered={plotOpen && !editMode && !studioMask}
        plotStats={plotStats}
        onSavePreset={savePreset}
        onLoadPreset={loadPresetFromFile}
        presetShelf={presetShelf}
        onSaveProject={saveProject}
        onOpenProject={openProjectFromPicker}
        externalPresets={externalPresets}
        onReset={handleResetAll}
        onResetSection={resetSection}
        paramDefaults={paramDefaults}
        sessionRestored={sessionRestored}
        baseZoom={baseZoom}
        lineGeo={lineGeo}
        surfaceGeo={surfaceGeo}
        terrainData={terrainData}
        hypsometricIntegral={hypsometricIntegral}
        lastBuildMs={lastBuildMs}
        isComputing={isComputing}
        profileMode={profileMode}
        profileClicks={profileClicks}
        onProfileMode={chooseProfileMode}
        pick={pick}
        onPick={choosePick}
        onGuide={setGuide}
        onEditHeightmap={openEditor}
        editSummary={editSummary}
        onClearEdit={clearEdit}
      />
      </div>

      {/* ── Centre guides ────────────────────────────────────────────────── */}
      {view.showGuides && <CenterGuides view={view} bgColor={bgColor} rightInset={viewInset} />}
      {view.showFrame && !webmActive && <FrameOverlay view={view} bgColor={bgColor} rightInset={viewInset} />}
      {/* Ink, unlike the frame above it: a recording is a picture of the plate,
          so the marks stay while the veiled frame does not. */}
      <SheetMarks view={view} sheet={sheet} rightInset={viewInset} />
      {!webmActive && <FeatureTooltip layers={vectorLayers} rightInset={viewInset} />}

      {/* ── WebM REC badge ───────────────────────────────────────────────── */}
      {webmActive && (
        <div style={{
          position:'fixed', top:12, left:'50%', transform:'translateX(-50%)',
          // The danger token, so the badge follows the theme like every other
          // alarm in the app.
          background: DANGER, color: BG,
          borderRadius:999, padding:'4px 14px', fontSize:13, fontWeight:700,
          zIndex:2000, pointerEvents:'none', display:'flex', alignItems:'center', gap:6,
        }}>
          <span style={{ width:8, height:8, borderRadius:'50%', background: BG, display:'inline-block' }} />
          REC
        </div>
      )}

      {/* ── Loading overlays ─────────────────────────────────────────────── */}
      {isLoading  && <LoadingOverlay msg={loadingMsg} />}
      {opening && !isLoading && (
        <div data-testid="opening-veil" aria-live="polite" style={{
          position:'fixed', top:0, bottom:0, left:0, right:viewInset, zIndex:5,
          display:'flex', alignItems:'center', justifyContent:'center', pointerEvents:'none',
          background:'var(--hm-bg)', color:MUTED, fontFamily:FONT, fontSize:12, letterSpacing:'.02em',
        }}>Opening First Light</div>
      )}
      {computingTier > 0 && !isLoading && !exportJob && (
        <ComputingPill tier={computingTier} right={viewInset + 14} onUndo={canUndo ? undo : null}
          label={pendingPreset ? `Applying ${pendingPreset.name}` : 'Computing'} />
      )}
      {exportJob && exportJob.kind !== 'preview' && !isLoading && (() => {
        // The PNG capture is one synchronous pass: there is no progress to
        // report and nothing to interrupt, so it gets the plain spinner the
        // overlay renders when neither is passed.
        const isPng = exportJob.kind === 'png' || exportJob.kind === 'pngAlpha'
        const msg = isPng
          ? (exportJob.kind === 'pngAlpha' ? 'Capturing transparent PNG…' : 'Capturing PNG…')
          : (exportJob.label ?? (exportJob.kind === 'stl' ? 'Exporting STL…' : 'Exporting SVG…'))
        return (
          <LoadingOverlay
            msg={msg}
            progress={isPng ? null : exportJob.pct / 100}
            onCancel={isPng ? undefined : (exportCancel ?? undefined)}
          />
        )
      })()}

      {/* ── What the viewport can do ─────────────────────────────────────── */}
      {showHint && !editMode && !studioMask && !plotOpen && !webmActive && !noHmap
        && <ViewportHint onDismiss={dismissHint} onKeys={() => setShowKeys(true)} />}

      {/* ── The keyboard ─────────────────────────────────────────────────── */}
      {showKeys && <ShortcutsOverlay onDismiss={() => setShowKeys(false)} />}

      {/* ── A file over the window ───────────────────────────────────────── */}
      {dragDepth > 0 && <DropTarget />}

      {/* ── What just happened ───────────────────────────────────────────── */}
      <Toast key={toast?.seq} toast={toast} onDismiss={dismissToast} />

      {/* ── Load error banner ────────────────────────────────────────────── */}
      {loadError && (
        <div data-testid="load-error" role="alert" style={{
          position:'fixed', bottom:24, left:'50%', transform:'translateX(-50%)',
          background: BG, border:`1px solid ${DANGER_BORDER}`, borderRadius:10,
          padding:'12px 16px', zIndex:5000, display:'flex', alignItems:'center', gap:12,
          maxWidth:480, boxShadow:'0 8px 28px var(--hm-shadow)',
          fontFamily: FONT, fontSize:13, color:DANGER_TEXT,
        }}>
          <span aria-hidden="true" style={{ fontSize:16 }}>⚠</span>
          <span style={{ flex:1 }}>{loadError}</span>
          <button onClick={clearError} data-testid="load-error-dismiss" aria-label="Dismiss error" title="Dismiss" style={{
            background:'none', border:'none', color:DANGER_TEXT, cursor:'pointer',
            fontSize:13, lineHeight:1, padding:'0 2px', opacity:0.7,
          }}>✕</button>
        </div>
      )}

      {/* ── Elevation profile chart ──────────────────────────────────────── */}
      {profileData && (
        <ElevationProfile
          points={profileData.points}
          elevMin={profileData.elevMin}
          elevMax={profileData.elevMax}
          onClose={() => { setProfileData(null); setProfileAnchors(null) }}
          geoTiffElevMin={geoTiffElevMin}
          geoTiffElevMax={geoTiffElevMax}
          baseName={exportBaseName}
          route={profileData.route ?? null}
        />
      )}

      {/* ── Empty state ──────────────────────────────────────────────────── */}
      {noHmap && !isLoading && <EmptyState
        onLoad={() => loadFromPicker(({ width, height }) => {
          autoZoom({ width, height })
          setBaseElevScale(1)
          setTerrain(prev => ({ ...prev, resolution: autoResolution(width, height), elevScale: 0 }))
        })}
        onLoadGeoTiff={() => loadGeoTiffFromPicker(({ width, height, suggestedElevScale }) => {
          autoZoom({ width, height })
          setBaseElevScale(suggestedElevScale ?? 1)
          setTerrain(prev => ({ ...prev, resolution: autoResolution(width, height), elevScale: 0 }))
        })} />}
    </div>
  )
}

// ── UI helper components ──────────────────────────────────────────────────────

function EmptyState({ onLoad, onLoadGeoTiff }) {
  return (
    <div style={{
      position:'fixed', inset:0, zIndex:3000,
      display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center',
      background: GLASS_BG, backdropFilter:'blur(8px)', fontFamily: FONT,
    }}>
      <div style={{ fontSize:56, marginBottom:16, lineHeight:1 }}>⛰</div>
      <div style={{ fontSize:22, fontWeight:700, color: STRONG, marginBottom:8 }}>No heightmap loaded</div>
      <div style={{ fontSize:14, color: MUTED, marginBottom:28, textAlign:'center', maxWidth:340 }}>
        Load a greyscale PNG or a GeoTIFF with real elevation data.<br/>
        <a href="https://tangrams.github.io/heightmapper" target="_blank" rel="noreferrer"
          style={{ color: ACCENT_TEXT }}>Tangrams Heightmapper</a> exports OSM-based heightmaps.
      </div>
      <div style={{ display:'flex', gap:12 }}>
        <button onClick={onLoad} style={{
          background: SURF, color: TEXT, border:`1px solid ${BORDER}`, borderRadius:10,
          padding:'13px 32px', fontSize:16, cursor:'pointer', fontWeight:700,
        }}>
          PNG / Image
        </button>
        <button onClick={onLoadGeoTiff} style={{
          background: STRONG, color: BG, border:'none', borderRadius:10,
          padding:'13px 32px', fontSize:16, cursor:'pointer', fontWeight:700,
        }}>
          GeoTIFF
        </button>
      </div>
    </div>
  )
}
