/**
 * R3F scene.
 *
 * Rotation logic:
 * To keep the XYZ orientation gizmo in sync with the terrain, Heading and Tilt
 * move the CAMERA rather than the terrain group: they are the camera's
 * spherical coordinates around the orbit target. Roll turns the camera about
 * its line of sight. Turntable is the one turn of the terrain group, about the
 * screen's vertical axis (see the pose frame below).
 */
import { GizmoHelper, GizmoViewport, OrbitControls, OrthographicCamera, PerspectiveCamera } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { frameDelta } from '../utils/frameClock'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { gradientTexture } from '../utils/bgTexture'
import { captureAndExportPNG } from '../utils/pngExport'
import { workAttribution } from '../utils/attribution'
import { presetComment, presetToText } from '../utils/presetFile'
import { crsAffine, measureScale } from '../utils/sheetMarks'
import { asScreenTarget, readScreenBytes } from '../utils/screenRead'
import { marksFor, PLAN_TILT, wantsSheetMarks } from '../utils/sheetFacts'
import { groundPixelMetres } from '../utils/geoCoords'
import { setPlanOblique } from '../utils/planOblique'
import { useStore } from '../store/useStore'
import { hasFillLayer, layerStyle } from '../utils/geometryBuilders'
import { VectorPicker } from './VectorPicker'
import { frameRect, insetRect, paperAspect, printPixels } from '../utils/frame'
import { Controls } from './Controls'
import { HeightmapLines } from './HeightmapLines'
import { ProfileOverlay } from './ProfileOverlay'
import { WaveformGuide } from './WaveformGuide'
import { ParticleSystem } from './ParticleSystem'

/**
 * The largest point sprite this GPU will draw, from ALIASED_POINT_SIZE_RANGE.
 * Infinity if the context cannot be reached, which leaves the exporter
 * unclamped — the behaviour before this was known about, and the safe fallback.
 */
function maxPointSize(renderer) {
  try {
    const ctx = renderer?.getContext?.()
    const range = ctx?.getParameter?.(ctx.ALIASED_POINT_SIZE_RANGE)
    return range?.[1] ?? Infinity
  } catch { return Infinity }
}

/**
 * The rect the sheet marks are laid out inside — the paper, or the whole canvas.
 *
 * The marks belong to the *sheet*, so a declared paper frame is what they go
 * inside: put in the bleed instead, the SVG export would cut them off at the
 * frame edge along with everything else outside it.
 */
function sheetBox(p, width, height) {
  if (!p.showFrame) return null
  return frameRect(width, height,
    paperAspect(p.framePaper ?? 'iso', !!p.frameLandscape, p.frameCustomRatio),
    p.frameScale ?? 0.85, p.frameOffsetX ?? 0, p.frameOffsetY ?? 0)
}

/**
 * The largest side of one capture tile. 2048² at 40 bytes a pixel is 168 MB,
 * which every desktop GPU this app runs on allocates. See `renderTiled`.
 */
const CAPTURE_TILE = 2048

/**
 * The PNG at print size: the sheet, `plotWidthMm` wide at `framePrintDpi`.
 *
 * Null without a frame or a DPI, which keeps the trimmed capture. Otherwise the
 * pixel size of the sheet, and the whole view at the same scale with the
 * sheet's place in it, for `setViewOffset`. A sheet larger than the GPU's
 * texture limit is written at the highest DPI that fits, and the file says that
 * DPI, so its printed size stays right.
 */
function printCapture(p, vpW, vpH, maxTex) {
  const box = sheetBox(p, vpW, vpH)
  if (!box || !(p.framePrintDpi > 0)) return null
  let dpi = p.framePrintDpi
  let px = printPixels(p.plotWidthMm ?? 297, dpi, box.w / box.h)
  const over = Math.max(px.w, px.h) / maxTex
  if (over > 1) { dpi = Math.floor(dpi / over); px = printPixels(p.plotWidthMm ?? 297, dpi, box.w / box.h) }
  const s = px.w / box.w
  return { ...px, dpi, fullW: Math.round(vpW * s), fullH: Math.round(vpH * s),
           x: Math.round(box.x * s), y: Math.round(box.y * s) }
}

/** Sheet marks moved by (dx, dy), for a capture that starts inside the view. */
function shiftMarks(m, dx, dy) {
  return {
    ...m,
    rects: m.rects.map(([x, y, w, h, ...rest]) => [x + dx, y + dy, w, h, ...rest]),
    lines: m.lines.map(([x0, y0, x1, y1, ...rest]) => [x0 + dx, y0 + dy, x1 + dx, y1 + dy, ...rest]),
    texts: m.texts.map((t) => ({ ...t, x: t.x + dx, y: t.y + dy })),
    ...(m.strokes ? { strokes: m.strokes.map((st) => ({ ...st, pts: st.pts.map((v, i) => v + (i % 2 ? dy : dx)) })) } : {}),
  }
}

/**
 * A world → screen-pixel projection, for whichever pixels the caller is in.
 *
 * The viewport measures in CSS pixels and the PNG export in the pixels of its
 * own render target, and the scale bar's whole job is to be right in the units
 * it is drawn in — so the width and height come from the call site rather than
 * from the renderer. `measureScale` and `sheetMarks` are pure and take this.
 */
function screenProjector(camera, groupMatrix, width, height) {
  const v = new THREE.Vector3()
  return (x, y, z) => {
    v.set(x, y, z)
    if (groupMatrix) v.applyMatrix4(groupMatrix)
    v.project(camera)
    return [(v.x + 1) * 0.5 * width, (-v.y + 1) * 0.5 * height]
  }
}

