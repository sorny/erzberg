/**
 * Default parameter sets.
 *
 * Lifted out of App.jsx so that anything needing to reason about the parameter
 * space — the preset randomiser, which starts from these and overwrites what it
 * decides to change — can import them without importing the root component.
 * App.jsx remains the only place that seeds React state from them.
 */
import { GRADIENT_PRESETS } from './utils/gradientPresets'
import { DRAW_MODES, DRAW_MODE_IDS } from './utils/drawModes'

// ── Default param sets ────────────────────────────────────────────────────────
export const TERRAIN_DEF = {
  resolution: 2, elevScale: 0, blurRadius: 0,
  gridOffsetX: 0, gridOffsetY: 0, elevMinCut: 0, elevMaxCut: 100,
  blackPoint: 0, whitePoint: 255, jitterAmt: 0,
}

export const STYLE_DEF = {
  showFill: false, fillColor: '#ffffff',
  fillHypsometric: false, fillBanded: false, fillHypsoInterval: 10, fillHypsoWeight: 1.5, fillHypsoMode: 'elevation',
  showMesh: false, meshColor: '#888888', bgColor: '#ffffff',
  bgGradient: false,
  depthOcclusion: true,
  // What hides a line behind something. 'lines': the classic ridgeline look,
  // where the walls hung under the strokes of modes that hide (`walls<Id>`) do.
  // 'ground': the terrain itself, as a solid with side walls, whether or not a
  // fill is shown.
  occludeBy: 'lines',
  occlusionBias: 1.0,
  // How far each stroke is lifted toward the camera where the terrain hides
  // lines (a fill, or the Ground occluder), in stroke widths, so a stroke on a
  // steep slope keeps its full width. Plates made before format 6 keep 0.
  strokeDepthBias: 1,
  occlusionColor: '#a80000',
  occlusionOpacity: 0.0,

  // Satellite drape. Its own switch and its own opacity rather than sharing the
  // texture overlay's: imagery is fetched for this extent and lands 1:1 on the
  // raster, where a texture is an image the user brought and wants to scale and
  // shift. Sharing one slot would mean fetching imagery threw away their texture.
  showImagery: true, imageryOpacity: 0.85,
  // Sentinel-2's `visual` asset is exposed for cloud and snow, so ordinary
  // ground lands near the floor. See utils/imageryTone.js for the measurement.
  imageryAutoLevels: true, imageryBrightness: 1, imageryContrast: 1, imagerySaturation: 1,

  // Texture overlay
  showTexture: false, textureScale: 1, textureShiftX: 0, textureShiftY: 0, textureBlendMode: 'normal', textureOpacity: 1,

  // Creative 3D Symmetry
  showMirrorPlusX: true, showMirrorMinusX: false,
  showMirrorPlusY: true, showMirrorMinusY: false,
  showMirrorPlusZ: true, showMirrorMinusZ: false,

  // ── DRAW MODES ───────────────────────────────────────────────────────────
  // Lines (arbitrary bearing — 0° is the old X Lines, 90° the old Y Lines)
  enabledLines: true, spacingLines: 4, shiftLines: 0, angleLines: 0, colorLines: '#000000', weightLines: 1, opacityLines: 1, dashLines: 'solid',
  // Shade fill: lines halfway between the lines where the darkness reaches
  // `shadeHalfLines`, and a quarter of the way where it reaches `shadeQuarterLines`.
  shadeLines: false, sunLines: 315, shadeHalfLines: 0.45, shadeQuarterLines: 0.65,
  hypsoLines: false, hypsoModeLines: 'elevation', hypsoBandedLines: false, hypsoIntervalLines: 10,
  // Crosshatch (two perpendicular line sets at angleCross / angleCross+90)
  enabledCross: false, spacingCross: 4, angleCross: 0, colorCross: '#000000', weightCross: 1, opacityCross: 1, dashCross: 'solid',
  // A plus sign where the lines cross, as its own pen; and the lines themselves,
  // which can be switched off to leave a grid of crosses.
  linesCross: true, marksCross: false, markSizeCross: 6, markColorCross: '#c0561a',
  markWeightCross: 1.5, markDashCross: 'solid',
  hypsoCross: false, hypsoModeCross: 'elevation', hypsoBandedCross: false, hypsoIntervalCross: 10,
  // Pillars
  enabledPillars: false, spacingPillars: 8, colorPillars: '#000000', weightPillars: 1, opacityPillars: 1, dashPillars: 'solid',
  hypsoPillars: false, hypsoModePillars: 'elevation', hypsoBandedPillars: false, hypsoIntervalPillars: 10,
  pillarGap: 0, pillarDepth: 0, pillarStyle: 'line', pillarSize: 0.8, pillarSegments: 8, pillarLidColor: '#ffffff',
  pillarAbove: false, pillarCeiling: 0, pillarSolid: 0,
  // The upper half is its own layer and pen, so it carries a full line style.
  colorPillarsAbove: '#8a8a8a', weightPillarsAbove: 1, opacityPillarsAbove: 0.6, dashPillarsAbove: 'solid',
  hypsoPillarsAbove: false, hypsoModePillarsAbove: 'elevation', hypsoBandedPillarsAbove: false, hypsoIntervalPillarsAbove: 10,
  // Contours
  enabledContours: false, intervalContours: 4, colorContours: '#000000', weightContours: 1, opacityContours: 1, dashContours: 'solid',
  // Auxiliary contours at half the interval where the contours lie more than
  // `auxGapContours` pixels apart, and the crowding cut that drops a minor
  // contour where it runs closer than `crowdGapContours` pixels to the next.
  auxContours: false, auxGapContours: 40, auxDashContours: 'dashed', crowdContours: false, crowdGapContours: 3,
  // Depression ticks on the inner side of a closed contour round a hollow,
  // `tickLengthContours` long and `tickSpacingContours` apart, in pixels.
  depressionContours: false, tickLengthContours: 8, tickSpacingContours: 20,
  // Contour labels. `labelSizeContours` is plate pixels per em, like the vector
  // labels; `labelSpacingContours` is how far apart along a contour, in the same
  // units, so both read against the terrain rather than against the screen.
  labelContours: false, labelSizeContours: 9, labelSpacingContours: 140, labelPadContours: 4,
  // `null` follows the contour colour, like the vector layers' ink cascade.
  labelColorContours: null,
  labelMajorOnlyContours: true, labelSingleLineContours: false, labelFontContours: 'HersheySans1',
  labelWeightContours: 1,
  // A `+` on the highest cell and a `−` on the lowest, as their own pen.
  extremesContours: false, extremeSizeContours: 16, extremeWeightContours: 1.5,
  hypsoContours: false, hypsoModeContours: 'elevation', hypsoBandedContours: false, hypsoIntervalContours: 10,
  majorIntervalContours: 10, majorWeightContours: 2, majorOffsetContours: 1, closeRingsContours: false, smoothingContours: 0,
  // Hachure
  enabledHachure: false, spacingHachure: 4, lengthHachure: 1,
  styleHachure: 'tick', bandsHachure: 14, gammaHachure: 1, alongHachure: 'contour', colorHachure: '#000000', weightHachure: 1, opacityHachure: 1, dashHachure: 'solid',
  hypsoHachure: false, hypsoModeHachure: 'elevation', hypsoBandedHachure: false, hypsoIntervalHachure: 10,
  // Flow
  enabledFlow: false, spacingFlow: 10, stepFlow: 1, maxLenFlow: 100, minLenFlow: 0, directionFlow: 'down', colorFlow: '#000000', weightFlow: 1, opacityFlow: 1, dashFlow: 'solid',
  hypsoFlow: false, hypsoModeFlow: 'elevation', hypsoBandedFlow: false, hypsoIntervalFlow: 10,
  // Stream Network (DAG)
  enabledDag: false, thresholdDag: 2, accumDag: false, passesDag: 4, gapDag: 0.35, colorDag: '#000000', weightDag: 1, opacityDag: 1, dashDag: 'solid',
  // Banks: a river wider than `bankFromDag` pixels as two lines, `bankWidthDag` × √(area in px²) apart.
  banksDag: false, bankWidthDag: 0.05, bankFromDag: 6,
  hypsoDag: false, hypsoModeDag: 'elevation', hypsoBandedDag: false, hypsoIntervalDag: 10,
  // Pencil Shading
  enabledPencil: false, spacingPencil: 4, thresholdPencil: 0.5, anglePencil: 45, singlePencil: false, colorPencil: '#000000', weightPencil: 1, opacityPencil: 1, dashPencil: 'solid',
  hypsoPencil: false, hypsoModePencil: 'elevation', hypsoBandedPencil: false, hypsoIntervalPencil: 10,

  // Ridge
  enabledRidge: false, spacingRidge: 1, radiusRidge: 1, thresholdRidge: 0.1, colorRidge: '#000000', weightRidge: 1, opacityRidge: 1, dashRidge: 'solid',
  hypsoRidge: false, hypsoModeRidge: 'elevation', hypsoBandedRidge: false, hypsoIntervalRidge: 10,
  // Valley
  enabledValley: false, spacingValley: 2, radiusValley: 2, thresholdValley: 0.2, colorValley: '#000000', weightValley: 1, opacityValley: 1, dashValley: 'solid',
  hypsoValley: false, hypsoModeValley: 'elevation', hypsoBandedValley: false, hypsoIntervalValley: 10,

  // Stipple — seedStipple: same seed, same dot pattern (reproducible prints)
  enabledStipple: false, spacingStipple: 1, weightStipple: 4, opacityStipple: 0.85, colorStipple: '#1a1a1a', dashStipple: 'solid',
  stippleDensityMode: 'slope', stippleGamma: 1.2, stippleJitter: 0.8, seedStipple: 42,
  // `evenStipple`: a blue-noise threshold in place of the random draw, so dots
  // keep their distance. The sun is for the Hillshade and Cast shadow sources,
  // the radius for Openness.
  evenStipple: false, azimuthStipple: 315, altitudeStipple: 25, radiusStipple: 12,
  // `amountStipple`: the share of candidates kept where the density is full.
  amountStipple: 1,
  // `snapStipple`: the whole-cell candidate grid of plates before format 9.
  snapStipple: false,
  // `rasterPixelUnits`: mark spacings in raster pixels, as plates before
  // format 12 drew them. Off: in plate pixels (`unit` in utils/terrain.js).
  rasterPixelUnits: false,
  hypsoStipple: false, hypsoModeStipple: 'elevation', hypsoBandedStipple: false, hypsoIntervalStipple: 10,
  // Engraving (illumination cross-hatch)
  // Isophotes — lines of constant illumination. `levels` is a count rather than
  // an interval: darkness is a fraction, not a measurement, so there is no
  // natural unit to step by the way contours step by metres.
  // `radiusIso` defaults high because illumination is a slope rather than a
  // height: measured off the raw DEM it fractures into noise. On the reference
  // terrain the level set goes 1 386 994 segments at radius 0 to 87 372 at 6,
  // which is where it stops being a black mass and starts being a drawing.
  enabledIso: false, levelsIso: 8, sunAzimuthIso: 315, gammaIso: 1, smoothingIso: 1, radiusIso: 6,
  colorIso: '#000000', weightIso: 1, opacityIso: 1, dashIso: 'solid',
  hypsoIso: false, hypsoModeIso: 'elevation', hypsoBandedIso: false, hypsoIntervalIso: 10,

  enabledEngrave: false, spacingEngrave: 3, angleEngrave: 45, levelsEngrave: 3, sunAzimuthEngrave: 315, gammaEngrave: 1.5,
  // `strokesEngrave: 'form'`: the layers follow the contours and the fall lines.
  strokesEngrave: 'straight',
  colorEngrave: '#000000', weightEngrave: 1, opacityEngrave: 1, dashEngrave: 'solid',
  hypsoEngrave: false, hypsoModeEngrave: 'elevation', hypsoBandedEngrave: false, hypsoIntervalEngrave: 10,
  // Curvature engraving — strokes trace the principal-curvature direction field
  enabledCurv: false, spacingCurv: 4, lengthCurv: 60, thresholdCurv: 0.15, radiusCurv: 1,
  dirModeCurv: 'max', stepCurv: 1,
  colorCurv: '#000000', weightCurv: 1, opacityCurv: 1, dashCurv: 'solid',
  hypsoCurv: false, hypsoModeCurv: 'elevation', hypsoBandedCurv: false, hypsoIntervalCurv: 10,
  // Swiss rock & scree — seedSwiss: same seed, same stroke wobble + scree pattern
  enabledSwiss: false, spacingSwiss: 2, thresholdSwiss: 0.45, lengthSwiss: 1, screeSwiss: 0.5, screeWeightSwiss: 2.5, seedSwiss: 42,
  colorSwiss: '#000000', weightSwiss: 1, opacitySwiss: 1, dashSwiss: 'solid',
  hypsoSwiss: false, hypsoModeSwiss: 'elevation', hypsoBandedSwiss: false, hypsoIntervalSwiss: 10,

  // Bitplane — the terrain quantised to flat tiers, with a Bayer screen between
  // them. `screenWeight` is the dither dot's radius, separate from the
  // staircase's stroke, the same way Swiss parts its scree from its hachures.
  enabledBitplane: false, tiersBitplane: 10, ditherBitplane: 1, spacingBitplane: 2, risersBitplane: true,
  // `edgeBitplane: 'smooth'`: steps along smoothed contours, risers every `riserSpacingBitplane` pixels.
  edgeBitplane: 'cells', riserSpacingBitplane: 6,
  colorBitplane: '#000000', weightBitplane: 1, opacityBitplane: 1, dashBitplane: 'solid',
  screenWeightBitplane: 3,
  hypsoBitplane: false, hypsoModeBitplane: 'elevation', hypsoBandedBitplane: false, hypsoIntervalBitplane: 10,

  // Flashbulb — one bare bulb inside the scene, with 1/r² falloff and a marched
  // cast shadow. Distance and height are fractions of the terrain's own
  // half-diagonal and elevation range, so one setting frames a quarry and a
  // mountain alike. `fold` is the Sabattier reversal: it costs one line and
  // turns the mode inside out, so it is a switch here rather than its own mode.
  enabledFlashbulb: false,
  // Measured rather than picked: on a reference massif these put ink on ~40% of
  // the plate, which reads as a photograph. The first guess (height 1.2, falloff
  // 1, exposure 1.15) covered 59% and came out a black slab — most of a terrain
  // faces away from a low bulb, and the shadow march then takes a third of what
  // is left.
  //
  // The azimuth stayed at 45° when every sun moved to 315°, and the difference
  // is what the two things are. A sun is a convention, and the convention is
  // north-west. A bulb is a light somebody placed in the scene, and these six
  // numbers were measured together for a coverage — rotating one of them out of
  // that set would be picking again, which is what the first line here is about.
  azimuthFlashbulb: 45, distanceFlashbulb: 0.9, heightFlashbulb: 2, falloffFlashbulb: 1.6,
  exposureFlashbulb: 2, gammaFlashbulb: 1, contrastFlashbulb: 1.2, grainFlashbulb: 1,
  spacingFlashbulb: 1.5, seedFlashbulb: 42, foldFlashbulb: false,
  shadowFlashbulb: true, shadowStepsFlashbulb: 24,
  colorFlashbulb: '#111111', weightFlashbulb: 3, opacityFlashbulb: 1, dashFlashbulb: 'solid',
  hypsoFlashbulb: false, hypsoModeFlashbulb: 'elevation', hypsoBandedFlashbulb: false, hypsoIntervalFlashbulb: 10,

  // Halation — Flashbulb's optics, plus the glow that a blown highlight throws
  // into the shadow beside it. `glowOpacity`/`glowWeight` are the halo's own
  // ink; `glowColor` is baked per vertex like every other mode's colour.
  // The bulb's azimuth stays at 45° with Flashbulb's, and for the same reason:
  // these are one measured set, not a cartographic convention.
  enabledHalation: false,
  azimuthHalation: 45, distanceHalation: 0.9, heightHalation: 2, falloffHalation: 1.6,
  exposureHalation: 2, gammaHalation: 1, contrastHalation: 1.2, grainHalation: 1,
  spacingHalation: 1.5, seedHalation: 42,
  shadowHalation: true, shadowStepsHalation: 24,
  bloomHalation: 8, bleedHalation: 0.6, glowHalation: 0.6, glowColorHalation: '#c8481e',
  glowWeightHalation: 4, glowOpacityHalation: 0.45,
  colorHalation: '#111111', weightHalation: 3, opacityHalation: 1, dashHalation: 'solid',
  hypsoHalation: false, hypsoModeHalation: 'elevation', hypsoBandedHalation: false, hypsoIntervalHalation: 10,

  // Descent with mass — one tracer, four readings of it. `carve` runs the yaw
  // limit backwards for the panel: 0 is welded to the fall line (and converges
  // on Flow mode), 1 is a big-mountain arc. Gravity is normalised by the
  // terrain's own steepness, so one setting behaves the same on a quarry and an
  // alp.
  enabledFallLine: false, spacingFallLine: 20, gravityFallLine: 1, dragFallLine: 0.1,
  dragQuadFallLine: 0.015, smoothingFallLine: 2, carveFallLine: 0.45, maxLenFallLine: 300,
  colorFallLine: '#000000', weightFallLine: 1.5, opacityFallLine: 1, dashFallLine: 'solid',
  hypsoFallLine: false, hypsoModeFallLine: 'slope', hypsoBandedFallLine: false, hypsoIntervalFallLine: 10,

  enabledBerm: false, spacingBerm: 16, gravityBerm: 1, dragBerm: 0.1,
  dragQuadBerm: 0.015, smoothingBerm: 2, carveBerm: 0.6, maxLenBerm: 300, lengthBerm: 2,
  colorBerm: '#000000', weightBerm: 1, opacityBerm: 1, dashBerm: 'solid',
  hypsoBerm: false, hypsoModeBerm: 'slope', hypsoBandedBerm: false, hypsoIntervalBerm: 10,

  enabledAir: false, spacingAir: 14, gravityAir: 1, dragAir: 0.07,
  dragQuadAir: 0.01, smoothingAir: 3, carveAir: 0.35, maxLenAir: 300, runInAir: 10,
  airGravityAir: 0.3, lipAir: 0.12, minAirAir: 4,
  colorAir: '#000000', weightAir: 3, opacityAir: 1, dashAir: 'solid', runInWeightAir: 1,
  hypsoAir: false, hypsoModeAir: 'slope', hypsoBandedAir: false, hypsoIntervalAir: 10,

  enabledRaceLine: false, spacingRaceLine: 40, gravityRaceLine: 1, dragRaceLine: 0.1,
  dragQuadRaceLine: 0.015, smoothingRaceLine: 2, carveRaceLine: 0.6, maxLenRaceLine: 300,
  fanRaceLine: 11, spreadRaceLine: 120, dropsRaceLine: 4, dropSpeedRaceLine: 0.9,
  colorRaceLine: '#000000', weightRaceLine: 1, opacityRaceLine: 1, dashRaceLine: 'solid',
  bestWeightRaceLine: 3,
  hypsoRaceLine: false, hypsoModeRaceLine: 'slope', hypsoBandedRaceLine: false, hypsoIntervalRaceLine: 10,

  // ── Shadow line ───────────────────────────────────────────────────────────
  // The edge of the shadow at one instant: the terminator the terrain casts on
  // itself, as ink. Sun Hours sums the lit moments over a year; this asks the
  // same question once and traces the single boundary. See utils/sunHours.js.
  //
  // Unlike Sun Hours this needs a *clock* — the longitude and the zone as well
  // as the latitude — because a terminator is a fact about one moment. The date
  // is stored rather than "today", for the reason every seed here is a number: a
  // preset has to draw the same plate tomorrow.
  //
  // Midwinter at 15:00 by default, which is when the shadow is longest and the
  // line has the most to say. `lat`/`lon` are the fallback for a plain PNG; a
  // GeoTIFF answers both from its own bounding box and they are ignored.
  enabledShadowLine: false,
  dateShadowLine: '2026-12-21', hourShadowLine: 15, zoneShadowLine: 1,
  latShadowLine: 47.53, lonShadowLine: 14.89,
  smoothingShadowLine: 2, radiusShadowLine: 1,
  colorShadowLine: '#1a1a1a', weightShadowLine: 2, opacityShadowLine: 1, dashShadowLine: 'solid',
  hypsoShadowLine: false, hypsoModeShadowLine: 'elevation', hypsoBandedShadowLine: false, hypsoIntervalShadowLine: 10,

  // ── Sun hours ─────────────────────────────────────────────────────────────
  // Isolines of how long the ground is in direct sun, over a year or over one
  // date. The only field in the app that is a measurement of the *ground* rather
  // than of the picture — see utils/sunHours.js.
  //
  // `levels` is roughly how many lines, not an interval: the field's range runs
  // from a few thousand hours a year to a handful on one winter day, so the
  // builder fits a round 1-2-5 hour step inside whatever it turned out to be.
  //
  // `lat` is the fallback for a plain PNG, which carries no location. A GeoTIFF
  // answers it from its own bounding box and this is ignored — the same rule the
  // almanac follows, with the mode's own control, because every mode here
  // already carries its own sun.
  //
  // The defaults are the cheap end on purpose: 8 days by 12 positions is 96
  // shadow sweeps, which is about 150 ms on a 512² grid and a second on a 1024².
  enabledSunHours: false, levelsSunHours: 6,
  periodSunHours: 'year', daysSunHours: 8, perDaySunHours: 12,
  dateSunHours: '2026-12-21', latSunHours: 47.53,
  smoothingSunHours: 1, radiusSunHours: 1,
  colorSunHours: '#1a1a1a', weightSunHours: 1, opacitySunHours: 1, dashSunHours: 'solid',
  hypsoSunHours: false, hypsoModeSunHours: 'elevation', hypsoBandedSunHours: false, hypsoIntervalSunHours: 10,

  // The scanline as a signal: every sign change of its own detrended profile,
  // which measures the terrain's local pitch rather than its slope.
  enabledZeroCross: false, detrendZeroCross: 6, spacingZeroCross: 2, axesZeroCross: 'both',
  colorZeroCross: '#1a1a1a', weightZeroCross: 3, opacityZeroCross: 0.9, dashZeroCross: 'solid',
  hypsoZeroCross: false, hypsoModeZeroCross: 'slope', hypsoBandedZeroCross: false, hypsoIntervalZeroCross: 10,

  // Sprite — Bitplane's quantiser drawn as blocks rather than as boundaries.
  enabledSprite: false, tiersSprite: 8, spacingSprite: 10, sizeSprite: 1,
  facesSprite: true, faceColorSprite: '#ffffff',
  colorSprite: '#000000', weightSprite: 1, opacitySprite: 1, dashSprite: 'solid',
  hypsoSprite: false, hypsoModeSprite: 'elevation', hypsoBandedSprite: false, hypsoIntervalSprite: 10,

  // Reticulation — Worley cell walls, thinned by tone.
  enabledRetic: false, cellRetic: 12, spacingRetic: 1.5, widthRetic: 0.5,
  gammaRetic: 1, densityModeRetic: 'invElev', seedRetic: 42,
  colorRetic: '#1a1a1a', weightRetic: 2.5, opacityRetic: 0.9, dashRetic: 'solid',
  hypsoRetic: false, hypsoModeRetic: 'elevation', hypsoBandedRetic: false, hypsoIntervalRetic: 10,

  // Land cover class inks: one #rrggbb per class index, comma-separated; an empty
  // entry keeps the plate's own colour. A string so it rides the geometry key.
  coverInks: '',

  // Single line — a weighted stipple joined by one travelling-salesman tour.
  enabledTsp: false, countTsp: 2500, densityModeTsp: 'slope', gammaTsp: 1.2,
  azimuthTsp: 315, seedTsp: 7, closedTsp: false,
  colorTsp: '#1a1a1a', weightTsp: 1.5, opacityTsp: 1, dashTsp: 'solid',
  hypsoTsp: false, hypsoModeTsp: 'elevation', hypsoBandedTsp: false, hypsoIntervalTsp: 10,

  // Shadow hatch — cross-hatching confined to the ground the sun cannot reach.
  enabledShadowHatch: false, azimuthShadowHatch: 315, altitudeShadowHatch: 20,
  spacingShadowHatch: 5, angleShadowHatch: 45, crossShadowHatch: true,
  radiusShadowHatch: 1, outlineShadowHatch: true,
  colorShadowHatch: '#1a1a1a', weightShadowHatch: 1.5, opacityShadowHatch: 1, dashShadowHatch: 'solid',
  hypsoShadowHatch: false, hypsoModeShadowHatch: 'elevation', hypsoBandedShadowHatch: false, hypsoIntervalShadowHatch: 10,

  // Isochrones — lines of equal walking time from one point (Tobler's function).
  enabledIsochrone: false, originXIsochrone: 0.5, originYIsochrone: 0.5,
  directionIsochrone: 'out', intervalIsochrone: 15, limitIsochrone: 4, steepIsochrone: 40,
  cellMetresIsochrone: 10, reliefIsochrone: 1000,
  smoothingIsochrone: 2, radiusIsochrone: 2, markerIsochrone: true,
  colorIsochrone: '#1a1a1a', weightIsochrone: 1.5, opacityIsochrone: 1, dashIsochrone: 'solid',
  hypsoIsochrone: false, hypsoModeIsochrone: 'elevation', hypsoBandedIsochrone: false, hypsoIntervalIsochrone: 10,

  // Truchet — quarter-arc tiles turned by the slope.
  enabledTruchet: false, spacingTruchet: 8, thresholdTruchet: 0.12, alignTruchet: 'fall', seedTruchet: 5, tileTruchet: 'arcs',
  colorTruchet: '#1a1a1a', weightTruchet: 1.5, opacityTruchet: 1, dashTruchet: 'solid',
  hypsoTruchet: false, hypsoModeTruchet: 'elevation', hypsoBandedTruchet: false, hypsoIntervalTruchet: 10,

  // Viewshed — the ground visible from one point, hatched.
  enabledViewshed: false, originXViewshed: 0.5, originYViewshed: 0.5, eyeViewshed: 2,
  sideViewshed: 'visible', spacingViewshed: 4, angleViewshed: 45, crossViewshed: false,
  outlineViewshed: true, radiusViewshed: 1, markerViewshed: true,
  cellMetresViewshed: 10, reliefViewshed: 1000,
  colorViewshed: '#1a1a1a', weightViewshed: 1.2, opacityViewshed: 1, dashViewshed: 'solid',
  hypsoViewshed: false, hypsoModeViewshed: 'elevation', hypsoBandedViewshed: false, hypsoIntervalViewshed: 10,

  // Route — the fastest walk between two points (Tobler's function).
  enabledRoute: false, startXRoute: 0.25, startYRoute: 0.75, endXRoute: 0.75, endYRoute: 0.25,
  steepRoute: 40, smoothingRoute: 3, markerRoute: true,
  cellMetresRoute: 10, reliefRoute: 1000,
  colorRoute: '#c0561a', weightRoute: 3, opacityRoute: 1, dashRoute: 'solid',
  hypsoRoute: false, hypsoModeRoute: 'elevation', hypsoBandedRoute: false, hypsoIntervalRoute: 10,

  // Panorama — the ridges seen from one point, drawn where they lie.
  enabledPanorama: false, originXPanorama: 0.5, originYPanorama: 0.5, eyePanorama: 2,
  depthPanorama: 150, skylinePanorama: true, markerPanorama: true,
  cellMetresPanorama: 10, reliefPanorama: 1000,
  colorPanorama: '#1a1a1a', weightPanorama: 1.2, skylineWeightPanorama: 2.4, opacityPanorama: 1, dashPanorama: 'solid',
  hypsoPanorama: false, hypsoModePanorama: 'elevation', hypsoBandedPanorama: false, hypsoIntervalPanorama: 10,

  // Bedding — where tilted layers of rock would crop out. Dip towards a bearing.
  enabledBedding: false, dipBedding: 25, azimuthBedding: 135, bedsBedding: 40, offsetBedding: 0,
  markerBedding: 6, markerColorBedding: '#c0561a', markerWeightBedding: 2.4, smoothingBedding: 2,
  cellMetresBedding: 10, reliefBedding: 1000,
  colorBedding: '#1a1a1a', weightBedding: 1, opacityBedding: 1, dashBedding: 'solid',
  hypsoBedding: false, hypsoModeBedding: 'elevation', hypsoBandedBedding: false, hypsoIntervalBedding: 10,

  // Slope classes — the avalanche map's bands, 30–35°, 35–40° and over 40°.
  enabledSlopeClass: false, lowSlopeClass: 30, midSlopeClass: 35, highSlopeClass: 40,
  spacingSlopeClass: 3, angleSlopeClass: 45, radiusSlopeClass: 1, outlineSlopeClass: true,
  cellMetresSlopeClass: 10, reliefSlopeClass: 1000,
  colorSlopeClass: '#1a1a1a', weightSlopeClass: 1, opacitySlopeClass: 1, dashSlopeClass: 'solid',
  hypsoSlopeClass: false, hypsoModeSlopeClass: 'elevation', hypsoBandedSlopeClass: false, hypsoIntervalSlopeClass: 10,

  // Wind — streamlines of one prevailing wind, bent by the ground. From a bearing.
  enabledWind: false, azimuthWind: 250, spacingWind: 8, deflectWind: 0.9, crestWind: 0.8,
  leeWind: 30, radiusWind: 2, strokeWind: 'lines', eddiesWind: true,
  cellMetresWind: 10, reliefWind: 1000,
  colorWind: '#1a1a1a', weightWind: 1, opacityWind: 1, dashWind: 'solid',
  hypsoWind: false, hypsoModeWind: 'elevation', hypsoBandedWind: false, hypsoIntervalWind: 10,

  // Runout — where falling rock stops, by the reach angle of Alpine hazard maps.
  enabledRunout: false, releaseRunout: 40, reachRunout: 32, spacingRunout: 6, radiusRunout: 1,
  zoneRunout: true, zoneColorRunout: '#c0561a', zoneWeightRunout: 0.8, hatchRunout: true, angleRunout: 45,
  cellMetresRunout: 10, reliefRunout: 1000,
  colorRunout: '#1a1a1a', weightRunout: 1, opacityRunout: 1, dashRunout: 'solid',
  hypsoRunout: false, hypsoModeRunout: 'elevation', hypsoBandedRunout: false, hypsoIntervalRunout: 10,

  // Map grid — a grid at a round true distance from the south-west corner, as
  // lines and/or crosses, and the sheet's scale round the edge. Metres.
  enabledMapGrid: false, intervalMapGrid: 1000, linesMapGrid: false, marksMapGrid: true,
  markSizeMapGrid: 10, markColorMapGrid: '#1a1a1a', markWeightMapGrid: 1, markDashMapGrid: 'solid',
  scaleMapGrid: true, scaleSizeMapGrid: 12, scaleColorMapGrid: '#1a1a1a', scaleWeightMapGrid: 1,
  cellMetresMapGrid: 10,
  colorMapGrid: '#1a1a1a', weightMapGrid: 0.8, opacityMapGrid: 1, dashMapGrid: 'solid',
  hypsoMapGrid: false, hypsoModeMapGrid: 'elevation', hypsoBandedMapGrid: false, hypsoIntervalMapGrid: 10,

  // Line printer — a SYMAP map: one glyph per character cell, from · to an
  // overprinted block, by class of elevation or slope. Pitch in world units.
  enabledPrinter: false, pitchPrinter: 8, aspectPrinter: 1.25, classesPrinter: 6,
  fieldPrinter: 'elevation', quantilePrinter: true, blankPrinter: false,
  colorPrinter: '#1a1a1a', weightPrinter: 0.8, opacityPrinter: 1, dashPrinter: 'solid',
  hypsoPrinter: false, hypsoModePrinter: 'elevation', hypsoBandedPrinter: false, hypsoIntervalPrinter: 10,

  // Stems — a dotted stem from a datum to the ground, and a dot at the tip.
  enabledStems: false, spacingStems: 6, datumStems: 'mean', tipsStems: true, tipSizeStems: 1.5, tipWeightStems: 2,
  colorStems: '#1a1a1a', weightStems: 0.6, opacityStems: 1, dashStems: 'dotted',
  hypsoStems: false, hypsoModeStems: 'elevation', hypsoBandedStems: false, hypsoIntervalStems: 10,

  // Hair — a short climbing random walk at each sampled cell; the tone is the overlap.
  enabledHair: false, spacingHair: 3, lengthHair: 6, jitterHair: 0.6, segmentsHair: 6, seedHair: 1,
  colorHair: '#1a1a1a', weightHair: 0.4, opacityHair: 0.8, dashHair: 'solid',
  hypsoHair: false, hypsoModeHair: 'elevation', hypsoBandedHair: false, hypsoIntervalHair: 10,

  // Waveform — one column of a waveform plot, read along a line at any direction.
  enabledWaveform: false, lineWaveform: 'summit', originXWaveform: 0.5, originYWaveform: 0.5, angleWaveform: 0, fromWaveform: 0, toWaveform: 1, placeWaveform: 'column', sidesWaveform: 'both', spacingWaveform: 1.5, widthWaveform: 120,
  detailWaveform: 1.5, smoothWaveform: 4, gammaWaveform: 1, clipWaveform: false,
  colorWaveform: '#1a1a1a', weightWaveform: 0.6, opacityWaveform: 1, dashWaveform: 'solid',
  hypsoWaveform: false, hypsoModeWaveform: 'elevation', hypsoBandedWaveform: false, hypsoIntervalWaveform: 10,
  // Profile Sheet — a surveyor's profile sheet: parallel transects as a stack of
  // profiles over a rule at every station, flat above the plate.
  enabledProfileSheet: false, valueProfileSheet: 'change', countProfileSheet: 12, bandsProfileSheet: 2,
  toleranceProfileSheet: 1.5, smoothProfileSheet: 8, gridProfileSheet: 4, tickProfileSheet: 5, nodeProfileSheet: 4,
  colorProfileSheet: '#1a1a1a', weightProfileSheet: 0.8, opacityProfileSheet: 1, dashProfileSheet: 'solid',
  ruleWeightProfileSheet: 0.35, numbersProfileSheet: true,
  hypsoProfileSheet: false, hypsoModeProfileSheet: 'elevation', hypsoBandedProfileSheet: false, hypsoIntervalProfileSheet: 10,
  // Charts — the ground as a diagram, flat above the plate (builders/charts.js).
  // Swath Profile: mean, highest and lowest height across a strip, along the plate.
  enabledSwathProfile: false, widthSwathProfile: 1, hatchSwathProfile: 3, quartilesSwathProfile: false,
  cellMetresSwathProfile: 10, reliefSwathProfile: 1000,
  colorSwathProfile: '#1a1a1a', weightSwathProfile: 1, opacitySwathProfile: 1, dashSwathProfile: 'solid', ruleWeightSwathProfile: 0.35,
  hypsoSwathProfile: false, hypsoModeSwathProfile: 'elevation', hypsoBandedSwathProfile: false, hypsoIntervalSwathProfile: 10,
  // Hypsometry: Strahler's area–altitude curve, with its histogram.
  enabledHypsometry: false, binsHypsometry: 20, cellMetresHypsometry: 10, reliefHypsometry: 1000,
  colorHypsometry: '#1a1a1a', weightHypsometry: 1, opacityHypsometry: 1, dashHypsometry: 'solid', ruleWeightHypsometry: 0.35,
  hypsoHypsometry: false, hypsoModeHypsometry: 'elevation', hypsoBandedHypsometry: false, hypsoIntervalHypsometry: 10,
  // Aspect Rose: the share of the ground facing each way, as a rose diagram.
  enabledAspectRose: false, sectorsAspectRose: 36, byAspectRose: 'slope', scaleAspectRose: 'area', ringsAspectRose: 4,
  minSlopeAspectRose: 2, hatchAspectRose: 0, cellMetresAspectRose: 10, reliefAspectRose: 1000,
  colorAspectRose: '#1a1a1a', weightAspectRose: 0.8, opacityAspectRose: 1, dashAspectRose: 'solid', ruleWeightAspectRose: 0.35,
  hypsoAspectRose: false, hypsoModeAspectRose: 'elevation', hypsoBandedAspectRose: false, hypsoIntervalAspectRose: 10,
  // Stereonet: every slope's pole on an equal-area net, with its density.
  enabledStereonet: false, polesStereonet: true, contoursStereonet: true, levelsStereonet: 5, sampleStereonet: 3000,
  netStereonet: true, minSlopeStereonet: 2, cellMetresStereonet: 10, reliefStereonet: 1000, poleWeightStereonet: 0.5,
  colorStereonet: '#1a1a1a', weightStereonet: 0.8, opacityStereonet: 1, dashStereonet: 'solid', ruleWeightStereonet: 0.35,
  hypsoStereonet: false, hypsoModeStereonet: 'elevation', hypsoBandedStereonet: false, hypsoIntervalStereonet: 10,

  // Venation — leaf veins that grow up the wet ground from the outlets.
  enabledVenation: false, countVenation: 6000, rootsVenation: 6, spacingVenation: 3, gammaVenation: 1.2, seedVenation: 1,
  colorVenation: '#1a1a1a', weightVenation: 1, opacityVenation: 1, dashVenation: 'solid',
  hypsoVenation: false, hypsoModeVenation: 'elevation', hypsoBandedVenation: false, hypsoIntervalVenation: 10,

  // Geodesic fan — straight lines on the ground, fanned out from a picked point.
  enabledGeodesic: false, originXGeodesic: 0.5, originYGeodesic: 0.5, raysGeodesic: 180,
  exaggerationGeodesic: 1.5, radiusGeodesic: 6, markerGeodesic: true,
  cellMetresGeodesic: 10, reliefGeodesic: 1000,
  colorGeodesic: '#1a1a1a', weightGeodesic: 0.8, opacityGeodesic: 1, dashGeodesic: 'solid',
  hypsoGeodesic: false, hypsoModeGeodesic: 'elevation', hypsoBandedGeodesic: false, hypsoIntervalGeodesic: 10,

  // Radar — a side-looking radar's view, as range ticks. Looks toward a bearing.
  enabledRadar: false, azimuthRadar: 90, lookRadar: 35, spacingRadar: 4, gainRadar: 1,
  cellMetresRadar: 10, reliefRadar: 1000,
  colorRadar: '#1a1a1a', weightRadar: 0.8, opacityRadar: 1, dashRadar: 'solid',
  hypsoRadar: false, hypsoModeRadar: 'elevation', hypsoBandedRadar: false, hypsoIntervalRadar: 10,

  // Spines — the skeleton of the ground above each of a stack of levels.
  enabledSpines: false, levelsSpines: 16, depthSpines: 2, radiusSpines: 2,
  colorSpines: '#1a1a1a', weightSpines: 0.8, opacitySpines: 1, dashSpines: 'solid',
  hypsoSpines: false, hypsoModeSpines: 'elevation', hypsoBandedSpines: false, hypsoIntervalSpines: 10,

  // Coral — one closed line grown until it fills the ground above a level.
  enabledCoral: false, spacingCoral: 12, levelCoral: 0.3, nodesCoral: 30000, stepsCoral: 4000, seedCoral: 1, crowdCoral: false,
  colorCoral: '#1a1a1a', weightCoral: 0.8, opacityCoral: 1, dashCoral: 'solid',
  hypsoCoral: false, hypsoModeCoral: 'elevation', hypsoBandedCoral: false, hypsoIntervalCoral: 10,

  // Glacier — ice above a snowline, with contours, crevasses and moraine.
  enabledGlacier: false, snowlineGlacier: 0.6, steepGlacier: 40, crackGlacier: 15, intervalGlacier: 50,
  spacingGlacier: 6, radiusGlacier: 2, moraineGlacier: true, iceColorGlacier: '#2f6690',
  cellMetresGlacier: 10, reliefGlacier: 1000,
  colorGlacier: '#1a1a1a', weightGlacier: 1, opacityGlacier: 1, dashGlacier: 'solid',
  hypsoGlacier: false, hypsoModeGlacier: 'elevation', hypsoBandedGlacier: false, hypsoIntervalGlacier: 10,

  // Tree line — forest symbols below a tree line, thinning on steep ground.
  enabledTreeLine: false, treelineTreeLine: 0.7, broadleafTreeLine: 0.4, steepTreeLine: 40,
  spacingTreeLine: 6, sizeTreeLine: 1, lineTreeLine: true, lineColorTreeLine: '#c0561a', lineWeightTreeLine: 1.2,
  seedTreeLine: 1, cellMetresTreeLine: 10, reliefTreeLine: 1000,
  styleTreeLine: 'drawn', stanceTreeLine: 'flat', followTreeLine: 'bearing', facingTreeLine: 180, turnTreeLine: 0,
  clumpingTreeLine: 0.35, krummholzTreeLine: 0.6, shadeTreeLine: true,
  colorTreeLine: '#2d5a27', weightTreeLine: 0.8, opacityTreeLine: 1, dashTreeLine: 'dotted',
  hypsoTreeLine: false, hypsoModeTreeLine: 'elevation', hypsoBandedTreeLine: false, hypsoIntervalTreeLine: 10,

  // Constellation — the summits as stars, joined by a minimum spanning tree.
  enabledConstellation: false, countConstellation: 30, spacingConstellation: 30, sizeConstellation: 1, markConstellation: 'star',
  linksConstellation: true, linkWeightConstellation: 0.6,
  colorConstellation: '#1a1a1a', weightConstellation: 0.9, opacityConstellation: 1, dashConstellation: 'dashed',
  hypsoConstellation: false, hypsoModeConstellation: 'elevation', hypsoBandedConstellation: false, hypsoIntervalConstellation: 10,

  // Weather fronts — contours lettered with warm, cold and stationary front symbols.
  enabledFronts: false, levelsFronts: 5, spacingFronts: 24, sizeFronts: 1, radiusFronts: 2, solidFronts: true,
  warmColorFronts: '#c0392b', coldColorFronts: '#1f5fa8',
  colorFronts: '#1a1a1a', weightFronts: 0.9, opacityFronts: 1, dashFronts: 'solid',
  hypsoFronts: false, hypsoModeFronts: 'elevation', hypsoBandedFronts: false, hypsoIntervalFronts: 10,

  // Tally — the height counted in gates of five tally marks, one cell each.
  enabledTally: false, cellTally: 24, maxTally: 10, jitterTally: 0.3, seedTally: 1,
  colorTally: '#1a1a1a', weightTally: 0.9, opacityTally: 1, dashTally: 'solid',
  hypsoTally: false, hypsoModeTally: 'elevation', hypsoBandedTally: false, hypsoIntervalTally: 10,

  // Orographic rain — streaks on a wind, heavy on the windward slopes, a shadow behind.
  enabledRain: false, azimuthRain: 270, liftRain: 1, shadowRain: 0.6, spacingRain: 3, lengthRain: 6, seedRain: 1,
  colorRain: '#35577a', weightRain: 0.6, opacityRain: 1, dashRain: 'solid',
  hypsoRain: false, hypsoModeRain: 'elevation', hypsoBandedRain: false, hypsoIntervalRain: 10,

  // Sand ripples — wind ripples combed across the low ground, rock contoured above.
  enabledRipples: false, azimuthRipples: 300, wavelengthRipples: 6, warpRipples: 1, topRipples: 0.6,
  rockRipples: true, levelsRipples: 8, rockColorRipples: '#8a6a4a',
  colorRipples: '#1a1a1a', weightRipples: 0.6, opacityRipples: 1, dashRipples: 'solid',
  hypsoRipples: false, hypsoModeRipples: 'elevation', hypsoBandedRipples: false, hypsoIntervalRipples: 10,

  // Hoarfrost — ice dendrites grown from the summits by diffusion-limited aggregation.
  enabledHoarfrost: false, coldHoarfrost: 0.5, countHoarfrost: 6000, seedsHoarfrost: 7, cellHoarfrost: 3,
  lineHoarfrost: true, seedHoarfrost: 1,
  colorHoarfrost: '#1f4f78', weightHoarfrost: 0.6, opacityHoarfrost: 1, dashHoarfrost: 'solid',
  hypsoHoarfrost: false, hypsoModeHoarfrost: 'elevation', hypsoBandedHoarfrost: false, hypsoIntervalHoarfrost: 10,

  // Loxodromes — lines that cross every contour at one angle, or fall at one grade.
  enabledLoxo: false, spacingLoxo: 6, angleLoxo: 60, turnLoxo: 'right', holdLoxo: 'angle', gradeLoxo: 10,
  minSlopeLoxo: 2, radiusLoxo: 8, cellMetresLoxo: 10, reliefLoxo: 1000,
  colorLoxo: '#1a1a1a', weightLoxo: 1, opacityLoxo: 1, dashLoxo: 'solid',
  hypsoLoxo: false, hypsoModeLoxo: 'elevation', hypsoBandedLoxo: false, hypsoIntervalLoxo: 10,

  // Breaklines — convex and concave breaks of slope. The concave pen is dotted.
  enabledBreaks: false, keepBreaks: 0.5, minSlopeBreaks: 4, radiusBreaks: 8, minLengthBreaks: 12,
  smoothingBreaks: 2, convexBreaks: true, concaveBreaks: true, concaveDashBreaks: 'short',
  cellMetresBreaks: 10, reliefBreaks: 1000,
  colorBreaks: '#1a1a1a', weightBreaks: 1, opacityBreaks: 1, dashBreaks: 'solid',
  hypsoBreaks: false, hypsoModeBreaks: 'elevation', hypsoBandedBreaks: false, hypsoIntervalBreaks: 10,

  // Surface network — cols, the ridges to their summits, the courses down. `marksMorse`: × and ▲.
  enabledMorse: false, radiusMorse: 16, persistenceMorse: 0.02, coursesMorse: true, marksMorse: true,
  sizeMorse: 10, courseDashMorse: 'dashed',
  colorMorse: '#1a1a1a', weightMorse: 1, opacityMorse: 1, dashMorse: 'solid',
  hypsoMorse: false, hypsoModeMorse: 'elevation', hypsoBandedMorse: false, hypsoIntervalMorse: 10,

  // Flow time — isolines of the time water takes to reach the plain.
  enabledFlowTime: false, levelsFlowTime: 15, radiusFlowTime: 12, speedupFlowTime: 0.32, plainFlowTime: 0.03,
  smoothingFlowTime: 2, cellMetresFlowTime: 10, reliefFlowTime: 1000,
  colorFlowTime: '#1a1a1a', weightFlowTime: 1, opacityFlowTime: 1, dashFlowTime: 'solid',
  hypsoFlowTime: false, hypsoModeFlowTime: 'elevation', hypsoBandedFlowTime: false, hypsoIntervalFlowTime: 10,

  // Prominence — each summit with the outline of the ground above its key col.
  // `minProminenceProm` and `plainProm` are shares of the height range; `marksProm`: ▲ and ×.
  enabledProm: false, radiusProm: 12, minProminenceProm: 0.02, countProm: 40, plainProm: 0.03,
  smoothingProm: 2, marksProm: true, sizeProm: 10,
  colorProm: '#1a1a1a', weightProm: 1, opacityProm: 1, dashProm: 'solid',
  hypsoProm: false, hypsoModeProm: 'elevation', hypsoBandedProm: false, hypsoIntervalProm: 10,

  // Louvres — rows of slats cut into cells, each a bar as deep as the value
  // under it. Lengths are raster pixels; `depthLouvre` is a share of the pitch,
  // `floorLouvre` the value at or below which a cell stays empty.
  enabledLouvre: false, pitchLouvre: 18, cellLouvre: 24, gapLouvre: 1, angleLouvre: 0, staggerLouvre: false,
  sourceLouvre: 'elevation', gammaLouvre: 1, floorLouvre: 0.15, stepsLouvre: 0, blurLouvre: 2, azimuthLouvre: 315,
  depthLouvre: 0.75, hangLouvre: 'top', edgeLouvre: 'stepped', barLouvre: 'solid', strokePitchLouvre: 1.5, outlineLouvre: true,
  colorLouvre: '#e8231c', weightLouvre: 1, opacityLouvre: 1, dashLouvre: 'solid',
  hypsoLouvre: false, hypsoModeLouvre: 'elevation', hypsoBandedLouvre: false, hypsoIntervalLouvre: 10,

  // Sediment — an even field of dots that slides down the slope and settles.
  enabledSediment: false, spacingSediment: 4, travelSediment: 80, gapSediment: 0.5, flatSediment: 0.03,
  radiusSediment: 2, seedSediment: 1,
  // `stillSediment`: also draw the dots that never moved, on level ground.
  stillSediment: false,
  colorSediment: '#1a1a1a', weightSediment: 3, opacitySediment: 1, dashSediment: 'solid',
  hypsoSediment: false, hypsoModeSediment: 'elevation', hypsoBandedSediment: false, hypsoIntervalSediment: 10,

  // Cross-stitch — half stitches and crosses by height band, with backstitch outlines.
  enabledStitch: false, cellStitch: 8, bandsStitch: 5, backStitch: true, lightColorStitch: '#c0561a',
  colorStitch: '#1a1a1a', weightStitch: 0.8, opacityStitch: 1, dashStitch: 'solid',
  hypsoStitch: false, hypsoModeStitch: 'elevation', hypsoBandedStitch: false, hypsoIntervalStitch: 10,

  // TIN facets — a triangulated irregular network, each facet hatched by its light.
  enabledTin: false, countTin: 1500, floorTin: 0.03, pitchTin: 2, azimuthTin: 315, edgesTin: true, seedTin: 1,
  colorTin: '#1a1a1a', weightTin: 0.5, opacityTin: 1, dashTin: 'solid',
  hypsoTin: false, hypsoModeTin: 'elevation', hypsoBandedTin: false, hypsoIntervalTin: 10,
  // Light shafts — the roof of each cast shadow, a ray from crest to landing.
  enabledShafts: false, azimuthShafts: 315, altitudeShafts: 20, spacingShafts: 6, minLenShafts: 8, feetShafts: true,
  colorShafts: '#1a1a1a', weightShafts: 0.6, opacityShafts: 1, dashShafts: 'solid',
  hypsoShafts: false, hypsoModeShafts: 'elevation', hypsoBandedShafts: false, hypsoIntervalShafts: 10,
  // Wiggle traces — the plate as a seismic section, lobes filled to one side.
  enabledWiggle: false, spacingWiggle: 10, angleWiggle: 90, gainWiggle: 1, detrendWiggle: 16, clipWiggle: 1.5,
  lobesWiggle: 'positive', pitchWiggle: 2,
  colorWiggle: '#1a1a1a', weightWiggle: 0.6, opacityWiggle: 1, dashWiggle: 'solid',
  hypsoWiggle: false, hypsoModeWiggle: 'elevation', hypsoBandedWiggle: false, hypsoIntervalWiggle: 10,
  // Summit envelope — a net on the surface that rests on the crests.
  enabledEnvelope: false, spanEnvelope: 200, spacingEnvelope: 8, angleEnvelope: 0, crossEnvelope: true,
  clearanceEnvelope: 0.03, wholeEnvelope: false, dropsEnvelope: false,
  colorEnvelope: '#1a1a1a', weightEnvelope: 0.6, opacityEnvelope: 1, dashEnvelope: 'solid',
  hypsoEnvelope: false, hypsoModeEnvelope: 'elevation', hypsoBandedEnvelope: false, hypsoIntervalEnvelope: 10,

  // Roughness mesh — a Delaunay or Voronoi net, dense where the ground is rugged.
  enabledRugged: false, countRugged: 3000, gammaRugged: 1, floorRugged: 0.12,
  radiusRugged: 1, kindRugged: 'delaunay', seedRugged: 11,
  colorRugged: '#1a1a1a', weightRugged: 1, opacityRugged: 0.9, dashRugged: 'solid',
  hypsoRugged: false, hypsoModeRugged: 'elevation', hypsoBandedRugged: false, hypsoIntervalRugged: 10,

  // ── Colour modes ──────────────────────────────────────────────────────────
  // Every mode above takes its colour as one scalar into the shared gradient.
  // These nine break that: a lookup, an area, a separation, a classification.
  // None of them carries its own palette *array* — `geometryKey` stringifies,
  // so an array here would be invisible to the rebuild. They quantise
  // `gradientStops` instead, which already lives in GEOMETRY_NON_SCALAR.

  // Indexed — colour as a 2D lookup: elevation tier by slope class, Bayer
  // dithered between adjacent entries.
  enabledIndexed: false, tiersIndexed: 6, slopeBandsIndexed: 2,
  steepShiftIndexed: 0.35, ditherIndexed: 1, spacingIndexed: 2,
  colorIndexed: '#000000', weightIndexed: 1, opacityIndexed: 1, dashIndexed: 'solid',
  hypsoIndexed: false, hypsoModeIndexed: 'elevation', hypsoBandedIndexed: false, hypsoIntervalIndexed: 10,

  // Outrun — additive glow under a near-white filament.
  enabledOutrun: false, levelsOutrun: 16, whitenOutrun: 0.35,
  colorOutrun: '#ff2d95', weightOutrun: 1.2, opacityOutrun: 0.95, dashOutrun: 'solid',
  glowWeightOutrun: 8, glowOpacityOutrun: 0.14,
  hypsoOutrun: true, hypsoModeOutrun: 'elevation', hypsoBandedOutrun: false, hypsoIntervalOutrun: 10,

  // Riso — three spot inks, screened at 15/45/75°, deliberately out of register.
  // `limitRiso` at 3 is off: three inks cannot sum past 3.0, so the cap
  // cannot bind. Lower it and the shadows go flat, the way an overloaded
  // press does. `offsetRiso` at 0 is a press in perfect register.
  enabledRiso: false, pitchRiso: 2, offsetRiso: 1.4, limitRiso: 3, azimuthRiso: 315,
  colorARiso: '#ff48b0', colorBRiso: '#5ec8e5', colorCRiso: '#ffe800',
  gammaARiso: 2.6, gammaBRiso: 2, gammaCRiso: 2.2, seedRiso: 42,
  // No `colorRiso`: the three separations each carry their own ink, and
  // nothing reads a base colour for this mode.
  weightRiso: 3, opacityRiso: 1, dashRiso: 'solid',
  // Multiply the three inks. Off for plates before format 9, which drew them normally.
  overprintRiso: true,
  hypsoRiso: false, hypsoModeRiso: 'elevation', hypsoBandedRiso: false, hypsoIntervalRiso: 10,

  // Mineral — five materials classified by slope and curvature, each grained.
  enabledMineral: false, spacingMineral: 2, radiusMineral: 2,
  steepMineral: 0.62, brokenMineral: 0.45, grainMineral: 0.28,
  colorAMineral: '#3e2a1f', colorBMineral: '#8c4a2f', colorCMineral: '#c97b3c',
  colorDMineral: '#5e6e54', colorEMineral: '#d8cbb0',
  colorMineral: '#3e2a1f', weightMineral: 1, opacityMineral: 1, dashMineral: 'solid',
  hypsoMineral: false, hypsoModeMineral: 'elevation', hypsoBandedMineral: false, hypsoIntervalMineral: 10,

  // Landforms — ten shapes by geomorphons (utils/landforms.js), one ink each:
  // flat, peak, ridge, shoulder, spur, slope, hollow, footslope, valley, pit.
  // Search in metres and flatness in degrees, so it needs true units; a PNG
  // gets them from Pixel size and Relief, as Slope Classes does.
  enabledLandform: false, spacingLandform: 2, searchLandform: 300, flatLandform: 1, radiusLandform: 2,
  cellMetresLandform: 10, reliefLandform: 1000,
  colorALandform: '#e9e3d3', colorBLandform: '#4a1a10', colorCLandform: '#a4462a',
  colorDLandform: '#e0b27a', colorELandform: '#cf8550', colorFLandform: '#cdbf9e',
  colorGLandform: '#8fb3a6', colorHLandform: '#bed3ae', colorILandform: '#3e7a8a',
  colorJLandform: '#1b3a55',
  colorLandform: '#a4462a', weightLandform: 1, opacityLandform: 1, dashLandform: 'solid',
  hypsoLandform: false, hypsoModeLandform: 'elevation', hypsoBandedLandform: false, hypsoIntervalLandform: 10,

  // Land cover — the loaded plate's own classes, inked from the imagery.
  // `sourceCover` picks between the continuous plate and the flat class colours;
  // there is no colour table here because the classes bring their own.
  enabledCover: false, spacingCover: 2, sourceCover: 'plate', grainCover: 0.12,
  colorCover: '#8a8f98', weightCover: 1, opacityCover: 1, dashCover: 'solid',
  hypsoCover: false, hypsoModeCover: 'elevation', hypsoBandedCover: false, hypsoIntervalCover: 10,

  // Watershed — D8 catchments, one flat ink each.
  enabledShed: false, spacingShed: 2, inksShed: 10, minBasinShed: 0.4, radiusShed: 3,
  shadeShed: 0.32, azimuthShed: 315, seedShed: 11,
  colorShed: '#ff3d6e', weightShed: 1, opacityShed: 1, dashShed: 'solid',
  hypsoShed: false, hypsoModeShed: 'elevation', hypsoBandedShed: false, hypsoIntervalShed: 10,

  // Vector layers (OSM / GeoJSON / GPX) carry their own style on their layer
  // records instead of flat params here — there is an unbounded number of them
  // and they are created at runtime. See VECTOR_LAYER_DEF in utils/vectorLayers.js.

  // ── The sun ───────────────────────────────────────────────────────────────
  // Two ways to place it, and the convention is the default on purpose.
  //
  // Every azimuth in this file is a **true bearing**: 0° north, 90° east. It was
  // not until v1.14.0 — the light was built as `(cos az, sin alt, sin az)`,
  // which puts 0° at the raster's eastern edge, so the whole scale sat a quarter
  // turn from a compass and `tanakaSunAzimuth` disagreed with `hillshadeAzimuth`
  // at the same number. Every stored azimuth gained 90° in the migration, so the
  // plates are unchanged and only the labels are true.
  //
  // Every *sun* here opens at 315°, the cartographic north-west. That is the
  // convention because light from the upper left is what defeats the
  // relief-inversion illusion, and it is the number the panel has claimed since
  // long before it was true. Tanaka has sat there all along; v1.14.1 brought the
  // hillshade, Isophotes, Engraving, Riso and Watershed to join it, so for the
  // first time every sun in the app opens from the same corner.
  //
  // Bundled presets are not touched by that. A preset is a composition and it
  // carries its own light; only a fresh start and `Reset all` see this.
  //
  // The date is a stored solstice rather than "today" for the same reason a seed
  // is a number: a preset has to draw the same plate tomorrow. `hillshadeLat`
  // and `hillshadeLon` are the fallback for a plain PNG, which carries no
  // location to read — they name the Erzberg, which is the mountain this tool
  // was written for. A GeoTIFF answers both from its own bounding box and these
  // are ignored. See utils/solar.js.
  hillshadeAlmanac: false,
  hillshadeDate: '2026-06-21', hillshadeHour: 9, hillshadeZone: 1,
  hillshadeLat: 47.53, hillshadeLon: 14.89,

  // Hillshade
  showHillshade: false, hillshadeAzimuth: 315, hillshadeAltitude: 45,
  hillshadeIntensity: 1.0, hillshadeOpacity: 0.6, hillshadeExaggeration: 2.0,
  hillshadeHighlightColor: '#ffffff', hillshadeShadowColor: '#000000',
  hillshadeCastShadows: false, hillshadeShadowSteps: 64,
  hillshadeShadowSoftness: 1.5, hillshadeShadowDarkness: 0.85,
  showSun: false,

  // Multi-directional hillshade
  hillshadeMultiDir: false,
  // Local light: the bearing turned at each place to cross the ridges, as Swiss
  // hand shading does. Radius in world units is the scale of ridge it reads;
  // the turn is capped at `hillshadeLocalTurn` degrees. See surfaceFields.js.
  hillshadeLocal: false, hillshadeLocalRadius: 30, hillshadeLocalTurn: 45,

  // Slope & Aspect shading. Slope is in true degrees: full colour at
  // `slopeShadeMax`, in bands of `slopeShadeBand` degrees (0 is smooth).
  showSlopeShade: false, slopeShadeOpacity: 0.75, slopeColorLow: '#86efac', slopeColorHigh: '#dc2626',
  slopeShadeMax: 45, slopeShadeBand: 0, slopeShadeTrue: true,

  // Aspect map overlay. Bivariate: the hue fades to grey as the ground flattens,
  // reaching full colour at `aspectMapFull` degrees.
  showAspectMap: false, aspectMapOpacity: 0.8, aspectMapBivariate: true, aspectMapFull: 30,

  // The ground's scale on a plain heightmap, for the layers that read true
  // degrees. A GeoTIFF supplies both itself.
  groundCellMetres: 10, groundRelief: 1000,

  // Local relief: the ground minus a blur of itself, as two colours.
  showLocalRelief: false, localReliefRadius: 40, localReliefGain: 1, localReliefOpacity: 0.8,
  localReliefLow: '#2f5d8a', localReliefHigh: '#b5472d',

  // Curvature: convex ground one colour, hollows the other.
  showCurvShade: false, curvShadeRadius: 8, curvShadeGain: 1, curvShadeOpacity: 0.8,
  curvShadeConvex: '#c0561a', curvShadeConcave: '#2f6690',

  // Openness, as grey or as a Red Relief Image Map.
  showOpenness: false, opennessRed: true, opennessReach: 32, opennessGain: 1.5,
  opennessOpacity: 0.85, opennessRedFull: 45,

  // Texture shading (Leland Brown): the fractional Laplacian of the ground.
  showTexShade: false, texShadeDetail: 0.8, texShadeContrast: 1.2, texShadeOpacity: 0.8,

  // Aerial perspective: low ground fades into haze.
  showAerial: false, aerialStrength: 0.6, aerialColor: '#6f8fb0', aerialGamma: 1.6,

  // Wetness: where water gathers, from the topographic wetness index.
  showWetness: false, wetnessFrom: 0.45, wetnessOpacity: 0.8, wetnessColor: '#1f6fb5',

  // Sunlight: hours of direct sun over a year or the hillshade's date, as a tint.
  showSunTint: false, sunTintPeriod: 'year', sunTintOpacity: 0.7,
  sunTintShade: '#2d4a7a', sunTintSun: '#f0c24b',

  // Ambient occlusion (Sky View Factor)
  showAO: false, aoStrength: 0.7, aoRays: 8,

  // Water fill
  showWaterFill: false, waterLevel: 0.3, waterColor: '#1a78c2', waterOpacity: 0.82,

  // Tanaka contours
  tanakaContours: false, tanakaSunAzimuth: 315, tanakaWeightBright: 2.5, tanakaWeightDark: 0.5,

  // Global Gradient Stops
  gradientStops: GRADIENT_PRESETS['Jet'],

  /*
   * Which land-cover classes each draw mode is allowed to mark.
   *
   * Generated rather than typed out, because there is one per mode and the list
   * of modes is already stated once in `drawModes.js`. Writing them by hand
   * would mean a new mode silently arriving without a mask — it would build over
   * the whole raster while every other layer honoured the stencil, which reads
   * as a rendering bug rather than a missing default.
   *
   * 0 means every class, which is what a layer that has never met a cover plate
   * wants. The key ends in the mode id like every other per-mode parameter, so
   * `sectionParams` files each one under its own mode with no table to maintain.
   */
  ...Object.fromEntries(DRAW_MODE_IDS.map((id) => [`coverMask${id}`, 0])),

  /*
   * Which hand-drawn masks each draw mode is restricted to.
   *
   * Generated for the same reason `coverMask*` is, and a separate key rather
   * than the same one because the two stencils answer different questions and
   * a layer may carry both. Cover says what the ground *is*; a painted mask
   * says which part of the picture you meant.
   *
   * 0 means the whole raster. A selection is a bitmask over the mask list in
   * panel order, so it is one number through the parameter bus, the preset file
   * and the rebuild key — exactly as the class selection is.
   */
  ...Object.fromEntries(DRAW_MODE_IDS.map((id) => [`layerMask${id}`, 0])),

  /*
   * Which landforms each draw mode marks: a bit set over the ten shapes of
   * utils/landforms.js, read with the Landforms mode's settings. 0 means every
   * landform, which is every layer by default and every older preset.
   */
  ...Object.fromEntries(DRAW_MODE_IDS.map((id) => [`formMask${id}`, 0])),

  /*
   * Z offset and plumb lines per mode (builders/lift.js). `zOffset<Id>` raises
   * the mode's marks by that many times the terrain's relief: an exploded view
   * of a masked region over the whole ground. `plumb<Id>` draws dashed
   * verticals from a few points of each region down to the ground. 0 and off
   * draw every mode on the ground, as every older preset did.
   */
  ...Object.fromEntries(DRAW_MODE_IDS.map((id) => [`zOffset${id}`, 0])),
  ...Object.fromEntries(DRAW_MODE_IDS.map((id) => [`plumb${id}`, false])),
  /*
   * The plumb lines' style. Ink '' is the mode's own. Weight and opacity are
   * times the mode's and resolved render-side. Dash, gap and size are percent
   * of relief and of the plate's half width, as in builders/lift.js.
   */
  ...Object.fromEntries(DRAW_MODE_IDS.flatMap((id) => [
    [`plumbColor${id}`, ''],
    [`plumbWeight${id}`, 0.6],
    [`plumbOpacity${id}`, 1],
    [`plumbDash${id}`, 4],
    [`plumbGap${id}`, 4],
    [`plumbMark${id}`, 'ring'],
    [`plumbSize${id}`, 0.6],
    [`plumbEnds${id}`, 'both'],
    [`plumbPoints${id}`, 'all'],
    [`plumbSpacing${id}`, 12],
    // Stack by landform: 'form' floats each landform tier at its own height.
    [`zStack${id}`, 'off'],
    // The raised region's outline on the ground: 'off', 'solid' or 'dashed'.
    [`footprint${id}`, 'off'],
  ])),

  /*
   * A soft ramp per mode: the gradient drawn through the viewport's old ACES
   * curve, as every line ramp was before format 10. The curve lifts and pales
   * the colours, so a soft ramp reads as a light version of a fill drawn with
   * the same stops. Off by default, which is every older preset.
   */
  ...Object.fromEntries(DRAW_MODE_IDS.map((id) => [`hypsoSoft${id}`, false])),

  /*
   * Occlusion per mode. `walls<Id>`: under *Occluder: Lines*, or under both
   * models for a solid mode (Pillars), whether the mode hangs a wall under its
   * strokes that hides what is behind them (off for the marks and overlays
   * flagged `walls: false` in drawModes.js). `halo<Id>`: a
   * gap, in pixels, that lines farther away get where they pass behind this
   * mode's strokes; 0 is none.
   */
  ...Object.fromEntries(DRAW_MODES.map((m) => [`walls${m.id}`, m.walls !== false])),
  ...Object.fromEntries(DRAW_MODE_IDS.map((id) => [`halo${id}`, 0])),

  /*
   * `dotStep<Id>`: the distance between the centres of the round dots of a
   * line with the dotted dash, in dot diameters. 2.2 is the step every dotted
   * line had before the control existed.
   */
  ...Object.fromEntries(DRAW_MODE_IDS.map((id) => [`dotStep${id}`, 2.2])),

  /*
   * Copies of draw modes: one mode, several settings. Each is
   * `{ uid, mode, name, values }`, where `values` is a snapshot of every key the
   * mode's section owns, taken when the copy was made and edited on its own
   * from then on. The dispatcher builds each enabled copy after its mode, with
   * `values` over the bus. See utils/geometryBuilders.js.
   */
  modeCopies: [],
}

