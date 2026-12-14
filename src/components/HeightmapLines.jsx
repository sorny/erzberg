/**
 * Renders the ridge-line / curve / hachure / contour geometry as GPU line segments.
 */
import { useMemo, useEffect, useLayoutEffect } from 'react'
import * as THREE from 'three'
import { sphereOfPositions } from '../utils/lineBounds'
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { useThree } from '@react-three/fiber'
import { GroundOccluder, SurfaceMesh } from './SurfaceMesh'
import { DASH_CONFIGS, dotSpacing } from '../utils/stylePresets'
import { chainSegments } from '../utils/chainSegments'
import { haloOf, hasFillLayer, layerStyle } from '../utils/geometryBuilders'
import { isDarkBackground } from '../utils/colorUtils'
import { VectorHighlight } from './VectorHighlight'
import { drawn } from '../automation'
import { raisedOccludes } from '../utils/builders/lift'
import { penPreviewScale } from '../utils/frame'
import { penOfLayer } from '../utils/penLibrary'

/**
 * A line layer as round dots: one near-zero segment per dot, spaced `spacing`
 * world units apart along each stroke (see utils/chainSegments.js), with the phase
 * carried across every joint. Colours are interpolated where a dot falls, and
 * `features` keeps the picker's segment → feature map true for the new indices.
 */
function dotsAlong(pos, col, feat, chains, spacing) {
  const { order, flip, start } = chains
  const walk = (emit) => {
    let carry = 0
    for (let k = 0; k < order.length; k++) {
      const i = order[k], o = i * 6
      const a = flip[k] ? 3 : 0, b = flip[k] ? 0 : 3
      const x0 = pos[o + a], y0 = pos[o + a + 1], z0 = pos[o + a + 2]
      const dx = pos[o + b] - x0, dy = pos[o + b + 1] - y0, dz = pos[o + b + 2] - z0
      const len = Math.sqrt(dx * dx + dy * dy + dz * dz)
      if (start[k]) carry = 0
      let t = carry
      for (; t <= len; t += spacing) emit(i, a, b, len > 0 ? t / len : 0, x0, y0, z0, dx, dy, dz, len)
      carry = t - len
    }
  }
  let n = 0
  walk(() => { n++ })
  const out = new Float32Array(n * 6)
  const outCol = col && col.length === pos.length ? new Float32Array(n * 6) : null
  const features = feat ? new Int32Array(n) : null
  let k = 0
  walk((i, a, b, u, x0, y0, z0, dx, dy, dz, len) => {
    const o = i * 6, w = k * 6
    const x = x0 + dx * u, y = y0 + dy * u, z = z0 + dz * u
    // A tenth of a unit along the stroke: enough for a direction, far below
    // anything a round cap of even a 1 px line would show.
    const s = len > 0 ? 0.1 / len : 0
    out[w] = x; out[w + 1] = y; out[w + 2] = z
    out[w + 3] = x + dx * s; out[w + 4] = y + dy * s; out[w + 5] = z + dz * s
    if (outCol) {
      for (let c = 0; c < 3; c++) {
        const v = col[o + a + c] + (col[o + b + c] - col[o + a + c]) * u
        outCol[w + c] = v; outCol[w + 3 + c] = v
      }
    }
    if (features) features[k] = feat[i]
    k++
  })
  return { positions: out, colors: outCol, features }
}

/**
 * sRGB colours as the linear values the renderer expects.
 *
 * Vertex colours reach the shader as linear light, and the output pass encodes
 * to sRGB. The builders write sRGB — the picked hex, divided by 255 — so without
 * this the colour is encoded twice and comes out lighter. The ink materials
 * also skip tone mapping: the two together return the exact picked colour on
 * screen.
 */
function srgbToLinear(colors) {
  const out = new Float32Array(colors.length)
  for (let i = 0; i < colors.length; i++) {
    const c = colors[i]
    if (!(c > 0)) { out[i] = c === c ? c / 12.92 : c; continue }
    if (c >= 1) { out[i] = c === 1 ? 1 : Math.pow((c + 0.055) / 1.055, 2.4); continue }
    const f = c * LIN_STEPS, k = f | 0
    out[i] = LIN_LUT[k] + (LIN_LUT[k + 1] - LIN_LUT[k]) * (f - k)
  }
  return out
}

/*
 * The sRGB curve as a table. A dense layer converts millions of floats on each
 * rebuild, on the main thread, and `Math.pow` per float was the largest cost
 * there outside React. 4 080 steps is 16 per 8-bit level, so every picked hex
 * (k / 255) lands on a node and converts exactly. Between nodes the curve is
 * read by linear interpolation, which is within 1e-7 of it.
 */
const LIN_STEPS = 4080
const LIN_LUT = (() => {
  const t = new Float32Array(LIN_STEPS + 2)
  for (let k = 0; k <= LIN_STEPS; k++) {
    const c = k / LIN_STEPS
    t[k] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  }
  t[LIN_STEPS + 1] = t[LIN_STEPS]
  return t
})()

/**
 * Area colours as one anaglyph eye sees them.
 *
 * A filled area keeps its tone and takes the eye's filter ink. On paper the
 * eyes multiply, so ink laid at the area's darkness `d` is `1 − d·(1 − ink)`.
 * On a dark ground they add, so it is the ink scaled by the area's lightness.
 * Without this, both eyes carried the areas in their own colours and the
 * glasses could not separate them.
 */
function eyeTone(colors, tint, blending) {
  const t = new THREE.Color(tint)
  const out = new Float32Array(colors.length)
  const additive = blending === 'additive'
  for (let i = 0; i < colors.length; i += 3) {
    const l = 0.2126 * colors[i] + 0.7152 * colors[i + 1] + 0.0722 * colors[i + 2]
    const d = 1 - l
    out[i]     = additive ? t.r * l : 1 - d * (1 - t.r)
    out[i + 1] = additive ? t.g * l : 1 - d * (1 - t.g)
    out[i + 2] = additive ? t.b * l : 1 - d * (1 - t.b)
  }
  return out
}

/** A worker-measured `[cx, cy, cz, r]` as a three Sphere — see sphereOf in geometry.worker.js. */
const toSphere = (s) => new THREE.Sphere(new THREE.Vector3(s[0], s[1], s[2]), s[3])

