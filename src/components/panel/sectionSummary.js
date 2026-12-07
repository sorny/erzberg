/**
 * What each panel section says about itself while it is shut.
 *
 * A closed section used to say its name and nothing else, so a tidy panel was a
 * blind one: fifty headers, and the only way to learn that Hillshade was lit at
 * 315° was to open it. Every one of these strings is read off the same state the
 * section's own controls are bound to, so the header and the controls cannot
 * disagree — there is no second copy of anything here.
 *
 * A leaf module beside `sectionTerms.js`, and for the same reasons. It is an
 * index over the panel rather than part of a component, and `panel.spec.js`
 * asserts it against `SECTION_TERMS` in both directions, which it can only do
 * cheaply if importing the index does not drag React and three.js in behind it.
 *
 * ── Three conventions ────────────────────────────────────────────────────────
 * **Off is a dash.** `—`, never the word. The eye skips a dash and lands on the
 * values, which is what turns fifty rows into the handful that are doing
 * something. Spelling it out makes every idle section as loud as a working one.
 *
 * **One fact, two at most.** A header has room for roughly fourteen characters
 * beside a short title and about three beside a long one. A fact too many does
 * not truncate gracefully — it pushes the section's own name out of view, and
 * `MODE: CROSSHA…` costs more than the value it bought. Where the value had to
 * lose its label to fit, the label comes back on hover as `hint`.
 *
 * **Silence means there is nothing to report.** Export, Analysis and Hydraulic
 * Erosion are actions, not settings: they hold no state that survives being
 * closed, so they are absent from the map below and their headers stay bare. A
 * dash there would claim they were switched off, which is a different thing.
 */

import { formatClock } from '../../utils/solar'
import { PAPERS } from '../../utils/frame'

// ── Formatters ───────────────────────────────────────────────────────────────
/** The panel writes 4 as `4` and 0.5 as `0.5`, never as `4.0`. */
const num = (v) => (Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100))
const pct = (v) => `${Math.round((v ?? 0) * 100)}%`
const deg = (v) => `${Math.round(v ?? 0)}°`
const OFF = '—'

/** `on ? value : OFF`, so the call sites below read as one line each. */
const when = (on, value) => (on ? value : OFF)

/**
 * A sheet's name, short enough for a header.
 *
 * Derived from the one table rather than copied: `ISO A / B / C` is the picker's
 * label and every A size draws the same rectangle, so the first term names the
 * shape and the rest is the picker explaining itself. A second table of short
 * names here would be a copy that drifts the first time a paper is added.
 */
const paperName = (id) => (PAPERS[id]?.label ?? 'custom').split('/')[0].trim()

/**
 * The draw modes, in panel order.
 *
 * Exported, because it is the only place that order is written down and the
 * Draw Modes index has to agree with the list of sections below it — a grid
 * whose fourth tile is not the fourth section is a grid you cannot trust.
 *
 * Each is a title, the `style` key that switches it on, and the one parameter
 * that says most about what it is drawing — as a bare number, plus the label it
 * carries inside the section.
 *
 * The number is bare because a mode's title is already long: `MODE: CROSSHATCH`
 * fills most of a 244 px header on its own, and `every 10` beside it truncated
 * the section's own name to `MODE: CROSSHA…`. Two characters do not. Read down
 * the column the bare numbers are unambiguous enough — every row is the same
 * kind of thing, that mode's own dial — and the label comes back on hover, which
 * is what `hint` is for.
 */
