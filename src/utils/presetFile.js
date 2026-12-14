/**
 * The look, written into the picture that the look produced.
 *
 * `Preset ⬇` has always been able to write the parameters out as JSON, and
 * almost nobody presses it before the interesting plate is already exported and
 * the panel has moved on. So the file that *does* get kept — the PNG somebody
 * posts, the SVG they hand to the plotter — carried no way back to the settings
 * that made it, and "how did you make this" had no answer but memory.
 *
 * The PNG writer already splices `tEXt` chunks for the OpenStreetMap credit,
 * with a CRC and a unit suite behind it. This module is the second thing to put
 * in beside it, and the reader that takes it out again.
 *
 * ── Three rules ──────────────────────────────────────────────────────────────
 * **A preset is a look, never a data set.** The same rule `savePreset` already
 * follows: no raster, no feature selections, no uploaded glyphs. What travels is
 * what would land correctly on somebody else's mountain.
 *
 * **The raster's filename never travels.** The README promises that your files
 * stay on your machine, and a plate posted to a forum is that file leaving by
 * another route — it would carry `Kaisergebirge-private-survey.tif` in a chunk
 * nobody thinks to look in. The payload below has no field for it, which is a
 * stronger guarantee than remembering to strip one.
 *
 * **The bytes are ASCII.** `tEXt` is Latin-1 and an XML comment must not contain
 * `--`, so the JSON is escaped to printable ASCII before it goes into either
 * container. A layer named in Greek would otherwise drop the whole chunk on the
 * floor, silently, because `textChunk` refuses what it cannot represent.
 */

/** The `tEXt` keyword, and the marker the SVG comment opens with. */
import { DRAW_MODE_IDS } from './drawModes'
import { softenInks } from './softInks'

export const PRESET_KEYWORD = 'erzberg:preset'

/**
 * The payload's own version, so a plate exported today opens in a later build.
 *
 * Bumped only when the *shape* changes in a way a reader has to know about.
 * Adding a parameter is not that: the loader merges what it finds over the
 * current defaults, so an old plate missing a field gets that field's default
 * rather than `undefined`, which is the same rule `withDefaults` follows for a
 * restored session.
 *
 * 2 is the true-bearing scale. Every azimuth in a format-1 payload is a quarter
 * turn from a compass, and `parsePreset` adds the 90° on the way in — which is
 * what lets a plate exported by v1.13 reopen looking exactly as it did.
 *
 * 3 is the true-degree slope and the bivariate aspect map. Both change what an
 * old plate looks like, so a payload before 3 gets both switched back to the
 * old reading (`migrateShading`).
 *
 * 5 is per-mode walls (`walls<Id>`, off for the marks on a new plate) and the
 * ground as an occluder. A payload before 5 keeps every mode hanging its walls
 * (`migrateOcclusion`).
 *
 * 4 is one Colour row for every mode. Pillars had its own `pillarInk` and
 * `pillarAboveInk`, and a payload before 4 has them moved onto each half's
 * colour source (`migratePillarInk`).
 *
 * 6 is the stroke depth bias, which keeps strokes on steep slopes at their full
 * width in front of a fill or the Ground occluder. A payload before 6 keeps the
 * old, thinner strokes (`migrateStrokeBias`).
 *
 * 7 is Waveform's limiter. Before, a sample that Detail pushed past the full
 * width was cut there, and a payload before 7 keeps that cut
 * (`migrateWaveformClip`).
 *
 * 8 is Riso's dot size and opacity. Before, the three separations ignored both
 * and drew at a size of 1 and full opacity, and a payload before 8 keeps that
 * (`migrateRisoDots`). Outrun's two pens had lost their styles the same way, and
 * a payload before 8 keeps the core it drew with and no halo
 * (`migrateOutrunPens`).
 *
 * 9 is Stipple's spacing below one grid cell and Riso's overprint. Before,
 * Stipple rounded its spacing to whole cells and the Riso inks drew with normal
 * blending, and a payload before 9 keeps both (`migrateScreens`).
 *
 * 10 is every ink drawn as picked. Before, line inks went through the
 * viewport's tone curve unless the plate switched Inks as picked on, and a
 * payload before 10 that did not has its inks rewritten as the curve drew them
 * (`softenInks`).
 *
 * 11 is Coral's growth with room. Before, every long edge split and every node
 * moved at every step, so the folds jammed into a solid mass in the middle,
 * and a payload before 11 keeps that growth (`migrateCoral`).
 *
 * 12 is mark spacing in plate pixels. Before, spacings and sizes were raster
 * pixels, so a raster over 1024 px drew many more, smaller marks than the
 * plate a look was made on, and a payload before 12 keeps that
 * (`migratePlateUnits`).
 */
