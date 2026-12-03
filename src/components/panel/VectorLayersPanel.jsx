/**
 * The Vector Layers section: its panel, its pickers and its diagnostics.
 *
 * Seven components, 996 lines, lifted whole out of `Sidebar.jsx`. Nothing was
 * rewritten — every one of them already took props and closed over nothing, so
 * this is a move and not a refactor. `VectorLayersPanel` is the only one the
 * panel itself names; the other six exist to build it.
 *
 * They came out because a third of `Sidebar.jsx` was components that were not
 * sections, sitting above the one function that renders them. The `panel/`
 * directory already held exactly this kind of thing — `TextSection`,
 * `ErosionSection`, `FeaturePicker`, `CoverMap` — and this is the largest
 * cluster that had not joined them.
 */
import { ModeStyleOverride } from './ModeStyleOverride'
import { reachError } from '../../utils/netError'
import { useEffect, useMemo, useRef, useState } from 'react'

import { useStore } from '../../store/useStore'

import { bboxToWgs84, classifyCRS, crsDisplayName, isInvertible, wgs84ExtentKm } from '../../utils/geoCoords'
import { DEFAULT_OSM_CATEGORIES, OSM_CATEGORIES, OSM_DETAIL_LABEL, detailTierFor, isQueryId, matchesQuery, parseTagQuery, queryId } from '../../utils/osmCategories'
import { OSM_ATTRIBUTION, fetchOsm } from '../../utils/osmFetch'
import { featureLabel, toggleHidden } from '../../utils/vectorLayers'

import { CANCELLED } from '../../utils/pacing'
import { iconUrl, loadIconManifest } from '../../utils/iconCatalogue'

import { loadSingleLineManifest } from '../../utils/textGeometry'

import { ACCENT, ACCENT_DEEP, BORDER, Btn, Chevron, ColorRow, DIM, EyeIcon, FontSelect, GripIcon, Heading, HIDDEN_OPACITY, InlineSl, LoadBtn, MONO, MUTED, ON_ACCENT, RowBtn, SegGroup, SegRow, Sub, SUNK, SURF, TEXT, Tog, WARN } from './ui'

import { useStackDrag } from './stackDrag'
import { DecorControls, HatchControls } from './VectorDecor'

const MAX_FEATURE_ROWS = 200

function Orientation({ layer, set, viewTilt, viewSpin }) {
  return (
    <>
      <Tog label="Face camera" small checked={layer.iconFaceCamera}
        onChange={(v) => set({ iconFaceCamera: v })}
        help="Keeps the icon and its labels square to the view as you orbit. Switch it off to aim them by hand — useful when you are composing one particular frame to export." />
      {!layer.iconFaceCamera && (
        <Sub>
          <InlineSl label="Tilt" min={0} max={90} step={1} value={layer.iconTilt}
            fmt={(v) => `${Math.round(v)}°`} onChange={(v) => set({ iconTilt: v })}
            testId={`icon-tilt-${layer.id}`} />
          <InlineSl label="Spin" min={-180} max={180} step={1} value={layer.iconSpin}
            fmt={(v) => `${Math.round(v)}°`} onChange={(v) => set({ iconSpin: v })}
            testId={`icon-spin-${layer.id}`} />
          <Btn size="xs" onClick={() => set({ iconTilt: viewTilt, iconSpin: viewSpin })}
            data-testid={`icon-match-${layer.id}`}
            style={{ width: '100%', padding: 4, marginTop: 2, color: DIM }}>Match view</Btn>
        </Sub>
      )}
    </>
  )
}

/**
 * Why the vector layers are not on the terrain, when they are not.
 *
 * Everything this reports used to look identical on screen: an unsupported
 * projection, a track from another valley and a raster with no georeferencing at
 * all each ended as points silently dropped for being out of bounds. They need
 * different fixes, so they get different sentences — and the ones the user can
 * fix by reprojecting get the command that does it.
 */
function VectorDiagnostics({ crs, crsName, coverage, error, hasFeatures, uploadsOnly }) {
  const c = classifyCRS(crs)
  const status = coverage?.status ?? 'empty'

  const note = (color, children) => (
    <div style={{
      fontSize: 10, color, lineHeight: 1.5, marginBottom: 4,
      background: SUNK, border: `1px solid ${BORDER}`,
      borderRadius: 5, padding: '4px 8px',
    }}>{children}</div>
  )
  const warn = WARN
  const fix = <><br />Reproject it first: <code style={{ color: DIM }}>gdalwarp -t_srs EPSG:4326 in.tif out.tif</code></>

  if (error) return note('#ef4444', error)

  if (c.kind === 'none')
    return note(warn, <>This GeoTIFF carries no georeferencing, so features cannot be placed on it.</>)

  if (!c.supported)
    return note(warn, <>
      Projection <b>{crsDisplayName(crs, crsName)}</b> is not one this tool can place WGS84 features in.{fix}
    </>)

  // The asymmetry worth stating: uploads only need the forward projection, but
  // asking OpenStreetMap what is inside the extent needs the inverse, and the
  // inverse is the narrower of the two.
  if (!isInvertible(crs))
    return note(MUTED, <>
      This GeoTIFF does not record its projection, so its extent cannot be turned into an
      OpenStreetMap query. GeoJSON and GPX uploads still work.
    </>)

  if (!hasFeatures) return null

  if (status === 'outside')
    return note(warn, <>
      None of the {coverage.total.toLocaleString()} loaded vertices fall inside this GeoTIFF — the
      features and the raster cover different areas{c.accuracy === 'guess' ? ', or the assumed UTM zone is wrong' : ''}.
    </>)

  // Partial coverage means something different depending on where the features
  // came from. An upload landing half off the raster is a mismatch worth
  // flagging. An OSM fetch is *defined* by the raster's extent, and Overpass
  // returns whole ways that cross its edge — so partial is the normal outcome
  // there, and warning about it would cry wolf on every single fetch.
  if (status === 'partial' && uploadsOnly)
    return note(warn, <>
      {coverage.inside.toLocaleString()} of {coverage.total.toLocaleString()} vertices fall inside
      the GeoTIFF; the rest are clipped.
    </>)

  // Placed, but on an assumption worth stating — an inferred zone or an
  // unapplied datum shift both put the lines tens to hundreds of metres out.
  if (status === 'ok' && c.accuracy === 'guess')
    return note(MUTED, <>This GeoTIFF does not record its projection. The UTM zone is inferred, so alignment is approximate.</>)
  if (status === 'ok' && c.accuracy === 'approx')
    return note(MUTED, <>{crsDisplayName(crs, crsName)} uses a datum this tool does not shift for; features may sit up to a few hundred metres off.</>)

  return null
}