export const PANEL_MODES = [
  ['Mode: Lines',          'enabledLines',     'Spacing',   (s) => num(s.spacingLines)],
  ['Mode: Crosshatch',     'enabledCross',     'Spacing',   (s) => num(s.spacingCross)],
  ['Mode: Pillars',        'enabledPillars',   'Spacing',   (s) => num(s.spacingPillars)],
  ['Mode: Contours',       'enabledContours',  'Interval',  (s) => num(s.intervalContours)],
  ['Mode: Hachure',        'enabledHachure',   'Spacing',   (s) => num(s.spacingHachure)],
  ['Mode: Flow Lines',           'enabledFlow',      'Spacing',   (s) => num(s.spacingFlow)],
  ['Mode: Network',        'enabledDag',       'Min order', (s) => num(s.thresholdDag)],
  ['Mode: Pencil',         'enabledPencil',    'Spacing',   (s) => num(s.spacingPencil)],
  ['Mode: Ridges',          'enabledRidge',     'Spacing',   (s) => num(s.spacingRidge)],
  ['Mode: Valleys',         'enabledValley',    'Spacing',   (s) => num(s.spacingValley)],
  ['Mode: Stipple Dots',   'enabledStipple',   'Spacing',   (s) => num(s.spacingStipple)],
  ['Mode: Isophotes',      'enabledIso',       'Levels',    (s) => num(s.levelsIso)],
  ['Mode: Engraving',      'enabledEngrave',   'Spacing',   (s) => num(s.spacingEngrave)],
  ['Mode: Curvature',      'enabledCurv',      'Spacing',   (s) => num(s.spacingCurv)],
  ['Mode: Rock & Scree',   'enabledSwiss',     'Spacing',   (s) => num(s.spacingSwiss)],
  ['Mode: Bitplane',       'enabledBitplane',  'Tiers',     (s) => num(s.tiersBitplane)],
  ['Mode: Indexed',        'enabledIndexed',   'Tiers',     (s) => num(s.tiersIndexed)],
  ['Mode: Outrun',         'enabledOutrun',    'Levels',    (s) => num(s.levelsOutrun)],
  // Riso and Mineral are separations rather than one mark: the ink count is the
  // fact, and the algorithm fixes it rather than a slider. Both titles are short
  // enough to carry the word — Watershed's is not, which is why it takes the
  // bare number the rest of the modes take. Measured: with the word, its header
  // truncated its own name by 4 px.
  ['Mode: Riso',           'enabledRiso',      'Inks',      () => '3 inks'],
  ['Mode: Mineral',        'enabledMineral',   'Inks',      () => '5 inks'],
  ['Mode: Landforms',      'enabledLandform',  'Search',    (s) => `${Math.round(s.searchLandform ?? 300)} m`],
  // The ink *source*, not a count: how many inks this mode lays down is a fact
  // about the loaded plate rather than about any setting, so the number would
  // read as a control that is not there. What the shut header can usefully say
  // is which of the two the layer is drawing.
  ['Mode: Land Cover',     'enabledCover',     'Ink',       (s) => (s.sourceCover === 'class' ? 'classes' : 'plate')],
  ['Mode: Watershed',      'enabledShed',      'Inks',      (s) => num(s.inksShed)],
  ['Mode: Flashbulb',      'enabledFlashbulb', 'Azimuth',   (s) => deg(s.azimuthFlashbulb)],
  ['Mode: Halation',       'enabledHalation',  'Azimuth',   (s) => deg(s.azimuthHalation)],
  ['Mode: Fall Line',      'enabledFallLine',  'Spacing',   (s) => num(s.spacingFallLine)],
  ['Mode: Berms',          'enabledBerm',      'Spacing',   (s) => num(s.spacingBerm)],
  ['Mode: Air',            'enabledAir',       'Spacing',   (s) => num(s.spacingAir)],
  ['Mode: Race Line',      'enabledRaceLine',  'Fan',       (s) => num(s.fanRaceLine)],
  // The hour, because that is what the line is about — every other mode's one
  // fact is a setting and this one's is a moment. Bare, like the rest: a clock
  // reading is five characters and `MODE: SHADOW LINE` cannot spare them. The
  // hover says `Time 15`, and 15 is three in the afternoon.
  ['Mode: Shadow Line',    'enabledShadowLine', 'Time',     (s) => num(s.hourShadowLine)],
  // The period, not a dial. Every other mode's one fact is a number it was set
  // to; this one's is *what it measured* — a year or a date — and the hour marks
  // it draws at are chosen by the field rather than by a slider.
  ['Mode: Sun Hours',      'enabledSunHours',  'Period',    (s) => (s.periodSunHours === 'day' ? 'a day' : 'a year')],
  ['Mode: Crossings',      'enabledZeroCross', 'Spacing',   (s) => num(s.spacingZeroCross)],
  ['Mode: Sprite Blocks',  'enabledSprite',    'Tiers',     (s) => num(s.tiersSprite)],
  ['Mode: Reticulation',   'enabledRetic',     'Cells',     (s) => num(s.cellRetic)],
  ['Mode: Single Line',    'enabledTsp',       'Points',    (s) => num(s.countTsp)],
  ['Mode: Shadow Hatch',   'enabledShadowHatch', 'Sun',     (s) => deg(s.altitudeShadowHatch)],
  ['Mode: Isochrones',     'enabledIsochrone', 'Every',     (s) => `${num(s.intervalIsochrone)}′`],
  ['Mode: Truchet',        'enabledTruchet',   'Tile',      (s) => num(s.spacingTruchet)],
  ['Mode: Viewshed',       'enabledViewshed',  'Eye',       (s) => `${num(s.eyeViewshed)} m`],
  ['Mode: Route',          'enabledRoute',     'Steep',     (s) => deg(s.steepRoute)],
  ['Mode: Panorama',       'enabledPanorama',  'Eye',       (s) => `${num(s.eyePanorama)} m`],
  ['Mode: Bedding',        'enabledBedding',   'Dip',       (s) => deg(s.dipBedding)],
  ['Mode: Slope Classes',  'enabledSlopeClass', 'From',     (s) => deg(s.lowSlopeClass)],
  ['Mode: Wind',           'enabledWind',      'From',      (s) => deg(s.azimuthWind)],
  ['Mode: Runout',         'enabledRunout',    'Reach',     (s) => deg(s.reachRunout)],
  ['Mode: Map Grid',       'enabledMapGrid',   'Every',     (s) => ((s.intervalMapGrid ?? 1000) >= 1000 ? `${(s.intervalMapGrid ?? 1000) / 1000} km` : `${s.intervalMapGrid} m`)],
  ['Mode: Line Printer',   'enabledPrinter',   'Classes',   (s) => num(s.classesPrinter)],
  ['Mode: Stems',          'enabledStems',     'From',      (s) => s.datumStems ?? 'mean'],
  ['Mode: Hair',           'enabledHair',      'Length',    (s) => num(s.lengthHair)],
  ['Mode: Waveform',       'enabledWaveform',  'Line',      (s) => s.lineWaveform ?? 'summit'],
  ['Mode: Profile Sheet',  'enabledProfileSheet', 'Plot',   (s) => s.valueProfileSheet ?? 'change'],
  ['Mode: Swath Profile',  'enabledSwathProfile', 'Width',  (s) => `${Math.round((s.widthSwathProfile ?? 1) * 100)}%`],
  ['Mode: Hypsometry',     'enabledHypsometry',   'Bins',   (s) => String(s.binsHypsometry ?? 20)],
  ['Mode: Aspect Rose',    'enabledAspectRose',   'Sectors', (s) => String(s.sectorsAspectRose ?? 36)],
  ['Mode: Stereonet',      'enabledStereonet',    'Poles',  (s) => (s.polesStereonet === false ? 'off' : 'on')],
  ['Mode: Venation',       'enabledVenation',  'Roots',     (s) => num(s.rootsVenation)],
  ['Mode: Geodesic Fan',   'enabledGeodesic',  'Rays',      (s) => num(s.raysGeodesic)],
  ['Mode: Radar',          'enabledRadar',     'Look',      (s) => deg(s.azimuthRadar)],
  ['Mode: Spines',         'enabledSpines',    'Levels',    (s) => num(s.levelsSpines)],
  ['Mode: Coral',          'enabledCoral',     'Gap',       (s) => num(s.spacingCoral)],
  ['Mode: Glacier',        'enabledGlacier',   'Snowline',  (s) => `${Math.round((s.snowlineGlacier ?? 0.7) * 100)}%`],
  ['Mode: Tree Line',      'enabledTreeLine',  'Tree line', (s) => `${Math.round((s.treelineTreeLine ?? 0.7) * 100)}%`],
  ['Mode: Constellation',  'enabledConstellation', 'Stars', (s) => num(s.countConstellation)],
  ['Mode: Weather Fronts', 'enabledFronts',    'Fronts',    (s) => num(s.levelsFronts)],
  ['Mode: Tally',          'enabledTally',     'Most',      (s) => num(s.maxTally)],
  ['Mode: Orographic Rain', 'enabledRain',     'Wind',      (s) => deg(s.azimuthRain)],
  ['Mode: Sand Ripples',   'enabledRipples',   'Wind',      (s) => deg(s.azimuthRipples)],
  ['Mode: Hoarfrost',      'enabledHoarfrost', 'Crystals',  (s) => num(s.countHoarfrost)],
  ['Mode: Sediment',       'enabledSediment',  'Spacing',   (s) => num(s.spacingSediment)],
  ['Mode: Cross-Stitch',   'enabledStitch',    'Cell',      (s) => num(s.cellStitch)],
  ['Mode: TIN Facets',     'enabledTin',       'Points',    (s) => num(s.countTin)],
  ['Mode: Roughness Mesh', 'enabledRugged',    'Points',    (s) => num(s.countRugged)],
  ['Mode: Light Shafts',   'enabledShafts',    'Sun',       (s) => `${deg(s.azimuthShafts)} · ${deg(s.altitudeShafts)}`],
  ['Mode: Wiggle Traces',  'enabledWiggle',    'Gain',      (s) => num(s.gainWiggle)],
  ['Mode: Summit Envelope', 'enabledEnvelope', 'Span',      (s) => num(s.spanEnvelope)],
  ['Mode: Loxodromes',     'enabledLoxo',      'Angle',     (s) => (s.holdLoxo === 'grade' ? `${num(s.gradeLoxo)} %` : deg(s.angleLoxo))],
  ['Mode: Breaklines',     'enabledBreaks',    'Keep',      (s) => `${Math.round((s.keepBreaks ?? 0.5) * 100)}%`],
  ['Mode: Surface Network', 'enabledMorse',    'Blur',      (s) => num(s.radiusMorse)],
  ['Mode: Flow Time',      'enabledFlowTime',  'Lines',     (s) => num(s.levelsFlowTime)],
  ['Mode: Louvres',        'enabledLouvre',    'Pitch',     (s) => num(s.pitchLouvre)],
  ['Mode: Prominence',     'enabledProm',      'Min',       (s) => `${Math.round((s.minProminenceProm ?? 0.02) * 1000) / 10}%`],
]