/**
 * Where the parts of one layer sit inside its own slot in the paint order.
 *
 * Every mark in this scene draws with `depthWrite: false`, so among themselves
 * `renderOrder` is the only thing deciding who covers whom (ParticleSystem.jsx
 * has the long version). A layer is one slot — `layerIndex + 1` — and these
 * fractions keep its own parts in the right order inside it without ever
 * reaching the slot above: the fill is under its outline, and the outline is
 * over the ghost of itself.
 *
 * Fractions rather than a multiplier because the budget is not free. The
 * particle field sits at 99–101 to paint over every line layer, and a scene can
 * carry twenty-seven draw modes plus forty vector layers — spacing slots ten apart
 * would put the deepest of them on the wrong side of the flock.
 *
 * Occlusion curtains are deliberately absent: they write depth for *every*
 * layer, not just their own, so they stay at the default 0 ahead of the lot.
 */
const SUB_FILL = 0.2, SUB_LID = 0.4, SUB_GHOST = 0.6, SUB_LINE = 0.8
// After the ground's depth (GROUND_ORDER, 0.5) and before the first layer slot.
const GHOST_BAND = 0.55, HALO_BAND = 0.7
// A fill drawn *after* its own layer's lines and before the next layer's
// anything — which is what turns a centred stroke into an outside one.
const SUB_FILL_OVER = 0.9

/**
 * How far toward the camera a mark — an icon or a label — is biased in the
 * depth buffer.
 *
 * A mark is a flat drawing planted on a rough surface, so the terrain cuts
 * through its plane — and the two halves of the mark used to be cut in
 * different places: the fill carried a `polygonOffset` and the stroke carried
 * none, so along the intersection the fill survived where the stroke was
 * rejected. What that looked like was the mark coming apart into patches of
 * fill and patches of stroke, changing as the camera moved.
 *
 * Both take the same bias now, so they are cut in the same place and the mark is
 * cut as one drawing. It is deeper than the bias an area fill takes, and
 * deliberately: an area fill is *of* the surface and wants to hug it, while a
 * marker planted on it stands a whole glyph's worth of geometry through the
 * ground it is planted in. 64 was measured rather than guessed — at 16 the
 * terrain still chewed the mark, 64 and 128 look the same, and at every one of
 * them the half of the mark that is genuinely inside the hill stays hidden.
 * This is a bias, not an exemption from the depth test: Lift is still what stops
 * a marker being half-buried, and this only stops it being half-*eaten*.
 */
const MARK_OFFSET = 64

/**
 * How far a `lids` mesh is biased against the terrain surface.
 *
 * Two kinds of layer ship lids and they want opposite things. A pillar cap or a
 * sprite block sits *above* the ground on its own column, and a positive offset
 * — away from the camera — is what lets the stack self-occlude correctly.
 *
 * The area-fill colour modes are the other kind: one flat quad per cell, at that
 * cell's own elevation, while the surface between cells is interpolated. The
 * corners are therefore genuinely inside the hill, and against a surface that
 * carries `occlusionBias` as its own positive offset the two tie and z-fight.
 * That is why turning Occ. Dist up to 25 appeared to fix Mineral: it was pushing
 * the *terrain* back until the cells won, rather than putting the cells in
 * front. These take the same negative bias an area fill takes, so they win at
 * any Occ. Dist and the control goes back to meaning what it says.
 */
const LID_OFFSET = { cap: 1, hug: -1 }

/**
 * How a layer composites, for the layers that do not composite normally.
 *
 * Every line in this tool blended normally until the colour modes arrived, and
 * two of them are *about* the blend rather than about the colour. Neon is not a
 * hue, it is a summation: a wide dim halo in additive composite sums with itself
 * where strokes crowd, which is what makes density read as luminance. An
 * overprint is the opposite — three light inks multiplying toward a colour none
 * of them holds.
 *
 * Additive ignores the destination, so a glow can never darken what it lies
 * over; multiply can only darken, which is why it wants paper and turns to mud
 * on a dark ground. Both are a material flag, not a pass.
 */
const BLEND_MODES = {
  additive: THREE.AdditiveBlending,
  multiply: THREE.MultiplyBlending,
  normal:   THREE.NormalBlending,
}

/**
 * One patch for every line pass: a stroke's depth moves, its place on screen
 * does not.
 *
 * `lift.value` moves a stroke toward the camera by that many of its own half
 * widths, in world units at its depth. LineMaterial draws a stroke as a flat
 * quad at the depth of its centre line, so on a slope seen at a low angle the
 * ground under the stroke's near edge is closer than the stroke, and the depth
 * test shaved that edge off: strokes on steep slopes thinned and broke up
 * against a fill or the Ground occluder. `push.value` moves it away from the
 * camera by world units, which is where a halo sits behind its stroke.
 *
 * Both act on the clip-space depth alone. Moving the points along view z
 * instead shifted them on screen in perspective, toward the centre, by about
 * two pixels at the edges of the view.
 */
/**
 * Pen ends, on while Pen preview is on. One uniform for every line material.
 *
 * A pen rounds both ends of every stroke it draws, so each mark on paper is
 * its length plus one pen width. LineMaterial already rounds a solid stroke,
 * but a dashed or dotted one has flat ends at its true length, and a stroke of
 * zero length has no direction and draws nothing. On paper both grow by the pen,
 * and gaps shorter than the pen close. With this on, each dash takes round ends
 * of half the line width, and a zero-length stroke draws as a pen dot.
 */
const penCaps = { value: 0 }

/*
 * Distance from a point on the line to the nearest dash, 0 inside one.
 *
 * The pattern is one dash of `dashSize`, a gap, and then `uDashDots` short
 * dashes of `uDotSize`, each followed by a gap. With no short dashes this is
 * the plain dash and gap that LineMaterial draws, to the bit, so every style
 * without them renders as before.
 */
const DASH_PATTERN_GLSL = `
uniform float uDashDots;
uniform float uDotSize;
float dashOutside( float d ) {
	float k = uDashDots;
	float period = dashSize + gapSize + k * ( uDotSize + gapSize );
	float t = mod( d, period );
	float best = t > dashSize ? min( t - dashSize, period - t ) : 0.0;
	for ( int j = 0; j < 2; j ++ ) {
		if ( float( j ) >= k ) break;
		float s = dashSize + gapSize + float( j ) * ( uDotSize + gapSize );
		best = min( best, abs( t - clamp( t, s, s + uDotSize ) ) );
	}
	return best;
}
`