/**
 * Choosing an SVG icon for a point layer, and orienting it in 3D.
 *
 * The picker previews each icon with an ordinary `<img>` pointed at the file in
 * `public/icons/` — the same trick the preset tiles use for their thumbnails,
 * and the reason the icons are shipped as files rather than generated into a
 * module.
 *
 * Everything here is render-side: the worker never learns that icons exist, so
 * dragging Size or Tilt is a frame, not a rebuild.
 */
/**
 * Open eye, or struck through when the layer is hidden.
 *
 * Inline rather than one of the files in `public/icons/` — those are data the
 * user draws *with*, fetched at runtime and flattened into terrain geometry.
 * A control in the panel is not that, and routing it through the icon catalogue
 * would make the chrome depend on the content.
 */

/**
 * Choosing an SVG icon for a point layer, and orienting it in 3D.
 *
 * The picker previews each icon with an ordinary `<img>` pointed at the file in
 * `public/icons/` — the same trick the preset tiles use for their thumbnails,
 * and the reason the icons are shipped as files rather than generated into a
 * module.
 *
 * Everything here is render-side: the worker never learns that icons exist, so
 * dragging Size or Tilt is a frame, not a rebuild.
 */
/**
 * One mark's ink: stroke colour, width and opacity, then fill colour and
 * opacity behind its own switch.
 *
 * The same block serves the icon and the labels, because they want the same six
 * numbers and want them *separately* — a summit triangle is not the road that
 * shares its colour, and lettering is neither. `prefix` picks which set of
 * fields it writes; `layerStyle` reads them back with the matching cascade.
 *
 * Everything but the width shows the value in force rather than the value
 * stored: a colour left at `null` displays the layer's, so the swatch is never
 * blank and never lies. Touching it writes the field and parts company, which
 * is what **Match layer** undoes.
 */
/**
 * `noFill` is the single-line label case. A stroke face has no interior — its
 * glyphs are centre lines, not contours — so a fill would triangulate an open
 * path into a smear. The setting is kept on the layer rather than cleared, so
 * switching back to an outline face restores what it was.
 */

/**
 * One mark's ink: stroke colour, width and opacity, then fill colour and
 * opacity behind its own switch.
 *
 * The same block serves the icon and the labels, because they want the same six
 * numbers and want them *separately* — a summit triangle is not the road that
 * shares its colour, and lettering is neither. `prefix` picks which set of
 * fields it writes; `layerStyle` reads them back with the matching cascade.
 *
 * Everything but the width shows the value in force rather than the value
 * stored: a colour left at `null` displays the layer's, so the swatch is never
 * blank and never lies. Touching it writes the field and parts company, which
 * is what **Match layer** undoes.
 */
/**
 * `noFill` is the single-line label case. A stroke face has no interior — its
 * glyphs are centre lines, not contours — so a fill would triangulate an open
 * path into a smear. The setting is kept on the layer rather than cleared, so
 * switching back to an outline face restores what it was.
 */
function Ink({ layer, set, prefix, help = {}, noFill = false }) {
  const id = layer.id
  const F = (k) => layer[prefix + k]
  const color = F('Color') ?? layer.color
  const opacity = F('Opacity') ?? layer.opacity
  const inherited = ['Color', 'Opacity', 'FillColor', 'FillOpacity'].every((k) => F(k) == null)

  return (
    <>
      <ColorRow label="Colour" value={color} testId={`${prefix}-color-${id}`}
                onChange={(v) => set({ [`${prefix}Color`]: v })} />
      <InlineSl label="Width" min={0.25} max={8} step={0.25} value={F('Weight')}
        onChange={(v) => set({ [`${prefix}Weight`]: v })} testId={`${prefix}-weight-${id}`}
        help={help.weight} />
      <InlineSl label="Opacity" min={0} max={1} step={0.01} value={opacity}
        fmt={(v) => Math.round(v * 100) + '%'} testId={`${prefix}-opacity-${id}`}
        onChange={(v) => set({ [`${prefix}Opacity`]: v })} help={help.opacity} />

      {!noFill && (
        <div data-testid={`${prefix}-fill-${id}`}>
          <Tog label="Fill" small checked={F('Fill')}
            onChange={(v) => set({ [`${prefix}Fill`]: v })} help={help.fill} />
        </div>
      )}
      {F('Fill') && !noFill && (
        <Sub>
          {/* Falls back through this mark's *own* stroke colour before the
              layer's, so colouring the mark colours all of it. */}
          <ColorRow label="Fill colour" value={F('FillColor') ?? color}
                    testId={`${prefix}-fill-color-${id}`}
                    onChange={(v) => set({ [`${prefix}FillColor`]: v })} />
          <InlineSl label="Fill opacity" min={0} max={1} step={0.01}
            value={F('FillOpacity') ?? opacity} fmt={(v) => Math.round(v * 100) + '%'}
            testId={`${prefix}-fill-opacity-${id}`}
            onChange={(v) => set({ [`${prefix}FillOpacity`]: v })} />

          {/* Only offered with a fill, because that is what makes the
              difference: a stroke with no shape behind it has no inside to
              sit in. */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, margin: '2px 0 4px' }}>
            <span style={{ fontSize: 10, color: DIM, width: 54 }}>Stroke</span>
            <SegGroup label="Stroke" options={[['Outside', true], ['Centred', false]]}
              testIdOf={(v) => `${prefix}-stroke-${v ? 'outside' : 'centred'}-${id}`}
              value={!!F('StrokeOutside')} onChange={(v) => set({ [`${prefix}StrokeOutside`]: v })} style={{ flex: 1 }} />
          </div>
        </Sub>
      )}

      {!inherited && (
        <button data-testid={`${prefix}-match-${id}`}
          onClick={() => set({
            [`${prefix}Color`]: null, [`${prefix}Opacity`]: null,
            [`${prefix}FillColor`]: null, [`${prefix}FillOpacity`]: null,
          })}
          style={{
            width: '100%', padding: 4, margin: '2px 0 4px', fontSize: 10, borderRadius: 3,
            cursor: 'pointer', background: SURF, color: DIM, border: `1px solid ${BORDER}`,
          }}>Match layer</button>
      )}
    </>
  )
}

/**
 * Which way a layer's icon and its labels face.
 *
 * One block for both, because they are one mark: a name lying flat beside an
 * upright summit triangle reads as a bug. It appears under whichever of the two
 * is switched on, and only once.
 */