/**
 * The plate, in one line, for the top of the panel.
 *
 * The section readouts answer "what is this control set to". This answers the
 * question above them: *what am I looking at*. Thirty-four draw modes compose
 * freely and nothing on screen ever said how many were drawing — you counted
 * green dots down 2 282 px of scroll, or you did not know.
 *
 * The ink count is the one a plotter user actually needs, so it counts pens and
 * not settings. Most modes carry a single `color*`, and a set of those is what
 * they need between them — two modes in the same black are one pen. A few are
 * separations and carry a lettered set instead, and where a mode has both, only
 * the lettered ones reach the geometry: `geometryBuilders` is handed
 * `colorAMineral`…`colorEMineral` and never `colorMineral`, so counting the
 * base as a sixth pen would be counting a value nothing draws with.
 *
 * Watershed is the exception to all of it. It generates one ink per basin while
 * the geometry is built, so there is nothing here to name and `inksShed` is the
 * count itself.
 *
 * @returns {{marks: number, inks: number, layers: number, text: number}}
 */
export function buildPlateLine({ style = {}, vectorLayers = [], textLayers = [], coverClasses = 0 } = {}) {
  const inks = new Set()
  let marks = 0
  let generated = 0
  for (const [, key] of PANEL_MODES) {
    if (!style[key]) continue
    marks++
    // The suffix on `enabled*` is the suffix on `color*`, which is what makes
    // this a lookup rather than a second table to keep in step.
    const suffix = key.slice('enabled'.length)
    if (suffix === 'Shed') { generated += style.inksShed ?? 0; continue }
    // Land cover inks one colour per class, and how many classes there are is a
    // fact about the loaded plate rather than about any setting here — so it is
    // counted the way Watershed's basins are, from the data rather than from a
    // `color*` key that does not exist.
    if (suffix === 'Cover') { generated += coverClasses; continue }
    // Landforms inks ten shapes, lettered A to J.
    if (suffix === 'Landform') { generated += 10; continue }
    const lettered = ['A', 'B', 'C', 'D', 'E']
      .map((l) => style[`color${l}${suffix}`]).filter(Boolean)
    const used = lettered.length ? lettered : [style[`color${suffix}`]].filter(Boolean)
    for (const ink of used) inks.add(String(ink).toLowerCase())
  }
  return {
    marks,
    inks: inks.size + generated,
    layers: vectorLayers.filter((l) => l.visible !== false).length,
    text: textLayers.length,
  }
}