export const PRESET_FORMAT = 12

/**
 * The sheet keys a bundled preset may carry in an optional `sheet` block: the
 * map elements and the legend. A tile applies style, particles and gradients
 * and leaves the view alone, so a look that is lettered like a survey sheet
 * states its marks here. A preset without the block puts back what the last
 * block replaced. See `sheetSwap`.
 */
const SHEET_KEY = /^(frame(ScaleBar|North|Mark|Magnetic|Title|Grid)|legend)/
export function presetSheet(sheet) {
  if (!sheet || typeof sheet !== 'object' || Array.isArray(sheet)) return null
  const out = Object.fromEntries(Object.entries(sheet).filter(([k]) => SHEET_KEY.test(k)))
  return Object.keys(out).length ? out : null
}

/**
 * The view patch for applying a preset's sheet block, and what to remember.
 *
 * `last` is what the previous preset's block set and what it replaced. Each
 * key that still holds the value that block set goes back to the value before
 * it, so a legend a preset turned on goes off with the next preset that does
 * not letter the sheet. A key you changed since keeps your value. Then the new
 * block, if any, applies on top, and its own `last` comes back.
 *
 * @param {object} view   the view as it is now
 * @param {object|null} last  `{ set, before }` from the previous call, or null
 * @param {object|null} sheet the new preset's `sheet` block, raw
 * @returns {{ patch: object, last: object|null }}
 */
export function sheetSwap(view, last, sheet) {
  const restore = {}
  for (const [k, v] of Object.entries(last?.set ?? {})) {
    if (view?.[k] === v) restore[k] = last.before[k]
  }
  const next = presetSheet(sheet)
  if (!next) return { patch: restore, last: null }
  const now = { ...view, ...restore }
  const before = Object.fromEntries(Object.keys(next).map((k) => [k, now[k]]))
  return { patch: { ...restore, ...next }, last: { set: next, before } }
}

/**
 * The soft inks, as exact inks, for a plate made before format 10. See
 * `softenInks`. A new object comes back.
 */
export function migrateInks(payload) {
  if (!payload || typeof payload !== 'object' || !payload.style || typeof payload.style !== 'object') return payload
  return softenInks(payload)
}

/**
 * Riso's dots as they drew, for a plate made before format 8.
 *
 * The separations are layers `Riso-A`, `Riso-B` and `Riso-C`, and until format
 * 8 nothing mapped them to `weightRiso` and `opacityRiso`. They drew at the
 * renderer's fallback, a size of 1 at full opacity, whatever the plate stored.
 * The default stored size is 3, so reading it now would triple every dot. An
 * older plate gets the values it drew with, in mode copies too, and they are
 * written over what it carries because what it carries never applied. A new
 * object comes back.
 */
export function migrateRisoDots(payload) {
  if (!payload || typeof payload !== 'object' || !payload.style || typeof payload.style !== 'object') return payload
  const style = { ...payload.style, weightRiso: 1, opacityRiso: 1 }
  if (Array.isArray(style.modeCopies)) {
    style.modeCopies = style.modeCopies.map((c) => (
      c?.mode === 'Riso' && c.values ? { ...c, values: { ...c.values, weightRiso: 1, opacityRiso: 1 } } : c))
  }
  return { ...payload, style }
}

/**
 * Coral as it grew, for a plate made before format 11.
 *
 * Coral split every long edge, crowded or not, and moved every node at every
 * step. An older plate gets `crowdCoral`, in mode copies too. The key did not
 * exist before, so it is written over whatever is there. A new object comes
 * back.
 */
export function migrateCoral(payload) {
  if (!payload || typeof payload !== 'object' || !payload.style || typeof payload.style !== 'object') return payload
  const style = { ...payload.style, crowdCoral: true }
  if (Array.isArray(style.modeCopies)) {
    style.modeCopies = style.modeCopies.map((c) => (
      c?.mode === 'Coral' && c.values ? { ...c, values: { ...c.values, crowdCoral: true } } : c))
  }
  return { ...payload, style }
}

