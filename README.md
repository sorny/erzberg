<p align="center">
  <img src="public/logo.svg" alt="erzberg" width="420" height="160">
</p>

<p align="center">
  <a href="https://github.com/sorny/erzberg/actions/workflows/deploy.yml"><img src="https://github.com/sorny/erzberg/actions/workflows/deploy.yml/badge.svg" alt="Deploy to GitHub Pages"></a>
  <a href="https://opensource.org/licenses/MIT"><img src="https://img.shields.io/badge/License-MIT-yellow.svg" alt="License: MIT"></a>
</p>

<p align="center">
  Turn elevation data into line art. A topographic visualisation tool built on React Three Fiber.
</p>

<p align="center">
  <b><a href="https://sorny.github.io/erzberg/">sorny.github.io/erzberg</a></b>
</p>

---

Load a greyscale heightmap (8-bit or 16-bit PNG), a GeoTIFF, or an audio file.
The app renders it as 3D line art with 80 independent draw modes: surveyor's
marks such as hachures and contours, tone, relief, colour plates, light, wind,
growth, and tracks that something with mass laid down a face. Contours letter their own
heights.

Export to SVG for a pen plotter, to STL for a printer, or to 4K PNG for the wall.

**Everything runs locally in your browser.** Your files never leave your
machine. There is no server, no upload and no account, and the app makes no
third-party request on load. Four features contact a server, and only when you
press their button:

- *Vector Layers* asks OpenStreetMap for features inside the raster's extent.
- *Fetch* asks a geocoder for a place, then a tile host for the ground under it.
- *Imagery* asks an open archive for a Sentinel-2 scene over the extent.
- *Fetch map* asks the map host you pick for the tiles over the extent.

Each sends a place name or a bounding box. None sends a file or needs a key.

<table>
  <tr>
    <td width="33%"><img src="docs/images/preset-unknown-pleasures.png" alt="Unknown Pleasures preset"></td>
    <td width="33%"><img src="docs/images/preset-alpine-survey.png" alt="Alpine Survey preset"></td>
    <td width="33%"><img src="docs/images/preset-static.png" alt="Static preset"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Unknown Pleasures</b> — stacked ridgelines</sub></td>
    <td align="center"><sub><b>Alpine Survey</b> — hypsometric fill, hillshade, contours</sub></td>
    <td align="center"><sub><b>Static</b> — slope-inverted stipple dots</sub></td>
  </tr>
  <tr>
    <td><img src="docs/images/preset-thermal-camera.png" alt="Thermal Camera preset"></td>
    <td><img src="docs/images/preset-medial-axis.png" alt="Medial Axis preset"></td>
    <td><img src="docs/images/preset-x-ray.png" alt="X-Ray preset"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Thermal Camera</b> — hypsometric fill + sky-view AO</sub></td>
    <td align="center"><sub><b>Medial Axis</b> — the ridge skeleton, drawn by Spines</sub></td>
    <td align="center"><sub><b>X-Ray</b> — lines and crosshatch, ghost-occluded</sub></td>
  </tr>
</table>

<sub>Six of the 92 bundled presets, rendered by the app's own PNG exporter from
the sample heightmap.</sub>

---

## Quick start