/**
 * The sections that say nothing, and why each one is silent.
 *
 * Export, Analysis, Hydraulic Erosion and Fetch are actions rather than
 * settings: they hold nothing that survives being closed. Presets is the one deliberate
 * omission — the applied style already has a permanent line at the top of the
 * panel, above the filter, and a header that repeats it costs a row and adds no
 * fact.
 *
 * Exported because `panel.spec.js` checks this file against `SECTION_TERMS` in
 * both directions. Without the list, "every section has a summary" could only be
 * asserted by hard-coding a number, which is what went stale last time.
 */
export const SECTIONS_WITHOUT_SUMMARY = ['Presets', 'Hydraulic Erosion', 'Export', 'Analysis', 'Fetch',
  // Extent is the one that is silent for the opposite reason to the rest.
  // They hold actions and so have no state worth a line; it is nothing but
  // state, and every word of it is already on screen when the section is
  // open. A summary would repeat the section.
  'Extent']

/**
 * Build the whole map, keyed by section title.
 *
 * One object per render of the panel rather than a closure per section: the
 * `Section` component reads its own line out of the filter context by title, the
 * same way it already reads its search terms, so none of the fifty call sites
 * has to pass anything.
 *
 * @param {object} src              everything the summaries read
 * @param {object} src.terrain      TERRAIN_DEF-shaped params
 * @param {object} src.style        STYLE_DEF-shaped params
 * @param {object} src.view         VIEW_DEF-shaped params
 * @param {object} src.points       POINTS_DEF-shaped params
 * @param {number} src.zoomPercent  the zoom the View section itself displays
 * @param {Array}  src.vectorLayers vector layer records
 * @param {Array}  src.textLayers   text layer records
 * @param {object} src.soundscape   the soundscape hook's state
 * @returns {Record<string, string | {text: string, hint: string}>}
 *   title → what that section says while shut, and for the draw modes the label
 *   the number lost, which `Section` hangs on the readout as a tooltip
 */