/**
 * Mark spacing in raster pixels, for a plate made before format 12.
 *
 * One switch for every mode, so copies follow it. On a raster up to 1024 px
 * it changes nothing. A new object comes back.
 */
export function migratePlateUnits(payload) {
  if (!payload || typeof payload !== 'object' || !payload.style || typeof payload.style !== 'object') return payload
  return { ...payload, style: { ...payload.style, rasterPixelUnits: true } }
}

/**
 * Stipple and Riso as they drew, for a plate made before format 9.
 *
 * Stipple rounded its spacing to whole grid cells, and the Riso inks did not
 * multiply. An older plate gets `snapStipple` and no overprint, in mode copies
 * too. The two keys did not exist before, so they are written over whatever is
 * there. A new object comes back.
 */
export function migrateScreens(payload) {
  if (!payload || typeof payload !== 'object' || !payload.style || typeof payload.style !== 'object') return payload
  const old = { snapStipple: true, overprintRiso: false }
  const style = { ...payload.style, ...old }
  if (Array.isArray(style.modeCopies)) {
    style.modeCopies = style.modeCopies.map((c) => (
      c?.mode === 'Stipple' && c.values ? { ...c, values: { ...c.values, snapStipple: true } }
        : c?.mode === 'Riso' && c.values ? { ...c, values: { ...c.values, overprintRiso: false } } : c))
  }
  return { ...payload, style }
}

/**
 * Outrun as it drew, for a plate made before format 8.
 *
 * Nothing mapped the layers `Outrun-Core` and `Outrun-Glow` to their settings,
 * so both drew at the renderer's fallback, a solid size of 1 at full opacity,
 * with normal blending. The core drew last, over the halo on the same path, so
 * only the core showed. An older plate gets that core and a halo of opacity 0,
 * which adds no light, in mode copies too. A new object comes back.
 */
export function migrateOutrunPens(payload) {
  if (!payload || typeof payload !== 'object' || !payload.style || typeof payload.style !== 'object') return payload
  const old = { weightOutrun: 1, opacityOutrun: 1, dashOutrun: 'solid', glowOpacityOutrun: 0 }
  const style = { ...payload.style, ...old }
  if (Array.isArray(style.modeCopies)) {
    style.modeCopies = style.modeCopies.map((c) => (
      c?.mode === 'Outrun' && c.values ? { ...c, values: { ...c.values, ...old } } : c))
  }
  return { ...payload, style }
}

/**
 * The old depth test, for a plate made before format 6.
 *
 * Format 6 lifts each stroke toward the camera by its own width where the
 * terrain hides lines (`strokeDepthBias`), so the ground under a stroke's near
 * edge no longer shaves it on a steep slope. That widens every such stroke, by
 * about a third of the ink on a filled reference plate, so an older plate gets
 * 0 and draws as it did. Only a missing key is written; a new object comes back.
 */
export function migrateStrokeBias(payload) {
  if (!payload || typeof payload !== 'object' || !payload.style || typeof payload.style !== 'object') return payload
  if (payload.style.strokeDepthBias !== undefined) return payload
  return { ...payload, style: { ...payload.style, strokeDepthBias: 0 } }
}

/**
 * Waveform's cut at full width, for a plate made before format 7.
 *
 * Format 7 compresses a sharpened sample past the width. Before, it was cut, and a high Detail drew flat edges at full width. An older
 * plate keeps the cut (`clipWaveform`). Only a missing key is written, in mode
 * copies too; a new object comes back.
 */
export function migrateWaveformClip(payload) {
  if (!payload || typeof payload !== 'object' || !payload.style || typeof payload.style !== 'object') return payload
  const style = { ...payload.style }
  if (style.clipWaveform === undefined) style.clipWaveform = true
  if (Array.isArray(style.modeCopies)) {
    style.modeCopies = style.modeCopies.map((c) => (
      c?.mode === 'Waveform' && c.values && c.values.clipWaveform === undefined
        ? { ...c, values: { ...c.values, clipWaveform: true } } : c))
  }
  return { ...payload, style }
}

/**
 * Occlusion as it was, for a plate made before format 5.
 *
 * Format 5 let a mode stop hanging walls under its strokes (`walls<Id>`, off
 * for the marks by default) and added the ground as an occluder (`occludeBy`).
 * An older plate hid lines with every mode's walls, so it gets the classic model
 * with every mode's walls on — and renders as it did, except that no wall now
 * stands in the air above the ground. Only a key the
 * payload does not already carry is written; mode copies get their own mode's
 * key. A new object comes back, as `migrateShading` explains.
 */