/** Puts a dash style on a line material: the LineMaterial fields and the short dashes. */
function applyDash(material, d) {
  material.dashed = !!d.dashed
  material.dashSize = d.dashSize ?? 1
  material.gapSize = d.gapSize ?? 1
  const u = material.userData
  if (u.uDashDots) {
    u.uDashDots.value = d.dotCount ?? 0
    u.uDotSize.value = d.dotSize ?? 0
  }
}

/*
 * sRGB to linear light, per vertex, in the line shader.
 *
 * Vertex colours reach the shader as linear light, and the output pass encodes
 * to sRGB. The builders write sRGB, the picked hex divided by 255, so the
 * colours must be decoded once. That ran on the main thread over every float
 * of every layer (157 ms on a plate with 1 m contours); here it is a few
 * instructions per vertex. Same curve, so the same colour on screen.
 */
const SRGB_TO_LINEAR_GLSL = `vec3 inkSrgbToLinear( vec3 c ) {
	return mix( c / 12.92, pow( max( ( c + 0.055 ) / 1.055, 0.0 ), vec3( 2.4 ) ), step( vec3( 0.04045 ), c ) );
}
`

function patchStrokeDepth(material, lift, push) {
  material.userData.uDashDots = { value: 0 }
  material.userData.uDotSize = { value: 0 }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uStrokeLift = lift
    shader.uniforms.uDepthPush = push
    shader.uniforms.uPenCaps = penCaps
    shader.uniforms.uDashDots = material.userData.uDashDots
    shader.uniforms.uDotSize = material.userData.uDotSize
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform float uPenCaps;\n#ifdef USE_DASH\nvarying float vPxPerDist;\n' + DASH_PATTERN_GLSL + '#endif\nvoid main() {')
      .replace(`if ( vUv.y < - 1.0 || vUv.y > 1.0 ) discard; // discard endcaps

				if ( mod( vLineDistance + dashOffset, dashSize + gapSize ) > dashSize ) discard; // todo - FIX`,
      `if ( uPenCaps > 0.5 ) {
					// How far this fragment lies outside its dash, in half widths:
					// along the line in the gap, plus into the segment's end cap.
					float gapDist = dashOutside( vLineDistance + dashOffset );
					float along = gapDist * vPxPerDist / max( 0.5 * linewidth, 1e-6 )
						+ max( abs( vUv.y ) - 1.0, 0.0 );
					if ( along * along + vUv.x * vUv.x > 1.0 ) discard;
				} else {
					if ( vUv.y < - 1.0 || vUv.y > 1.0 ) discard; // discard endcaps
					if ( dashOutside( vLineDistance + dashOffset ) > 0.0 ) discard;
				}`)
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'uniform float uStrokeLift;\nuniform float uDepthPush;\nuniform float uPenCaps;\n#ifdef USE_DASH\nvarying float vPxPerDist;\n#endif\n' + SRGB_TO_LINEAR_GLSL + 'void main() {')
      // Vertex colours arrive as sRGB, as the builders write them: see SRGB_TO_LINEAR_GLSL.
      .replace('vColor.xyz = ( position.y < 0.5 ) ? instanceColorStart : instanceColorEnd;',
        'vColor.xyz = inkSrgbToLinear( ( position.y < 0.5 ) ? instanceColorStart : instanceColorEnd );')
      .replace(`dir.x *= aspect;
			dir = normalize( dir );`, `dir.x *= aspect;
			#ifdef USE_DASH
				// Screen pixels per unit of dash distance along this segment.
				vPxPerDist = length( dir ) * 0.5 * resolution.y
					/ max( abs( lineDistanceEnd - lineDistanceStart ), 1e-9 );
			#endif
			// A zero-length stroke has no direction. A pen still leaves a dot.
			dir = ( uPenCaps > 0.5 && dot( dir, dir ) < 1e-14 ) ? vec2( 1.0, 0.0 ) : normalize( dir );`)
      .replace('vec4 clipEnd = projectionMatrix * end;', `vec4 clipEnd = projectionMatrix * end;
			{
				float perPx = 2.0 / ( resolution.y * projectionMatrix[ 1 ][ 1 ] );
				float dS = uStrokeLift * 0.5 * linewidth * perPx * clipStart.w - uDepthPush;
				float dE = uStrokeLift * 0.5 * linewidth * perPx * clipEnd.w - uDepthPush;
				// No shift, no arithmetic: a plate at 0 keeps its depths to the bit.
				if ( dS != 0.0 ) {
					vec4 cS = projectionMatrix * vec4( start.xy, start.z + dS, 1.0 );
					clipStart.z = cS.z / cS.w * clipStart.w;
				}
				if ( dE != 0.0 ) {
					vec4 cE = projectionMatrix * vec4( end.xy, end.z + dE, 1.0 );
					clipEnd.z = cE.z / cE.w * clipEnd.w;
				}
			}`)
  }
  material.customProgramCacheKey = () => 'erzberg-stroke-depth'
}

/** A LineMaterial with the stroke depth patch on it, drawn without the tone curve. */
function patchedLine(params, lift, push) {
  const m = new LineMaterial({ ...params, toneMapped: false })
  patchStrokeDepth(m, lift, push)
  return m
}