export function buildSectionSummaries({
  terrain = {}, style = {}, view = {}, points = {},
  zoomPercent = 100, vectorLayers = [], textLayers = [], soundscape = null,
  cover = null, imagery = null, masks = [],
} = {}) {
  const out = {}

  // ── Source ────────────────────────────────────────────────────────────────
  // Raw terrain view replaces the resolution rather than joining it: it bypasses
  // every draw mode, so the stride it would have used is not what you are
  // looking at.
  out['Shape'] = view.showRawTerrain
    ? 'raw'
    : `res ${num(terrain.resolution ?? 1)}` +
      (terrain.elevScale ? ` · ${terrain.elevScale > 0 ? '+' : ''}${terrain.elevScale.toFixed(1)}` : '')
  out['Levels'] = `${Math.round(terrain.blackPoint ?? 0)} – ${Math.round(terrain.whitePoint ?? 255)}`
  out['Soundscapes'] = soundscape?.fileName
    ? (soundscape.active ? 'playing' : 'loaded')
    : OFF
  // The class count, not the plate's name: the name is a place and the header
  // already sits under a raster loaded from that same place, whereas how many
  // materials the ground was cut into is the fact every mask below depends on.
  // The date, not the switch: which scene you are looking at is the fact that
  // changes between two fetches, and the drape has its own dot on the header.
  out['Imagery'] = imagery ? (imagery.date ?? 'band') : OFF
  out['Masks'] = masks.length ? `${masks.length} drawn` : OFF
  out['Land Cover Data'] = cover?.classes?.length
    ? `${cover.classes.length} classes`
    : OFF

  // ── Surface ───────────────────────────────────────────────────────────────
  // A list of what is switched on, not a count: two of these are visually
  // nothing alike, and "2 on" would not tell you which two.
  const surface = []
  if (style.showFill) surface.push(style.fillHypsometric ? 'hypso' : 'fill')
  if (style.showMesh) surface.push('mesh')
  out['Terrain Style'] = surface.length ? surface.join(' · ') : OFF

  // Three ways to be lit, and the first fact says which. Multi-direction has no
  // azimuth at all; the almanac has one but it is computed, so the *hour* is the
  // setting a user changed and the azimuth is its consequence. The second fact
  // stays opacity in all three, which is what keeps the four shading rows
  // readable down the column.
  out['Hillshade'] = when(style.showHillshade,
    style.hillshadeMultiDir
      ? `multi · ${pct(style.hillshadeOpacity)}`
      : style.hillshadeAlmanac
        ? `${formatClock(style.hillshadeHour)} · ${pct(style.hillshadeOpacity)}`
        : `${deg(style.hillshadeAzimuth)} · ${pct(style.hillshadeOpacity)}`)
  out['Slope Shading'] = when(style.showSlopeShade, pct(style.slopeShadeOpacity))
  out['Water Fill']    = when(style.showWaterFill,  `level ${pct(style.waterLevel)}`)
  out['Aspect Map']    = when(style.showAspectMap,  pct(style.aspectMapOpacity))
  out['Local Relief']  = when(style.showLocalRelief, `${num(style.localReliefRadius)} · ${pct(style.localReliefOpacity)}`)
  out['Curvature Shading'] = when(style.showCurvShade, `${num(style.curvShadeRadius)} · ${pct(style.curvShadeOpacity)}`)
  out['Openness']      = when(style.showOpenness, `${style.opennessRed !== false ? 'red' : 'grey'} · ${pct(style.opennessOpacity)}`)
  out['Texture Shading'] = when(style.showTexShade, `α ${(style.texShadeDetail ?? 0.8).toFixed(2)} · ${pct(style.texShadeOpacity)}`)
  out['Aerial Perspective'] = when(style.showAerial, pct(style.aerialStrength))
  out['Wetness']       = when(style.showWetness, pct(style.wetnessOpacity))
  out['Sun Hours Tint']      = when(style.showSunTint, `${style.sunTintPeriod === 'day' ? 'one day' : 'a year'} · ${pct(style.sunTintOpacity)}`)

  // ── Marks ─────────────────────────────────────────────────────────────────
  // The index says how many of the forty are drawing. It is the one header
  // whose readout is about the sections under it rather than about itself.
  out['Draw Modes'] = `${PANEL_MODES.filter(([, k]) => style[k]).length} of ${PANEL_MODES.length}`
  for (const [title, key, label, fact] of PANEL_MODES) {
    out[title] = style[key]
      ? { text: fact(style), hint: `${label} ${fact(style)}` }
      : OFF
  }

  // ── Overlay ───────────────────────────────────────────────────────────────
  const vis = vectorLayers.filter((l) => l.visible !== false).length
  out['Vector Layers'] = vectorLayers.length
    ? `${vis} of ${vectorLayers.length}`
    : OFF
  out['Text'] = textLayers.length ? `${textLayers.length} block${textLayers.length === 1 ? '' : 's'}` : OFF
  out['Particles'] = when(points.showPoints,
    (points.particleMode ?? 'hologram') === 'murmuration'
      ? `${num(points.flockCount ?? 0)} birds`
      : `every ${num(points.particleSpacing ?? 1)}`)
  out['Image Overlay'] = when(style.showTexture, pct(style.textureOpacity))

  // ── Frame ─────────────────────────────────────────────────────────────────
  // The camera in one line: where it is pointing, and what lens it is using.
  // Tilt and zoom first because they are what a hand moves; the lens follows
  // only when it is not the default perspective.
  out['Camera'] = `${deg(view.tilt)} · ${Math.round(zoomPercent)}%` +
    (view.planOblique ? ' · oblique' : view.orthographic ? ' · ortho' : '') +
    (view.panX || view.panY || view.panZ ? ' · panned' : '')
  // Paper is off until the frame is drawn, so it takes the dash like any other
  // switchable section. The sheet's own name is the fact worth carrying.
  out['Paper'] = when(view.showFrame,
    `${paperName(view.framePaper ?? 'iso')} ${view.frameLandscape ? 'land' : 'port'}`)
  // The three plus axes are the terrain as loaded, so only a minus axis is a
  // mirror. Naming them beats counting them — which side it was thrown to is the
  // whole question.
  const mirrored = [
    style.showMirrorMinusX && '−X',
    style.showMirrorMinusY && '−Y',
    style.showMirrorMinusZ && '−Z',
  ].filter(Boolean)
  out['Mirror'] = mirrored.length ? mirrored.join(' ') : OFF
  // Named rather than counted, like Mirror above it: two marks, and which of
  // them is on is the whole question.
  // The separation is the only dial it has, and it is what you reach for.
  out['Anaglyph'] = when(view.anaglyph, `${num(view.anaglyphEye ?? 2)}× apart`)
  const sheet = [view.frameScaleBar && 'bar', view.frameNorth && 'north'].filter(Boolean)
  out['Map Elements'] = sheet.length ? sheet.join(' · ') : OFF
  // Where it sits: the one thing that changes how the sheet reads.
  out['Legend'] = when(view.legendOn, { tl: 'top left', tr: 'top right', bl: 'bottom left', br: 'bottom right' }[view.legendCorner ?? 'bl'] ?? 'on')
  // The sheet and the pen, the two facts every number in Plot comes from. The
  // header has 104 px for it, so the pen is a bare number in the order of the
  // two sliders, and the words are in the hint.
  const plotW = view.plotWidthMm ?? 297
  const pen = String(+(view.plotPenMm ?? 0.3).toFixed(2))
  out['Plot'] = {
    text: `${plotW} mm · ${pen}`,
    hint: `Sheet ${plotW} mm wide · pen ${pen} mm${view.plotPenOrder ? ' · plotter order on' : ''}`,
  }

  return out
}