function IconPicker({ layer, onPatch, onCustom, overflowed, viewTilt, viewSpin }) {
  const [manifest, setManifest] = useState(null)

  useEffect(() => { loadIconManifest().then(setManifest) }, [])

  // Stable identity, or the `useMemo` below it re-runs on every render.
  const icons = useMemo(() => manifest?.icons ?? [], [manifest])

  /**
   * The whole set, with the category's own suggestion first — a peak layer
   * should be one click from a triangle rather than a hunt across the grid.
   */
  const shown = useMemo(() => {
    const want = layer.suggestedIcon
    const head = want ? icons.filter((i) => i.id === want) : []
    return head.length ? [...head, ...icons.filter((i) => i.id !== want)] : icons
  }, [icons, layer.suggestedIcon])

  const set = (patch) => onPatch(layer.id, patch)

  /**
   * Choosing an icon changes nothing but the icon.
   *
   * It used to thin the layer's weight and claim its fill colour and opacity on
   * the first pick, because the glyph was drawn with the *layer's* ink and that
   * ink is a dot's diameter and a lake's blue. The icon now carries its own —
   * see `Ink` — so there is nothing left to borrow and nothing to overwrite.
   */
  const choose = (id) => set({ icon: id })

  const custom = layer.iconCustom

  return (
    <div style={{ marginTop: 8, borderTop: `1px solid ${BORDER}`, paddingTop: 8 }}>
      <Heading>Icon</Heading>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 2, marginBottom: 8 }}>
        {/* Back to a plain dot. */}
        <button onClick={() => set({ icon: null })} title="No icon — draw a dot"
          data-testid={`icon-none-${layer.id}`}
          style={{
            aspectRatio: '1/1', display: 'grid', placeItems: 'center', borderRadius: 3, cursor: 'pointer',
            fontSize: 11, background: layer.icon ? SURF : ACCENT, color: layer.icon ? MUTED : ON_ACCENT,
            border: `1px solid ${layer.icon ? BORDER : ACCENT}`,
          }}>•</button>

        {shown.map((ic) => {
          const on = layer.icon === ic.id
          return (
            <button key={ic.id} onClick={() => choose(ic.id)} title={`${ic.label} — ${ic.id}`}
              data-testid={`icon-${layer.id}-${ic.id}`}
              style={{
                aspectRatio: '1/1', display: 'grid', placeItems: 'center', borderRadius: 3, cursor: 'pointer',
                background: on ? ACCENT_DEEP : SURF, border: `1px solid ${on ? ACCENT_DEEP : BORDER}`, padding: 2,
              }}>
              <img src={iconUrl(ic.id)} alt={ic.label} loading="lazy"
                style={{ width: '100%', height: '100%', filter: on ? 'invert(1)' : 'invert(0.72)' }} />
            </button>
          )
        })}

        {custom && (
          <button onClick={() => set({ icon: 'custom' })} title={custom.name}
            data-testid={`icon-${layer.id}-custom`}
            style={{
              aspectRatio: '1/1', display: 'grid', placeItems: 'center', borderRadius: 3, cursor: 'pointer',
              fontSize: 10, background: layer.icon === 'custom' ? ACCENT_DEEP : SURF,
              color: layer.icon === 'custom' ? ON_ACCENT : MUTED,
              border: `1px solid ${layer.icon === 'custom' ? ACCENT_DEEP : BORDER}`,
            }}>SVG</button>
        )}
      </div>

      <div style={{ fontSize: 10, color: MUTED, marginBottom: 8, lineHeight: 1.5 }}>
        Map &amp; terrain marks. Anything else is an SVG away.
      </div>

      <LoadBtn onClick={() => onCustom(layer.id)} data-testid={`icon-upload-${layer.id}`}
        style={{ marginBottom: 8 }}>Custom SVG</LoadBtn>

      {overflowed && (
        <div style={{ fontSize: 10, color: WARN, marginBottom: 4, lineHeight: 1.5 }}>
          Too many features to draw as icons — this layer is still showing dots.
        </div>
      )}

      {layer.icon && (
        <>
          <InlineSl label="Size" min={2} max={80} step={1} value={layer.iconSize}
            onChange={(v) => set({ iconSize: v })} testId={`icon-size-${layer.id}`} />
          <InlineSl label="Lift" min={0} max={120} step={1} value={layer.iconLift}
            onChange={(v) => set({ iconLift: v })} testId={`icon-lift-${layer.id}`}
            help="Raises the icon off the ground and draws a thin leader line down to the exact point. On steep relief it is what stops a summit marker being half-buried in the slope behind it." />
          <Ink layer={layer} set={set} prefix="icon" help={{
            weight: "The icon's own line width. It is not the layer's, because a point layer's weight is its dot's *diameter* — five for a peak — and five pixels of stroke on a 25-pixel mountain is a blob.",
            opacity: "The icon's own opacity, so a marker can sit back from the lines it shares a layer with, or stand out from them.",
            fill: "Draws the glyph solid, the way the icon was designed, with its holes cut out — the skull's eye sockets and the pin's dot stay open. Switch it off for the hollow outline, which is what a pen plotter draws. It shows in the viewport and in the PNG and video exports, but not in the SVG: that is a line-art format and a fill is triangles.",
          }} />
          <Orientation layer={layer} set={set} viewTilt={viewTilt} viewSpin={viewSpin} />
        </>
      )}
    </div>
  )
}

/**
 * A point layer's features labelled with their own name and height.
 *
 * Both lines come from what the fetch already parsed — a peak's `name` tag and
 * its `ele`, the same two strings the feature list below shows — so a label is
 * never invented. A feature with no name simply goes unlabelled, which is why
 * the counts are on screen: "18 of 29 named" is the difference between a plot
 * that is missing labels and one whose data never had them.
 *
 * The text is Space Mono Bold, the face the erzberg logo is set in, flattened
 * to line geometry like everything else here — so it takes the layer's colour
 * and weight, and lands in the SVG as strokes a plotter can draw.
 */

/**
 * A point layer's features labelled with their own name and height.
 *
 * Both lines come from what the fetch already parsed — a peak's `name` tag and
 * its `ele`, the same two strings the feature list below shows — so a label is
 * never invented. A feature with no name simply goes unlabelled, which is why
 * the counts are on screen: "18 of 29 named" is the difference between a plot
 * that is missing labels and one whose data never had them.
 *
 * The text is Space Mono Bold, the face the erzberg logo is set in, flattened
 * to line geometry like everything else here — so it takes the layer's colour
 * and weight, and lands in the SVG as strokes a plotter can draw.
 */