export function migrateOcclusion(payload) {
  if (!payload || typeof payload !== 'object' || !payload.style || typeof payload.style !== 'object') return payload
  const style = { ...payload.style }
  if (style.occludeBy === undefined) style.occludeBy = 'lines'
  for (const id of DRAW_MODE_IDS) if (style[`walls${id}`] === undefined) style[`walls${id}`] = true
  if (Array.isArray(style.modeCopies)) {
    style.modeCopies = style.modeCopies.map((c) => {
      if (!c?.values || !c.mode || c.values[`walls${c.mode}`] !== undefined) return c
      return { ...c, values: { ...c.values, [`walls${c.mode}`]: true } }
    })
  }
  return { ...payload, style }
}

/*
 * Waveform's Place and Sides buttons wrote their labels, not their values,
 * up to v1.58.1: `on line`, `mirrored` and `one side`. The builder knew none of
 * them, so `on line` drew a column and both Sides drew mirrored.
 */
const WAVEFORM_VALUES = { 'on line': 'line', mirrored: 'both', 'one side': 'one' }

/**
 * Those labels, as the values they were meant to be. Not tied to a format:
 * the values are wrong in any file that has them, and a file without them is
 * returned as it is.
 */
export function repairWaveform(payload) {
  if (!payload || typeof payload !== 'object' || !payload.style || typeof payload.style !== 'object') return payload
  const fix = (values) => {
    let out = values
    for (const k of ['placeWaveform', 'sidesWaveform']) {
      const v = WAVEFORM_VALUES[values?.[k]]
      if (v) out = { ...out, [k]: v }
    }
    return out
  }
  const style = fix(payload.style)
  const copies = Array.isArray(style.modeCopies)
    ? style.modeCopies.map((c) => {
      const values = c?.values && fix(c.values)
      return values && values !== c.values ? { ...c, values } : c
    }) : null
  if (style === payload.style && (!copies || copies.every((c, i) => c === style.modeCopies[i]))) return payload
  return { ...payload, style: copies ? { ...style, modeCopies: copies } : style }
}

/**
 * Pillars' own ink rows, onto the Colour row every mode has.
 *
 * `class` or `plate` on a half becomes that half's source, with the switch on.
 * It wins over a gradient source the half also had, as the old ink row did.
 * `line` is what the source already falls back to, so it only drops the key.
 * Mode copies carry the same keys in their values, so they are moved too.
 */
export function migratePillarInk(payload) {
  if (!payload || typeof payload !== 'object' || !payload.style || typeof payload.style !== 'object') return payload
  const move = (values) => {
    if (!values || (values.pillarInk === undefined && values.pillarAboveInk === undefined)) return values
    const out = { ...values }
    for (const [ink, half] of [['pillarInk', 'Pillars'], ['pillarAboveInk', 'PillarsAbove']]) {
      if (out[ink] === 'class' || out[ink] === 'plate') {
        out[`hypso${half}`] = true
        out[`hypsoMode${half}`] = out[ink]
      }
      delete out[ink]
    }
    return out
  }
  const style = move(payload.style)
  if (Array.isArray(style.modeCopies)) {
    style.modeCopies = style.modeCopies.map((c) => (c?.values ? { ...c, values: move(c.values) } : c))
  }
  return { ...payload, style }
}

/**
 * Keep an old plate's Slope Shading and Aspect Map as they were.
 *
 * Slope Shading used to colour by 1 − n.y of the normal as drawn, and the Aspect
 * Map drew full hue on flat ground. v1.39.0 reads true degrees and fades the hue
 * on flat ground, and a plate made before that would open looking different:
 * measured on the bundled Iron Oxide, a light scatter of red became a solid
 * slab. Setting the two switches off gives the old shader branch, exactly.
 *
 * Only a key the payload does not already carry is written, and a new object
 * comes back, for the reasons `migrateAzimuths` gives.
 */
export function migrateShading(payload) {
  if (!payload || typeof payload !== 'object' || !payload.style || typeof payload.style !== 'object') return payload
  const style = { ...payload.style }
  if (style.slopeShadeTrue === undefined) style.slopeShadeTrue = false
  if (style.aspectMapBivariate === undefined) style.aspectMapBivariate = false
  return { ...payload, style }
}