export function Scene({
  terrain, lineGeo, surfaceGeo, p,
  getParams, setParams, orbitRef,
  svgTrigger, onSvgDone, onSvgProgress, svgCancelRef, pngTrigger, pngAlphaTrigger, onPngDone,
  // A preflight runs the SVG pipeline and writes nothing, so the panel can say
  // what a plot costs before anyone commits a pen to paper.
  preflightTrigger, onPlotStats,
  // The plot view: its preview is the SVG as a string, drawn with the pens.
  plotPreviewTrigger, onPlotPreview, penLibrary,
  bgGradientStops,
  // The look as a plain object, built once in App.jsx. Turned into a chunk here
  // for the PNG and into a comment for the SVG — one payload, two containers.
  exportPreset,
  cameraPreset,
  webmRecording,
  exportBaseName,
  profileClickRef,
  profileAnchors,
  // A mode's guide on the ground while its section is open: 'Waveform' or null.
  guide,
  audioLive,
  // The sheet's facts (utils/sheetFacts.js): the title, magnetic north and the
  // degree converters. Kept out of `p` because it holds functions, and `p` is
  // posted to the worker.
  sheet = null,
  // { kind: 'glb' | '3mf', ts } starts a coloured model export; the callback ends it.
  modelTrigger = null, onModelDone,
  // Filled in here with the plan capture, for web tiles through automation.
  planCaptureRef = null,
}) {
  const { camera: currentCamera, gl, scene, invalidate } = useThree()
  const readTarget = (t, x, y, w, h, buf) => gl.readRenderTargetPixels(t, x, y, w, h, buf)

  /*
   * A capture, drawn in tiles. An export target is 16-bit floats with four
   * samples, 40 bytes a pixel, and a 4× capture of a 2560 px window asked for
   * 2.3 GB: Chrome left the framebuffer empty and the PNG was paper alone.
   *
   * Each tile is a target at most CAPTURE_TILE on a side, and the whole W × H
   * frame is drawn into it through a viewport moved by the tile's corner, so
   * the target clips it. The camera, the line resolutions and the background
   * are those of a whole-frame render, so a tile is that render's pixels.
   * (A view offset per tile changed the projection, and Riso's dots, which the
   * stroke shader sizes from it, drew smaller the smaller the tile.)
   * The pixels land in one buffer, rows bottom first like `readPixels`.
   */
  const renderTiled = (what, cam, W, H) => {
    const out = new Uint8Array(W * H * 4)
    const Tw = Math.min(CAPTURE_TILE, W), Th = Math.min(CAPTURE_TILE, H)
    for (let ty = 0; ty < H; ty += Th) {
      for (let tx = 0; tx < W; tx += Tw) {
        // A fresh target a tile: a target drawn a second time after a read
        // came back all zeros (see the multiply passes).
        const rt = asScreenTarget(new THREE.WebGLRenderTarget(Tw, Th, { samples: 4 }), THREE)
        // GL counts rows from the bottom: the tile's lowest row is H − ty − Th.
        rt.viewport.set(-tx, -(H - ty - Th), W, H)
        try {
          gl.setRenderTarget(rt)
          gl.clear()
          gl.render(what, cam)
          const bytes = readScreenBytes(readTarget, rt, Tw, Th)
          const w = Math.min(Tw, W - tx)
          for (let r = 0; r < Th; r++) {
            const top = ty + Th - 1 - r
            if (top >= H) continue
            out.set(bytes.subarray(r * Tw * 4, (r * Tw + w) * 4), ((H - 1 - top) * W + tx) * 4)
          }
        } finally {
          gl.setRenderTarget(null)
          rt.dispose()
        }
      }
    }
    return out
  }
  const groupRef    = useRef()
  const particleRef = useRef()
  const persRef     = useRef()
  const orthoRef    = useRef()

  // Plan oblique is a parallel projection looking straight down, so it takes
  // the orthographic camera whatever the Orthographic switch says.
  const ortho = !!(p.orthographic || p.planOblique)
  const activeCamera = ortho ? orthoRef.current : persRef.current
  const set = useThree((s) => s.set)

  useEffect(() => {
    if (activeCamera) {
      set({ camera: activeCamera })
    }
  }, [ortho, activeCamera, set])

  // We use a spherical coordinate system for the camera to keep it "orbiting" the center
  const BASE_DIST = 800
  
  // px/py are the two ground-plane axes (world X and Z — the panel calls them
  // Pan X and Pan Y); pz raises the orbit target off the ground (world Y).
  const updateCameraFromSliders = (tiltDeg, rotationDeg, zoom, px, py, pz) => {
    if (!activeCamera) return
    
    // For Perspective, distance changes. 
    // For Orthographic, distance should be constant to avoid clipping/z-issues, 
    // but the .zoom property is what actually scales the view.
    const dist = ortho ? BASE_DIST : (BASE_DIST / zoom)
    // Clamp phi away from 0 to avoid spherical coord singularity at top-down view
    // (setFromSphericalCoords collapses theta when phi=0, making rotation invisible)
    const phi = THREE.MathUtils.degToRad(Math.max(p.planOblique ? 0 : tiltDeg, 0.001))
    const theta = THREE.MathUtils.degToRad(rotationDeg)

    const target = new THREE.Vector3(px || 0, pz || 0, py || 0)
    activeCamera.position.setFromSphericalCoords(dist, phi, theta).add(target)
    activeCamera.lookAt(target)

    if (ortho) {
      activeCamera.zoom = zoom * 2
      activeCamera.updateProjectionMatrix()
    }

    if (orbitRef.current) {
      orbitRef.current.target.copy(target)
      orbitRef.current.update()
    }
  }

  // ── Camera ⇄ React-state sync ────────────────────────────────────────────
  // OrbitControls moves the camera directly (the fast path). Mirroring camera
  // values into React state re-renders the entire app (Sidebar included), so:
  //  • the orbit → state sync is throttled to a trailing tick during gestures
  //    (plus an immediate sync on gesture end), instead of firing per frame;
  //  • state → camera updates that are pure echoes of an orbit sync are
  //    detected via orbitEchoRef and skipped, so the camera is never snapped
  //    back to slightly stale values mid-gesture.
  const ORBIT_SYNC_MS = 150
  const orbitEchoRef   = useRef(null)
  const orbitSyncTimer = useRef(0)
  const autoRotRef     = useRef(p.rotation)
  const pRef = useRef(p)
  pRef.current = p

  useEffect(() => {
    const echo = orbitEchoRef.current
    orbitEchoRef.current = null // single-use: only the commit it announced may skip
    heldZoom.current = 0        // p.zoom has caught up with the wheel, or moved on
    if (echo && echo.cam === activeCamera &&
        echo.tilt === p.tilt && echo.rotation === p.rotation && echo.zoom === p.zoom &&
        echo.panX === (p.panX ?? 0) && echo.panY === (p.panY ?? 0) &&
        echo.panZ === (p.panZ ?? 0)) {
      return // echo of an orbit-driven sync — the camera is already there
    }
    autoRotRef.current = p.rotation
    updateCameraFromSliders(p.tilt, p.rotation, p.zoom, p.panX, p.panY, p.panZ)
    // updateCameraFromSliders is a plain per-render function reading pRef, so it
    // changes identity every render; listing it would run this on every render and
    // fight the orbit-echo guard above. The camera values it needs are the deps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.tilt, p.rotation, p.zoom, p.panX, p.panY, p.panZ, ortho, p.planOblique, activeCamera])

  // A Camera slider being dragged moves the camera from here, not through App
  // state — see `cameraLive` in the store. Subscribed rather than selected, so
  // a drag re-renders nothing; the slider writes state once, when let go, and
  // the effect above then finds the camera already where state puts it.
  const moveCamera = useRef(null)
  const liveRoll = useRef(null)
  const liveTurn = useRef(null)
  moveCamera.current = (live) => {
    const pc = pRef.current
    updateCameraFromSliders(live.tilt ?? pc.tilt, live.rotation ?? pc.rotation, live.zoom ?? pc.zoom,
      live.panX ?? pc.panX, live.panY ?? pc.panY, live.panZ ?? pc.panZ)
    if (live.rotation != null) autoRotRef.current = live.rotation
    if (live.cameraRoll != null) liveRoll.current = live.cameraRoll
    if (live.turntable != null) liveTurn.current = live.turntable
    invalidate()
  }
  useEffect(() => useStore.subscribe((s, prev) => {
    if (s.cameraLive && s.cameraLive !== prev.cameraLive) moveCamera.current(s.cameraLive)
  }), [])

  // The shear, and a straight-down orbit while it is on: tilting a plan oblique
  // view would mix two projections into something that is neither.
  useEffect(() => {
    setPlanOblique(activeCamera, !!p.planOblique, p.obliqueAngle ?? 45, BASE_DIST)
    const orbit = orbitRef.current
    if (orbit) {
      orbit.minPolarAngle = 0
      orbit.maxPolarAngle = p.planOblique ? 0 : Math.PI
      orbit.update()
    }
    invalidate()
  }, [activeCamera, p.planOblique, p.obliqueAngle, invalidate, orbitRef])

  /*
   * Auto-rotate turns one axis: Heading (the orbit), Turntable or Roll.
   *
   * Heading drives the camera directly. Routing it through setParams would
   * re-render the whole app every frame, and the orbit controls' change event
   * (fired by updateCameraFromSliders → orbit.update()) keeps React state
   * following at the throttled sync rate. Turntable and Roll keep their exact
   * angle in a ref and write a rounded copy to state at the same rate.
   *
   * Clamped, because this is the first frame after an idle scene: on-demand
   * rendering means the clock has been running while nothing drew, so turning
   * auto-rotate on used to spend the whole idle in one step — 96° after nine
   * seconds of stillness. See frameClock.
   */
  const spin = useRef({ turntable: p.turntable ?? 0, cameraRoll: p.cameraRoll ?? 0, sync: 0, wrote: {} })
  const wrap = (a) => ((a + 180) % 360 + 360) % 360 - 180
  useEffect(() => {
    // A spin writes a rounded copy of its own angle, and this effect runs a
    // frame or more later, when the spin has moved on. Taking that copy back
    // stepped the plate backwards at every sync. So the copy is skipped, as the
    // orbit's echo is, and only a value from somewhere else is taken.
    const now = { turntable: p.turntable ?? 0, cameraRoll: p.cameraRoll ?? 0 }
    const wrote = spin.current.wrote
    for (const key of ['turntable', 'cameraRoll']) {
      if (wrote[key] === now[key]) { delete wrote[key]; continue }
      delete wrote[key]
      if (Math.abs(spin.current[key] - now[key]) > 0.06) spin.current[key] = now[key]
    }
  }, [p.turntable, p.cameraRoll])
  useFrame(({ invalidate }, delta) => {
    if (!p.autoRotate) return
    const dt = frameDelta(delta)
    const step = (p.autoRotateSpeed ?? 0.5) * dt * 40 * (p.autoRotateDir ?? 1)
    const axis = p.autoRotateAxis === 'turntable' || p.autoRotateAxis === 'roll' ? p.autoRotateAxis : 'heading'
    if (axis === 'heading') {
      autoRotRef.current += step
      const zoom = wheelZoom.current.now || heldZoom.current || p.zoom
      updateCameraFromSliders(p.tilt, autoRotRef.current, zoom, p.panX, p.panY, p.panZ)
    } else {
      const key = axis === 'roll' ? 'cameraRoll' : 'turntable'
      spin.current[key] = wrap(spin.current[key] + step)
      if (key === 'cameraRoll') liveRoll.current = spin.current.cameraRoll
      else liveTurn.current = spin.current.turntable
      spin.current.sync += dt * 1000
      if (spin.current.sync >= ORBIT_SYNC_MS) {
        spin.current.sync = 0
        const value = Math.round(spin.current[key] * 10) / 10
        spin.current.wrote[key] = value
        setParams({ [key]: value })
      }
    }
    invalidate()  // keep the on-demand loop running while auto-rotating
  })

  /*
   * Turntable and Roll, put on after the orbit controls.
   *
   * Roll is a turn of the camera about its own line of sight. OrbitControls
   * aims the camera with lookAt on every update, which levels the horizon
   * again, and it reads the up vector only when it is built. So the roll is put
   * on here, after the controls (drei updates them at priority -1) and before
   * the frame is drawn or measured. Aimed again first, so a still camera with
   * the controls locked does not roll further each frame.
   *
   * Turntable turns the terrain group about the screen's vertical axis through
   * the orbit target. From the top view that is the one turn Heading and Roll
   * cannot give: there, both turn about the line of sight. The axis is the
   * levelled camera's up, so it follows every orbit, and the turn comes before
   * the roll. The exporters read the group's matrix, so they draw it too.
   */
  const rolled = useRef(false)
  const turned = useRef(false)
  // A new value from state ends a slider's live drag. While auto-rotate turns
  // the axis, its frame sets the live value again before the next draw.
  useEffect(() => { liveRoll.current = null; invalidate() }, [p.cameraRoll, invalidate])
  useEffect(() => { liveTurn.current = null; invalidate() }, [p.turntable, invalidate])
  useFrame(() => {
    const cam = activeCamera
    const orbit = orbitRef.current
    const deg = liveRoll.current ?? p.cameraRoll ?? 0
    const turn = liveTurn.current ?? p.turntable ?? 0
    if (!cam || !orbit || (!deg && !rolled.current && !turn && !turned.current)) return
    cam.lookAt(orbit.target)
    const g = groupRef.current
    if (g && (turn || turned.current)) {
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion)
      g.quaternion.setFromAxisAngle(up, THREE.MathUtils.degToRad(turn))
      g.position.copy(orbit.target).sub(orbit.target.clone().applyQuaternion(g.quaternion))
      g.updateMatrixWorld(true)
      turned.current = !!turn
    }
    if (deg) cam.rotateZ(THREE.MathUtils.degToRad(deg))
    cam.updateMatrixWorld()
    rolled.current = !!deg
  })

  /**
   * How much ground one screen pixel covers, measured every frame that draws.
   *
   * The scale bar and the north arrow are DOM, drawn over the canvas by
   * `SheetMarks`. They need the camera, and during an orbit drag the camera is
   * moved directly by OrbitControls without React hearing about it — that is
   * deliberate, and it is why this is measured in the render loop and published
   * through the store rather than lifted into App state.
   *
   * `setMapScale` drops a measurement that says nothing new, so a still camera
   * writes nothing and re-renders nothing. Three projections a frame.
   */
  const setMapScale = useStore((s) => s.setMapScale)
  // The view lock: no orbit, pan or wheel zoom. The wheel reads `enabled` too.
  const viewLocked = useStore((s) => s.viewLocked)
  const wantsMarks = wantsSheetMarks(p)
  const wantsGrid = !!(p.frameGrid && p.frameGrid !== 'off')
  useFrame(() => {
    const cam = activeCamera || currentCamera
    if (!wantsMarks || !cam) return
    const ground = groundPixelMetres(p.geoTiffBbox, p.geoTiffCRS, p.imageWidth, p.imageHeight)
    if (!ground) { setMapScale(null); return }
    const el = gl.domElement
    const project = screenProjector(cam, groupRef.current?.matrixWorld, el.clientWidth, el.clientHeight)
    const scale = measureScale(project, ground)
    // The map grid → screen mapping, for a grid on the sheet in a plan view.
    const affine = scale && wantsGrid && terrain && (p.tilt ?? 0) < PLAN_TILT
      ? crsAffine(project, { bbox: p.geoTiffBbox, width: p.imageWidth, height: p.imageHeight,
          halfW: terrain.halfW, halfH: terrain.halfH,
          peakOff: Math.floor(p.gridOffsetX ?? 0), lineOff: Math.floor(p.gridOffsetY ?? 0) })
      : null
    setMapScale(scale && affine ? { ...scale, affine } : scale)
  })
  /*
   * One frame when the marks are switched on, or the ground under them changes.
   *
   * The measurement above runs only in a frame, and under on-demand rendering a
   * frame is drawn only when something asks for one. Turning the bar on changes
   * DOM and state, not the scene, so nothing did — the panel said "no
   * georeference" until the camera next moved. It used to work because
   * react-three-fiber drew a frame on the re-render anyway; 9.8.1 stopped doing
   * that, and this stops relying on it.
   */
  useEffect(() => {
    if (wantsMarks) invalidate()
  }, [wantsMarks, p.geoTiffBbox, p.geoTiffCRS, p.imageWidth, p.imageHeight, invalidate])

  // WebM capture reads the live canvas via captureStream; under on-demand
  // rendering we must keep drawing frames for the whole recording, even if no
  // other animation is active.
  useEffect(() => {
    if (!webmRecording) return
    let raf
    const loop = () => { invalidate(); raf = requestAnimationFrame(loop) }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [webmRecording, invalidate])

  useEffect(() => {
    if (!cameraPreset?.name) return
    if (orbitRef?.current) {
      orbitRef.current.target.set(p.panX || 0, p.panZ || 0, p.panY || 0)
      orbitRef.current.update()
    }
  }, [cameraPreset, orbitRef, p.panX, p.panY, p.panZ])

  const syncOrbitToState = () => {
    if (!orbitRef.current || !activeCamera) return
    const pc = pRef.current
    const target = orbitRef.current.target
    const relativePos = activeCamera.position.clone().sub(target)
    const sph = new THREE.Spherical().setFromVector3(relativePos)

    // Quantised to the granularity the sidebar controls actually have — tilt and
    // rotation step by 0.1°, the pans by 1 unit.
    //
    // The camera is continuous and these sliders are not, and writing a raw
    // float into a control that cannot represent it breaks twice over. It
    // *reads* wrong: the pan fields have no `fmt`, so a drag left them showing
    // `-247.38194837`. And it *behaves* wrong: `<input type=range step=1>` snaps
    // its value to the step grid, so the thumb sat somewhere the state was not,
    // and the first click on the slider jumped the camera to the snapped value
    // rather than nudging it. Rounding here means state, thumb and camera always
    // agree, and a click moves exactly one step.
    const tilt = Math.round(THREE.MathUtils.radToDeg(sph.phi) * 10) / 10
    const rotation = Math.round(THREE.MathUtils.radToDeg(sph.theta) * 10) / 10

    // Calculate zoom based on camera type. Not quantised: the Zoom slider is a
    // derived percentage of a base this component does not know.
    const zoom = (pc.orthographic || pc.planOblique)
      ? (activeCamera.zoom / 2)
      : (BASE_DIST / sph.radius)

    const panX = Math.round(target.x)
    const panY = Math.round(target.z)
    // Read back too, not just written: OrbitControls pans in screen space, so a
    // mouse drag moves the target vertically as well. Before panZ existed that
    // movement was thrown away on the next sync, which snapped the view back to
    // ground level mid-gesture.
    const panZ = Math.round(target.y)

    // Half a step, so a genuine one-step move registers rather than being eaten
    // by the comparison it just became exactly equal to.
    if (Math.abs(tilt - pc.tilt) > 0.05 || Math.abs(rotation - pc.rotation) > 0.05 ||
        Math.abs(zoom - pc.zoom) > 0.001 || Math.abs(panX - (pc.panX || 0)) > 0.5 ||
        Math.abs(panY - (pc.panY || 0)) > 0.5 || Math.abs(panZ - (pc.panZ || 0)) > 0.5) {
      orbitEchoRef.current = { cam: activeCamera, tilt, rotation, zoom, panX, panY, panZ }
      autoRotRef.current = rotation
      setParams({ tilt, rotation, zoom, panX, panY, panZ })
    }
  }

  // change fires every frame during a drag (and during the damping tail) —
  // schedule a trailing sync instead of pushing state per event. Not while the
  // wheel zoom eases: that writes state once, when it comes to rest.
  const handleOrbitChange = () => {
    // Nor while a Camera slider drags: the slider is the source then, and a
    // sync would write a rounded copy of its own value back into state.
    if (orbitSyncTimer.current || wheelZoom.current.now || wheelRest.current) return
    if (useStore.getState().cameraLive) return
    orbitSyncTimer.current = setTimeout(() => {
      orbitSyncTimer.current = 0
      syncOrbitToState()
    }, ORBIT_SYNC_MS)
  }
  const handleOrbitEnd = () => {
    clearTimeout(orbitSyncTimer.current)
    orbitSyncTimer.current = 0
    syncOrbitToState()
  }
  useEffect(() => () => { clearTimeout(orbitSyncTimer.current); clearTimeout(wheelRest.current) }, [])

  // ── Wheel zoom ───────────────────────────────────────────────────────────
  // Ours, not OrbitControls'. Its wheel dolly (three-stdlib, through drei) is a
  // fixed 5 % per event whatever the delta, applied in one jump. A fast flick
  // zoomed no faster than a slow one, a trackpad's stream of small deltas
  // zoomed far too fast, and every event ended a "gesture" whose sync
  // re-rendered the whole app — a fast scroll queued renders faster than they
  // finished, and the zoom stuttered. Here the delta sets the step, the camera
  // eases towards the goal over a few frames, and state is written once, when
  // the wheel has rested. `now` is 0 while no zoom is in flight.
  const wheelZoom = useRef({ goal: 0, now: 0 })
  // A trackpad's small deltas reach their goal between two events, so arriving
  // is not resting: the sync waits for the wheel to stay quiet this long.
  const WHEEL_REST_MS = 200
  const wheelRest = useRef(0)
  // The zoom the last wheel gesture came to rest at, until React commits it.
  // Auto-rotate rewrites the camera from `p.zoom` every frame, and without
  // this it would put the old distance back in the frames before the commit.
  const heldZoom = useRef(0)
  const wheelTarget = useThree((s) => s.events.connected) || gl.domElement

  const liveZoom = () => ortho
    ? activeCamera.zoom / 2
    : BASE_DIST / activeCamera.position.distanceTo(orbitRef.current.target)

  const applyZoom = (zoom) => {
    const orbit = orbitRef.current
    if (ortho) {
      activeCamera.zoom = zoom * 2
      activeCamera.updateProjectionMatrix()
    } else {
      const offset = activeCamera.position.clone().sub(orbit.target)
      activeCamera.position.copy(orbit.target).add(offset.setLength(BASE_DIST / zoom))
    }
    orbit.update()
  }

  const zoomFns = useRef()
  zoomFns.current = { liveZoom, applyZoom }

  useEffect(() => {
    if (!wheelTarget || !activeCamera) return
    const onWheel = (e) => {
      const orbit = orbitRef.current
      if (!orbit || orbit.enabled === false) return
      e.preventDefault()
      // Lines and pages to pixels, and a pinch (ctrl + wheel) ten times over:
      // the normalisation three.js's own OrbitControls applies.
      let dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1)
      if (e.ctrlKey) dy *= 10
      // 5 % per 100 px, the step a mouse-wheel notch took before.
      const w = wheelZoom.current
      if (!w.now) w.now = w.goal = zoomFns.current.liveZoom()
      const goal = w.goal * Math.pow(0.95, dy * 0.01 * orbit.zoomSpeed)
      w.goal = ortho
        ? Math.min(orbit.maxZoom / 2, Math.max(orbit.minZoom / 2, goal, 1e-3))
        : Math.min(BASE_DIST / orbit.minDistance, Math.max(BASE_DIST / orbit.maxDistance, goal))
      clearTimeout(orbitSyncTimer.current)
      orbitSyncTimer.current = 0
      clearTimeout(wheelRest.current)
      wheelRest.current = 0
      invalidate()
    }
    wheelTarget.addEventListener('wheel', onWheel, { passive: false })
    return () => wheelTarget.removeEventListener('wheel', onWheel)
  }, [wheelTarget, activeCamera, ortho, orbitRef, invalidate])

  useFrame((_, delta) => {
    const w = wheelZoom.current
    if (!w.now || !activeCamera || !orbitRef.current) return
    // Eased in log space, so zooming in and out feel alike: about 90 % of the
    // way in 130 ms, whatever the frame rate.
    const k = 1 - Math.exp(-frameDelta(delta) * 18)
    let zoom = w.now * Math.pow(w.goal / w.now, k)
    if (Math.abs(Math.log(w.goal / zoom)) < 0.002) zoom = w.goal
    zoomFns.current.applyZoom(zoom)
    if (zoom !== w.goal) { w.now = zoom; invalidate(); return }
    w.now = 0
    heldZoom.current = zoom
    wheelRest.current = setTimeout(() => {
      wheelRest.current = 0
      syncOrbitToState()
    }, WHEEL_REST_MS)
  })


  // ── High-Res Offscreen Render Pass ──────────────────────────────────────────
  // Uses a WebGLRenderTarget instead of resizing the main GL context, which
  // avoids pixel-ratio / framebuffer-clamping issues that cut off the top of
  // the scene when exporting from a retina display.
  const performHighResCapture = (isAlpha) => {
    const cam = activeCamera || currentCamera
    const vpSize = new THREE.Vector2()
    gl.getSize(vpSize)
    // 4× capture, clamped so the render target never exceeds the GPU's texture
    // limit (large windows would otherwise fail the export silently).
    const maxTex = gl.capabilities.maxTextureSize || 8192
    // At print size the target is the sheet alone (see `printCapture`).
    const print = printCapture(p, vpSize.x, vpSize.y, maxTex)
    const captureScale = Math.min(4.0, maxTex / Math.max(vpSize.x, vpSize.y))
    const targetW = print ? print.w : Math.round(vpSize.x * captureScale)
    const targetH = print ? print.h : Math.round(vpSize.y * captureScale)

    // Offscreen tiles (`renderTiled`) — never the main framebuffer. Each has
    // four samples, so edges are smooth like the main canvas (antialias: true).

    // Only update LineMaterial resolution to match the render target dimensions.
    // linewidth is intentionally NOT scaled: the shader formula
    //   pixels_wide = linewidth × renderTargetHeight / resolution.y
    // gives the same on-screen pixel width as the live viewport when resolution
    // is set to (targetW, targetH), because the render target has no implicit DPR.
    // Scaling uSize for particles is also skipped — the point-size shader already
    // handles depth-based scaling, and mutating the shared material reference
    // causes visible bleed into the live viewport after restore.
    const lineMaterials = []
    // Viewport-only aids — the elevation-profile section and its pins — are in
    // the scene graph, so this pass would bake them into the picture. The SVG
    // and STL exporters work from worker geometry and never see them; this is
    // the one export that renders the scene itself.
    const hidden = []
    scene.traverse(obj => {
      if (obj.material?.isLineMaterial) {
        lineMaterials.push({ mat: obj.material, oldRes: obj.material.resolution.clone() })
        obj.material.resolution.set(targetW, targetH)
      }
      if (obj.userData?.viewportOnly && obj.visible) {
        hidden.push(obj)
        obj.visible = false
      }
    })

    // Update camera for the capture aspect ratio. At print size the view keeps
    // the viewport's shape, and the offset renders only the sheet's part of it.
    const oldAspect = cam.isPerspectiveCamera ? cam.aspect : null
    if (print) {
      cam.setViewOffset(print.fullW, print.fullH, print.x, print.y, print.w, print.h)
    } else if (cam.isPerspectiveCamera) {
      cam.aspect = targetW / targetH
      cam.updateProjectionMatrix()
    }

    // Everything from here mutates shared scene state — line material resolutions
    // and the camera's aspect — so the restore belongs in a finally. A throw in
    // the middle used to leave the live viewport rendering at the capture's
    // dimensions, with hairlines the wrong width, until the page was reloaded.
    const liveBackground = scene.background
    try {

      // Render into the offscreen target
      const oldClearColor = new THREE.Color()
      gl.getClearColor(oldClearColor)
      const oldAlpha = gl.getClearAlpha()
      // The live gradient paper (see BgSync) stays out of this pass, or it
      // would fill the alpha the trim reads; the export lays its own paper.
      scene.background = null
      gl.setClearColor(0x000000, 0)

      // The pixels as the screen shows them, rows bottom first.
      // WebGL origin is bottom-left; flipped below so (0,0) is top-left.
      const raw = renderTiled(scene, cam, targetW, targetH)

      // A multiplied layer (Riso's overprint, an anaglyph on paper) can only
      // darken what is under it, and over the transparent clear above there is
      // nothing: it vanished from the file while the viewport showed it. The
      // scene is rendered again on the paper, solid or gradient, and the paper
      // alone once more; wherever the two differ, the pixel with the layer
      // is taken whole. A transparent export has no paper and keeps the first pass.
      let multiplies = false
      scene.traverse((obj) => {
        if (obj.visible && obj.material?.blending === THREE.MultiplyBlending) multiplies = true
      })
      if (multiplies && !isAlpha) {
        const paper = p.bgGradient && bgGradientStops?.length > 1
          ? gradientTexture(bgGradientStops) : new THREE.Color(p.bgColor)
        const pass = (what) => {
          what.background = paper
          const out = renderTiled(what, cam, targetW, targetH)
          what.background = null
          return out
        }
        const over = pass(scene)
        const bare = pass(new THREE.Scene())
        if (paper.isTexture) paper.dispose()
        for (let i = 0; i < over.length; i += 4) {
          if (Math.abs(over[i] - bare[i]) + Math.abs(over[i + 1] - bare[i + 1]) + Math.abs(over[i + 2] - bare[i + 2]) <= 3) continue
          raw[i] = over[i]; raw[i + 1] = over[i + 1]; raw[i + 2] = over[i + 2]; raw[i + 3] = 255
        }
      }
      gl.setRenderTarget(null)
      // Off before the marks are measured, which project through the whole view.
      if (print) cam.clearViewOffset()
      for (const obj of hidden) obj.visible = true
      gl.setClearColor(oldClearColor, oldAlpha)

      const flipped = new Uint8Array(targetW * targetH * 4)
      const rowBytes = targetW * 4
      for (let y = 0; y < targetH; y++) {
        flipped.set(raw.subarray((targetH - 1 - y) * rowBytes, (targetH - y) * rowBytes), y * rowBytes)
      }

      // Write into a plain 2D canvas for the export utility
      const offscreen = document.createElement('canvas')
      offscreen.width = targetW
      offscreen.height = targetH
      const offCtx = offscreen.getContext('2d')
      const imgData = offCtx.createImageData(targetW, targetH)
      imgData.data.set(flipped)
      offCtx.putImageData(imgData, 0, 0)

      // The sheet marks are measured in *this* capture's pixels, not the
      // viewport's: a 4× plate has four times as many pixels per metre, and a
      // bar laid out against the screen would come out a quarter the length.
      // At print size they are laid out over the whole view and moved by the
      // sheet's offset, so they land where the viewport shows them.
      const fullW = print ? print.fullW : targetW, fullH = print ? print.fullH : targetH
      const ground = groundPixelMetres(p.geoTiffBbox, p.geoTiffCRS, p.imageWidth, p.imageHeight)
      const scale = ground && measureScale(
        screenProjector(cam, groupRef.current?.matrixWorld, fullW, fullH), ground)
      const laid = marksFor({ p, sheet, width: fullW, height: fullH, frame: sheetBox(p, fullW, fullH), scale,
        project: screenProjector(cam, groupRef.current?.matrixWorld, fullW, fullH), terrain })
      const marks = laid && print ? shiftMarks(laid, -print.x, -print.y) : laid

      captureAndExportPNG(offscreen, p.bgColor, p.bgGradient ? bgGradientStops : null, isAlpha,
        exportBaseName, workAttribution(p),
        exportPreset ? presetToText(exportPreset) : null,
        marks ? { ...marks, color: p.frameMarkColor ?? '#000000' } : null,
        print ? print.dpi : 0)
    } finally {
      scene.background = liveBackground
      // Restore materials and camera
      lineMaterials.forEach(({ mat, oldRes }) => { mat.resolution.copy(oldRes) })
      if (print) cam.clearViewOffset()
      if (cam.isPerspectiveCamera && oldAspect !== null) {
        cam.aspect = oldAspect
        cam.updateProjectionMatrix()
      }
    }
  }

  /**
   * Project the scene and write an SVG — or, with `measureOnly`, project it and
   * write nothing.
   *
   * One function and two triggers, because a preflight *is* the export: the only
   * way to know what a plot costs is to build the file the plotter will be given,
   * after the occlusion walk has cut the strokes and the frame has clipped them.
   * Anything cheaper would be a guess about a different drawing.
   *
   * `setTimeout` yields to the browser so the loading overlay can paint before
   * the run blocks the main thread.
   */
  const runSvgExport = (measureOnly, preview = false) => {
    const { width, height } = gl.domElement
    const groupMatrix = groupRef.current ? groupRef.current.matrixWorld.clone() : null
    // weight/opacity/dash live in params (not the worker geometry) — resolve per layer id.
    // Licences attach to the output, not the tool: whatever is in this picture
    // and owes a credit gets one written into the file. See utils/attribution.js.
    const attribution = workAttribution(p)
    const lineStyles = Array.isArray(lineGeo)
      ? Object.fromEntries(lineGeo.map(l => [l.id, layerStyle(l.id, p)]))
      : {}
    // Measured before the yield, while the camera is still the one on screen.
    const exportCam = activeCamera || currentCamera
    const ground = groundPixelMetres(p.geoTiffBbox, p.geoTiffCRS, p.imageWidth, p.imageHeight)
    const scale = ground && exportCam && measureScale(
      screenProjector(exportCam, groupMatrix, width, height), ground)
    const marks = exportCam && marksFor({ p, sheet, width, height, frame: sheetBox(p, width, height), scale,
      project: screenProjector(exportCam, groupMatrix, width, height), terrain })
    setTimeout(async () => {
      // Loaded on demand. The exporter carries the software Z-buffer, the dash
      // splitter and the whole SVG writer, and a session that never presses
      // Export should not pay for them on first paint. Safe here because the
      // work is already deferred behind the overlay `beginExport` put up — there
      // is no user gesture left to lose.
      // A throw used to skip the done call entirely, which left the overlay up
      // with no file and no word. Caught, it ends like any other export.
      let status = 'done', failure = null
      try {
      const { exportSVG } = await import('../utils/svgExport')
      // The anaglyph is two eyes in one file and keeps its filter inks; the
      // preview shows one eye of it.
      const anaglyph = !!p.anaglyph && !p.showRawTerrain
      status = await exportSVG({
        // The export paces itself and reports where it is; both are how the page
        // survives a dense plate that used to block the main thread outright.
        onProgress: onSvgProgress,
        shouldCancel: svgCancelRef?.current,
        lineGeo, lineStyles, attribution, camera: activeCamera || currentCamera, width, height,
        preset: exportPreset ? presetComment(exportPreset) : null,
        // Measured here rather than inside the exporter: this is where the live
        // camera and the terrain group's matrix are, and both exporters then get
        // the same shapes from the same pure function.
        sheetMarks: marks,
        sheetMarkColor: p.frameMarkColor ?? '#000000',
        penOrder: !!p.plotPenOrder, measureOnly, onStats: onPlotStats,
        output: preview ? 'string' : 'download',
        pens: p.plotPens && !anaglyph && penLibrary?.length
          ? { library: penLibrary, map: p.plotPenMap ?? {}, slots: p.plotSlots ?? {}, off: p.plotPensOff ?? {}, cross: p.plotHatchRule ?? 'auto' }
          : null,
        groupBy: p.plotGroupBy ?? 'layer',
        simplifyMm: p.plotSimplifyMm, minLengthMm: p.plotMinLengthMm, joinGapMm: p.plotJoinGapMm,
        dedupeMm: p.plotDedupeMm, passes: p.plotPasses,
        cleanup: p.plotCleanup ?? 'custom', penTipMm: p.plotPenMm ?? 0.3,
        areaFill: p.plotAreaFill, hatchPitchMm: p.plotHatchPitch, hatchAngle: p.plotHatchAngle,
        sheetMm: p.plotWidthMm,
        // The anaglyph runs the whole pipeline twice, once per eye, so the
        // exporter needs the separation and the two filter inks as well as the
        // switch. `rotation` and the raster size are what put the stereo axis
        // horizontal on the page, exactly as they do in the viewport.
        anaglyph: anaglyph && !preview,
        anaglyphEye: p.anaglyphEye, anaglyphLeft: p.anaglyphLeft, anaglyphRight: p.anaglyphRight,
        rotation: p.rotation, imageWidth: p.imageWidth, imageHeight: p.imageHeight,
        bgColor: p.bgColor, bgGradient: p.bgGradient, bgGradientStops,
        surfaceGeo, groupMatrix,
        // hasFillLayer, not showFill: the viewport makes the surface a depth
        // occluder for any fill layer — hillshade, AO, water, slope, raw view —
        // and Fill itself is off by default, so gating the export on it alone
        // shipped SVGs whose lines were not hidden behind the terrain.
        surfaceOccludes: hasFillLayer(p) || !!(p.depthOcclusion && p.occludeBy === 'ground' && (p.tilt == null || p.tilt <= 90)),
        // The Ground model: the skirt closes the sheet into a solid, and the
        // layers that live inside the ground test against a buffer without it.
        groundOccludes: !!(p.depthOcclusion && p.occludeBy === 'ground' && (p.tilt == null || p.tilt <= 90)),
        fillOccludes: hasFillLayer(p),
        // The stroke lift where the terrain hides lines, in half widths, and
        // the CSS height the viewport measures stroke widths against.
        strokeLift: p.depthOcclusion && (hasFillLayer(p) || p.occludeBy === 'ground') ? 2 * (p.strokeDepthBias ?? 0) : 0,
        viewHeight: gl.getSize(new THREE.Vector2()).y,
        // How far behind its stroke a halo sits; the viewport uses the same.
        haloDepth: Math.max(1, Math.hypot(p.imageWidth ?? 800, p.imageHeight ?? 800) / 2) * 0.01,
        depthOcclusion: p.depthOcclusion,
        occlusionBias: p.occlusionBias, occlusionOpacity: p.occlusionOpacity, occlusionColor: p.occlusionColor,
        elevMinCut: p.elevMinCut, elevMaxCut: p.elevMaxCut,
        // Buffer pixels, not CSS — `width`/`height` above come from
        // gl.domElement. The overlay computes the same rect from the CSS size
        // through the same function, which is what keeps the two agreeing
        // across device pixel ratios and supersampling.
        ...(p.showFrame ? (() => {
          const f = frameRect(width, height,
            paperAspect(p.framePaper ?? 'iso', !!p.frameLandscape, p.frameCustomRatio),
            p.frameScale ?? 0.85, p.frameOffsetX ?? 0, p.frameOffsetY ?? 0)
          return { frame: f, frameClip: insetRect(f, p.frameMargin ?? 0) }
        })() : {}),
        particlePositions: p.showPoints && particleRef.current ? particleRef.current.getPositions() : null,
        particleCount:     p.showPoints && particleRef.current ? particleRef.current.getCount()     : 0,
        particleColor:     p.pointColor ?? '#000000',
        particleSize:      p.pointSize ?? 4,
        // The GPU will not draw a point sprite larger than this, so neither may
        // the exporter — see the note in svgExport. `gl` here is three's
        // renderer, so the raw context has to be asked for the limit.
        particleSizeMax:   maxPointSize(gl),
        particleOpacity:   p.pointOpacity ?? 1,
        particleShadows:   p.showPoints && p.flockShadow && particleRef.current ? particleRef.current.getShadows() : null,
        particleShadowLift:    p.showPoints && p.flockShadow && particleRef.current ? particleRef.current.getShadowLift() : null,
        particleShadowColor:   p.flockShadowColor ?? '#000000',
        particleShadowOpacity: p.flockShadowOpacity ?? 0.35,
        particleShadowSize:    (p.pointSize ?? 4) * (p.flockShadowSize ?? 1),
        // Murmuration streaks. Null in hologram mode, and null when the trail
        // length is zero — the flock is dots then, and the circles above are it.
        particleSegments:  p.showPoints && particleRef.current ? particleRef.current.getSegments() : null,
        baseName:          exportBaseName,
      })
      if (preview && status && typeof status === 'object') {
        onPlotPreview?.(status)
        status = 'previewed'
      }
      } catch (err) {
        console.error('[SVG] Export failed:', err)
        status = 'failed'
        failure = err
      } finally {
        onSvgDone?.(status, failure)
      }
    }, 0)
  }

  // Trigger-counter effects: each fires when its counter moves and works on
  // whatever the scene was at that render. Listing what they read would re-run
  // on any unrelated setting change after a trigger, which is the bug this shape
  // avoids.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (svgTrigger) runSvgExport(false) }, [svgTrigger])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (preflightTrigger) runSvgExport(true) }, [preflightTrigger])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (plotPreviewTrigger) runSvgExport(false, true) }, [plotPreviewTrigger])

  // PNG exports. Deferred a tick for the same reason the SVG export is: the whole
  // capture is synchronous, so without the yield the overlay announcing it is
  // queued behind the work it is announcing and never paints.
  //
  // activeCamera is intentionally excluded from deps. It is a plain local
  // variable (not state) so it changes reference on every render. Including it
  // would re-fire the export whenever any setting causes a re-render after a
  // trigger has been set. The closure already captures the current camera from
  // the same render that incremented the trigger counter, so no staleness risk —
  // and that is why deferredCapture is excluded too: it is rebuilt every render
  // and listing it would defeat the trigger-counter shape entirely.
  const deferredCapture = (isAlpha) => setTimeout(() => {
    let status = 'done', failure = null
    try {
      performHighResCapture(isAlpha)
    } catch (err) {
      // A lost context or a render target the GPU refuses leaves no file behind,
      // and the toast used to announce one anyway — `finally` alone cannot tell
      // the two apart.
      console.error('[PNG] Capture failed:', err)
      status = 'failed'
      failure = err
    } finally {
      onPngDone?.(status, failure)
    }
  }, 0)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (pngTrigger)      deferredCapture(false) }, [pngTrigger])

  /**
   * The plate seen straight down, framed to the solid's top surface, for the
   * coloured 3D models. An orthographic camera over the terrain, north up, with
   * the terrain group held still for the one frame (auto-rotate turns it).
   * Returns a canvas on the paper colour.
   */
  const captureTopDown = (b, maxSide = 2048, { transparent = false } = {}) => {
    // `b` is in STL axes: x, and y = −world z.
    const w = b.maxX - b.minX, h = b.maxY - b.minY
    const k = maxSide / Math.max(w, h)
    const tw = Math.max(1, Math.round(w * k)), th = Math.max(1, Math.round(h * k))
    const cam = new THREE.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 0.1, 1e7)
    cam.up.set(0, 0, -1)
    cam.position.set((b.minX + b.maxX) / 2, 1e6, -(b.minY + b.maxY) / 2)
    cam.lookAt((b.minX + b.maxX) / 2, 0, -(b.minY + b.maxY) / 2)
    cam.updateProjectionMatrix()
    const group = groupRef.current
    const held = group ? { p: group.position.clone(), q: group.quaternion.clone(), s: group.scale.clone() } : null
    if (group) { group.position.set(0, 0, 0); group.quaternion.identity(); group.scale.set(1, 1, 1); group.updateMatrixWorld(true) }
    const lines = [], hidden = []
    scene.traverse((o) => {
      if (o.material?.isLineMaterial) { lines.push([o.material, o.material.resolution.clone()]); o.material.resolution.set(tw, th) }
      if (o.userData?.viewportOnly && o.visible) { hidden.push(o); o.visible = false }
    })
    const bg = scene.background
    const clear = new THREE.Color(); gl.getClearColor(clear)
    const alpha = gl.getClearAlpha()
    try {
      // Tiles go over another map, so they keep the paper out.
      scene.background = transparent ? null : new THREE.Color(p.bgColor ?? '#ffffff')
      if (transparent) gl.setClearColor(0x000000, 0)
      const raw = renderTiled(scene, cam, tw, th)
      const canvas = document.createElement('canvas')
      canvas.width = tw; canvas.height = th
      const img = canvas.getContext('2d').createImageData(tw, th)
      for (let y = 0; y < th; y++) img.data.set(raw.subarray((th - 1 - y) * tw * 4, (th - y) * tw * 4), y * tw * 4)
      canvas.getContext('2d').putImageData(img, 0, 0)
      return canvas
    } finally {
      gl.setRenderTarget(null)
      gl.setClearColor(clear, alpha)
      scene.background = bg
      for (const [m, r] of lines) m.resolution.copy(r)
      for (const o of hidden) o.visible = true
      if (group && held) { group.position.copy(held.p); group.quaternion.copy(held.q); group.scale.copy(held.s); group.updateMatrixWorld(true) }
      invalidate()
    }
  }

  /**
   * The plan picture for web tiles: the top-down capture framed to the drawn
   * surface, with its bounds in STL axes. Published through a ref, so the
   * automation API can ask for it.
   */
  if (planCaptureRef) {
    planCaptureRef.current = (maxSide = 4096, opts = {}) => {
      const pos = surfaceGeo?.positions, idx = surfaceGeo?.indices
      if (!pos?.length || !idx?.length) return null
      const b = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity }
      for (let t = 0; t < idx.length; t++) {
        const x = pos[idx[t] * 3], y = -pos[idx[t] * 3 + 2]
        if (x < b.minX) b.minX = x; if (x > b.maxX) b.maxX = x
        if (y < b.minY) b.minY = y; if (y > b.maxY) b.maxY = y
      }
      const cap = Math.min(maxSide, gl.capabilities.maxTextureSize || 8192)
      return { canvas: captureTopDown(b, cap, opts), bounds: b, halfW: terrain?.halfW ?? 0, halfH: terrain?.halfH ?? 0 }
    }
  }

  // glTF or 3MF: the STL's solid with the plate on top (utils/modelExport.js).
  useEffect(() => {
    if (!modelTrigger) return
    const t = setTimeout(async () => {
      let status = 'done', failure = null
      try {
        const { buildSolid } = await import('../utils/stlExport')
        const solid = await buildSolid({ surfaceGeo, terrain })
        if (!solid) { status = 'empty'; return }
        const { topBounds, writeGlb, write3mf, linearRgb, srgb } = await import('../utils/modelExport')
        const canvas = captureTopDown(topBounds(solid.tris, solid.top))
        const base = exportBaseName ?? 'heightmap'
        let bytes, name, type
        if (modelTrigger.kind === 'glb') {
          const png = new Uint8Array(await (await new Promise((r) => canvas.toBlob(r, 'image/png'))).arrayBuffer())
          bytes = writeGlb(solid, png, linearRgb(p.bgColor ?? '#cccccc'))
          name = `${base}.glb`; type = 'model/gltf-binary'
        } else {
          const { width, height } = canvas
          const px = canvas.getContext('2d').getImageData(0, 0, width, height).data
          const colorAt = (u, v) => {
            const x = Math.min(width - 1, Math.max(0, Math.floor(u * width)))
            const y = Math.min(height - 1, Math.max(0, Math.floor(v * height)))
            const o = (y * width + x) * 4
            return [px[o], px[o + 1], px[o + 2]]
          }
          bytes = await write3mf(solid, colorAt, srgb(p.bgColor ?? '#cccccc'))
          name = `${base}.3mf`; type = 'model/3mf'
        }
        const url = URL.createObjectURL(new Blob([bytes], { type }))
        const a = Object.assign(document.createElement('a'), { href: url, download: name })
        document.body.appendChild(a); a.click(); document.body.removeChild(a)
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      } catch (err) {
        console.error('[Model] Export failed:', err)
        status = 'failed'; failure = err
      } finally {
        onModelDone?.(status, failure)
      }
    }, 0)
    return () => clearTimeout(t)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelTrigger])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (pngAlphaTrigger) deferredCapture(true)  }, [pngAlphaTrigger])

  return (
    <>
      {ortho ? (
        <OrthographicCamera 
          ref={orthoRef} 
          makeDefault 
          zoom={p.zoom * 2} 
          near={1} 
          far={50000} 
          position={[0, 400, 500]} 
        />
      ) : (
        <PerspectiveCamera
          ref={persRef}
          makeDefault
          fov={p.fov}
          near={5}
          far={50000}
          position={[0, 400, 500]}
        />
      )}

      {/* near=5 (not 1): with near=1/far=50000 the depth buffer resolves only
          ~0.04 world units at typical viewing distance, so lines vs. their
          occlusion curtains z-fight (sparkle at crossings while orbiting).
          near=5 is 5× finer; the zoom slider bottoms out at ~50 units distance
          and minDistance keeps free scroll-zoom clear of the near plane. */}
      <OrbitControls ref={orbitRef} camera={activeCamera || currentCamera} enabled={!viewLocked} enableDamping dampingFactor={0.08} enableZoom={false} minDistance={15} makeDefault onChange={handleOrbitChange} onEnd={handleOrbitEnd} />
      <Controls getParams={getParams} setParams={setParams} orbitRef={orbitRef} />
      {/*
        * The orientation gizmo, and the two things that take the corner from it.
        *
        * It is chrome: a viewport aid for orbiting that never reaches an export.
        * It already stood down for a recording, because it would have been in
        * the video. The scale bar is the same situation on screen — `SheetMarks`
        * is *ink*, it draws at the frame's bottom-left corner, and the gizmo sits
        * 72 px into the same corner. Two things in one place, and only one of
        * them is part of the drawing.
        *
        * So it stands down for the sheet marks too. The north arrow also does
        * the gizmo's own job, and does it more precisely — it names true north
        * rather than the world axes — so turning that on is already a statement
        * that you are composing a plate rather than orbiting one.
        */}
      {!webmRecording && !p.frameScaleBar && !p.frameNorth && (
        <GizmoHelper alignment="bottom-left" margin={[72, 72]}>
          <GizmoViewport axisColors={['#e05555', '#55bb55', '#5588dd']} labelColor="#ffffff" />
        </GizmoHelper>
      )}
      <group ref={groupRef}>
        <HeightmapLines lineGeo={lineGeo} surfaceGeo={surfaceGeo} p={p} profileClickRef={profileClickRef} penLibrary={penLibrary} />
        <ParticleSystem ref={particleRef} terrain={terrain} p={p} audioLive={audioLive} />
        {/* Inside the same group as the drawn layers so mirroring and the
            camera rig move it with them, but outside lineGeo so it never
            reaches an exporter. */}
        {!webmRecording && <ProfileOverlay terrain={terrain} anchors={profileAnchors} />}
        {!webmRecording && guide === 'Waveform' && <WaveformGuide terrain={terrain} p={p} />}
        {/* The sun marks where hillshade is lit from, and raw view is unlit.
            In the group, because the light turns with the plate. */}
        {p.showHillshade && p.showSun && !p.showRawTerrain && <SunIndicator p={p} terrain={terrain} />}
      </group>
      {/* Renders nothing — it reads the scene graph and listens on the canvas,
          so it sits outside the terrain group it has no transform to inherit.
          Off during profile picking, where a click already means something
          else. */}
      <VectorPicker enabled={p.vectorIdentify !== false && !p.profileMode} />
    </>
  )
}