function LabelPicker({ layer, bucket, onPatch, overflowed, dropped = 0, viewTilt, viewSpin }) {
  const isPoint = layer.geom === 'point', isLine = layer.geom === 'line'
  const set = (patch) => onPatch(layer.id, patch)
  // The bundled stroke faces, fetched once for the whole app and only when a
  // label section is open — the manifest is names, not glyphs.
  const [singleLineFonts, setSingleLineFonts] = useState([])
  useEffect(() => { loadSingleLineManifest().then(setSingleLineFonts) }, [])
  const on = layer.labelName || (isPoint && layer.labelHeight) || (isLine && layer.labelShield)

  const named = bucket?.names.size ?? 0
  const noted = bucket?.notes.size ?? 0
  const total = bucket?.count ?? 0

  /**
   * Bold and italic as two switches rather than a list of four faces: regular
   * is neither, and bold-italic — which is a real file, not a slanted bold —
   * falls out of both without a fourth button.
   */
  const face = (which, label, active) => (
    <Btn key={which} variant="toggle" on={active} block
      onClick={() => set(which === 'bold' ? { labelBold: !active } : { labelItalic: !active })}
      data-testid={`label-${which}-${layer.id}`} aria-pressed={!!active}
      style={{ fontWeight: which === 'bold' ? 700 : 400, fontStyle: which === 'italic' ? 'italic' : 'normal' }}>{label}</Btn>
  )

  return (
    <div style={{ marginTop: 8, borderTop: `1px solid ${BORDER}`, paddingTop: 8 }}>
      <Heading>Labels</Heading>

      <div data-testid={`label-name-${layer.id}`}>
        <Tog label="Name" small checked={layer.labelName}
          onChange={(v) => set({ labelName: v })}
          help="Draws each feature's name beside it. A feature with no name in the data is left unlabelled rather than given a number — a plot of twenty-nine summits with nine of them called “#12” is worse than nine unlabelled ones." />
      </div>
      {isPoint && (
        <div data-testid={`label-height-${layer.id}`}>
          <Tog label="Height" small checked={layer.labelHeight}
            onChange={(v) => set({ labelHeight: v })}
            help="Draws the feature's elevation, as OpenStreetMap has it — the same “1910m” the feature list shows. It goes on its own line under the name, or on its own if the name is off." />
        </div>
      )}
      {isLine && (
        <div data-testid={`label-shield-${layer.id}`}>
          <Tog label="Shield" small checked={!!layer.labelShield}
            onChange={(v) => set({ labelShield: v })}
            help="Sets each road's route number in a box at the middle of the road, square to the view, as road maps letter them." />
        </div>
      )}

      <div style={{ fontSize: 10, color: MUTED, margin: '4px 0 8px', lineHeight: 1.5 }}>
        {!total ? 'Nothing to label here.'
          : isPoint ? `${named} of ${total} named · ${noted} with a height`
          : isLine ? `${named} of ${total} named · ${noted} with a number`
          : `${named} of ${total} named`}
      </div>

      {on && (
        <>
          <Tog label="Use single-line font" small checked={!!layer.labelSingleLine}
            onChange={(v) => set({ labelSingleLine: v })}
            help="Letters drawn as a single stroke down the middle of each stem, the way plotter fonts have worked since the 1960s. The faces the app otherwise letters in are outline fonts, so a plotted letter is the *edge* of the letter and the pen goes round every glyph twice. A single-line face is the skeleton instead: one pass, half the pen-down distance, and no double line where two strokes meet. It looks thinner on screen for the same reason it plots better." />

          {layer.labelSingleLine ? (
            <FontSelect fonts={singleLineFonts} value={layer.labelFont ?? 'ReliefPendot'} onChange={(v) => set({ labelFont: v })} testId={`label-font-${layer.id}`} />
          ) : (
            /* Bold and italic as two switches rather than a list of four faces:
               regular is neither, and bold-italic — a real file, not a slanted
               bold — falls out of both without a fourth button. They are hidden
               for a stroke face because that is a different typeface with no
               bold to offer; showing them would mean inventing one. */
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, margin: '2px 0 8px' }}>
              <span style={{ fontSize: 11, color: MUTED, minWidth: 52 }}>Face</span>
              <div style={{ display: 'flex', gap: 2, flex: 1 }}>
                {face('bold', 'Bold', layer.labelBold)}
                {face('italic', 'Italic', layer.labelItalic)}
              </div>
            </div>
          )}

          <InlineSl label="Size" min={2} max={40} step={0.5} value={layer.labelSize}
            onChange={(v) => set({ labelSize: v })} testId={`label-size-${layer.id}`} />
          {isPoint && (<>
            <InlineSl label="Offset X" min={-120} max={120} step={1} value={layer.labelDx}
              onChange={(v) => set({ labelDx: v })} testId={`label-dx-${layer.id}`}
              help="Moves the label across its own plane, so it can sit beside a marker rather than on it." />
            <InlineSl label="Offset Y" min={-120} max={200} step={1} value={layer.labelDy}
              onChange={(v) => set({ labelDy: v })} testId={`label-dy-${layer.id}`}
              help="Moves the label up its own plane. Raise it past the icon's Lift to sit above a marker; take it negative to hang the name below the point." />

            <SegRow label="Align" options={[['Left', 'left'], ['Centre', 'center'], ['Right', 'right']]}
              value={layer.labelAlign} onChange={(v) => set({ labelAlign: v })}
              testIdOf={(v) => `label-align-${v}-${layer.id}`} />
          </>)}
          {isLine && layer.labelName && (<>
            <SegRow label="Side" options={[['above', 'above'], ['on', 'on'], ['below', 'below']]}
              value={layer.labelSide ?? 'above'} onChange={(v) => set({ labelSide: v })}
              testIdOf={(v) => `label-side-${v}-${layer.id}`}
              help="Where the name runs: above the line, centred on it, or below it, as seen when the name reads left to right." />
            <InlineSl label="Spacing" min={0} max={1.5} step={0.05} value={layer.labelTracking ?? 0}
              fmt={(v) => `${v.toFixed(2)} em`} testId={`label-tracking-${layer.id}`}
              onChange={(v) => set({ labelTracking: v })}
              help="Extra space between the letters, in em. Survey sheets space out the names of long rivers and ranges." />
            <InlineSl label="Repeat" min={0} max={20} step={1} value={layer.labelRepeat ?? 0}
              fmt={(v) => (v ? `every ${v + 1}×` : 'once')} testId={`label-repeat-${layer.id}`}
              onChange={(v) => set({ labelRepeat: v })}
              help="Letters a long line more than once. The number is the distance from one name to the next, in name lengths. Once letters the straightest stretch nearest the middle." />
          </>)}

          <Ink layer={layer} set={set} prefix="label" noFill={!!layer.labelSingleLine} help={{
            weight: "The lettering's own line width — the stroke that draws a summit triangle well is the stroke that closes up the counters of small type.",
            opacity: "The lettering's own opacity. Type sitting on a dense contour field often wants to be quieter than the mark it labels — or louder than a layer you have faded back.",
            fill: "Draws the lettering solid, with the counters of the letters cut out. Switch it off for outlined type, which is what a pen plotter draws and what the SVG export carries either way.",
          }} />

          {/* Orientation lives with the icon when there is one; a layer that
              labels without a marker still needs to aim its text. */}
          {!layer.icon && (!isLine || layer.labelShield) && (
            <Orientation layer={layer} set={set} viewTilt={viewTilt} viewSpin={viewSpin} />
          )}

          <div data-testid={`label-avoid-${layer.id}`}>
            <Tog label="Avoid overlaps" small checked={!!layer.labelAvoid}
              onChange={(v) => set({ labelAvoid: v })}
              help="Leaves out a label that would overlap another one in the view. Layers higher in the stack keep their labels first; inside a layer, higher summits and longer lines win. Labels of layers without this switch always stay and are counted as obstacles." />
          </div>
          {layer.labelAvoid && dropped > 0 && (
            <div style={{ fontSize: 10, color: MUTED, marginTop: 2, lineHeight: 1.5 }} data-testid={`label-dropped-${layer.id}`}>
              {dropped} {dropped === 1 ? 'label' : 'labels'} left out to avoid overlaps.
            </div>
          )}

          {overflowed && (
            <div style={{ fontSize: 10, color: WARN, marginTop: 4, lineHeight: 1.5 }}>
              Too many features to letter — this layer is drawing no labels. Hide
              some features, or label fewer layers.
            </div>
          )}
        </>
      )}
    </div>
  )
}