export const POINTS_DEF = {
  showPoints: false, pointColor: '#2e7bff', pointSize: 4,
  // Scales the sprite's whole alpha falloff, core and halo together, so the
  // soft edge keeps its profile instead of hard-cutting as it fades. Shared by
  // both fields, and applied to the murmuration's streaks too.
  pointOpacity: 1,
  // Which field the Particles section draws. 'hologram' pins a particle to every
  // terrain cell and displaces it in the vertex shader; 'murmuration' runs a
  // boids flock on the CPU. They share the toggle, the size and the colours and
  // nothing else — see src/utils/murmuration.js.
  particleMode: 'hologram',
  // Grid-cell stride between particles: 1 = one per cell (dense carpet),
  // higher = sparse field. The only density control — the home buffer is
  // otherwise one particle per valid terrain cell. Hologram mode only; the flock
  // is sized by flockCount instead.
  particleSpacing: 1,
  // Hologram field (GPU-animated). `animateParticles` toggles the motion of
  // both fields.
  animateParticles: true,
  holoGlowColor: '#7df9ff', holoFloat: 1, holoNoiseAmt: 1, holoNoiseScale: 1,
  holoFlowSpeed: 1, holoMaskContrast: 1.5, holoShimmer: 0.4,

  // ── Murmuration ────────────────────────────────────────────────────────────
  // Every weight below is a unitless multiplier. The distances and speeds they
  // scale are fractions of the terrain's own extent (see the constants at the
  // top of murmuration.js), so a setting that reads well on one heightmap reads
  // well on the next instead of needing re-tuning per raster.
  flockCount: 2000, flockSeed: 42, flockSpeed: 1,
  flockCohesion: 1, flockAlignment: 1.2, flockSeparation: 1.5,
  flockPerception: 1,
  flockRoost: 1, flockRoostHeight: 1,   // pull toward, and height above, the summit
  flockClearance: 1, flockLift: 1,      // ground clearance, ridge updraft
  flockTurbulence: 0.5,
  // Streaks, not dots, by default: at any distance where the whole flock fits on
  // screen a bird is a couple of pixels, and it is the streak that shows which
  // way the thing is moving.
  flockTrail: 2,
  flockPredator: false, flockPredatorFear: 1,
  // Ground shadows. Direction comes from the hillshade sun (azimuth/altitude) so
  // the flock is lit the same way the terrain under it is — see murmuration.js.
  flockShadow: true, flockShadowOpacity: 0.35, flockShadowSize: 1,
  flockShadowSpread: 1.5, flockShadowColor: '#000000',
  // Audio reactivity. Reads the Soundscapes spectrogram at the playhead — the
  // same analysis the terrain is built from — so the flock and the landscape
  // never disagree about what the track is doing. See utils/audioFeatures.js.
  flockAudio: false, flockAudioDrive: 1,
  flockAudioSpeed: 1, flockAudioPulse: 1, flockAudioShimmer: 1, flockAudioStartle: 1,
  // The two that land *on* the beat rather than after it: Size is a shader
  // uniform and Burst writes velocity directly, so neither waits for the
  // integrator. Sync reads slightly ahead of the playhead to cancel the lag the
  // force-based channels still carry — possible only because the whole
  // spectrogram exists before playback starts.
  flockAudioSize: 1, flockAudioBurst: 1, flockAudioSync: 0.04,
  // Per-channel input windows: which slice of that channel's 0…1 signal is
  // stretched across the full response. The default is the whole range, which
  // suits a track with dynamics; a dense one needs the floor cut away before
  // anything reads as a hit. Burst starts windowed because raw onset values sit
  // low and a wall of small ones disperses the flock.
  flockAudioPaceLo: 0, flockAudioPaceHi: 1,
  flockAudioPulseLo: 0, flockAudioPulseHi: 1,
  flockAudioShimmerLo: 0, flockAudioShimmerHi: 1,
  flockAudioSizeLo: 0, flockAudioSizeHi: 1,
  flockAudioBurstLo: 0.15, flockAudioBurstHi: 0.9,
}
export const VIEW_DEF = {
  tilt: 50, rotation: 0, cameraRoll: 0, zoom: 0.75,
  fov: 60, orthographic: false,
  // Plan oblique relief (Jenny and Patterson, 2007): a straight-down parallel
  // view in which each point moves up the sheet by its height over the tangent
  // of `obliqueAngle`. Mountains stand up and lean over the ground behind
  // them; the ground plane itself keeps its true shape and scale.
  planOblique: false, obliqueAngle: 45,
  // Explode: a factor on every mode's and copy's Z offset (builders/lift.js),
  // so one slider opens and closes the exploded view. Geometry, not a uniform.
  explode: 1,
  // Supersampling multiplier on top of the device pixel ratio. Dense 1px line
  // fields are undersampled and "boil" during pan/rotate; 2× rendering cuts
  // hard pixel flips by ~97% (measured) at 4× fragment cost. Render-side only.
  renderScale: 1,
  // Orbit-target offset. X and Y are the two ground-plane axes (world X and
  // Z); Z raises the target off the ground (world Y).
  panX: 0, panY: 0, panZ: 0,
  // Auto-rotate turns one axis: 'Y' (Heading), 'turntable' or 'roll'.
  autoRotate: false, autoRotateSpeed: 0.2, autoRotateAxis: 'Y', autoRotateDir: 1,
  // A turn of the plate about the screen's vertical axis, in degrees.
  turntable: 0,
  showGuides: false, showRawTerrain: false,
  // The centre guides' line: width in pixels, opacity, colour ('' takes black
  // or white against the background) and dash ('solid', 'dashed', 'dotted').
  guideWeight: 1, guideOpacity: 0.25, guideColor: '', guideDash: 'solid',
  // Paper framing. The overlay shows where the page edges fall, and SVG export
  // emits only what lands inside — cut at the boundary, not hidden behind a
  // clip path. Offsets are fractions of the canvas so they survive a resize;
  // margin is a fraction of the frame's shorter side. See utils/frame.js.
  showFrame: false, framePaper: 'iso', frameLandscape: false, frameCustomRatio: 1.414,
  frameScale: 0.85, frameOffsetX: 0, frameOffsetY: 0, frameMargin: 0,
  // Composition guides inside the paper frame's margin: a comma list of
  // 'centre', 'thirds', 'golden' and 'diagonals', and their line. An overlay,
  // so no export draws them.
  frameGuides: '', frameGuideWeight: 1, frameGuideOpacity: 0.5, frameGuideColor: '', frameGuideDash: 'solid',
  // The PNG at print size: the sheet alone, `plotWidthMm` wide at this many
  // dots per inch, with the DPI written into the file. 0 keeps the trimmed
  // capture.
  framePrintDpi: 0,
  // The two marks that say where the sheet is and which way up it goes. Both
  // are ink: they are drawn in the viewport, composited into the PNG and
  // written into the SVG as their own Inkscape layer. Named `frame*` because
  // they belong to the sheet — and because that prefix is what puts them on the
  // render side of `params.js`, where a paper decision cannot cost a rebuild of
  // the terrain. See utils/sheetMarks.js.
  frameScaleBar: false, frameNorth: false,
  frameMarkScale: 1, frameMarkColor: '#000000',
  // More of the sheet, drawn with the same ink: magnetic north beside the
  // arrow, a title block of facts the plate already knows, and coordinate
  // ticks or a grid along the edge, in the raster's grid or in degrees. See
  // utils/sheetFacts.js.
  frameMagnetic: false,
  frameTitle: false, frameTitleText: '', frameTitleFacts: 'projection,interval,range,source,date',
  frameGrid: 'off', frameGridUnits: 'grid',
  // The typeface every sheet mark is lettered in: 'sans', 'mono' or 'serif',
  // or 'line' for the single-line face `frameMarkLineFont`, drawn as strokes.
  frameMarkFont: 'sans', frameMarkLineFont: 'HersheySans1',
  // The legend: what each colour and line on the plate stands for, drawn with
  // the sheet marks in a corner of the sheet. `legendParts` picks the groups
  // (ramp, class, surface, line); `legendInk` letters it, and '' takes the
  // marks' ink. See utils/legend.js.
  legendOn: false, legendCorner: 'bl', legendParts: 'ramp,class,surface,line',
  legendScale: 1, legendSteps: 7, legendInk: '', legendCaps: true, legendBox: false,
  legendHeading: '',
  // The title over the line samples ('' draws none), and the samples switched
  // off in the panel, as keys: `mode:<id>`, `copy:<uid>` or `vector:<id>`.
  // `legendOrder` lists the same keys in the order the panel set.
  // `legendNames` is a JSON object of sample key → the name typed for it.
  legendLineTitle: 'Layers', legendHide: '', legendOrder: '', legendNames: '',

  // ── Anaglyph ──────────────────────────────────────────────────────────────
  // A modifier rather than a mode: it takes whatever the fifty-six modes are
  // drawing and makes it stereo, for the cost of drawing each layer twice.
  //
  // The offset is a lateral *world* translation, which under the perspective
  // camera is a real eye separation — a near mark moves further across the
  // screen than a far one, and that difference is the depth. Under the
  // orthographic camera it is a rigid shift with no depth in it, and the panel
  // says so rather than letting you wonder why the glasses do nothing.
  //
  // `anaglyphEye` is a multiplier on the terrain's own reach, not a world
  // distance: a separation that reads on a 400-unit quarry is invisible on a
  // 12 000-unit massif. The two inks are the filters the glasses carry — red on
  // the left lens, cyan on the right — and they multiply, because these plates
  // are drawn on paper and multiply is the blend that can only darken.
  anaglyph: false, anaglyphEye: 2,
  anaglyphLeft: '#ff2020', anaglyphRight: '#20e0ff',

  // ── The plot ──────────────────────────────────────────────────────────────
  // How wide the sheet is on paper. The one fact the exporter cannot know and
  // will not guess: it writes pixel dimensions rather than millimetres, on
  // purpose, and every physical number — the plot's duration, the map's ratio —
  // needs this to exist. 297 mm is A4's long edge.
  plotWidthMm: 297,
  // Off by default, and it is not timidity. Re-ordering strokes changes which
  // ink lies on top where two of different colours cross, on screen and on
  // paper alike, so it is the user's decision rather than the exporter's — and
  // the preflight prints what it would save so the decision is an informed one.
  // See utils/penRoute.js.
  plotPenOrder: false,
  // The SVG's layer tree: one top layer per pen layer, or one per ink.
  plotGroupBy: 'layer',
  // Pen-stroke clean-up in the SVG, in mm on paper. Each is off at 0.
  plotSimplifyMm: 0,
  plotMinLengthMm: 0,
  plotJoinGapMm: 0,
  plotDedupeMm: 0,
  plotPasses: 1,
  // 'pen' fits the clean-up to each layer's own pen (Recommended values);
  // 'custom' uses the four values above as they are set.
  plotCleanup: 'custom',
  // Pens switched off in the plot view, by pen id: they keep their slot and
  // are left out of the file, to plot the sheet one pen at a time.
  plotPensOff: {},
  // The pen's tip width in mm. Recommended values and Pen preview read it:
  // the SVG keeps the stroke widths of the plate.
  plotPenMm: 0.3,
  // The plotter's speeds and lift time are not here: they belong to the
  // plotter, not to a plate. See utils/plotterProfile.js.
  // Draws every line on screen at the pen tip's width on paper. Screen only.
  plotPenPreview: false,
  // Filled areas (Indexed, Mineral, Land cover, Watershed) as a fill or as hatch
  // strokes a pen can draw. The pitch is millimetres on paper at full contrast.
  plotAreaFill: 'solid', plotHatchPitch: 0.8, plotHatchAngle: 45,
  // Real pens, set in the plot view. Off, the SVG keeps the plate's inks. On,
  // each ink plots with a pen from the library (utils/penLibrary.js): the one
  // mapped to it in `plotPenMap` (ink hex, or `layer:<id>` for a layer in many
  // inks, to a pen id), else the nearest by colour. `plotSlots` holds the
  // carousel slots set by hand, pen id to slot. `plotHatchRule` crosses the
  // hatch of dark areas: auto above half tone, never or always.
  plotPens: false, plotPenMap: {}, plotSlots: {}, plotHatchRule: 'auto',
}