// ── Sun orb ───────────────────────────────────────────────────────────────────
function SunIndicator({ p, terrain }) {
  const az  = (p.hillshadeAzimuth  ?? 315) * Math.PI / 180
  const alt = (p.hillshadeAltitude ?? 45)  * Math.PI / 180

  // Keep the sun at ~1.1× halfExtent so it stays within the camera's FOV
  // for all reasonable azimuth/altitude combinations at the default view angle.
  // depthTest: false ensures it's never occluded by terrain geometry.
  const halfExtent = terrain
    ? Math.max(terrain.halfW ?? 100, terrain.halfH ?? 100)
    : 100
  const dist = halfExtent * 1.1

  // A true bearing: east is +X, north is −Z. The orb has to stand where the
  // shader says the light is, or it points at a sun that is not there.
  const pos = useMemo(() => new THREE.Vector3(
     Math.sin(az) * Math.cos(alt) * dist,
    Math.sin(alt) * dist,
    -Math.cos(az) * Math.cos(alt) * dist,
  ), [az, alt, dist])

  const r = Math.max(halfExtent * 0.07, 6)

  // Core: saturated amber so it reads against both light and dark backgrounds.
  // Normal blending (no transparency) keeps it fully opaque.
  const coreMat = useMemo(() => new THREE.MeshBasicMaterial({
    color: '#ffcc00', depthTest: false, depthWrite: false,
  }), [])
  // Halo: larger, orange-warm, additive blending for glow on dark backgrounds.
  // On light backgrounds the halo is invisible but the core is still clear.
  const haloMat = useMemo(() => new THREE.MeshBasicMaterial({
    color: '#ff8800', transparent: true, opacity: 0.35,
    blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false,
  }), [])
  const rayMat = useMemo(() => new THREE.LineBasicMaterial({
    color: '#ffcc00', depthTest: false, depthWrite: false,
    transparent: true, opacity: 0.7,
  }), [])

  // R3F only auto-disposes objects it created from JSX; materials handed in via
  // the `material` prop are ours to release. The sun toggles on and off freely,
  // so without this each toggle strands three GPU materials.
  useEffect(() => () => {
    coreMat.dispose(); haloMat.dispose(); rayMat.dispose()
  }, [coreMat, haloMat, rayMat])
  // 6 axis-aligned + 8 cube-corner diagonals; each direction emits one segment
  const rayPositions = useMemo(() => {
    const dirs = [
      [1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1],
      [1,1,1],[-1,1,1],[1,-1,1],[-1,-1,1],[1,1,-1],[-1,1,-1],[1,-1,-1],[-1,-1,-1],
    ]
    const inner = r * 1.4, outer = r * 4.5
    const pts = []
    for (const [x, y, z] of dirs) {
      const len = Math.sqrt(x*x + y*y + z*z)
      pts.push(x/len*inner, y/len*inner, z/len*inner, x/len*outer, y/len*outer, z/len*outer)
    }
    return new Float32Array(pts)
  }, [r])

  return (
    <group position={pos}>
      <lineSegments renderOrder={998} material={rayMat}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" array={rayPositions} itemSize={3} count={rayPositions.length / 3} />
        </bufferGeometry>
      </lineSegments>
      <mesh renderOrder={999} material={haloMat}>
        <sphereGeometry args={[r * 2.6, 18, 12]} />
      </mesh>
      <mesh renderOrder={1000} material={coreMat}>
        <sphereGeometry args={[r, 18, 12]} />
      </mesh>
    </group>
  )
}