/**
 * The azimuths that gained 90° when the light became a true bearing.
 *
 * `tanakaSunAzimuth` is deliberately absent. It was built as `(sin, −cos)` from
 * the day it was written — a true bearing already — while everything else was a
 * quarter turn from one, so the same 315° lit Tanaka from the north-west and the
 * hillshade from the north-east. Migrating it too would have been the one edit
 * that changed a picture.
 */
export const MIGRATED_AZIMUTHS = [
  'hillshadeAzimuth', 'sunAzimuthIso', 'sunAzimuthEngrave',
  'azimuthRiso', 'azimuthShed', 'azimuthFlashbulb', 'azimuthHalation',
]

/**
 * Bring a payload written before v1.14.0 up to the true-bearing scale.
 *
 * Adding 90 leaves every plate rendering exactly as it did: the light vector
 * changed from `(cos a, sin alt, sin a)` to `(sin b, sin alt, −cos b)`, and
 * `sin(a + 90) = cos a`, so the two agree precisely when `b = a + 90`. Only the
 * number changes, and it changes into one that is true.
 *
 * Returns a new object. A preset is applied by spreading it over live state, and
 * mutating the caller's copy would migrate a bundled preset twice if it were
 * ever applied twice.
 */
export function migrateAzimuths(payload) {
  if (!payload || typeof payload !== 'object') return payload
  const out = { ...payload }
  for (const group of ['style', 'terrain', 'points', 'view']) {
    const src = out[group]
    if (!src || typeof src !== 'object') continue
    let touched = false
    const next = { ...src }
    for (const key of MIGRATED_AZIMUTHS) {
      if (typeof next[key] === 'number') {
        next[key] = (((next[key] + 90) % 360) + 360) % 360
        touched = true
      }
    }
    if (touched) out[group] = next
  }
  return out
}

/**
 * The look, as a plain object.
 *
 * One description of the shape, shared by the JSON file and the two exports, so
 * they cannot drift into carrying different things. `savePreset` in App.jsx adds
 * `heightmapDataURL` on top of this for the JSON case only — a whole raster as
 * base64 is right in a file somebody chose to save and wrong in every plate.
 */
export function buildPreset({
  terrain, style, points, view, gradientStops, bgGradientStops, vectorLayers = [],
} = {}) {
  const out = {
    format: PRESET_FORMAT, app: 'erzberg',
    terrain, style, points, view, gradientStops, bgGradientStops,
  }
  // Vector layer *style* travels; the coordinates do not. Identity fields, the
  // feature selection and any uploaded glyph are stripped for the reasons
  // `savePreset` sets out at length — they are data about one fetch, and they
  // mean nothing against the next one.
  if (vectorLayers.length) {
    out.vectorStyles = vectorLayers.map(
      ({ id: _id, sourceId: _s, count: _c, hidden: _h, iconCustom: _ic, ...rest }) =>
        (rest.icon === 'custom' ? { ...rest, icon: null } : rest))
    out.vectorStackOrder = true
  }
  return out
}

/**
 * The payload as one line of printable ASCII.
 *
 * `\uXXXX` for anything above `~`, which JSON accepts inside a string and both
 * containers accept anywhere. JSON.stringify has already escaped everything
 * below 0x20, so what is left is exactly the characters Latin-1 cannot carry
 * plus DEL.
 */
export function presetToText(payload) {
  return JSON.stringify(payload).replace(/[^\x20-\x7E]/g,
    (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))
}

/**
 * The comment an SVG carries, and the pattern that finds it again.
 *
 * An SVG is a text file somebody opens in an editor, so this is the legible
 * half of the feature — the preset is right there above the first `<g>`, and a
 * plotter still never draws it because a comment is not a mark.
 *
 * `--` cannot appear inside an XML comment. In valid JSON two minus signs in a
 * row can only occur *inside* a string — nothing in the grammar puts two
 * outside one — so escaping every `-` that is followed by another to `-`
 * is both safe and reversible by the parser itself. A run of any length works:
 * each minus but the last is rewritten.
 */
export function presetComment(payload) {
  const text = presetToText(payload).replace(/-(?=-)/g, '\\u002d')
  return `<!-- ${PRESET_KEYWORD} ${text} -->`
}

/**
 * Parse and sanity-check one preset string.
 *
 * Returns the payload, or null. Null is the only failure mode on purpose: every
 * caller here is reading a file the user chose, and the answer that matters is
 * "is there a look in this or not".
 */