/**
 * The features inside one layer, with a checkbox each.
 *
 * A layer used to be the smallest thing that existed: you could hide all 29
 * peaks or none. Per-feature visibility is the same concept one level down, live
 * and with no apply step, which is why the checkbox *is* the state rather than a
 * selection waiting to be committed.
 *
 * Two facts about real data shape this list. Most features are unnamed — a live
 * alpine fetch had names on 52 of 621 tracks and on none of 245 scrub polygons —
 * so named ones sort first and the rest get a stable `Track #118` to point at.
 * And a layer can hold hundreds, so there is a filter box and a hard cap on
 * rendered rows: 621 DOM rows inside a scrolling panel is a jank nobody asked
 * for, and a virtualisation library would be a dependency for one list.
 */

function FeatureList({ layer, bucket, onPatch }) {
  const [filter, setFilter] = useState('')
  const hover = useStore((s) => s.vectorHover)
  const selected = useStore((s) => s.vectorSelected)
  const setHover = useStore((s) => s.setVectorHover)
  const setSelected = useStore((s) => s.setVectorSelected)
  const rowRef = useRef(null)

  const hidden = useMemo(() => new Set(layer.hidden ?? []), [layer.hidden])

  // Sorted named-first once per bucket, then filtered per keystroke — the sort
  // is over every feature and has no business re-running as you type.
  const ordered = useMemo(() => {
    const idx = Array.from({ length: bucket.count }, (_, i) => i)
    idx.sort((a, b) => {
      const na = bucket.names.get(a), nb = bucket.names.get(b)
      if (!!na !== !!nb) return na ? -1 : 1
      if (na && nb) return na.localeCompare(nb)
      return a - b
    })
    return idx
  }, [bucket])

  // A filter with `=`, `~` or a leading `!` is a tag query, the same language the
  // OpenStreetMap query field takes; anything else matches the name.
  const tagQuery = useMemo(() => {
    const q = filter.trim()
    return q && /[=~]|^!/.test(q) && bucket.tags?.size ? parseTagQuery(q) : null
  }, [filter, bucket])
  const matches = useMemo(() => {
    const q = filter.trim().toLowerCase()
    if (!q) return ordered
    if (tagQuery && !tagQuery.error) return ordered.filter((i) => matchesQuery(tagQuery, bucket.tags.get(i)))
    return ordered.filter((i) => featureLabel(bucket, i).toLowerCase().includes(q))
  }, [ordered, filter, bucket, tagQuery])
  const selectedTags = selected?.layerId === layer.id ? bucket.tags?.get(selected.feature) : null

  // A feature picked on the terrain has to be findable in a list of hundreds.
  useEffect(() => {
    if (selected?.layerId === layer.id) rowRef.current?.scrollIntoView({ block: 'nearest' })
  }, [selected, layer.id])

  const shown = matches.slice(0, MAX_FEATURE_ROWS)
  const visible = bucket.count - hidden.size

  const bulk = (label, next, testId) => (
    <Btn onClick={() => onPatch(layer.id, { hidden: next() })} data-testid={testId}
      style={{ padding: '2px 4px' }}>{label}</Btn>
  )

  return (
    <div style={{ marginTop: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
        <span style={{ fontSize: 10, color: MUTED }} data-testid={`feature-count-${layer.id}`}>
          Showing {visible} of {bucket.count}
        </span>
        <span style={{ display: 'flex', gap: 2 }}>
          {bulk('all', () => [], `feature-all-${layer.id}`)}
          {bulk('none', () => Array.from({ length: bucket.count }, (_, i) => i), `feature-none-${layer.id}`)}
        </span>
      </div>

      {bucket.count > 8 && (
        <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={bucket.tags?.size ? 'filter… or a tag, such as surface=gravel' : 'filter…'}
          data-testid={`feature-filter-${layer.id}`}
          style={{
            width: '100%', boxSizing: 'border-box', marginBottom: 4, padding: '2px 4px',
            fontSize: 10, background: SURF, color: TEXT, border: `1px solid ${BORDER}`, borderRadius: 3,
          }} />
      )}

      <div style={{ maxHeight: 220, overflowY: 'auto' }}>
        {shown.map((i) => {
          const isHover = hover?.layerId === layer.id && hover.feature === i
          const isSel = selected?.layerId === layer.id && selected.feature === i
          const note = bucket.notes.get(i)
          return (
            <div key={i} ref={isSel ? rowRef : null}
              data-testid={`feature-${layer.id}-${i}`}
              data-selected={isSel ? 'true' : undefined}
              // Hovering a row is the other direction of the same question the
              // picker answers: it writes the very same state, so the feature
              // lights up on the terrain without this knowing how.
              // No x/y: the highlight wants the hover, the tooltip does not —
              // the row already says the name, and a floating label over the
              // panel would just cover the next row.
              onMouseEnter={() => setHover({ layerId: layer.id, feature: i, x: null, y: null })}
              onMouseLeave={() => setHover(null)}
              // Clicking the selected row again clears it. The terrain's own way
              // out of a selection is a click on empty ground, which is not
              // available while Identify on hover is off — and a row click is
              // how you make one in that state, so it has to be how you undo one.
              onClick={() => setSelected(isSel ? null : { layerId: layer.id, feature: i })}
              style={{
                display: 'flex', alignItems: 'center', gap: 4, padding: '2px 2px', borderRadius: 3,
                cursor: 'pointer',
                background: isSel ? 'color-mix(in srgb, var(--hm-accent) 16%, transparent)' : isHover ? 'var(--hm-veil-strong)' : 'transparent',
              }}>
              <input type="checkbox" checked={!hidden.has(i)}
                data-testid={`feature-check-${layer.id}-${i}`}
                onClick={(e) => e.stopPropagation()}
                onChange={() => onPatch(layer.id, { hidden: toggleHidden(layer.hidden, i) })}
                style={{ width: 11, height: 11, accentColor: ACCENT, cursor: 'pointer' }} />
              <span style={{
                flex: 1, fontSize: 10, color: hidden.has(i) ? MUTED : DIM,
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              }}>{featureLabel(bucket, i)}</span>
              {note && <span style={{ fontSize: 10, color: MUTED, fontFamily: MONO, fontVariantNumeric: 'tabular-nums' }}>{note}</span>}
            </div>
          )
        })}
      </div>

      {matches.length > shown.length && (
        <div style={{ fontSize: 10, color: MUTED, marginTop: 4 }}>
          …and {matches.length - shown.length} more. Filter to narrow.
        </div>
      )}
      {filter && matches.length === 0 && (
        <div style={{ fontSize: 10, color: MUTED, marginTop: 4 }}>
          {tagQuery?.error ?? `Nothing matches “${filter}”.`}
        </div>
      )}
      {selectedTags && (
        <div data-testid={`feature-tags-${layer.id}`} style={{
          marginTop: 6, padding: '4px 6px', background: SUNK, border: `1px solid ${BORDER}`, borderRadius: 3,
          fontFamily: MONO, fontSize: 10, color: DIM, lineHeight: 1.5, maxHeight: 160, overflowY: 'auto',
        }}>
          {Object.entries(selectedTags).slice(0, 60).map(([k, v]) => (
            <div key={k} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={`${k}=${v}`}>
              <span style={{ color: MUTED }}>{k}</span>={v}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * Terrain by name.
 *
 * Modelled on `VectorLayersPanel` below, and deliberately: it is the same shape
 * of thing — a request to somebody else's server, on demand, with a cancel and a
 * credit — so it owns its own query, its own candidates and its own progress
 * rather than putting seven more fields into App state. The app hears about it
 * once, when a raster is ready.
 *
 * Nothing is sent until Search is pressed. Not a prefetch, not an autocomplete:
 * Nominatim's usage policy asks that nobody attach it to a keystroke, and this
 * app has no business sending one request per letter either way.
 */

/**
 * The Vector Layers panel — sources at the top, one editable row per layer below.
 *
 * Deliberately additive: it replaces the old GPX Track section in place and
 * leaves the draw-mode sections exactly as they are. The rows here are
 * a list of *data* layers, which is a different thing from the draw modes and is
 * why it does not try to be a unified layer stack.
 */
export function VectorLayersPanel({
  crs, crsName, bbox, coverage, error,
  sources, layers,
  onLoadGpx, onLoadGeoJson, onLoadShapefile, onLoadKml, onLoadOsmFile, onPatch, onRemove, onReorder, onRemoveSource, onAdopt, onError,
  identify, onIdentify, onCustomIcon, iconOverflow, labelOverflow, labelDropped, viewTilt, viewSpin,
  // The elevation profile along a line layer: a GPX track, or a layer of one line.
  onProfile,
}) {
  const [expanded, setExpanded] = useState(null)
  const [featuresOpen, setFeaturesOpen] = useState(null)
  const pickedFeature = useStore((s) => s.vectorSelected)
  const drag = useStackDrag(layers ?? [], onReorder)

  // Picking a feature on the terrain has to *show* you the feature. Without
  // this the click sets the selection and lights the line up, but its row lives
  // behind two collapsed disclosures — you would have to guess which of forty
  // layers owns it and open them by hand, which is the work the click was
  // supposed to save.
  useEffect(() => {
    if (!pickedFeature) return
    setExpanded(pickedFeature.layerId)
    setFeaturesOpen(pickedFeature.layerId)
  }, [pickedFeature])
  const [picked, setPicked] = useState(DEFAULT_OSM_CATEGORIES)
  const [fetching, setFetching] = useState(false)
  const [status, setStatus] = useState(null)
  // `null` while a phase has no percentage to report — see makeReporter.
  const [progress, setProgress] = useState(null)
  const abortRef = useRef(null)

  const wgs = useMemo(() => bboxToWgs84(bbox, crs), [bbox, crs])
  const size = useMemo(() => wgs84ExtentKm(wgs), [wgs])
  const canQuery = !!wgs
  const hasOsm = sources?.some((s) => s.kind === 'osm')

  /*
   * HOW MUCH OF OPENSTREETMAP TO ASK FOR.
   *
   * The extent decides, because it is the thing that makes the answer
   * unmanageable: a province asked for at full detail is over a million
   * elements and a gigabyte of geometry, and no timeout is long enough for
   * that. The same extent asked for at its own tier arrives in under a minute
   * and draws a better sheet — see `OSM_DETAIL_TIERS`.
   *
   * The tier is shown rather than applied silently, because a user who wanted
   * every footpath and got the trunk roads needs to know which happened, and
   * the override is one click away when the extent really is worth the wait.
   */
  const autoTier = detailTierFor(size ? size.w * size.h : 0)
  const [fullDetail, setFullDetail] = useState(false)
  const detail = fullDetail ? 'full' : autoTier

  const toggleCat = (id) =>
    setPicked((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]))

  // A free query joins the categories as one more id to fetch.
  const [queryText, setQueryText] = useState('')
  const queryCheck = useMemo(() => (queryText.trim() ? parseTagQuery(queryText) : null), [queryText])
  const addQuery = () => {
    if (!queryCheck || queryCheck.error) return
    const id = queryId(queryText)
    setPicked((prev) => (prev.includes(id) ? prev : [...prev, id]))
    setQueryText('')
  }
  const queries = picked.filter(isQueryId)

  const runFetch = async () => {
    if (!wgs || !picked.length) return
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setFetching(true)
    setProgress(null)
    setStatus('Querying OpenStreetMap…')
    onError(null)
    // The one line that outlives the fetch. Every other end clears it.
    let after = null
    try {
      const { source, cached } = await fetchOsm(wgs, picked, {
        detail,
        signal: ctrl.signal,
        onProgress: (f, label) => { setProgress(f); if (label) setStatus(label) },
        shouldCancel: () => ctrl.signal.aborted,
      })
      if (ctrl.signal.aborted) return
      if (!source.buckets.length) {
        onError('OpenStreetMap has nothing of the selected kinds inside this extent.')
      } else {
        onAdopt(source)
        if (cached) after = 'From cache.'
      }
    } catch (err) {
      // An abort is the user's own decision and needs no error box.
      if (err?.name !== 'AbortError' && err !== CANCELLED) {
        console.error('[OSM] Fetch failed:', err)
        onError(reachError(err, 'OpenStreetMap'))
      }
    } finally {
      abortRef.current = null
      setFetching(false)
      setProgress(null)
      setStatus(after)
    }
  }

  return (
    <>
      {layers?.length > 0 && (
        <div style={{ marginBottom: 8 }}>
          <Tog label="Identify on hover" small checked={identify} onChange={onIdentify}
               help="Rest the pointer on a feature to see its name and light it up; click to select it in the list. Each pick walks every drawn segment, so on a very dense fetch this is the switch to reach for." />
        </div>
      )}

      <VectorDiagnostics crs={crs} crsName={crsName} coverage={coverage} error={error}
                         hasFeatures={layers?.length > 0}
                         uploadsOnly={sources?.some((s) => s.kind !== 'osm')} />

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4, marginBottom: 8 }}>
        <LoadBtn block={false} onClick={onLoadGeoJson} data-testid="load-geojson">GeoJSON</LoadBtn>
        <LoadBtn block={false} onClick={onLoadGpx} data-testid="load-gpx">GPX</LoadBtn>
        <LoadBtn block={false} onClick={onLoadShapefile} data-testid="load-shapefile">Shapefile</LoadBtn>
        <LoadBtn block={false} onClick={onLoadKml} data-testid="load-kml">KML</LoadBtn>
        {onLoadOsmFile && (
          <LoadBtn block={false} onClick={onLoadOsmFile} data-testid="load-osm-file"
            title="An OpenStreetMap extract, .osm or .osm.pbf, cut to the terrain's extent"
            style={{ gridColumn: '1 / -1' }}>OSM file (.osm, .pbf)</LoadBtn>
        )}
      </div>

      {/* ── OpenStreetMap ───────────────────────────────────────────────── */}
      <div style={{ border: `1px solid ${BORDER}`, borderRadius: 5, padding: 8, marginBottom: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}>
          <span style={{ fontSize: 10, color: DIM, fontWeight: 600 }}>OpenStreetMap</span>
          {size && (
            <span style={{ fontSize: 10, color: MUTED, fontFamily: MONO, fontVariantNumeric: 'tabular-nums' }} data-testid="osm-extent">
              {size.w.toFixed(1)} × {size.h.toFixed(1)} km
            </span>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2, marginBottom: 8 }}>
          {OSM_CATEGORIES.map((c) => {
            const on = picked.includes(c.id)
            return (
              <Btn key={c.id} variant="toggle" on={on} onClick={() => toggleCat(c.id)} disabled={!canQuery || fetching}
                data-testid={`osm-cat-${c.id}`}
                title={c.heavy ? 'Large in a populated extent' : undefined}
                style={{ textAlign: 'left', padding: '4px 4px' }}>
                {c.label}{c.heavy ? ' ⚠' : ''}
              </Btn>
            )
          })}
        </div>

        {/* Any tag, as Overpass selects it. The query is fetched with the
            ticked categories and arrives as its own layers. */}
        <div style={{ marginBottom: 8 }}>
          <form onSubmit={(e) => { e.preventDefault(); addQuery() }} style={{ display: 'flex', gap: 4 }}>
            <input value={queryText} onChange={(e) => setQueryText(e.target.value)}
              placeholder="Any tag, such as natural=cliff" aria-label="OpenStreetMap tag query"
              data-testid="osm-query" disabled={!canQuery || fetching}
              style={{
                flex: 1, minWidth: 0, boxSizing: 'border-box', padding: '3px 6px', fontSize: 10,
                background: SURF, color: TEXT, border: `1px solid ${BORDER}`, borderRadius: 3, fontFamily: MONO,
              }} />
            <Btn type="submit" disabled={!queryCheck || !!queryCheck.error || fetching} data-testid="osm-query-add"
              title="Add this query to the fetch">Add</Btn>
          </form>
          {queryCheck?.error && queryText.trim().length > 2 && (
            <div style={{ fontSize: 10, color: WARN, marginTop: 4, lineHeight: 1.5 }}>{queryCheck.error}</div>
          )}
          {queries.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 2, marginTop: 4 }}>
              {queries.map((id) => (
                <Btn key={id} variant="toggle" on onClick={() => toggleCat(id)} data-testid={`osm-query-chip`}
                  title="Remove this query" style={{ fontFamily: MONO, padding: '2px 6px' }}>{id.slice(2)} ✕</Btn>
              ))}
            </div>
          )}
        </div>

        {autoTier !== 'full' && (
          <div style={{ marginBottom: 8 }} data-testid="osm-detail">
            <Tog label={`Detail: ${OSM_DETAIL_LABEL[detail]}`} small checked={fullDetail}
                 onChange={setFullDetail}
                 help={`An extent this size holds more than a browser can hold, so it is asked for at a coarser detail: fewer road and water classes, and only the larger woods and lakes. Switch this on to ask for everything anyway — on a province that is upwards of a million features, and the fetch will say so before it tries.`} />
          </div>
        )}

        <Btn size="lg" block variant={fetching ? 'quiet' : 'primary'}
          onClick={fetching ? () => abortRef.current?.abort() : runFetch}
          disabled={!fetching && (!canQuery || !picked.length)}
          data-testid="osm-fetch" style={{ width: '100%' }}>
          {fetching ? '✕ Cancel' : 'Fetch from OpenStreetMap'}
        </Btn>

        {fetching && (
          <>
            {/* Determinate only where there is something to be determinate
                about. Overpass sends no headers until the query has finished
                running, so the stripe travels during that wait rather than
                filling — a bar stuck at 0% for ninety seconds and then racing to
                the end says the wrong thing about which part is slow. */}
            <div data-testid="osm-progress" data-pct={progress == null ? '' : Math.round(progress * 100)}
              style={{
                height: 3, marginTop: 6, borderRadius: 3, background: SURF,
                overflow: 'hidden', position: 'relative',
              }}>
              {progress == null ? (
                <div className="hm-indet" style={{
                  position: 'absolute', inset: 0, width: '40%',
                  background: TEXT, borderRadius: 3,
                }} />
              ) : (
                <div style={{
                  height: '100%', width: `${Math.round(progress * 100)}%`,
                  background: TEXT, borderRadius: 3, transition: 'width 120ms linear',
                }} />
              )}
            </div>
          </>
        )}
        {status && (
          <div data-testid="osm-status" style={{ fontSize: 10, color: MUTED, marginTop: 4, textAlign: 'center' }}>{status}</div>
        )}
        {hasOsm && (
          <div style={{ fontSize: 10, color: MUTED, marginTop: 4, textAlign: 'center' }}>{OSM_ATTRIBUTION}</div>
        )}
      </div>

      {/* ── Layers ──────────────────────────────────────────────────────── */}
      {!layers?.length && (
        <div style={{ fontSize: 10, color: MUTED, lineHeight: 1.6 }}>
          Nothing loaded yet. Fetch the extent from OpenStreetMap, or upload a GeoJSON or GPX file —
          features are draped on the terrain and carried into the SVG, PNG and video exports.
        </div>
      )}

      {layers?.map((l, i) => {
        const isOpen = expanded === l.id
        const held = drag.dragging === l.id
        return (
          <div key={l.id} data-testid={`vector-layer-${l.id}`} ref={drag.bindRow(l.id)}
               style={{
                 borderTop: `1px solid ${BORDER}`, paddingTop: 4, marginBottom: 4,
                 // The row being dragged is dimmed rather than lifted out of the
                 // list: the reorder is committed as the cursor crosses, so what
                 // you are dragging is the real row in its real new place, and a
                 // floating copy of it would be a second, lying one.
                 opacity: held ? 0.55 : 1,
                 background: held ? SURF : 'transparent',
               }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              {/* Top of the list is the front of the scene, so this is also the
                  control for what covers what. Arrow keys move it one step,
                  which is the only way to do this without a pointer. */}
              <button data-testid={`vector-grip-${l.id}`}
                title={`Drag to reorder — ${i === 0 ? 'top of the stack, drawn in front' : `#${i + 1} of ${layers.length}`}`}
                aria-label={`Reorder ${l.name}`}
                onPointerDown={(e) => drag.start(e, l.id)}
                onPointerMove={drag.move}
                onPointerUp={drag.end}
                onPointerCancel={drag.end}
                onKeyDown={(e) => {
                  const step = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
                  if (!step) return
                  e.preventDefault()
                  onReorder(l.id, i + step)
                }}
                style={{
                  background: 'none', border: 'none', padding: 0, display: 'flex',
                  color: held ? TEXT : BORDER, cursor: held ? 'grabbing' : 'grab',
                  touchAction: 'none', flexShrink: 0,
                }}><GripIcon /></button>
              {/* A colour chip, not a control. It used to double as the
                  visibility toggle, which put "hide" and "delete" at opposite
                  ends of the row and left the swatch doing two jobs — the eye
                  below is the one that says what it does. */}
              <span data-testid={`vector-swatch-${l.id}`} aria-hidden="true"
                style={{
                  width: 12, height: 12, borderRadius: 3, flexShrink: 0,
                  background: l.color, opacity: l.visible ? 1 : HIDDEN_OPACITY,
                  border: `1px solid ${BORDER}`,
                }} />
              <button onClick={() => setExpanded(isOpen ? null : l.id)}
                data-testid={`vector-name-${l.id}`}
                style={{
                  flex: 1, textAlign: 'left', background: 'none', border: 'none', cursor: 'pointer',
                  color: l.visible ? TEXT : MUTED, fontSize: 10, padding: 0,
                  display: 'flex', alignItems: 'center', gap: 4, minWidth: 0,
                }}>
                <Chevron dir={isOpen ? 'down' : 'right'} style={{ color: MUTED }} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.name}</span>
              </button>
              <span style={{ fontSize: 10, color: MUTED, fontFamily: MONO, fontVariantNumeric: 'tabular-nums' }}>{l.count}</span>
              <RowBtn onClick={() => onPatch(l.id, { visible: !l.visible })}
                label={l.visible ? 'Hide this layer' : 'Show this layer'}
                aria-pressed={!l.visible} data-testid={`vector-vis-${l.id}`}><EyeIcon off={!l.visible} /></RowBtn>
              <RowBtn onClick={() => onRemove(l.id)} label={`Remove ${l.name}`} title="Remove"
                data-testid={`vector-remove-${l.id}`}>✕</RowBtn>
            </div>

            {isOpen && (
              <Sub>
                {/* The very same control block every draw mode uses. A
                    layer record's field names are the mode params minus their
                    suffix, so an empty prefix addresses them unchanged. */}
                <ModeStyleOverride prefix="" style={l} ss={(patch) => onPatch(l.id, patch)} showHypso={false} />
                {l.geom === 'area' && (
                  <div style={{ marginTop: 8 }} data-testid={`vector-fill-${l.id}`}>
                    <Tog label="Fill" small checked={l.fill} onChange={(v) => onPatch(l.id, { fill: v })} />
                    {l.fill && (
                      <Sub>
                        <ColorRow label="Fill colour" value={l.fillColor}
                                  onChange={(v) => onPatch(l.id, { fillColor: v })} />
                        <InlineSl label="Fill opacity" min={0} max={1} step={0.01} value={l.fillOpacity}
                                  fmt={(v) => Math.round(v * 100) + '%'}
                                  onChange={(v) => onPatch(l.id, { fillOpacity: v })} />
                      </Sub>
                    )}
                  </div>
                )}
                {l.geom === 'area' && <HatchControls layer={l} onPatch={onPatch} />}
                {l.geom !== 'point' && <DecorControls layer={l} onPatch={onPatch} />}
                {l.geom !== 'point' && (
                  <div style={{ marginTop: 8 }}>
                    <Tog label="STL ribbon" small checked={l.stlRibbon}
                         onChange={(v) => onPatch(l.id, { stlRibbon: v })} />
                  </div>
                )}
                {l.geom === 'line' && onProfile && (() => {
                  const src = sources?.find((x) => x.id === l.sourceId)
                  const bucket = src?.buckets.find((b) => b.key === l.bucket)
                  if (!bucket || (src.kind !== 'gpx' && bucket.count !== 1)) return null
                  return (
                    <Btn block onClick={() => onProfile(l)} data-testid={`vector-profile-${l.id}`}
                      title="The terrain under this line, with its length, ascent and descent"
                      style={{ marginTop: 4 }}>Elevation profile</Btn>
                  )
                })()}

                {l.geom === 'point' && (
                  <IconPicker layer={l} onPatch={onPatch} onCustom={onCustomIcon}
                              overflowed={iconOverflow?.has(l.id)}
                              viewTilt={viewTilt} viewSpin={viewSpin} />
                )}

                {(() => {
                  const bucket = sources
                    ?.find((src) => src.id === l.sourceId)
                    ?.buckets.find((b) => b.key === l.bucket)
                  if (!bucket) return null
                  return (
                    <LabelPicker layer={l} bucket={bucket} onPatch={onPatch}
                                 overflowed={labelOverflow?.has(l.id)}
                                 dropped={labelDropped?.get(l.id) ?? 0}
                                 viewTilt={viewTilt} viewSpin={viewSpin} />
                  )
                })()}

                {(() => {
                  const bucket = sources
                    ?.find((src) => src.id === l.sourceId)
                    ?.buckets.find((b) => b.key === l.bucket)
                  if (!bucket) return null
                  const open = featuresOpen === l.id
                  return (
                    <div style={{ marginTop: 8, borderTop: `1px solid ${BORDER}`, paddingTop: 8 }}>
                      <button onClick={() => setFeaturesOpen(open ? null : l.id)}
                        data-testid={`features-toggle-${l.id}`}
                        style={{
                          width: '100%', textAlign: 'left', background: 'none', border: 'none',
                          cursor: 'pointer', color: MUTED, fontSize: 10, fontWeight: 600,
                          padding: 0, display: 'flex', alignItems: 'center', gap: 4,
                        }}>
                        <Chevron dir={open ? 'down' : 'right'} /> Features ({bucket.count})
                      </button>
                      {open && <FeatureList layer={l} bucket={bucket} onPatch={onPatch} />}
                    </div>
                  )
                })()}
              </Sub>
            )}
          </div>
        )
      })}

      {sources?.length > 1 && (
        <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {sources.map((src) => (
            <Btn key={src.id} onClick={() => onRemoveSource(src.id)}
              title={`Remove every layer from ${src.label}`}>✕ {src.label}</Btn>
          ))}
        </div>
      )}
    </>
  )
}