function LineLayer({ layer, weight, dotWeight = weight, dotStep, opacity, dash, color, blending, fillColor, fillOpacity, strokeOutside, depthOcclusion, occlusionOpacity, occlusionColor, occlusionBias, resolution, tilt, layerIndex, tint, shift, groundOccludes, halo = 0, haloDepth = 1, ghostBand = false, strokeLift = 0 }) {
  const { positions: srcPositions, colors: srcColors, sphere } = layer
  const invalidate = useThree((s) => s.invalidate)
  // Round dots replace the stroke's own segments. Rebuilt with the weight,
  // because the spacing grows with it; cheap next to a worker rebuild.
  // Chained once per geometry; only the spacing follows the weight slider.
  const chains = useMemo(
    () => (dash === 'dots' && srcPositions?.length ? chainSegments(srcPositions) : null),
    [dash, srcPositions],
  )
  const dots = useMemo(() => (
    // Spaced by the mode's own width, as the SVG spaces them, so Pen preview
    // changes the dot size and not how many dots there are.
    chains ? dotsAlong(srcPositions, srcColors, layer.featureOfSegment, chains, dotSpacing(dotWeight, dotStep)) : null
  ), [chains, srcPositions, srcColors, layer.featureOfSegment, dotWeight, dotStep])
  const positions = dots ? dots.positions : srcPositions
  const colors = dots ? dots.colors : srcColors
  // Still sRGB: the line shader decodes them (SRGB_TO_LINEAR_GLSL).
  const shownColors = colors
  const featureOfSegment = dots ? dots.features : layer.featureOfSegment
  /*
   * A layer that lives inside the ground (Pillars' columns, Stems' stems) is
   * drawn before the ground's depth under the Ground model, in a band between
   * the occluders (0) and `GROUND_ORDER`, so the ground cannot hide it. Its own
   * parts keep their order inside that band at a tenth of the usual spacing.
   */
  const inGround = !!(groundOccludes && layer.insideGround)
  const base = inGround ? 0.1 + (layerIndex ?? 0) * 0.002 : (layerIndex ?? 0) + 1
  const sub = (f) => base + (inGround ? f * 0.1 : f)
  /*
   * Haloes have a band of their own, below every layer slot, and so do the
   * ghosts while any halo is drawn (`ghostBand`). A halo writes depth that cuts
   * the lines drawn after it, and a ghost is drawn where a line fails the depth
   * test, so a ghost drawn after a halo would fill the very gap the halo
   * opened. Ghosts first, then haloes, then the lines. With no halo each ghost
   * keeps its layer's slot, which is the order the SVG paints in.
   */
  const lineOrder = sub(SUB_LINE)
  const ghostOrder = inGround || !ghostBand ? sub(SUB_GHOST) : GHOST_BAND + (layerIndex ?? 0) * 0.001
  const haloOrder = HALO_BAND + (layerIndex ?? 0) * 0.001
  /**
   * A layer either carries per-vertex colour (every draw mode) or takes a flat
   * one from the live params (every vector layer). The second case is what lets
   * a vector layer be recoloured without a worker rebuild, since nothing about
   * its geometry changes.
   *
   * `tint` forces the flat case. An anaglyph draws each layer twice in two
   * filter colours, and a per-vertex ramp underneath would be seen by one eye
   * and not the other — which is not a colour a stereo pair can carry.
   */
  const flat = !!tint || !colors || colors.length !== positions?.length

  /**
   * An **outside** stroke, without moving a single vertex.
   *
   * `LineMaterial` strokes a path in screen-space pixels, straddling it — half
   * the width inside the shape, half outside. There is no inside/outside knob,
   * and there cannot be a geometric one either: the width is in CSS pixels, so
   * the offset it would need is a world distance that changes with the camera
   * and, under perspective, with each mark's own depth.
   *
   * Paint order does it instead. Draw the line at *twice* the width, then draw
   * the shape's fill over its inner half, and what survives is exactly `weight`
   * of ink lying outside the edge — the edge itself staying precisely where the
   * icon or the letterform put it. `SUB_FILL_OVER` is that "after the lines"
   * slot, still inside this layer's own band of the stack, so nothing about who
   * covers whom between layers changes.
   *
   * It needs a fill to cover with, so a hollow mark stays centred — which costs
   * nothing, since a stroke with no shape behind it has no inside to sit in.
   * A part-transparent fill lets the covered half show through and lands
   * somewhere between the two, which is the honest answer for a part-
   * transparent fill.
   */
  const outside = !!strokeOutside && !!layer.fills?.positions?.length
  const drawWeight = (weight || 1) * (outside ? 2 : 1)

  // An icon or a label is a *mark*: a flat drawing in its own plane, whose fill
  // and whose stroke are two halves of one thing. An area fill is a surface, and
  // the two want opposite things from the depth buffer — see `depthWrite` below.
  const isMark = !!layer.isIcon || !!layer.isLabelText


  const geometry = useMemo(() => {
    if (!positions || positions.length === 0) return null
    const geo = new LineSegmentsGeometry()
    // setPositions, minus the box and sphere it computes over every vertex
    // through attribute accessors: the worker measured the sphere already, a
    // layer built here is measured in one pass over its array, and a raycast
    // computes the box lazily if it ever needs one.
    const flatPositions = positions instanceof Float32Array ? positions : new Float32Array(positions)
    const buf = new THREE.InstancedInterleavedBuffer(flatPositions, 6, 1)
    geo.setAttribute('instanceStart', new THREE.InterleavedBufferAttribute(buf, 3, 0))
    geo.setAttribute('instanceEnd', new THREE.InterleavedBufferAttribute(buf, 3, 3))
    geo.instanceCount = geo.attributes.instanceStart.count
    geo.boundingSphere = toSphere(sphere ?? sphereOfPositions(flatPositions))
    if (shownColors && shownColors.length === positions.length) {
      geo.setColors(shownColors)
    }
    return geo
  }, [positions, shownColors, sphere])

  useEffect(() => () => geometry?.dispose(), [geometry])

  // ── Area fill ─────────────────────────────────────────────────────────────
  // Terrain-conforming quads under the outline. Built in the worker; see
  // utils/vectorGeometry.js for why it is a lattice rather than a triangulation.
  const fillGeo = useMemo(() => {
    if (!layer.fills || layer.fills.positions.length === 0) return null
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(layer.fills.positions, 3))
    if (layer.fills.sphere) geo.boundingSphere = toSphere(layer.fills.sphere)
    geo.setIndex(new THREE.BufferAttribute(layer.fills.indices, 1))
    return geo
  }, [layer.fills])

  const fillMat = useMemo(() => new THREE.MeshBasicMaterial({
    toneMapped: false,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    // An area fill sits a fraction above the surface already; the offset stops
    // the two from flickering against each other at grazing angles. A mark's
    // fill takes the deeper bias its own stroke takes — see `MARK_OFFSET`.
    polygonOffset: true,
    polygonOffsetFactor: isMark ? -MARK_OFFSET : -1,
    polygonOffsetUnits: isMark ? -MARK_OFFSET : -1,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [])

  useLayoutEffect(() => {
    fillMat.color.set(fillColor || '#1a78c2')
    const o = fillOpacity ?? 0.45
    fillMat.opacity = o

    // At full opacity a fill has to actually cover things, and what used to stop
    // it was not blending but paint order: it drew with `renderOrder` 0 while
    // every line layer drew at 1 or above, so the whole scene composited over
    // the top and 100% read as roughly half. Its slot in the stack (SUB_FILL,
    // above) is the fix; `depthWrite` is the other half, so it also occludes
    // whatever depth-tests against it.
    //
    // It deliberately stays `transparent` even at alpha 1 — blending a fragment
    // with alpha 1 writes exactly what an opaque one writes, so the only thing
    // the opaque queue would buy is drawing *earlier*, and earlier is precisely
    // wrong here: the opaque pass runs before every blended one, so a layer
    // dragged to the top of the stack would still come out behind every line in
    // the scene.
    //
    // …but a *mark* — an icon or a label — must not, and this is why: its fill
    // and its own stroke are exactly coplanar, and a wide stroke is not really
    // in that plane at all. `LineMaterial` expands a segment into a screen-space
    // quad, so the depth across its width is interpolated from the segment's
    // endpoints and lands on either side of the fill's own. With the fill
    // writing depth, the stroke is then accepted on some pixels and rejected on
    // others, and the mark comes out as a patchwork of half stroke and half
    // fill — the same edge reading differently every few pixels.
    //
    // Nothing about the fill's *place* fixes that; the fight is the depth test
    // itself. So a mark's fill does not write depth, and which of the two covers
    // the other is decided by `renderOrder` alone: the stroke over the fill when
    // it is centred, the fill over the stroke when it is outside. Deterministic,
    // and per-mark rather than per-pixel. It costs a mark's fill the ability to
    // occlude what is drawn after it, which is no loss: the stack already says
    // who covers whom, and a billboard occluding by depth was never the point.
    const solid = o >= 0.999
    fillMat.depthWrite = solid && !isMark
    fillMat.depthTest = !!depthOcclusion
  }, [fillMat, fillColor, fillOpacity, depthOcclusion, isMark])

  useEffect(() => () => fillGeo?.dispose(), [fillGeo])
  useEffect(() => () => fillMat?.dispose(), [fillMat])

  const curtainGeo = useMemo(() => {
    if (!layer.curtains || layer.curtains.positions.length === 0) return null
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(layer.curtains.positions, 3))
    if (layer.curtains.sphere) geo.boundingSphere = toSphere(layer.curtains.sphere)
    geo.setIndex(new THREE.BufferAttribute(layer.curtains.indices, 1))
    return geo
  }, [layer.curtains])

  // Depth-only occluder: writes no colour, only depth. Kept in the transparent
  // queue (despite writing no colour) so it renders *after* the transparent fill
  // surface — making it opaque would render it before the fill and can punch
  // depth holes through the fill where curtains hang in front of farther terrain.
  const curtainMat = useMemo(() => new THREE.MeshBasicMaterial({
    colorWrite: false,
    depthWrite: true,
    side: THREE.DoubleSide,
    transparent: true,
  }), [])

  const lidGeo = useMemo(() => {
    if (!layer.lids || layer.lids.positions.length === 0) return null
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(layer.lids.positions, 3))
    if (layer.lids.sphere) geo.boundingSphere = toSphere(layer.lids.sphere)
    const lidColors = tint ? eyeTone(layer.lids.colors, tint, blending) : layer.lids.colors
    geo.setAttribute('color',    new THREE.BufferAttribute(srgbToLinear(lidColors), 3))
    geo.setIndex(new THREE.BufferAttribute(layer.lids.indices, 1))
    return geo
  }, [layer.lids, tint, blending])

  const lidMat = useMemo(() => new THREE.MeshBasicMaterial({
    toneMapped: false,
    vertexColors: true,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: true,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  }), [])

  useLayoutEffect(() => {
    if (!curtainMat) return
    // If the camera is underneath (tilt > 90), curtains would be between us and the lines.
    // So we disable them to allow the lines to be visible from below.
    curtainMat.visible = !!(depthOcclusion && (tilt == null || tilt <= 90))
    curtainMat.depthTest = !!depthOcclusion
    curtainMat.depthWrite = !!depthOcclusion
    curtainMat.polygonOffset = true
    curtainMat.polygonOffsetFactor = occlusionBias ?? 1
    curtainMat.polygonOffsetUnits = occlusionBias ?? 1
    curtainMat.needsUpdate = true
  }, [curtainMat, depthOcclusion, occlusionBias, tilt])

  useEffect(() => () => curtainMat?.dispose(), [curtainMat])
  useEffect(() => () => curtainGeo?.dispose(), [curtainGeo])
  useEffect(() => () => lidGeo?.dispose(),     [lidGeo])
  useEffect(() => () => lidMat?.dispose(),     [lidMat])

  useLayoutEffect(() => {
    if (!lidMat) return
    // opacity is a uniform and depthTest is render state — no recompile needed.
    lidMat.opacity   = opacity ?? 1
    lidMat.depthTest = !!depthOcclusion
    // An anaglyph eye blends like its lines, or the second eye's areas would
    // simply cover the first's.
    const lidBlend = tint ? (BLEND_MODES[blending] ?? THREE.NormalBlending) : THREE.NormalBlending
    if (lidMat.blending !== lidBlend) {
      lidMat.blending = lidBlend
      lidMat.premultipliedAlpha = lidBlend === THREE.MultiplyBlending
      lidMat.needsUpdate = true
    }
    const bias = layer.lids?.hugsSurface ? LID_OFFSET.hug : LID_OFFSET.cap
    lidMat.polygonOffsetFactor = bias
    lidMat.polygonOffsetUnits  = bias
  }, [lidMat, opacity, depthOcclusion, layer.lids, tint, blending])

  // ── Main (Visible) Pass ───────────────────────────────────────────────────
  // Built once; weight/opacity/depthOcclusion/resolution here are seed values only
  // and the effect below keeps them live. Depending on them would rebuild the
  // material on every slider tick — a new LineMaterial per frame of a drag, each
  // one a shader compile, which is exactly what the split into memo + effect buys.
  //
  // The visible and ghost passes share one depth lift, so they stay exact
  // complements: a stroke is drawn by one of the two, never both, never neither.
  const liftU = useMemo(() => ({ value: 0 }), [])
  const noPushU = useMemo(() => ({ value: 0 }), [])
  const material = useMemo(() => patchedLine({
    linewidth: drawWeight,
    vertexColors: !flat,
    resolution,
    transparent: true,
    depthWrite: false,
    depthTest: !!depthOcclusion,
    depthFunc: THREE.LessEqualDepth,
    opacity: opacity ?? 1,
    blending: BLEND_MODES[blending] ?? THREE.NormalBlending,
    // three.js requires this for MultiplyBlending and warns on every frame
    // without it. Harmless for the other two: these materials only ever carry a
    // flat or per-vertex colour at full alpha, so there is nothing to premultiply.
    premultipliedAlpha: true,
    polygonOffset: isMark,
    polygonOffsetFactor: -MARK_OFFSET,
    polygonOffsetUnits: -MARK_OFFSET,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, liftU, noPushU), [liftU, noPushU])

  const lines = useMemo(() => {
    if (!geometry) return null
    const l = new LineSegments2(geometry, material)
    // What the picker looks for. Tagging the object rather than registering it
    // somewhere keeps the picker a pure reader of the scene graph, and keeps
    // these objects out of R3F's own interaction list — which would otherwise
    // raycast every one of them on every pointer move.
    if (featureOfSegment) {
      l.userData.vectorLayerId = layer.id
      l.userData.featureOfSegment = featureOfSegment
      // Points are picked with a wider radius and win ties — see VectorPicker.
      // An icon inherits that: it is the same deliberate mark on the same
      // feature, only drawn properly.
      l.userData.vectorIsPoints = !!layer.isPoints || !!layer.isIcon
    }
    return l
  }, [geometry, material, layer.id, featureOfSegment, layer.isPoints, layer.isIcon])

  // ── Ghost (Hidden) Pass ───────────────────────────────────────────────────
  // Same build-once-then-sync split as the visible pass above.
  const ghostMaterial = useMemo(() => patchedLine({
    linewidth: weight || 1,
    vertexColors: false,
    color: new THREE.Color(occlusionColor || '#000000'),
    resolution,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    depthFunc: THREE.GreaterDepth,
    opacity: occlusionOpacity ?? 0,
    // The same bias as the visible pass, or the ghost would start where the
    // visible stroke has not finished and the two would overlap in a band.
    polygonOffset: isMark,
    polygonOffsetFactor: -MARK_OFFSET,
    polygonOffsetUnits: -MARK_OFFSET,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, liftU, noPushU), [liftU, noPushU])

  const ghostLines = useMemo(() => {
    if (!geometry || !depthOcclusion || (occlusionOpacity ?? 0) <= 0) return null
    return new LineSegments2(geometry, ghostMaterial)
  }, [geometry, depthOcclusion, occlusionOpacity, ghostMaterial])

  // ── Halo Pass ─────────────────────────────────────────────────────────────
  /*
   * The haloed-line effect (Appel, Rohlf and Stein, 1979): lines farther away
   * break where they pass behind this layer's strokes. The same strokes again,
   * wider by the halo on each side, writing depth and no colour, before any
   * line is drawn. They are pushed back by `haloDepth` in view space, so a line
   * on the same patch of ground — this layer's own, or a neighbour's — passes
   * the depth test and is not broken; only what lies behind is. Depth-tested
   * themselves, so a halo behind a hill cuts nothing.
   */
  const haloDepthU = useMemo(() => ({ value: 1 }), [])
  const haloMaterial = useMemo(() => patchedLine({
    linewidth: 1, resolution, transparent: true,
    colorWrite: false, depthWrite: true, depthTest: true, depthFunc: THREE.LessEqualDepth,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, noPushU, haloDepthU), [noPushU, haloDepthU])
  const haloLines = useMemo(() => {
    if (!geometry || !depthOcclusion || !(halo > 0)) return null
    return new LineSegments2(geometry, haloMaterial)
  }, [geometry, depthOcclusion, halo, haloMaterial])
  useLayoutEffect(() => {
    if (!haloLines) return
    haloMaterial.linewidth = drawWeight + 2 * halo
    haloMaterial.resolution.copy(resolution)
    const d = DASH_CONFIGS[dash ?? 'solid'] ?? DASH_CONFIGS.solid
    applyDash(haloMaterial, d)
    if (d.dashed && !geometry.attributes.instanceDistanceStart) haloLines.computeLineDistances()
    haloDepthU.value = haloDepth
    haloLines.renderOrder = haloOrder
    invalidate()
  }, [haloLines, haloMaterial, haloDepthU, geometry, drawWeight, halo, dash, resolution, haloDepth, haloOrder, invalidate])

  // A uniform, not a prop, so nothing tells the on-demand loop it changed.
  useLayoutEffect(() => { liftU.value = strokeLift; invalidate() }, [liftU, strokeLift, invalidate])
  useEffect(() => () => haloMaterial.dispose(), [haloMaterial])

  useLayoutEffect(() => {
    if (!lines) return
    material.linewidth = drawWeight
    material.opacity = opacity ?? 1
    /*
     * A self-occluding layer writes depth and tests against it, occlusion on
     * or off. Every other mark draws with depthWrite false, where the order the
     * segments sit in the buffer decides who covers whom — and a builder emits
     * in one fixed order, blind to the camera. For a field of pillars that
     * order is right from the front and backwards from behind: the far rows,
     * drawn last, painted over the near ones in the viewport and in the PNG.
     * With depth, the nearer line wins whatever the order. With occlusion off
     * nothing else writes depth, so these lines only hide each other.
     */
    const self = !!layer.selfOcclude
    material.depthTest = !!depthOcclusion || self
    material.depthWrite = self
    material.resolution.copy(resolution)

    // MSAA alpha-to-coverage: smoothstep edge alpha instead of a hard discard,
    // which removes most temporal shimmer ("boiling") of dense 1px lines while
    // panning/rotating. Only for (near-)opaque lines — for translucent ones the
    // body alpha would be dithered into the coverage mask (visible stipple), so
    // those keep plain blending. The LineMaterial setter flags needsUpdate
    // itself, and only when the define actually flips.
    material.alphaToCoverage = (opacity ?? 1) >= 0.99

    // An additive layer must never take alpha-to-coverage: the coverage mask
    // would dither the halo into a stipple, and a halo is the one thing in the
    // scene whose whole job is to be smooth. It is also always translucent in
    // practice, so this only bites if someone drives the opacity to 1.
    const blend = BLEND_MODES[blending] ?? THREE.NormalBlending
    if (material.blending !== blend) { material.blending = blend; material.needsUpdate = true }
    if (blend === THREE.AdditiveBlending) material.alphaToCoverage = false

    // Flat layers take their one colour from the live params, which is what
    // makes recolouring a vector layer a frame rather than a worker rebuild.
    if (flat) material.color.set(tint || color || '#000000')

    // linewidth/opacity/dashSize/gapSize map to uniforms and depthTest is plain
    // render state — none need a shader recompile, so no needsUpdate here. The
    // `dashed` setter flags needsUpdate itself when the USE_DASH define changes.
    const d = DASH_CONFIGS[dash ?? 'solid'] ?? DASH_CONFIGS.solid
    applyDash(material, d)

    // Dash rendering needs per-segment cumulative distances. Computing them is
    // O(segments) on the CPU plus a fresh GPU buffer, so do it lazily and only
    // once per geometry (lines and ghostLines share the geometry) — not on
    // every weight/opacity slider tick.
    if (d.dashed && !geometry.attributes.instanceDistanceStart) lines.computeLineDistances()
    lines.renderOrder = lineOrder

    if (ghostLines) {
      // Not `drawWeight`: the doubling only works where a fill covers the
      // inner half, and behind the terrain nothing does. A hint of a hidden
      // mark has no business being twice as fat as the mark.
      ghostMaterial.linewidth = weight || 1
      ghostMaterial.opacity = occlusionOpacity ?? 0
      ghostMaterial.color.set(occlusionColor || '#000000')
      ghostMaterial.resolution.copy(resolution)
      ghostMaterial.alphaToCoverage = (occlusionOpacity ?? 0) >= 0.99
      applyDash(ghostMaterial, d)
      ghostLines.renderOrder = ghostOrder
    }
  }, [lines, ghostLines, geometry, material, ghostMaterial, weight, drawWeight, opacity, dash, color, tint, blending, flat, depthOcclusion, occlusionOpacity, occlusionColor, resolution, lineOrder, ghostOrder, layer.selfOcclude])

  /*
   * Every mutation above is a layout effect, so it lands in the commit, before
   * the next frame can be drawn; this asks for that frame. As passive effects
   * they could run after the on-demand loop had already drawn the new objects
   * with the old state, and nothing drew again: a fresh line object kept the
   * default renderOrder 0, was drawn before the ground's depth (0.5), and lay
   * over the terrain until the camera moved.
   */
  useLayoutEffect(() => { invalidate() })

  useEffect(() => () => {
    material?.dispose()
    ghostMaterial?.dispose()
  }, [material, ghostMaterial])

  // A fill with no surviving outline is possible — every stroke can fall over
  // NoData while the interior does not — so this is not gated on `lines`.
  // `lidGeo` is the same argument for the colour modes that are pure area:
  // Indexed, Mineral and Watershed draw no strokes at all.
  if (!lines && !fillGeo && !lidGeo) return null

  return (
    /*
     * `shift` is the one thing an anaglyph needs from this component.
     *
     * Translating the whole layer sideways is a *stereo* offset rather than a
     * flat one, because the camera is a perspective camera: a lateral world
     * translation moves a near mark further across the screen than a far one,
     * which is exactly the parallax an eye separation produces. Under the
     * orthographic camera it degenerates to a rigid shift with no depth in it,
     * and the panel says so.
     */
    <group position={shift}>
      {curtainGeo && depthOcclusion && raisedOccludes(layer, opacity) && <mesh geometry={curtainGeo} material={curtainMat} />}
      {fillGeo && <mesh geometry={fillGeo} material={fillMat}
                        renderOrder={sub(outside ? SUB_FILL_OVER : SUB_FILL)} />}
      {lidGeo && <mesh geometry={lidGeo} material={lidMat} renderOrder={sub(SUB_LID)} />}
      {ghostLines && <primitive object={ghostLines} />}
      {haloLines && <primitive object={haloLines} />}
      {lines && <primitive object={lines} />}
    </group>
  )
}

export function HeightmapLines({ lineGeo, surfaceGeo, p, profileClickRef, penLibrary = null }) {
  const { size, gl, invalidate } = useThree()
  // Tells `settle()` which state the canvas has committed (see `drawn`).
  useLayoutEffect(() => { drawn.mounted = true; drawn.lineGeo = lineGeo })
  useLayoutEffect(() => () => { drawn.mounted = false }, [])
  // gl.getSize() is the CSS-pixel viewport (getDrawingBufferSize() would be the
  // device-pixel one). That is deliberate: LineMaterial divides linewidth by
  // resolution.y, so a CSS-sized resolution makes `weight` mean CSS pixels and
  // keeps apparent line thickness constant across devicePixelRatio *and* across
  // the View → Supersampling multiplier. Passing the drawing-buffer size instead
  // would shrink every line by a factor of dpr × renderScale.
  // size.width/height are not read in the body and ESLint calls them unnecessary,
  // but they are the point: gl.getSize() is an imperative read with no identity of
  // its own, so the viewport dimensions are what tells this memo the answer has
  // changed. Dropping them would freeze `resolution` at its mount value and every
  // line would keep the thickness it had before the window was resized.
  const resolution = useMemo(() => {
    const s = new THREE.Vector2()
    gl.getSize(s)
    return s
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, size.width, size.height])

  /**
   * The eye separation, as a world offset along the camera's right vector.
   *
   * `(cos θ, −sin θ)` in the ground plane is screen-right for this orbit at
   * rotation θ, so the stereo axis stays horizontal however the plate is turned.
   * Both `rotation` and the anaglyph parameters are render-side, so turning the
   * view or dragging the separation costs no worker rebuild.
   *
   * Scaled by the raster's own size rather than given in world units: the mesh
   * lays one world unit per raster pixel, so this is the plate's real reach, and
   * a separation that reads on a 400 px quarry would be invisible on a 12 000 px
   * massif.
   */
  const anaglyph = !!p.anaglyph && !p.showRawTerrain
  // Pen preview: screen pixels per paper millimetre, or null when it is off.
  // With pens, each layer draws at its own pen's width; without, at the tip.
  const penScale = penPreviewScale(p, size.width, size.height)
  const withPens = penScale != null && !!p.plotPens && !anaglyph && penLibrary?.length > 0
  const penPxOf = (layerId, hex) => {
    if (penScale == null) return null
    const mm = withPens ? (penOfLayer(layerId, hex, p.plotPenMap, penLibrary)?.width ?? p.plotPenMm ?? 0.3) : (p.plotPenMm ?? 0.3)
    return Math.max(0.1, mm * penScale)
  }
  // A uniform, so nothing tells the on-demand loop it changed.
  useLayoutEffect(() => { penCaps.value = penScale != null ? 1 : 0; invalidate() }, [penScale, invalidate])
  /**
   * Which way the two filters combine, decided by the paper.
   *
   * Multiply can only darken, which is what a red and a cyan ink do on white and
   * why it is right for a plate. On a dark ground it is the wrong operation
   * entirely — it turns both filters to mud, because there is nothing to darken.
   * Additive is the same relationship the other way up: it can only lighten, so
   * on black the two filters glow and their overlap goes white.
   *
   * Same threshold the paper frame and the centre guides use, so the three
   * overlays on one canvas cannot disagree about whether the ground is dark.
   */
  const anaglyphBlend = isDarkBackground(p.bgColor) ? 'additive' : 'multiply'
  // How far behind its stroke a halo sits: about a hundredth of the plate's
  // reach, so a line on the same slope is not broken and one behind a ridge is.
  const haloDepth = Math.max(1, Math.hypot(p.imageWidth ?? 800, p.imageHeight ?? 800) / 2) * 0.01
  // Where the terrain hides lines, each stroke is lifted by `strokeDepthBias` of
  // its own widths, two half widths each (see `patchStrokeDepth`). Walls hang
  // below their strokes and cannot thin them, so a plate with no fill under the
  // Lines occluder draws as it always has.
  // A layer inside the ground is not hidden by the Ground occluder, only by a
  // fill, so with no fill there is no ground to lift it off.
  const fillHides = !!(p.depthOcclusion && hasFillLayer(p))
  const surfaceHides = fillHides || !!(p.depthOcclusion && p.occludeBy === 'ground')
  const strokeLift = surfaceHides ? 2 * (p.strokeDepthBias ?? 0) : 0
  // Whether any layer draws a halo, which moves every ghost into its own band.
  const ghostBand = !!(p.depthOcclusion && Array.isArray(lineGeo) && lineGeo.some((l) => haloOf(l.id, p) > 0))
  const eye = useMemo(() => {
    const th = ((p.rotation ?? 0) * Math.PI) / 180
    const reach = Math.max(1, Math.hypot(p.imageWidth ?? 800, p.imageHeight ?? 800) / 2)
    const d = reach * 0.0012 * (p.anaglyphEye ?? 2)
    return [Math.cos(th) * d, -Math.sin(th) * d]
  }, [p.rotation, p.anaglyphEye, p.imageWidth, p.imageHeight])

  return (
    <group>
      <SurfaceMesh surfaceGeo={surfaceGeo} p={p} profileClickRef={profileClickRef} />
      <GroundOccluder surfaceGeo={surfaceGeo} p={p} />

      {/* Raw terrain view is a look at the source data, so every drawn layer —
          all the modes plus the GPX track, which is just another lineGeo entry —
          is skipped. Filtering here rather than forcing the `enabled*` flags off
          keeps it a render-side switch: no worker rebuild, and the user's
          selection is exactly as they left it when the view is turned off. */}
      {/* Above the layers, so a highlighted feature is not buried under the
          ones drawn after it. */}
      {!p.showRawTerrain && <VectorHighlight lineGeo={lineGeo} resolution={resolution} />}

      {!p.showRawTerrain && Array.isArray(lineGeo) && lineGeo.flatMap((layer, i) => {
        const style = layerStyle(layer.id, p)
        // Pen preview: every stroke at the pen tip's width on paper. Screen only,
        // because the SVG takes its widths from `lineStyles`, not from here.
        const { opacity, dash, color, blending, fillColor, fillOpacity, strokeOutside, halo } = style
        const weight = penPxOf(layer.id, color) ?? style.weight
        /*
         * An anaglyph draws every layer twice, and that is the whole of it.
         *
         * A modifier rather than a mode: it takes whatever the fifty-six
         * modes happen to be drawing and makes it stereo, so it costs one loop
         * here instead of a builder of its own. Two eyes, two filter colours,
         * and the marks between them are the parallax.
         *
         * The offset runs along the camera's own right vector, which for this
         * orbit is `(cos θ, 0, −sin θ)` at rotation θ — so the stereo axis stays
         * horizontal on screen however the plate is turned. `rotation` is
         * render-side, so turning the view costs no rebuild and the axis follows
         * immediately.
         */
        const eyes = anaglyph ? [
          { key: 'L', tint: p.anaglyphLeft ?? '#ff2020', shift: [-eye[0], 0, -eye[1]] },
          { key: 'R', tint: p.anaglyphRight ?? '#20e0ff', shift: [eye[0], 0, eye[1]] },
        ] : [{ key: '', tint: undefined, shift: undefined }]
        return eyes.map((e) => (
        <LineLayer
          key={layer.id + e.key}
          tint={e.tint}
          shift={e.shift}
          layer={layer}
          weight={weight}
          dotWeight={style.weight}
          dotStep={style.dotStep}
          opacity={opacity}
          dash={dash}
          color={color}
          blending={anaglyph ? anaglyphBlend : blending}
          fillColor={fillColor}
          fillOpacity={fillOpacity}
          strokeOutside={strokeOutside}
          depthOcclusion={p.depthOcclusion}
          occlusionOpacity={p.occlusionOpacity}
          occlusionColor={p.occlusionColor}
          occlusionBias={p.occlusionBias}
          resolution={resolution}
          tilt={p.tilt}
          layerIndex={i}
          groundOccludes={!!(p.depthOcclusion && p.occludeBy === 'ground')}
          halo={halo ?? 0}
          haloDepth={haloDepth}
          ghostBand={ghostBand}
          strokeLift={layer.insideGround && !fillHides ? 0 : strokeLift}
        />
        ))
      })}
    </group>
  )
}