export function parsePreset(text) {
  if (!text) return null
  try {
    const d = JSON.parse(text)
    if (!d || typeof d !== 'object' || Array.isArray(d)) return null
    // A preset from before this module existed has no `format` and is still a
    // preset — `Preset ⬇` wrote the same six fields. So the test is whether it
    // holds any of them, not whether it announces itself.
    const FIELDS = ['terrain', 'style', 'points', 'view', 'gradientStops', 'bgGradientStops']
    if (!FIELDS.some((f) => d[f] != null)) return null
    /*
     * Anything without a format is older than the true-bearing scale.
     *
     * That covers the JSON `Preset ⬇` wrote before the field existed, and it
     * covers every plate v1.13.x embedded — those carry `format: 1`. The
     * bundled presets in `public/presets` never reach here: the app fetches and
     * applies them directly, and they were migrated on disk, so a second pass
     * would turn their light a further quarter.
     */
    const f = d.format ?? 1
    const bearings = f < 2 ? migrateAzimuths(d) : d
    const shading = f < 3 ? migrateShading(bearings) : bearings
    const inks = f < 4 ? migratePillarInk(shading) : shading
    const walls = f < 5 ? migrateOcclusion(inks) : inks
    const bias = f < 6 ? migrateStrokeBias(walls) : walls
    const wave = f < 7 ? migrateWaveformClip(bias) : bias
    const pens = f < 8 ? migrateOutrunPens(migrateRisoDots(wave)) : wave
    const screens = f < 9 ? migrateScreens(pens) : pens
    const inked = f < 10 ? migrateInks(screens) : screens
    const coral = f < 11 ? migrateCoral(inked) : inked
    return repairWaveform(f < 12 ? migratePlateUnits(coral) : coral)
  } catch {
    return null
  }
}

/**
 * The preset inside an exported SVG, or null.
 *
 * Non-greedy to the first `-->`, which the escaping above guarantees is the end
 * of this comment rather than something inside it.
 */
export function readSvgPreset(svg) {
  const m = String(svg ?? '').match(
    new RegExp(`<!--\\s*${PRESET_KEYWORD}\\s+([\\s\\S]*?)-->`))
  return m ? parsePreset(m[1].trim()) : null
}

/**
 * The preset inside an exported PNG, or null.
 *
 * Walks the chunk list rather than searching the bytes for the keyword: a
 * compressed `IDAT` can contain any byte sequence at all, and a substring search
 * would happily find the keyword in the middle of the image data and then read
 * megabytes of pixels as JSON.
 *
 * Every malformed length, every truncated buffer and every unreadable chunk ends
 * the walk instead of throwing. This runs on whatever file the user picked.
 */
export function readPngPreset(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
  const SIG = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]
  if (bytes.length < 8 + 12 || SIG.some((b, i) => bytes[i] !== b)) return null

  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let i = 8
  while (i + 12 <= bytes.length) {
    const len = dv.getUint32(i)
    if (!Number.isFinite(len) || i + 12 + len > bytes.length) return null
    const type = String.fromCharCode(bytes[i + 4], bytes[i + 5], bytes[i + 6], bytes[i + 7])
    if (type === 'IEND') return null
    if (type === 'tEXt') {
      const data = bytes.subarray(i + 8, i + 8 + len)
      const z = data.indexOf(0)
      if (z > 0) {
        let keyword = ''
        for (let k = 0; k < z; k++) keyword += String.fromCharCode(data[k])
        if (keyword === PRESET_KEYWORD) {
          let text = ''
          for (let k = z + 1; k < data.length; k++) text += String.fromCharCode(data[k])
          return parsePreset(text)
        }
      }
    }
    i += 12 + len
  }
  return null
}

/**
 * The preset inside whichever of the three files this is, or null.
 *
 * The extension decides how to read it, because the three containers need three
 * different reads — bytes for the PNG, text for the other two — and a File is
 * happy to give either. Anything the browser has not named `.png` or `.svg` is
 * tried as JSON, which is what `Preset ⬇` writes and what somebody renaming a
 * preset to `.txt` still deserves to have work.
 */
export async function readPresetFile(file) {
  const name = (file?.name ?? '').toLowerCase()
  if (name.endsWith('.png')) return readPngPreset(await file.arrayBuffer())
  if (name.endsWith('.svg')) return readSvgPreset(await file.text())
  return parsePreset(await file.text())
}