Use the [hosted version](https://sorny.github.io/erzberg/), or run it yourself:

```bash
npm install
npm run dev              # http://localhost:5173
```

The app opens on a bundled sample heightmap under a style preset. Pick a
different style from the grid, then tune it.

## The panel

- **Dark and light.** The sun or moon in the panel head switches the theme. The
  choice is remembered per browser. Both themes use the brand's own colours:
  iron, paper and ore. Ore is the one accent, and it means "on".
- **Stages.** A rail on the panel edge holds six stages in pipeline order:
  *Terrain, Surface, Marks, Overlay, Frame, Output*. The body shows one stage at
  a time. A *Presets* slot sits above them. Each tab shows a green count of the
  sections that are on inside it. The arrow keys move along the rail, and `[`
  `]` change the stage from anywhere.
- **Marks sheet.** The Marks stage shows the 81 modes as tiles in 13 families:
  Line, Form, Water, Tone, Glyph, Relief, Light, Weather, Momentum, Station,
  Plate, Symbol and Chart. Hover a family name to read what it holds. The ring in a tile corner
  switches the mode on. The rest of the tile opens its controls. An open mode
  has its own switch in its header. Line style, Gradient, Masks, Occlusion and
  Copies fold to one line that shows their setting.
- **Search.** The field at the top filters sections by title and by their own
  terms. Type `azimuth` and only Hillshade remains. The search crosses all
  stages. If no title, term or label matches, it searches the help texts, and
  the count line says `found in help text`.
- **Summaries.** A collapsed section shows its setting on the right, for example
  `315° · 60%`. A section that is off shows `—`. The head line counts what you
  composed: `4 marks · 3 inks · 2 layers`.
- **Session.** The app saves your parameters and text layers to the browser and
  restores them on the next visit. It does not store the raster.
- **Reset.** *Reset all* returns everything to defaults. A `↺` in a section header
  resets that section only. Both offer Undo for eight seconds.
  `src/components/panel/sectionParams.js` states what each section owns, and a
  unit test holds it against the panel source.
- **History.** `⌘Z` undoes. The `▾` beside Undo lists each named step, for
  example *Hillshade* or *Preset · Blueprint*. Click a step to jump to it.
- **Cost.** The stats line reports how long the last rebuild took. Most modes
  rebuild the sample in under 0.1 s. Sun Hours takes about 2 s. A spinner
  appears after 0.25 s, and a full-screen cover after 1.2 s.

---

## Input

| Source | Notes |
|---|---|
| **PNG** | 8-bit or 16-bit, decoded natively. Alpha is NoData. |
| **GeoTIFF** | Real elevation. The panel states the file's CRS, honours its NoData value, and suggests a vertical exaggeration from the pixel size. A file with several bands shows each band's range and preview, so you pick the elevation band. *Image* and *Mask* under a band use it as the imagery drape or as a new mask. |
| **Audio** | MP3, WAV, OGG or M4A, analysed into a spectrogram that drives the terrain. See [Soundscapes](#soundscapes). |
| **GPX / GeoJSON / KML / Shapefile** | Tracks, points, lines and polygons, draped over a georeferenced raster. A Shapefile comes as a zip. Its `.prj` is read, so a national grid is placed with the same datum shift as a raster. |
| **Fetch** | Type a place. Nominatim resolves it, and a map lets you place and size the box before you download. The panel states the zoom, tile count, raster size and metres per pixel first. Tiles come from Terrain Tiles on AWS Open Data. |
| **OpenStreetMap** | Roads, water, rail, landuse, buildings, lifts and peaks inside the raster's extent, through Overpass. Cliffs, hiking routes, springs, power lines and the coastline on request, and any tag you type. |
| **OSM file** | An `.osm` XML file or an `.osm.pbf` extract, cut to the raster's extent, into the same layers a fetch gives. |
| **Imagery** | True-colour Sentinel-2 at 10 m from AWS Open Data, map tiles from OpenTopoMap, basemap.at, swisstopo or your own URL, or an image with its world file. It drapes on the terrain and backs the Mask Studio. |
| **Mask** | A PNG, JPG or WebP stencil, a drawn mask, or a mask made from heights or features. See [Masks](#masks). |
| **Cover plate** | A `.landcover.json` from `scripts/embed-window.js`. See [Land cover](#land-cover). |

<img src="docs/images/fetch-window.png" alt="The Fetch section: a shaded-relief map of the Eiger with a draggable selection box, above a readout of zoom 13, 20 of 36 tiles, a 915 by 921 pixel raster and 13 metres per pixel" width="312">

A smaller Fetch box gives a sharper raster, not a smaller file. The zoom is
always the finest that fits the 36-tile budget.

**Drag and drop.** Drop a file anywhere on the window. The app routes it by its
content, not by guess:

- A GeoTIFF becomes the terrain.
- A GPX, GeoJSON, KML, KMZ, zipped Shapefile, `.osm` or `.osm.pbf` becomes an overlay.
- A cover plate becomes the land cover.
- A preset JSON, or a PNG or SVG that this app exported, restores the look.

A PNG with the app's `tEXt` chunk is a preset. A PNG without it is terrain.

**Vector layers.** OpenStreetMap data arrives as one layer per tag class, for
example *Roads · Motorway* or *Water · Stream*. Each layer has its own colour,
weight, opacity, dash and optional slope-following fill. The list is a stack:
drag a row to change what covers what. Inside a layer, each feature has a
checkbox. Rest the pointer on a feature to name it and light it up. The feature
list filters by name or by a tag (`surface=gravel`), and lists the tags of the
selected feature.

The *query* field fetches any tag as its own layers, for example
`natural=cliff` or `route=hiking|foot`. *Coastline & sea* builds a sea layer
from the coastline, with the islands cut out.

**Survey symbols.** An area can be **hatched**, with pitch and angle in metres
and degrees, and a second set crossed. A line or an outline takes **parallel**
lines, **ticks** and repeated **marks** (arrow, tooth, ring, cross, bar), and
*Centre line* off keeps only them, as for a cased road. Lines also take
dash-dot patterns. Hatches and decorations are their own pen layers.

A point feature can carry its **name and height as labels**, in Space Mono or in
one of 57 **single-line fonts** (Hershey, EMS, Relief SingleLine, ISO 3098,
SLF63 and three plotter faces). A stroke face plots each letter as centre lines, so the
label layer of the SVG is about a quarter of the size. The SVG writes real
`<text>`. A point can also show one of sixteen **SVG icons**, or your own file,
on a leader line.

A line letters its **name along itself**, glyph by glyph on the straightest
stretch, reading left to right, and a road can show its number in a
**shield**. An area letters its name inside itself. **Avoid overlaps** leaves
out labels that would collide, top layer first.

Every layer is simplified to what the DEM can express and draped on the ground.
A recolour or a restack costs a frame, not a rebuild. Each layer becomes one
Inkscape layer in the SVG. → [Georeferencing](docs/Georeferencing.md)

**Projections.** The app places overlays on any EPSG grid that proj4 can
define, and on a projection defined in the file itself. National grids such as
Austria Lambert, LAEA Europe, Swiss LV95 and OSGB are exact. The app applies the
published datum shift for MGI, CH1903, OSGB36 and DHDN, and flags other old
datums. If features do not appear,
the panel says why. *Source → Extent* lists the place, size, projection and
metres per pixel, and one row per layer with its source.

---

## Land cover

The draw modes read the *shape* of the ground. A cover plate adds what the
ground *is*: one class per pixel, from AlphaEarth Foundations (Google DeepMind's
64-dimension satellite embedding, 10 m, 2017–2024).

Cut a plate with the script. Give it an existing GeoTIFF, or a place:

```bash
node scripts/embed-window.js --dem my-terrain.tif --classes 6
node scripts/embed-window.js --place "Eisenerz" --km 4 --classes 6
```

Then drop `<name>.landcover.json` on the window. The Land Cover Data section prints
the command for the terrain on screen. The step is a script because the
embedding bucket sends no CORS header, so a browser cannot read it.

The script names each class from the OpenStreetMap landcover it overlaps, for
example *Forest · steep — 54% forest, 36% quarry*. The section draws the plate
as a map with a legend.

A plate gives you four things:

- **Masks.** Each layer takes a row of class swatches. It draws only on the
  classes you pick. This works for all 80 modes.
- **Class colours.** Any mode can take the class ink or the plate colour, as
  one pen layer per class.
- **Ink by land class.** One press gives each class its own mark, ordered by
  mean slope.
- **The Land cover mode.** A colour plate from the classes.

The app refuses a plate that does not cover the same ground as the raster. The
dataset is CC-BY 4.0, and the credit goes into every export that uses it.
→ [Land cover](docs/Land-Cover.md)

---

## Masks

A mask marks ground that only you can choose. It restricts a layer the same way
a land-cover class does, and a layer can carry both.

- **Draw.** *Masks → + Draw a mask* opens the Studio: brush, rectangle, ellipse
  and lasso. `E` erases and `[` `]` resize the brush. The backdrop is satellite
  imagery, relief or height, the same choice as Edit Mode.
- **From level.** The Studio's *Level* tool takes the ground between two
  heights. The wash previews the result while you drag the sliders.
- **From features.** The Studio's *Features* tool rasterises any loaded OSM or
  GeoJSON layer. Areas fill, lines become corridors, points become discs. A
  negative buffer shrinks the shape. A boundary counts as an area.
- **Combine.** Level and Features *Replace*, *Add*, *Subtract* or *Intersect*
  with the mask. `⌘Z` in the Studio steps back through the last ten changes.
- **Import.** A PNG, JPG or WebP. White is inside. Black and transparent are
  outside.
- **Copy.** **⧉** duplicates a mask with a new colour.

**Satellite imagery.** *Imagery → ↓ Fetch imagery* gets the least cloudy
growing-season Sentinel-2 scene of the last three years. The raw product is very
dark, so **Auto levels** stretches the window's histogram to mid-grey.
Brightness, Contrast and Saturation are also available. The Copernicus credit
goes into every export that uses it. → [Masks](docs/Masks.md)

---

## Edit Mode

<img src="docs/images/edit-mode.png" alt="Edit Mode: a lasso selection with editable points and a feathered edge over the heightmap">

Press `E`. The viewport shows the raster flat. Crop it with a rectangle, an
ellipse, a lasso or a polygon, or clip it to a feature from a loaded layer, for
example a municipality or a lake.

- `C`, `O`, `L`, `P` and `F` pick Crop, Ellipse, Lasso, Polygon and Features.
  The Features tool shows the outline before you clip.
- Drag a point to move it. Drag an edge to add a point. Right-click a point to
  remove it.
- `⌘Z` undoes a change to the clip. Cancel discards the whole draft.
- *Feather* ramps the clipped edge down to the base level.
- The clip is non-destructive. Enter Edit Mode again to change it, or clear it.

Edit Mode works on a PNG, a GeoTIFF and a Soundscape. A GeoTIFF bounding box is
re-derived for the crop, so vector layers stay in place. Every draw mode stops
at the cut. → [Edit Mode](docs/Edit-Mode.md)

---

## Draw modes

Every mode runs independently, with its own colour, weight, line style (solid,
dashed, short, long or round dots, with a dot step of its own) and colour: the line colour, a gradient by
height, slope or aspect, or the land cover class. Each mode also sets whether it
is an occluder, and a halo that breaks the lines behind it.
→ [Draw mode mathematics](docs/Draw-Modes.md) · [Occlusion](docs/Draw-Modes.md#occlusion)

**Duplicate this mode**, in the Copies block at the foot of a mode's section, adds a copy of the mode with
its own settings, mask and pens: for example, dense contours on forest and
sparse ones on rock. → [Copies](docs/Draw-Modes.md#copies)

| Mode | Technique |
|---|---|
| Lines | Parallel terrain ridgelines at any bearing, with extra lines in the shade |
| Crosshatch | Two perpendicular line sets at a set angle, with optional plus signs at the intersections as their own pen |
| Pillars | Vertical extrusion per cell (line, cuboid or cylinder), below and optionally above the ground, inked by land cover class |
| Contours | Marching Squares isolines, with optional ring closing, Chaikin smoothing, auxiliary contours on flat ground, a crowding cut on cliffs and ticks round hollows |
| Hachure | Slope-directed short strokes, or Lehmann downslope strokes between contours |
| Flow Lines | Euler-integrated drainage paths |
| Stream Network | Strahler-order network, optionally weighted by flow accumulation, with wide rivers drawn as two banks |
| Pencil Shading | Laplacian curvature |
| Ridge Detection | Hessian eigenvalue crests |
| Valley Detection | Topographic Position Index troughs |
| Stipple Dots | Dot density from slope, elevation, hillshade, cast shadow or openness, random or evenly spaced |
| Sediment | An even field of dots that slides down the slope and settles: ridges empty, and the dots queue in the gullies |
| Isophotes | Lines of constant illumination |
| Shadow Line | The shadow edge at one date, time and zone |
| Sun Hours | Isolines of hours in direct sun, over a year or one date |
| Engraving | Copperplate cross-hatch, up to 4 stacked directions, straight or along the contours and fall lines |
| Curvature | Streamlines through the principal-curvature field |
| Rock & Scree | Swisstopo-style cliff hachures and scree dots |
| Bitplane | Marching squares without interpolation, with a Bayer screen, or smooth steps like a card model |
| Sprite Blocks | The same quantiser drawn as blocks |
| Flashbulb | A point light in the scene with 1/r² falloff and a cast shadow |
| Halation | Blown highlights that bleed into the shadow beside them |
| Reticulation | Worley cell walls thinned by tone |
| Fall Line | Descent with mass: it overshoots, banks and runs out |
| Berms | Lateral load on the outside of each turn |
| Air | Spans where the ballistic path clears the surface |
| Race Line | All lines from one drop-in, the fastest inked heavier |
| Crossings | Sign changes of the detrended scanline |
| Indexed | Elevation tier by slope class, Bayer-dithered |
| Outrun | An additive halo under a near-white filament |
| Riso | Three spot inks screened at 15°, 45° and 75°, multiplied |
| Mineral | Five materials by slope and curvature, each with its own grain |
| Landforms | Ten landforms by geomorphons (peak, ridge, spur, hollow, valley …), one ink each. Every mode can also draw only on chosen landforms, or take its colour from them |
| Land cover | The classes of a loaded cover plate |
| Watershed | One flat ink per catchment |
| Single Line | One travelling-salesman tour through a weighted stipple |
| Shadow Hatch | Cross-hatching only inside cast and attached shadow |
| Roughness Mesh | Delaunay or Voronoi net, dense where the ground is rugged |
| Isochrones | Lines of equal walking time from one point (Tobler's hiking function) |
| Truchet | Quarter-arc tiles turned to follow the slope |
| Viewshed | The ground visible from one point, hatched |
| Route | The fastest walk between two points, with its time |
| Panorama | The ridges seen from one point, each where it hides the ground behind it, and the skyline |
| Bedding | Where tilted layers of rock crop out, for a dip and a dip direction, with a marker bed |
| Slope Classes | The avalanche map's bands, 30–35°, 35–40° and over 40°, one hatch and one pen each |
| Wind | Streamlines of one wind, bent along the slopes, crowded on the crests, broken in the lee |
| Runout | Where falling rock stops, by the reach angle of hazard maps, with the release zones |
| Venation | Leaf veins grown up the wet ground from the outlets (space colonization) |
| Geodesic Fan | Straight lines on the ground from one point, bent round the mountains |
| Radar | A side-looking radar's view as range ticks, with layover and radar shadow |
| Spines | The skeleton of the ground above each of a stack of levels |
| Coral | Closed lines grown by differential growth until they fill the high ground |
| Glacier | Ice above a snowline, with blue contours, crevasses and moraine |
| Map Grid | A grid at a round true distance from the south-west corner, as lines or crosses, with the map sheet's edge scale in km |
| Line Printer | A SYMAP line-printer map: one glyph per character cell, from a dot to an overprinted block |
| Stems | A dotted stem from a datum to the ground at each cell, with a dot at the tip |
| Hair | A short curling stroke at each cell; seen from the side, the overlap is the tone |
| Louvres | Rows of bars, cut into cells, each bar as deep as the value under it |
| Waveform | A column of scanlines read along a line through the summit, the middle or a picked point, at any direction, mirrored or one-sided, as on a record sleeve. The line shows on the terrain while its section is open |
| Profile Sheet | A surveyor's profile sheet: parallel transects as rising profiles over a numbered station rule at every bend, with a band of cross profiles |
| Swath Profile | The mean, highest and lowest height across a strip along the plate, the envelope hatched, in metres and kilometres |
| Hypsometry | Strahler's hypsometric curve, with its histogram and the hypsometric integral |
| Aspect Rose | A rose diagram of the way the ground faces, weighted by slope, on an equal-area scale |
| Stereonet | Every slope's pole on a lower-hemisphere equal-area net, with density contours |
| Tree Line | Forest symbols, broadleaf low and conifers higher, in groves that thin on steep ground and shrink up to a dotted tree line, flat or upright, turned to any facing |
| Constellation | The highest summits as stars, joined by a minimum spanning tree |
| Weather Fronts | Contours lettered as a synoptic chart: warm fronts low, cold fronts high, all pointing uphill |
| Tally | The height counted in gates of five tally marks, one cell each |
| Orographic Rain | Rain streaks on a wind, heavy on the windward slopes, with a rain shadow behind each ridge |
| Sand Ripples | Wind ripples combed across the low ground, bending round the hills, with the rock contoured above |
| Hoarfrost | Ice dendrites grown from the summits by diffusion-limited aggregation, kept to the cold ground |
| Cross-Stitch | Half stitches and crosses in two threads by height class, with backstitch outlines |
| TIN Facets | A triangulated irregular network, each facet hatched along its fall line by its own light |
| Light Shafts | The upper edge of every cast shadow in the air: a ray from each crest to the point where the light lands |
| Wiggle Traces | The plate as a seismic section: traces that swing with the local relief, with the lobes on one side filled |
| Summit Envelope | A net on the surface that rests on the crests and spans the valleys, with plumb lines to the ground |
| Loxodromes | Lines that cross every contour at one angle or fall at one grade, winding round each summit |
| Breaklines | Convex and concave breaks of slope, from the profile curvature |
| Surface Network | Cols joined by ridges to their summits and by courses to the hollows |
| Flow Time | Isolines of the time water takes to reach the plain |
| Prominence | Each summit with the outline of the ground above its key col, nested like a family tree |

Indexed, Mineral, Land cover and Watershed export as closed filled paths, one
pen layer per ink. Set *Filled areas in the SVG* to Hatch (Output) and each
fill becomes hatch strokes a pen can draw, denser for darker inks.

**Occlusion.** Under *Occluder: Lines*, the default, each stroke hangs an
invisible wall down to the base, so lines hide other lines: the classic
ridgeline look. Each mode can stop being an occluder, and marks such as Hachure
start that way. Under *Occluder: Ground*, the terrain hides what is behind it,
with or without a fill. A mode's *Halo* breaks the lines behind its strokes.
*Stroke depth bias* keeps strokes on steep slopes at full width in front of the
terrain. Hidden segments can take their own colour and opacity.

**Pen layers.** Output lists the layers the SVG will hold under the SVG
button: one row per pen, with its ink. A layer in two to eight inks, such as
banded height, is one pen layer per ink. A layer graded through more inks says
`multicolour`, because one pen cannot draw it as shown; **One ink** sets that
mode's Colour to Line. The line at the top of the panel gives the same count
(`3 layers · 1 ink · 2 mixed`). Preflight counts exactly when filled areas or
hidden lines are drawing.

**Inks as picked.** Every line and area draws and exports in exactly the
color you pick, so a pen matched to a swatch matches the plot. The viewport,
the SVG and the PNG show the same colors. A plate saved before v1.67 opens with
its inks rewritten as it showed them then, so it keeps its look.

**Plan oblique.** A straight-down view in which each point moves up the sheet
by its height (Jenny and Patterson, 2007), so the mountains stand up while the
ground keeps its true shape and scale. Pick it under Camera › Projection, and
the PNG and SVG follow it.

**Anaglyph.** Every layer is drawn twice with a real parallax offset, for
red/cyan glasses. Filled areas take the eye's ink too, with their tone as its
weight. The SVG writes each eye as its own pen layer.

**Text layers.** Place your own words on the plate, in any label font. Each text
is its own layer and pen, and follows the ground under it.

**Presets.** 88 presets ship as thumbnails. A tile sets the look and leaves the
camera alone. A preset with a `sheet` block, such as *Wild Terrain*, also sets the
map elements and the legend. *Surprise me* rolls a seeded look:
one to three modes, a palette and at most one overlay, with an ink that shows
against the background. It skips modes that need a file, a picked point, a date
or a georeference. ↩ and ↪ step through the last 50 seeds of the session.
*Add* puts the current look on the *Shelf* in this browser, with a
thumbnail. A name that is already on the shelf gets a number. The ✎ on a shelf
tile renames it. Its tooltip shows the date it was saved, and a check
marks the look applied last. *Shelf ⬇* and *Shelf ⬆* save and open the whole
shelf as one file.

**Project file.** *Output › Project › Save project* writes one `.erzberg` file with the
terrain, its Edit Mode clip and georeference, the look and camera, the vectors,
the text, the masks, the land cover and the imagery. Open it, or drop it, and
the plate comes back exactly.

**Seeds.** Stipple, Sediment, Rock & Scree, Flashbulb, Halation, Reticulation, Single Line
and Roughness Mesh carry a seed. The same seed gives the same pattern.

---

## Surface overlays

- **Hillshade** with ray-marched cast shadows. Set darkness, softness and
  quality. Multi-directional mode blends several azimuths.
- **Local light**, as in Swiss hand shading: the light turns at each place to
  cross the ridges, so a ridge that runs along the light still has a lit and a
  shaded flank.
- **Almanac sun.** Set a date, time and zone. The app computes the real solar
  position from the raster's latitude and states sunrise, noon and sunset.
- **Slope shading** in true degrees, smooth or in bands, and a bivariate
  **aspect map** that fades to grey on flat ground.
- **Sky-view factor** occlusion, and **openness** as grey or as a Red Relief
  Image Map (slope in red).
- **Local relief** (the ground minus a blur of itself) and **curvature**
  shading, for form without a light direction.
- **Texture shading** after Leland Brown: the ridge and gully network at every
  scale, from a fractional Laplacian of the ground.
- **Aerial perspective**: low ground fades into haze.
- **Wetness** (the topographic wetness index) and **sunlight** (hours of direct
  sun over a year or one day) as tints.
- **Water fill** at a set level, and **Tanaka** contours.
- **Hypsometric tinting** from a shared editable gradient.
- **Texture overlay** with blend modes, scale and offset.

## Terrain tools

- **Raw terrain view** shows the processed heightmap as a flat greyscale plane.
  It costs no rebuild.
- **Levels** sets black and white points over a live histogram, with elevation
  cuts.
- **Hydraulic erosion** runs a droplet simulation in a worker, after
  [Hans Beyer's method](https://ardordeosis.github.io/implementation-of-a-method-for-hydraulic-erosion/thesis-beyer.pdf).
  → [Hydraulic erosion](docs/Hydraulic-Erosion.md)
- **Mirror** reflects the raster on X or Y.
- **Analysis** draws an elevation profile between two clicked points and marks
  the cut on the terrain. The profile exports as its own SVG.
- **Hologram particles** animate a point cloud entirely in the vertex shader.
- **Murmurations** fly up to 100 000 boids over the terrain. Each bird follows
  its eight nearest neighbours, as real starlings do. Birds roost on the highest
  peak, ride updrafts, flee an optional predator and cast shadows. Drop an MP3
  on the Particles panel and the flock reacts to it. `Space` pauses, and the SVG
  export draws the frozen frame. → [Murmurations](docs/Murmurations.md)

## Soundscapes

Upload a track and it becomes terrain. A worker analyses the audio once into a
spectrogram (radix-2 FFT, Hann-windowed STFT, 75% overlap). Playback streams a
scrolling window of it into the raster slot, so every mode and exporter works
unchanged. Click the spectrogram to seek.

*Freeze Whole Track* writes the whole track as one heightmap, in five shapes:
stretched spectrogram, **Disc**, **Similarity** matrix, **Weave** on the bar
grid, and **Strata**. → [Soundscapes](docs/Soundscapes.md)

---

## Export

| Format | Notes |
|---|---|
| **SVG** | Software Z-buffer with terrain occlusion. One Inkscape layer per pen, numbered in plot order and named for what it draws, its ink and its pen width (`03 · Contours · Minor · #1a1a1a · 0.21 mm`), with a description inside. The paper is a locked `% Paper` layer that plotters skip. The page is the *Output › Plot › Sheet width* wide in millimetres, so for A4 portrait set Paper to ISO, portrait, and the Sheet width to 210 mm. Exact dash patterns. Shows progress and can be cancelled. |
| **PNG** | 4K with MSAA, trimmed to content. **PNG α** has a transparent background. With *Paper › Print size* at a DPI, the PNG is the whole sheet at the Sheet width times that DPI, and the DPI is stored in the file. |
| **STL** | Watertight mesh. A vector layer with **STL ribbon** gets a second solid for multicolour printing. |
| **glTF, 3MF** | The STL's solid with the plate on top, seen from above: as a texture in a `.glb` for Blender and web viewers, as vertex colours in a `.3mf` for colour printers. |
| **GeoJSON** | The ground marks as lines in the raster's projection, with layer, pen name and height in metres. Charts, pillars and the panorama are left out. |
| **Heightmap PNG** | The processed greyscale raster. |
| **GeoTIFF** | The raster in metres as 32-bit floats, with its projection, extent and NoData, after Edit Mode crops and erosion. It reopens in QGIS or here. |
| **Plate on the map** | The plate seen from above, georeferenced: an RGBA GeoTIFF in the raster's projection, a PNG with its world file, or a KMZ for Google Earth. |
| **WebM** | A recording of the live canvas. |
| **Profile SVG** | The elevation profile as a chart. *Elevation profile* on a GPX layer, or on a layer of one line, charts the route with its length, ascent and descent. |

Exports take the source file name: `graz.tif` gives `graz.svg`, `graz.png`,
`graz-alpha.png`, `graz.stl` and so on.

- **Every plate is a preset.** A PNG carries the parameters in a `tEXt` chunk,
  an SVG in a comment. Open the file with *Presets › Open* to restore the look. The
  raster and its file name are never written.
- **Paper frame.** ISO A, US sizes, common ratios or your own, with a margin.
  The SVG is cut at the frame, not clipped. Guides for composition (centre,
  thirds, golden section, diagonals) sit inside the margin, with their own width,
  opacity, dash and colour. Like the Camera's centre guides, which follow the
  free canvas as the panel opens and closes, no export draws them.
- **Scale bar and north arrow**, measured from the raster's bounding box. With a
  sheet width in mm, the panel prints the map ratio, and you can type one
  (1 : 25 000) to zoom the view to it. *Magnetic north* turns the
  arrow to where a compass points and letters the declination, from the World
  Magnetic Model 2025.
- **Title block** with the facts the plate has: projection, contour interval,
  height range, source and date. Each line can be switched off.
- **Coordinates**: ticks or lines along the sheet edge, in the raster's grid or in
  degrees, in a plan view.
- **Font.** All sheet marks are lettered in sans, mono or serif, or in a
  single-line face (Line), which writes the text as strokes that a pen plotter
  draws in one pass. Contour labels, vector labels, text layers and the Map
  Grid numbers have single-line faces of their own.
- **Legend** (Overlay › Legend) lists what the plate draws, in a corner of the sheet:
  a stepped ramp for each colour source, with the height range in metres on a
  georeferenced raster, the Landforms and Land cover inks, the surface tints, and
  a line sample for each layer in its own ink. The Layers group takes its own title,
  or none. Each sample has a name field, a switch, and a grip to drag it into a new order. It shows only what is on screen, and
  it moves clear of the other marks. It is drawn in the viewport, the PNG and the SVG.
- **Plot view** (`P`) shows the sheet as the plotter will draw it: the SVG
  itself, in the pens' colours and line widths. It holds every plot setting.
  *Plot with pens* maps each ink to a pen from your library, with its
  measured line width, tap size, speed and solid point. The SVG then has one
  layer per pen, labelled with its slot, speed and width (`03 · #16161a · 10 cm/s · 0.30 mm ·
  Fineliner 0.3 black`), dots as single taps, and areas hatched from the
  pen's solid point. → [Plotting](docs/Plotting.md)
- **Result** (plot view) reports the stroke count, pen count, ink length,
  pen-up travel and an estimated plot time, per pen when pens are on.
  *Plotter* sets the pen-down speed, the pen-up speed and the lift time that
  the estimate uses.
- **Layers** (plot view) arranges the SVG by layer or by ink. By ink gives one top
  layer per ink, with the pen layers of that ink inside it, so a plotter that
  plots by layer changes the pen once per ink. A layer at opacity 0 is not written.
- **Plotter order** re-orders strokes inside each pen layer. It enters a closed
  stroke, such as a contour, at the point nearest the pen. On the sample plate
  it cuts pen-up travel from 52.4 m to 1.4 m. It is off by default, because
  stroke order decides which ink is on top.
- **Join gap, Min length and Simplify** clean the pen strokes, in mm on paper.
  Join gap keeps the pen down across small gaps between strokes of one ink. Min
  length then leaves out whole strokes that are shorter. Simplify removes points
  a pen cannot show. All three are off at 0. Preflight says how many strokes
  were joined or left out.
- **Dedupe** leaves out ink that another stroke of the same pen layer already
  draws within the distance, such as a side two pillars share. Only near-parallel
  ink counts, so crossing lines stay whole. A cut inside a stroke must save 2 mm,
  because each cut adds a pen lift. On the default Pillars plate it removes
  18 m of 66 m.
- **Passes** draws every stroke 2 to 4 times, back and forth with the pen down,
  for a light ink.
- **Recommended values** reads the strokes of the sheet and sets the order and
  the clean-up from the pen tip, or the finest pen when pens are on: simplify a sixth of the tip, join gap and dedupe half, min length
  and hatch pitch the tip. Passes stay as they are. If short strokes carry more than 2% of the ink, as in
  hachures, min length stays off.
- **Pen preview** draws every line on screen at the pen tip's width on paper,
  through the sheet width and the paper frame. A note under it gives the pen
  width in screen pixels and what 1 px is on paper. The SVG keeps the widths
  set in each mode.
- **As drawn** turns plotter order and all clean-up off and sets passes to 1.
  The SVG then has the strokes as the plate draws them.
- **Command line.** `node scripts/erzberg.js render graz.tif -p Blueprint -o
  graz.svg` renders a plate without the panel, through the same app in headless
  Chrome. Draw modes, presets and any parameter are arguments. `atlas` renders
  one plate per feature of a GeoJSON file, all in one style. `day` steps the
  real sun through a date, and `tiles` writes XYZ web map tiles or one MBTiles
  file. The `python/`
  folder holds a Python package that calls the command line from a notebook.
  → [Command line](docs/CLI.md)

---

## Keyboard

| Key | Action |
|---|---|
| `E` | Enter Edit Mode |
| `Esc` | Cancel the current shape, leave Edit Mode, or cancel a profile pick |
| `Enter` | Close the current shape, or apply the clip |
| `Backspace` | Remove the last polygon vertex |
| `C` `O` `L` `P` `F` | Edit Mode tools |
| `Shift` | Constrain an ellipse to a circle |
| Right-click | Remove a point from a lasso or polygon |
| `Q` | Toggle auto-rotate |
| `V` | Lock or unlock the view. The camera stays put while you change anything else, so several exports share one view. |
| `Space` | Freeze the particle field |
| `\` | Show or hide the panel |
| `/` | Find a control |
| `[` `]` | Previous or next stage |
| `1` | Export SVG. The other files have buttons under Output › Other files. |
| `P` | Open or close the plot view |
| `⌘Z` / `Ctrl+Z` | Undo |
| `⌘⇧Z` / `Ctrl+Y` | Redo |
| `?` | Show this table in the app |

Shortcuts are bare keys, so browser chords pass through. Undo is the exception.
Inside a text box, `⌘Z` belongs to the browser. A slider drag is one undo step.

---

## Performance

- **On-demand rendering.** The canvas draws only when something changes.
- **Camera on the fast path.** Orbit moves the camera directly. React state
  follows on a throttled tick. A production build holds 241 frames in 4 s with
  p95 17.6 ms.
- **Off-thread geometry.** A long-lived worker rebuilds geometry and returns it
  zero-copy, with normals and bounding spheres, so the main thread does not walk
  the vertices. The worker caches the raster, so a slider move sends only
  parameters.
- **Coalesced rebuilds.** Fast requests queue on a newest-wins rule.
- **Only what is seen.** Visual controls never rebuild. Normals, curtains and
  the ray-march texture are built only when something uses them.
- **Supersampling** up to 2× device pixel ratio calms hairline shimmer.

---

## Tech stack

| Layer | Library |
|---|---|
| 3D engine | React Three Fiber + Three.js |
| State | Zustand (raster data) + React state (parameters), saved to `localStorage` |
| GIS | GeoTIFF.js, plus in-house GeoJSON, GPX, Overpass, OSM XML and PBF readers |
| Icons | Maki (CC0) |
| Fonts | Space Mono for the wordmark and labels, Overpass and Overpass Mono for the panel (all SIL OFL 1.1), self-hosted. 57 stroke faces from [oskay/svg-fonts](https://gitlab.com/oskay/svg-fonts), [Relief SingleLine](https://github.com/isdat-type/Relief-SingleLine), ISO 3098, [SLF63](https://github.com/davebollinger/SLF63) by David Bollinger (MIT) and three plotter faces |
| Map data | OpenStreetMap through Overpass and Nominatim (ODbL). Map drapes from OpenTopoMap, basemap.at and swisstopo, with their credit |
| Elevation | Terrain Tiles on AWS Open Data (SRTM, GMTED2010, EU-DEM, 3DEP) |
| Solar position | NOAA polynomials, in-house |
| UI | Custom panel + Tailwind CSS |
| Workers | Geometry, erosion, spectrogram |
| Audio | Web Audio + an in-house radix-2 FFT |
| Tests | Vitest (pure maths) and Playwright (headless Chrome, live dev server) |

---

## Documentation

- [Architecture: how a file becomes a picture](docs/Architecture.md)
- [Command line](docs/CLI.md)
- [Draw mode mathematics](docs/Draw-Modes.md)
- [Edit Mode](docs/Edit-Mode.md)
- [Georeferencing](docs/Georeferencing.md)
- [Hydraulic erosion](docs/Hydraulic-Erosion.md)
- [Land cover](docs/Land-Cover.md)
- [Masks and satellite imagery](docs/Masks.md)
- [Murmurations](docs/Murmurations.md)
- [Plotting: the plot view, pens and hatch](docs/Plotting.md)
- [Soundscapes](docs/Soundscapes.md)
- [Changelog](CHANGELOG.md)

---

## Development

```bash
npm install
npm run dev              # dev server at http://localhost:5173
npm run build            # production build + dist/THIRD-PARTY-NOTICES.txt
npm run lint             # ESLint, correctness rules only
npm run test:unit        # Vitest, the pure maths
npm run test             # Playwright, both halves, headless
npm run test:light       # specs that do not touch the GPU, 4 workers
npm run test:heavy       # specs that do, 1 worker
HEADED=1 npm run test    # with a visible window
npm run test:ui          # Playwright interactive UI
npx playwright test tests/lines.spec.js   # one spec
npm run update-presets   # round-trip all presets through the live app
npm run thumbs           # regenerate the preset thumbnails
npm run fonts:single-line # refetch and flatten the stroke faces
npm run licenses         # regenerate the third-party notices
npm run logo             # flatten <text> in the brand SVGs to outlines
```

- `update-presets` and `thumbs` drive the running dev server. Start
  `npm run dev` first.
- `logo` exists because an SVG in an `<img>` cannot load fonts.
- `lint` has no style rules. `eslint.config.js` explains which React Compiler
  rules the project declines and why.
- Unit tests live in `tests/unit/*.test.js`. End-to-end specs live in
  `tests/*.spec.js`. `playwright.config.js` lists which specs are light.
- Some specs need gitignored fixtures and skip without them. Read
  [tests/testdata/README.md](tests/testdata/README.md).
- `tests/render-perf.spec.js` records draw calls, triangles and frame times. Its
  header holds the baseline.

---

## License

MIT — Copyright (c) 2026 sorny.

The code is MIT. Bundled assets keep their own licences:

| | |
|---|---|
| Sample plate, logo, presets | Original work, MIT — see [`public/PROVENANCE.md`](public/PROVENANCE.md) |
| npm packages | MIT, Apache-2.0, ISC and BSD, collected into `dist/THIRD-PARTY-NOTICES.txt` |
| Maki icons | CC0 1.0 — [`public/icons/LICENSE`](public/icons/LICENSE) |
| Space Mono | SIL OFL 1.1 — `public/fonts/OFL.txt` |
| Overpass, Overpass Mono | SIL OFL 1.1 — `public/fonts/Overpass-OFL.txt` |
| Single-line faces | Per face — `public/fonts/single-line/LICENSE.txt` |
| OpenStreetMap data | ODbL 1.0. The credit goes into the panel and into every export that can carry it |

No software licence reaches what you make with erzberg. The work is yours. If
you plot something that you like, I want to see it.
