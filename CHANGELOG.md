# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.89.2] — 2026-12-17

### Fixed

- The sheet in the plot view moves and enlarges without lag on a plot with
  many layers. The browser drew every stroke again at each step. It now moves
  the finished drawing, and draws the part in view again when the sheet stops.
  While you enlarge the sheet, it is soft for a moment. On a test plot of
  269,000 strokes, a drag runs at 60 frames per second and not at 6.

## [1.89.1] — 2026-12-17

### Changed

- Six packages are updated: `geotiff-geokeys-to-proj4` 2026.12.12, `vite`
  8.4.4, `eslint` 10.17.0, `@playwright/test` 1.66.0, `opentype.js` 2.0.2 and
  `@types/react` 19.3.4. The new `opentype.js` builds the same label font
  files as before. Run `npx playwright install chromium` before the next
  browser test, because Playwright 1.66 uses a newer test browser.

### Fixed

- The README gives the correct number of presets, 92.

## [1.89.0] — 2026-12-15

### Added

- **Airspace preset.** Glowing cyan contour lines on a dark teal ground, in
  the style of an early flight-game radar map. Thin dim contours sit under
  brighter main contours, and each main contour is drawn three times (a wide
  faint glow, a halo and a bright core). A faint grid of dots lies over the
  ground. On a steep raster, raise the contour interval of the three glow
  copies, because the main contours are otherwise very close together.

### Removed

- **Etagen preset.** The library still holds 92 presets.

## [1.88.0] — 2026-12-15

### Changed

- Mark spacings and sizes are in plate pixels. A plate pixel is one raster
  pixel up to 1024 px, and the automatic grid stride above that. A preset now
  draws about as many marks on an 8000 px raster as on the 1024 px plate it
  was made on, and not about 64 times as many. Contour labels and the icons,
  names and label offsets of vector layers follow the same scale. A plate or
  project from before format 12 keeps raster pixels, and *Shape* shows the
  switch *Spacing in raster pixels* for it.
- A preset never sets a grid finer than the raster's automatic stride. On the
  8000 px test raster, presets settled in 12 to 84 s before and 0.1 to 4.7 s
  after. A project keeps the resolution it was saved with.

### Fixed

- The start of an export blocks the page for a shorter time: 87 ms on the
  test plate, under the test limit of 120 ms again. The pen route
  (`orderRuns`) takes ends out of its search grid as it uses them, and the
  panel no longer draws again at each progress step. The route is the same
  as before.
- `tests/benchmark.spec.js` skips when its raster is missing, and does not
  fail.

### Performance

- Glyph outlines are read from the font's path data, and not sampled through
  the DOM: about 5000 times faster, within 0.12 font units.
- A line layer's bounds are measured in one pass, and line colours are
  decoded in the shader, and not on the CPU.
- Rain skips dry sites before its upwind march: 5.2 s to 1.6 s on the
  8000 px raster, with the same output.
- Contour labels fill one preallocated buffer.

## [1.87.0] — 2026-12-13

### Added

- The plot view (`P`, or *Output › Plot › Open plot view*) shows the sheet
  as the plotter will draw it. It is the SVG that the SVG button saves, built
  as a string and shown as an image. It builds again half a second after a
  change. While it is open, it takes the place of the panel. A change fades
  the old sheet at once and shows *Updating the sheet…* until the new one is
  ready.
- *Plot with pens* maps each ink to a real pen from a pen library. Each pen
  has its measured line width, tap size, speed and solid point. The library
  starts with six generic pens, which you replace with your own.
  An ink without a pen set by hand takes the nearest pen by colour. Pens
  within ΔE 10 count as one colour, and the first in the library wins.
- With pens, the SVG has one top layer per pen, labelled with slot, ink, speed and width:
  `03 · #16161a · 10 cm/s · 0.30 mm · Fineliner 0.3 black`. The number is
  the carousel slot. You can set it in the view.
- With pens, areas are hatched from the pen. An area in the pen's own colour
  is hatched at line width ÷ solid point. A lighter area is hatched more
  openly, and areas darker than half tone are cross-hatched. The view gives
  the pitch and the tone of each area ink.
- With pens, dots are taps (`M x,y h0`) in the pen's tap size, and not
  circles. A plotter draws a circle as its outline.
- The view gives the time per pen, at that pen's speed, and a list of what
  will not plot as shown. The list covers text that is not in the Line font,
  fills, circles, multicolour layers, slot clashes and faint pens.
- *Paper* in the plot view gives real sheets: A5 to A2, US Letter, Legal and
  Tabloid, with orientation and a margin in mm. A size sets the paper frame's
  shape and the sheet width together, so A4 portrait is a 210 × 297 mm page.
- With pens, the scale bar, the north arrow and the legend plot too: each goes
  into the layer of its ink's pen, at that pen's width, and filled blocks are
  hatched.
- *Recommended values* fits the clean-up to each pen: join gap at the line
  width, dedupe at half of it, simplify at a sixth, and min length at the
  width unless a layer's short strokes are its drawing. Each layer is cleaned
  for its own pen, and the view lists the values per pen.
- With the clean-up on, a pen's layers form one route: each layer's plotter
  order starts where the pen stopped, and a line two of its layers draw is
  drawn once.
- With the clean-up on, a hatched area is one meander: its hatch lines join
  along the edge, and its outline runs into the hatch. On the Watershed plate
  with one pen, the strokes went from 56,430 to 17,411 and the time from 127
  to 47 minutes.
- *Export setup* and *Import setup* in the plot view save and load the
  plotter values and the pen library as one JSON file, to keep your own
  setup out of the repository and to move it to another browser.
- *Measure screen* in the plot view: hold a ruler or a bank card to the
  screen once, and 1:1 shows the sheet at real size. The measure is kept for
  that screen, at any browser zoom. The status line gives the percentage of
  real size.
- Fixed: *Fit* and *1:1* in the plot view did nothing on a mouse click,
  because the press started a drag of the sheet.
- With pens on, the plot view draws every stroke on its own, so the same ink
  gets darker where it crosses itself, overlaps, or is drawn again with Passes.
- A check box per pen in Carousel leaves that pen out of the sheet, the file
  and the totals. The pen keeps its slot, so you can plot one pen at a time.
- The plot view shows every layer at full ink, as a pen draws it, and the
  inks mix as transparent ink does: red over green turns dark brown. With
  pens on, the file writes pen layers at opacity 1. *Will not plot as shown*
  lists the layers set lighter than full ink.
- docs/Plotting.md.

### Changed

- Every plot setting moved from *Output › Plot* into the plot view: sheet
  width, Recommended values, As drawn, layers, plotter order, the clean-up,
  passes, the area fill and the plotter speeds. *Pen preview* stays in
  *Output › Plot*, because it changes the 3D viewport.
- Recommended values reads the strokes of the sheet in the view, instead of
  running two preflights.
- Pen-up speed, lift time and pen-down speed belong to the plotter now, not
  to the plate. The browser keeps them for every plate, and they open on
  typical values: 0.1 s per lift, 400 mm/s pen-up, 100 mm/s pen-down. You
  can name the plotter.
- With pens on, *Pen preview* draws each ink at its own pen's width, and
  *Pen tip* is hidden.
- Under the SVG button, the strip is called *Inks*. With pens on, each row
  names its pen. The paper line under it opens the plot view.
- The carousel list in the plot view shows each pen's full name.

## [1.86.2] — 2026-12-07

### Changed

- The stats under the panel are one line: the segment count and the rebuild
  time. A click opens the vertex, triangle and grid counts, and the tooltip
  shows all four. Elevation and projection lines stay visible.
- The Plot header reads `297 mm · 0.3`. The tooltip names the sheet width,
  the pen width and the plotter order.
- Text fields, number boxes and menus have a stronger edge, the new `field`
  color. It measures 3.5:1 on the panel and 3.1:1 on a surface, in both
  themes. The hairline color measured 1.3:1, below the 3:1 that WCAG 1.4.11
  asks for. Dividers keep the hairline.

### Fixed

- The Output tab showed a badge of 1 when nothing in Output was on. Plot
  always states a value, so it no longer counts as on.
- The Export line "Saves as … · carries the preset" wraps instead of
  cutting off its end.
- The loading spinner and the computing pill spinner stop when the system
  asks for reduced motion.
- The gradient stop color inputs and the Style link under the wordmark have
  24 px targets (WCAG 2.5.8). Each stop chip is 26 px high, and its color
  input covers the swatch and its label.

## [1.86.1] — 2026-12-07

### Changed

- A shelf tile has a ✎ button beside its ✕. It opens the name for typing.
  A double-click no longer renames, because its first click also applied the
  look.

### Fixed

- The load error banner has `role="alert"`, so a screen reader announces it.
  Its ✕ has the label "Dismiss error".
- The loading screen has `role="status"` and `aria-busy`. Its export bar is a
  `progressbar` with the percentage as its value.
- The keyboard card is a modal dialog named "Keyboard". It moves focus to its
  close button, keeps Tab there, and gives focus back when it closes.

## [1.86.0] — 2026-12-03

### Added

- Shelf tiles can be renamed. Double-click a tile, type the name and press
  Enter. Esc keeps the old name. The tooltip shows the date the look was
  saved, and a check marks the shelf look applied last.
- Output › Plot › Plotter speed sets the pen-down speed, the pen-up speed and
  the lift time. The Preflight time estimate reads them. The defaults are the
  values the estimate used before: 120 mm/s, 250 mm/s and 0.3 s.
- The panel find falls back to the help texts. If no section title, term or
  control label matches the query, the help texts are searched and the count
  line says `found in help text`. `npm run section-labels` writes the help
  words into `sectionLabels.js` as `SECTION_HELP`.
- Imagery › Sentinel-2 and map tile fetches have a Cancel button.

### Fixed

- OSM › Fetch now shows "From cache." when the answer came from the cache.
  The status line was shown only during a fetch, and a stale value cleared
  it at the end.
- *Add* on the shelf with a name that is already there adds `Name 2`. Before,
  it replaced the old look without a word.
- If the browser refuses to store the session, for example because its storage
  is full, a note says once that a reload will not bring the session back.

### Why

- The plot time used fixed speeds. A plotter set slower or faster than them
  got an estimate that was off by the same factor.
- The help texts hold about 4 300 section words that no label holds, for example
  "carriage" or "bearing". They are searched only after the labels find
  nothing, because common help words would match most of the panel. The index
  adds 14 kB gzipped to the bundle.
- `dist` holds two 137 kB copies of the proj4 EPSG table. The geometry worker
  is a separate Vite build and cannot share the main build's chunk. Both
  copies load only for a projected raster, so they stay. `vite.config.js`
  records this.

## [1.85.3] — 2026-12-03

### Changed

- Dependencies updated: zustand 5.1.0, proj4 2.23.0,
  geotiff-geokeys-to-proj4 2026.11.15, @tmcw/togeojson 7.1.4, Vite 8.4.1,
  Vitest 5.1.2, Playwright 1.65.2, ESLint 10.16.0, Tailwind 4.3.5,
  @vitejs/plugin-react 6.3.1, eslint-plugin-react-refresh 0.5.8, globals
  17.15.0 and @types/react 19.3.3. three 0.187.0, React 19.3.1,
  react-three-fiber 9.8.2, drei 10.7.9 and geotiff 3.0.5 are the latest
  releases and stay as they are.

### Security

- `npm audit` finds nothing. ESLint 10.16.0 replaces the `minimatch` copy that
  had one critical and three moderate findings. The app did not ship it.

## [1.85.2] — 2026-12-02

### Changed

- Openness and Sky View (AO) render into a texture once. The surface reads one
  texel per pixel. If the terrain, the height scale, the reach or the ray count
  changes, the texture renders again.
- The Mesh layer draws each edge once. An edge that two triangles share uses
  the opacity of two 25 % passes, 1 − 0.75² = 43.75 %. Border edges keep 25 %.
  `src/utils/meshEdges.js` splits the edges.

### Fixed

- `tests/areas.spec.js` opens the Plot section before it picks Hatch. Plot
  starts shut since 1.84.0, so the click timed out.

### Why

- Openness used 8 × 32 texture reads per pixel, and Sky View used up to
  32 × 32. Neither depends on the camera, but the surface shader repeated them
  on every frame. The wireframe drew every shared edge twice, which is about
  7.8 million lines on a 2.6-million-triangle surface.
- A sweep of all 92 bundled presets measured the frame time while dragging and
  auto-rotating. It used a production build in headless Chrome at 1728 × 1080
  and pixel ratio 2. Six presets missed the 16.7 ms frame of a 60 Hz display.
  Red Relief Map was measured on its own, before the sweep:

  | Preset | Before | After |
  | --- | --- | --- |
  | Blue Hour | 34–36 ms | 16.7 ms |
  | Bark | 28–30 ms | 16.7 ms |
  | Sumi Ink | 28–29 ms | 16.7 ms |
  | Thermal Camera | 27 ms | 16.7 ms |
  | Red Relief Map | 28 ms | 16.7 ms |
  | Dark Sun | 21–22 ms | 16.7 ms |

  The other 86 presets were already at 16.7 ms.
- The pictures match. The mean pixel difference is at most 0.6 of 255 levels
  for the AO presets, and at most one level for Dark Sun. Red Relief Map
  differs by 1.3 levels on average. That difference is fine grain at the
  terrace edges of the 8-bit default heightmap. The cause is that the surface
  now reads openness per heightmap texel, not per screen pixel. No setting
  renders differently, so `PRESET_FORMAT` stays the same.

## [1.85.1] — 2026-11-27

### Changed

- The Point Cloud preset no longer spins. Auto-rotate is off in the preset.
  Its thumbnail shows the plate as a click on its tile draws it.

### Why

- A preset tile applies only the style, so the spin and the top view never
  reached a plate from a tile click. Only the thumbnail showed them.

## [1.85.0] — 2026-11-27

### Added

- **SLF63 single-line fonts.** Eight faces by David Bollinger (MIT): Sans,
  Small Caps, Serif, Comic, Handy, Curvy, OCRy and the dingbat face Geomy. They
  sit in their own SLF63 group of the font picker, which now holds 57 faces.
  Sans carries the upstream patch of 31 accented letters, such as ä, ö, ü and ß.
- `scripts/build-single-line-fonts.js` reads the SLF63 JSON format, pinned to
  upstream commit 5e29f19. `public/fonts/single-line/LICENSE.txt` carries the
  full MIT notice.

### Why

- SLF63 is drawn for small plotter text. Each glyph is a few straight strokes
  on a 7×9 grid, with no curves to flatten. The other 49 faces rebuild
  byte for byte unchanged.

## [1.84.0] — 2026-11-27

### Changed

- Output opens on Export. Plot moves below it and starts shut, with the sheet
  width and the pen tip in its header.
- The file name and the note that a PNG or SVG carries the preset share one
  line under the SVG button.

### Why

- Most plates go to a screen or a PNG. The 15 plotter controls stood above
  the SVG button and pushed every export below the fold.

## [1.83.0] — 2026-11-27

### Added

- **Etagen preset.** Bitplane benches on an iron-oxide red ground, nine tiers
  with risers and a full Bayer screen on each bench floor. The banded colors
  run from spoil gray at the foot through oxide orange to pale ore at the top.
  The flat ground around the hills turns into a gray spoil floor. The library
  holds 92 presets.

### Why

- Etagen is the local word for the benches of an open-pit mine, such as the
  Erzberg that the app takes its name from. No other preset used Bitplane as
  its main mode.

## [1.82.1] — 2026-11-27

### Fixed

- Auto-rotate on Turntable or Roll turns smoothly. Before, the plate stepped
  back at every write to state, about six times a second.

### Why

- The spin writes a rounded copy of its angle to state every 150 ms. The effect
  that reads state runs a frame or more later, after the spin moved on, and it
  took the older copy back. Over 3 seconds, 17 frames stepped back by up to
  0.4°. The effect now skips the spin's own copy, as it does for the orbit, and
  no frame steps back.

## [1.82.0] — 2026-11-26

### Added

- **Turntable.** A new Camera slider turns the plate about the screen's
  vertical axis. From the top view, the plate turns like an object on a
  turntable. The SVG and PNG exports draw the turned plate.
- **Auto-rotate axis.** Auto-rotate turns one axis: Heading, Turntable or Roll.
  Speed and Direction apply to that axis.
- **Point Cloud preset.** Stipple dots on a fixed grid (Jitter 0), thinned on
  steep ground (Inverse slope, gamma 0.6), on grey. The camera looks straight
  down, and the plate spins on the turntable, so a depth map of an object
  turns as in a 3D scan.

### Changed

- The Camera section shows its four turns together: Heading (formerly
  Rotation), Tilt, Turntable and Roll. Zoom gets its own row.
- Top, Front, Iso and Reset set Turntable to 0.
- The view lock also holds Roll and Turntable.
- The sun marker turns with the plate.
- `generate-thumbs.js` stops a preset's auto-rotate and puts back the pose that
  the preset opens with before it takes the picture.

### Why

- From the top view, Rotation and Roll both turn about the line of sight
  (gimbal lock). A turn about the screen's vertical axis was missing.
- A trial branch added Omega, Phi and Kappa, three turns of the plate about the
  world axes, and a spin speed for each. That gave two rotation systems with
  nine controls. Labels that face the camera, the occluder, the scale bar, the
  grid and anaglyph read Tilt and Rotation, and ignored the plate turn.
- A turn of the camera around the plate and a turn of the plate in front of the
  camera give the same picture. Only the axes differ. So Heading, Tilt and Roll
  stay camera turns, and Turntable is the one turn of the plate.
- Every bundled preset opens with Rotation 0 and Roll 0, so no preset changes.
  The parameter keeps its name, `rotation`, so saved presets open unchanged.

## [1.81.0] — 2026-11-25

### Changed

- **Mark families.** The Marks sheet groups the 81 modes in 13 families
  instead of 8. Five are new: Form (crests, troughs, breaks and summits),
  Water, Glyph (one sign per grid cell), Weather and Station (measured from a
  point you pick). Isophotes moved to Light, Map Grid to Symbol, Watershed
  from Plate to Water, and Louvres from Tone to Glyph. Within each family the
  most common modes come first.

### Why

- Line held 25 modes, nearly a third of the sheet. It mixed scan lines,
  drainage, landform skeletons, routes from a point and weather, so the family
  said only how the pen moves. A family now names the idea a mode draws. Where
  a mode has two ideas, the one a reader looks for wins: Flow Time is a level
  set, but it shows water.

## [1.80.0] — 2026-11-25

### Added

- **Louvres**, a draw mode in the Tone family. Rows of bars are cut into
  cells, and each bar is as deep as the value under it: elevation, slope,
  hillshade or an inverse. Controls set the pitch, cell, gap, angle, stagger,
  depth, floor, gamma, steps and blur. A bar can hang from the top of its row,
  stand on the bottom or grow from the middle. Its free edge can be stepped,
  sloped or traced. Solid bars are filled areas. The SVG writes them as filled
  paths, or as hatch with *Filled areas in the SVG* set to Hatch. Lines, comb
  and outline fills are strokes for a pen. The mode follows a reference
  picture of red bars on grey paper, so its default ink is red.
- The SVG export writes areas that a builder hands over as closed rings
  (`polys`), next to the lattice areas of Indexed, Mineral and Watershed.

### Why

- Thin strokes cannot look solid at every zoom. The first build filled each
  bar with strokes one and a half raster pixels apart. At normal zoom they
  showed as stripes, because a stroke's weight is in screen pixels and its
  pitch is in raster pixels. Filled areas look solid at every zoom, and the
  existing hatch export still gives a pen its strokes.

## [1.79.0] — 2026-11-24

### Added

- **Hatched areas.** An area layer from OpenStreetMap or a file can fill with
  strokes: *Pitch* in metres on the ground, *Angle*, and *Cross* for a second
  set. The strokes are their own pen layer (`Woods · hatch`), with their own
  colour, width and opacity. The solid fill never reached the SVG; a hatch does.
- **Line decorations.** Lines and area outlines take *Parallel* lines at an
  offset (left, right or both; on an area, in or out), *Ticks* across the line,
  and *Marks* repeated along it (arrow, tooth, ring, cross, bar), in metres on
  the ground. *Centre line* off keeps only the decoration, so a cased road
  plots as its two edges. The decoration is its own pen layer.
- **Dash-dot and dash-dot-dot** line styles, in the viewport, the SVG and the
  legend.
- **More OpenStreetMap.** Five new categories, unticked by default: *Cliffs &
  ridges* (cliffs come with ticks on their drop side), *Hiking routes* from
  route relations, *Springs & viewpoints*, *Power lines*, and *Coastline &
  sea*. A free query field takes any tag (`natural=cliff`, `route=hiking|foot
  !name`) or a raw Overpass selector, and fetches it as layers of its own.
- **Every tag kept.** A feature keeps all its tags. The feature list filters by
  a tag (`surface=gravel`), and the selected feature lists its tags. A GeoJSON
  file's properties count as tags.
- **Local OpenStreetMap files.** *OSM file* reads an `.osm` XML file or an
  `.osm.pbf` extract, cut to the terrain's extent, into the same layers a fetch
  gives. Drag and drop takes both.
- **The sea.** *Coastline & sea* builds a sea layer from the coastline's
  direction inside the extent: a fill, with islands cut out, and no outline
  along the extent's edge.
- **Names along lines.** A line layer letters its names along the line, glyph
  by glyph on the ground, on the straightest stretch that is long enough, and
  reading left to right in the view. *Side*, *Spacing* and *Repeat* place them.
  *Shield* sets a road's number in a box. An area letters its name inside
  itself.
- **Avoid overlaps.** A label layer can leave out labels that would overlap
  others. Layers higher in the stack keep theirs first; inside a layer, higher
  summits and longer lines win. The panel counts what was left out.
- **A typed map scale.** *Map Elements* takes a ratio such as 1 : 25 000 and
  zooms the view to it on the sheet width, and states the paper the whole
  terrain needs at that scale.
- **The plate on the map.** Output › *Plate on the map* writes the plate seen
  from above as an RGBA GeoTIFF in the raster's projection, as a PNG with its
  world file and projection in a zip, or as a KMZ for Google Earth.
- **MBTiles.** `erzberg tiles … -o plate.mbtiles` writes the tiles into one
  SQLite file, through Node's own `node:sqlite`.
- **Map drapes.** Imagery takes a published map instead of a satellite scene:
  OpenTopoMap, basemap.at, the basemap.at orthophoto, swisstopo, or a tile URL
  of your own, at most 64 tiles, on a press of *Fetch map*. *Image + world
  file* lays a PNG or JPEG with its `.pgw`, `.jgw` or `.wld`, and its `.prj` if
  it has one. The host's credit goes into every export that uses it.

### Changed

- Label collision avoidance, declined in August, is in as an option.

These come from a comparison with Maperitive 2.5.10. Its manual lists 37 of
the about 110 commands the program registers, so the full list was read from
the program's own string table. What erzberg lacked was its pen work on vector
data: hatch fills, line offsets and casings, symbols along lines, text along
lines, shields, label placement, free tag queries, local OSM files, the sea
from the coastline, a fixed map scale, and georeferenced exports. Its terrain
side (three hillshades, hypsometric tints, contours, SRTM) erzberg already had.

Hatches and decorations are made in the raster's pixel grid before the drape,
so they occlude, export and clean up as ordinary lines. A name along a line is
placed on the stretch whose glyph stations turn least, at most 40° apart. The
PBF reader decodes in three passes, relations, then ways, then nodes, and keeps
only what a category takes: the Liechtenstein extract (3.5 MB) gives 37 692
ways, 166 points and 522 relations in 0.33 s.

A preset reopens unchanged: every new control starts off, and the dash-dot
shader returns the old dash test exactly when a style has no short dashes, so
`PRESET_FORMAT` stays the same.

## [1.78.0] — 2026-11-20

### Added

- **Prominence** (Line). Each summit with the outline of its island, the
  ground above its key col, so the islands nest like a family tree of the
  massif. A triangle marks each summit and a cross each key col, as a second
  pen. *Min prominence* and *Summits* set how many are drawn.
- **Contours: Depression ticks.** A closed contour round a hollow gets short
  ticks on its inner side, pointing down into it, so a pit no longer reads as a
  hill. The ticks go in the pen layer of their contour.

### Fixed

- The README said the app had 56 draw modes. It has 80.

The two were picked from live sketches on the sample plate. Prominence finds
the key cols by a union–find over the cells from high to low. A counting sort
on 2¹⁸ height bins and plain neighbour loops took it from 300 ms to about
230 ms on a 1024² test plate with 41 summits, and to 90–130 ms at 512².
Surface Network takes 150 ms on the same plate. Each island is traced only
inside its own bounding box. Depression ticks add no measurable time to
Contours.

A preset reopens unchanged: every new control starts off, so `PRESET_FORMAT`
stays the same.

## [1.77.0] — 2026-11-20

### Added

- **Loxodromes** (Line). Evenly spaced lines that cross every contour at one
  angle, so they wind round each summit and hollow. *Hold: Grade* keeps a
  constant grade instead, as a road line between contours.
- **Breaklines** (Line). Breaks of slope from the profile curvature: the top
  of each face solid, its foot dotted, each its own pen.
- **Surface Network** (Line). The cols, the ridges that join each col to its
  two summits, and the courses down to the hollows, with a cross on each col
  and a triangle on each summit. *Persistence* drops the minor cols.
- **Flow Time** (Line). Isolines of the time water takes to reach the plain,
  faster on steep ground and in channels. No line crosses a divide.
- **Contours: Auxiliary contours.** Dashed lines at half the interval where
  the contours lie more than *Gap* apart, as their own pen.
- **Contours: Crowding cut.** Minor contours stop where they run closer than
  *Min gap*. Major contours stay.
- **Lines: Shade fill.** Lines halfway and at the quarters between the lines,
  only where the ground faces away from the sun.
- **Engraving: Form strokes.** The layers run along the contours, down the
  fall lines and across them at 45°, instead of straight.
- **Stream Network: Banks.** A river wider than *Banks from* is drawn as its
  two banks, its width from the square root of the area it drains.
- **Bitplane: Smooth edge.** Steps along rounded contours, with risers at a
  set spacing, like a model cut from card.

The ten were picked from live sketches on the sample plate. On a 512² copy of
it, Loxodromes build in 60 ms, Breaklines in 75 ms, Surface Network in 55 ms
and Flow Time in 110 ms. Flow Time walks a grid of at most 256² and reuses the
time of a walk it meets, which took it from 2.4 s to 0.1 s.

A preset reopens unchanged: every new control starts off, so `PRESET_FORMAT`
stays the same.

## [1.76.0] — 2026-11-13

### Added

- **Sediment** (Tone). Dots that start on an even grid, run down the slope and
  settle where the ground goes flat or where a settled dot blocks the way. The
  dots gather in gullies and on valley floors. *Gap* keeps the dots apart, so
  a wide pen tip leaves no blots. *Level ground* also draws the dots that did
  not move. It is off by default, because on a flat margin those dots make an
  even field that hides the drainage picture.
- **Stipple dots: Even spacing.** A blue-noise threshold (void-and-cluster
  tile) replaces the random draw, so the dots keep their distance at every
  density.
- **Stipple dots: Hillshade, Cast Shadow and Openness** as density sources.
  Hillshade and Cast Shadow take *Sun azimuth*, and Cast Shadow also takes
  *Sun altitude*. Openness measures how far the ground lies below its
  surroundings within *Search*, so gullies fill.
- **Stipple dots: Density.** The share of the dots that stay where the tone is
  full. A cast shadow at full density is solid black.
- **Dot step** for the dotted dash, for each mode on its own. It sets the
  distance between dot centres in dot diameters, from 1 (dots touch) to 12.
  The default of 2.2 is the step that every dotted line had before. The
  viewport and the SVG both use it.

A preset reopens unchanged: each new control starts at the value that draws
the old picture, so `PRESET_FORMAT` stays the same.

## [1.75.0] — 2026-11-10

### Added

- **Light Shafts** (Light). The upper edge of every cast shadow, drawn in the
  air: a ray from each crest that casts a shadow to the point where the light
  lands. One horizon sweep per line. *Landings* ticks the end of each shaft as
  a second pen.
- **Wiggle Traces** (Line). The plate as a seismic section. Each trace swings
  sideways with the local relief (height less its mean within *Detrend*), and
  the swings to one side are filled with strokes as a second pen.
- **Summit Envelope** (Relief). A net on the surface that rests on the crests
  and spans the valleys: a closing of the ground with a paraboloid, by a
  separable lower-envelope transform. *Plumb lines* drops a line from the net
  to the valley floor.
- **Flow Lines: Min length and Direction.** *Min length* drops the short stubs
  and leaves the other lines in place. *Direction: up* climbs from the low
  ground and gathers the lines on the crests.
- **Pencil: Angle and Single stroke.** The mark turns, and it can be one
  stroke, which reads as a hatch.
- **Hachure: Along.** *Fall line* turns each tick down the slope, with each end
  on its own ground.
- **Truchet: Tile.** *Diagonal* draws one straight line per tile along the same
  chain as the arcs.
- Help texts on the Lines, Flow Lines, Hachure, Network, Pencil, Ridges and
  Valleys sliders that had none.

### Fixed

- **Flow Lines drew almost nothing at a Step under 1.** The occupancy test
  stopped a line that was still in the cell it stood in. A step shorter than a
  cell now passes that test. At a step of 1 or more the test is unchanged, so
  the same lines are drawn.
- **Stems: Datum did nothing.** The *middle* and *lowest* buttons stored a
  value that the builder did not know, so the stems stayed on the mean. The
  buttons now store `mid` and `min`.
- **Line Printer: Value showed no choice.** The row showed neither button as
  chosen on a new plate.

### Changed

- **Faster colour upload.** Vertex colours are converted from sRGB to linear on
  each rebuild. A 4 080-step table replaces `Math.pow` per float: 83 ms became
  14 ms of main-thread time over 40 rebuilds of the opening plate (572 000
  segments), in one CPU profile of the dev build. A picked hex lands on a table
  node, so it converts as before.
- **Faster pen list.** The pen strip packed each sampled vertex colour into a
  hex string. It now packs an integer and builds a string per distinct ink:
  62 ms became 10 ms in the same profile.
- **Faster landforms.** The geomorphon scan precomputes its distances, drops a
  solid mask and clips each line of sight to the grid once: 285 ms became
  174 ms on a 700 × 500 grid, with the same classes.
- **Faster first edit.** The index of each mode's parameters tested every key
  against every mode for each mode section: 65 ms on the first edit of a
  session, and 5 ms now. One pass serves all sections.

The geometry of all bundled presets is the same before and after, byte for
byte, on a test plate with a NoData hole.

## [1.74.2] — 2026-11-10

### Fixed

- **Pen preview gives every mark the pen's round ends.** Dashed and dotted
  lines drew flat ends at their true length, so the preview showed gaps that a
  pen wider than the gap closes on paper. Each dash now takes
  round ends of half the pen width, and a stroke of zero length draws as a pen
  dot. The dots style keeps the spacing of the mode's own width, as the SVG
  does. With a 2 mm pen over dashed lines, the screen draws 60% of a solid
  line's ink before and over 85% now.
- **A preset without map elements takes back the ones the last preset set.**
  Wild Terrain turns on the legend, title and north arrow, and the next preset
  left them on. A preset without a sheet block now puts back the values the
  last block replaced. A value you changed since keeps your setting.

## [1.74.1] — 2026-11-09

### Fixed

- **A mask copy no longer shares its id with a loaded mask.** Mask ids came
  from a counter that starts at 1 on each page load, and a project file brings
  its masks back with their saved ids. A copy or new mask could then take an id
  a loaded mask already had, so renaming or inverting the copy also renamed and
  inverted the original. The counter now skips every id in the mask list,
  and a project that already holds a repeated id opens with distinct ids.

## [1.74.0] — 2026-11-09

### Added

- **Pen preview.** A switch in Plot draws every line on screen at the pen tip's
  width on paper, so you can judge how much detail a pen can show before you
  plot. The width is the pen tip times the paper frame's screen width, divided
  by the sheet width. Without a frame, the canvas width stands in. A note under
  it gives both directions, for example `Pen 0.40 mm = 0.81 px on screen · 1 px
  = 0.50 mm on paper`. The preview is screen only: the SVG keeps the widths set
  in each mode.

## [1.73.1] — 2026-11-09

### Fixed

- **A layer at opacity 0 has no pen and no legend sample.** The pen list, the
  standing line and the legend counted a mode, copy or vector layer at opacity
  0, which the SVG no longer writes. They now leave it out.
- **Every panel text field shows the focus ring.** Fields without a `type`
  attribute, such as the legend names, copy names and title text, fell back to
  the browser's own ring. They now take the panel's ring, like the others.
- **The history test no longer times out on CI.** The every-key check diffed
  the full 2,700-key style group once per key and took over 10 s on the runner.
  It now diffs one-key groups, which name the same section, in 6 ms.

## [1.73.0] — 2026-11-08

### Added

- **Z offset and plumb lines.** Each draw mode's Masks block has a Z offset that
  raises its marks above the ground by a multiple of the relief. With one copy
  per mask, each at its own offset, masked regions stack over the whole terrain
  as an exploded view. Plumb lines drop dashed verticals, with a ring at each
  end, from each region's summit and its four outermost points to the ground.
  They plot as their own pen layer. Their ink, weight, opacity, dash and gap
  lengths, end marker (ring or X, its size and ends) and points (summit and
  edges, summit only, or a fence along the outline) are set under the switch,
  per mode and per copy.
- **Stack by landform, footprint and Explode.** Stack set to By landform floats
  each landform of a mode at its own tier, pit lowest and peak highest, each
  tier its own pen layer with its own plumb lines. Footprint draws a raised
  region's outline on the ground. Explode (Camera) scales every Z offset at
  once. Two presets use them: Geomorphon Stack (peaks, ridges, valleys and pits
  in landform inks, in tiers over grey ground contours) and Ridge Lift (red
  ridges and blue valleys raised in two tiers). Landform masks on this kind of
  data are fragmented, so footprints and fences read best on painted or vector
  masks with large regions. A raised run now also drops the strokes that a
  NoData edge stacks off the data. A raised layer below full opacity hides
  nothing, so the ground shows through it, as through a fill below full
  opacity. A raised run carries its own ground for occlusion and drops the
  strokes a mask edge stacks under the ground. Both settings are off by
  default, so existing presets render as before.
- **SVG layers by ink.** Plot › Layers › By ink writes one top layer per ink,
  numbered in plot order, with the pen layers of that ink inside it as
  sublayers. A plotter driver that plots by top layer then changes the pen once
  per ink. The legend is split by ink too, so each sample is drawn by the pen
  of its own ink. Layers that hold several inks, such as a graded ramp, go in a
  last group. By layer, the default, writes the file as before.
- **Camera roll.** Roll (Camera) turns the camera about its line of sight, so
  the horizon slants. A positive roll turns the picture clockwise. An orbit
  drag keeps it, and the Top, Front, Iso and Reset buttons set it to 0. The
  default is 0, so presets open unchanged.
- **Guides.** The centre guides (Camera) follow the free canvas, so they move
  when the panel opens or closes, and take a width, opacity, dash and colour.
  The paper frame has guides of its own (Paper › Guides): centre, thirds, golden
  section and diagonals, inside the margin, with the same line settings. Both
  are overlays and never reach an export.
- **Legend Layers group.** Its title can be changed or cleared, and every line
  sample (mode, copy or vector layer) has a switch in the panel. Drag a
  sample's grip, or focus it and press the arrow keys, to change the order.
  Type in a sample's field to rename it. An empty field keeps the generated
  name, for example the contour interval. The Legend
  section also shows the sheet's Font, the same setting as Map Elements › Font.
- **Single-line sheet marks.** Map Elements › Font › Line letters the scale
  bar, north arrow, title block, coordinates and legend in a single-line face,
  as strokes in the viewport, the PNG and the SVG. A plotter draws them without
  a text-to-path step.

### Fixed

- **A layer at opacity 0 leaves the SVG.** A draw mode, copy or vector layer at
  opacity 0 wrote a pen layer of invisible strokes, which a plotter still
  drew. It now writes nothing, and neither do flock discs and streaks at 0.

## [1.72.2] — 2026-11-07

### Changed

- **A mask takes a name that its features share.** Several picked features with
  one name now give the mask that name, as one feature already did. Features
  with different names, or an unnamed one among them, still give the layer name.

### Fixed

- **The Marks tile switches off a mode that has copies.** The tile stays lit
  while any copy draws, but its tick turned off only the original, so the copies
  kept drawing and a second tick did nothing. The tick now turns off the mode
  and all its copies. The mode's own switch still changes only the original.
- **The mask list no longer shows a small mask as 0%.** The list rounded down
  and the Studio printed `<1%` for the same mask. Both now use `coverageText`.

## [1.72.1] — 2026-11-07

### Fixed

- **Masks no longer slow the camera on a large raster.** The Masks section
  counted every pixel of every mask on each panel render, and an orbit renders
  the panel every 150 ms. Four masks over a 10500 x 9000 GeoTIFF cost 250 ms a
  render. The section now counts a mask once, and again after a change. In a
  scripted orbit of that project, blocked main-thread time fell from 50.6 s to
  1.9 s.

## [1.72.0] — 2026-11-06

### Fixed

- **The SVG page has a size in millimetres.** The page is the Sheet width
  across, and its height follows the drawing. The page size used to be in bare
  pixels, which an editor reads at 96 per inch, so an ISO portrait frame with a
  297 mm sheet width opened at 410 × 580 mm. With Paper on ISO portrait and a
  210 mm Sheet width, the page is now 210 × 297 mm. The coordinates inside
  are unchanged.

### Changed

- **SVG layers say what they hold.** Each pen layer is numbered in plot order
  and named for what it draws, its ink and its pen width on paper:
  `03 · Contours · Minor · #1a1a1a · 0.21 mm`. AxiDraw's driver reads the
  leading number as the layer to plot. Inside, a `<title>` and a `<desc>` give
  the draw mode and its family, the pen, the dash, the opacity, the stroke count
  and the metres of ink, which Inkscape shows under Object Properties. The
  group also carries `data-name`, `data-ink` and `data-pen-mm` for scripts.
- **A layer in a few inks is a few pens.** A line or dot layer in two to eight
  inks, such as banded height contours, is written one layer per ink. An ink's
  number is the same in every layer of one file, so `ink 03` is one pen. A
  layer graded through more inks stays one `N inks` layer. Output's pen list
  counts the same way.
- **One-ink layers write their colour once**, on the group, and not on every
  line. The Contours and Tree Line sample came out 13% smaller.
- **The paper is a locked layer**, `% Paper · #f2ece0`. AxiDraw skips a layer
  whose name starts with `%`, and Inkscape will not select it by accident. The
  flock, the particles and the sheet marks get named layers too.
- **The file describes itself.** A `<title>`, a `<desc>` with the layer and pen
  count, the plot width and the ink length, and a Dublin Core `<metadata>`
  block with the date, the creator and the data credit. Inkscape shows the
  block under Document Properties.
- The Tree Line limit layer is named `Tree line · Limit`.

## [1.71.0] — 2026-11-06

### Added

- **Four map-symbol modes**, from the Twenty New Marks sketches, in a new
  Symbol family on the Marks sheet. Each stamps a small symbol where the
  ground calls for it, draped on the slope. `builders/symbols.js`.
  - **Tree Line:** broadleaf trees with lobed crowns low down and conifers of
    tiered boughs higher up, mixing over a band between, thinning as the slope
    rises, with none above a ragged tree line. Groves and clearings come from a
    value noise, and krummholz shrinks the trees near the line. Four tree
    styles: Drawn, Classic (the first plain symbols), Map and Scribble.
    Optional shading on the lower right. Each tree faces a bearing, or down or up the
    slope, with a random turn spread, and lies flat or stands upright as a
    cut-out. The tree line is a dotted second pen. Slopes are true degrees.
  - **Constellation:** the highest summits as stars, larger the higher they
    stand, joined by a minimum spanning tree as a dashed second pen. A summit
    must stand 2% of the height range above its surroundings, so a flat plain
    or a raster clipped flat at its edge is not a field of stars.
    A point symbol draws a star or a dot at each summit, or nothing, which
    leaves only the links.
  - **Weather Fronts:** contours lettered as a synoptic chart. Warm fronts
    with semicircles low down, cold fronts with triangles high up, and
    stationary fronts between, whose symbols alternate sides. Every symbol
    points uphill. Three pens, with their own warm and cold colours.
  - **Orographic Rain:** rain streaks on a wind, heaviest where the wind is
    forced uphill, with a rain shadow behind higher ground upwind.
- **Five ground-texture modes**, from the Twenty and Forty New Marks sketches.
  - **Sand Ripples** (Line): wind ripple crests as the zero lines of a phase
    that runs along the wind and is bent by the height, on the ground below a
    dune field top, with the rock above contoured as a second pen.
  - **Tally** (Tone, beside Line Printer): the height counted in gates of five
    tally marks, one cell each.
  - **Hoarfrost** (Tone, beside Coral): diffusion-limited aggregation from the
    summits, kept to the ground above a cold line.
  - **Cross-Stitch** (Tone): half stitches and crosses in two threads by
    height class, with backstitch outlines.
  - **TIN Facets** (Tone, beside Roughness Mesh): a Delaunay network of points
    picked by curvature, each facet hatched along its fall line by its own
    shade.
  The sample plate builds the symbol modes in 4 to 95 ms at a 512 grid. At a
  1 024 grid the others rebuild in 0.1 to 0.5 s, and Hoarfrost in about 1.8 s.

## [1.70.0] — 2026-11-05

### Added

- **Catchment Quilt**, a preset on Watershed, which no other preset used. Each
  drainage basin is a patch in one of eight inks from a muted five-colour
  palette, slope-shaded, on cream paper, with the Lines occluder.

### Changed

- **Coral fills the ground, and fast.** Before, every edge longer than half the
  gap split at every step, but the outer folds can move only a fifth of the gap
  a step. The new length packed into the middle as a solid mass, and the growth
  hit the node limit early. On the default plate, the default 30,000 nodes took
  2.5 s and covered 81% of the patch round the summit. 60,000 nodes took 8.2 s
  and still left a fifth of it bare. Now an edge splits only where no other
  strand is within three quarters of the gap. The forces are taken at a tenth,
  because at full strength nearly every node hit the step limit and shook in
  place. A node whose neighbourhood did not move sleeps until a node near it
  moves. The growth stops by itself when the folds fill the ground. The default
  gap now fills the patch with about 4,300 nodes in 0.6 s.
- **Coral grows on every patch of high ground.** Before, one ring grew from the
  highest point, so a second massif above the level stayed empty. Each patch
  now gets a ring at its highest point, and a large patch gets more rings, 16
  gaps apart, which meet like coral heads. On the 1,024 grid of the default
  plate, the default gap fills both massifs in 2.7 s. One ring took 5 s for the
  same ground. The panel readout shows the curves next to the nodes.
- **Coral Nodes** now goes to 400,000, for small gaps.

### Migration

- **Preset format 11.** A preset, plate or session from before format 11 gets
  `crowdCoral`, which keeps the old growth exactly, in mode copies too. The
  panel then shows **Split when crowded**. Switch it off for the new growth.
  The bundled presets moved to format 11. None of them uses Coral, so none
  changes.

## [1.69.0] — 2026-11-05

### Added

- **Overlay › Legend.** A legend in a corner of the sheet that lists what the plate
  draws. It has a stepped ramp for each colour source a layer or the fill uses
  (height, slope, speed, and aspect as four facing directions). On a
  georeferenced raster, the height range is in metres. It also shows the ten
  Landforms inks when a layer is coloured by form, the Land cover classes, the
  surface tints, and a line sample for each draw mode, mode copy and vector layer
  in its own ink and dash. Contours carry their interval in metres. Only what is
  on screen is listed: a mode that is off, a hidden layer and a tint at 0% say
  nothing. The legend is ink, like the scale bar. The viewport, the PNG and the
  SVG draw it from the same shapes, and it moves clear of a scale bar, north
  arrow or title block in the same corner. You can pick the corner, the groups, a
  heading, the ramp steps, the size, capitals, a box and the ink.
- **Map Elements › Font.** Every sheet mark is lettered in sans, mono or serif.
  The SVG names the font with a generic fallback.
- **Wild Terrain**, a preset after a survey poster: banded greens from dark
  valleys to pale summits, dense contours with labels, blue drainage, a red map
  grid with crosses, and mono lettering with a title block, a north arrow and the
  height legend.
- **Soft**, a switch under the Colour row of every layer coloured by a ramp. It
  draws the gradient through the viewport's old ACES curve, as every line ramp
  drew before format 10. It is off by default, so no plate changes. The colour
  is baked into the geometry, so the SVG and the legend show it too.
- **A preset can carry its sheet.** A tile applies the style and leaves the view
  alone, so a bundled preset can add an optional `sheet` block with map element
  and legend keys. A preset without one leaves the marks as they are.

- **As drawn**, a button next to Recommended values in Output › Plot. It turns
  plotter order and all clean-up off and sets passes to 1, so the SVG has the
  strokes as the plate draws them. Before, after Recommended values, you had to
  press Undo or set each value back by hand. The hatch pitch stays, because it
  is a choice of fill, not a clean-up.

### Changed

- **Neon City, Swiss Topo, Alpine Survey and Compass Rose look as they did
  before v1.67.0.** Their lines draw the height gradient that the fill also
  draws. Before format 10, the lines went through the tone curve, which made
  them a pale version of the fill. Drawn exactly, they took the fill's own
  colours and sank into it. Each now turns Soft on for that layer. Against a
  v1.66.0 render on the default plate, the mean difference falls from 12.2 to
  0.5 colour levels (Neon City), 6.9 to 0.3 (Swiss Topo), 4.9 to 0.3 (Alpine
  Survey) and 3.5 to 0.2 (Compass Rose). One fixed pale ink per preset was
  tried first. It reached 2.7 and 2.3 on Swiss Topo and Alpine Survey, and no
  ink beat the unchanged Neon City, whose lines run from purple to cyan.

## [1.68.0] — 2026-11-04

### Added

- **Output › Plot**, a section of its own for the plot: sheet width, pen tip,
  plotter order, the clean-up, filled areas and Preflight. Export keeps the
  file buttons.
- **Recommended values.** It runs Preflight, sets the clean-up from the pen tip
  (simplify a sixth of the tip, join gap and dedupe half of it, min length and
  hatch pitch the tip), turns plotter order on, and runs Preflight again. Min
  length stays off where short strokes are the drawing: Preflight now measures
  every whole stroke, and if strokes shorter than the tip carry more than 2% of
  the ink, they are kept. Measured on the default plates at 0.3 mm, such strokes
  carry 0.8% of the ink on Contours, 2.8% on Engraving and 44% on Hachure.
- **Dedupe** leaves out ink that another stroke of the same pen layer already
  draws within the distance, such as the side two pillars share. Only ink
  within about 25° of the same direction counts, so crossing lines stay whole,
  and a cut inside a stroke must save 2 mm, because each cut adds a pen lift.
  At 0.15 mm it removes 17.9 m of 66.1 m on Pillars (90 to 74 min), 1.7 m on
  Contours, 0.9 m on Truchet and 0.8 m on Cross.
- **Passes** draws every stroke 2 to 4 times, back and forth with the pen down.
- **Plotter order enters a closed stroke at its nearest point.** A closed
  contour could only be reached where it was written to start.
- **Form colour shows the landforms in its own layer.** A mode coloured by Form
  has a Landforms fold with Search, Flat below, Blur and the ten inks. They
  were set only in Mode: Landforms, which locks its controls while it is off.
  Every layer and Mode: Landforms share them.

### Changed

- The rule that kept plotter-tool features out is lifted: path work that vpype
  also does is in scope. G-code and HPGL stay out.

### Fixed

- **Min length deleted contour lines.** Contours reach the exporter as pieces
  (57 000 on the default plate, median 0.26 mm), and min length ran before they
  were joined, so 0.3 mm left out more than half of them. Join gap now runs
  first, and min length judges whole strokes. Simplify runs last.
- In a mode copy, a setting the copy does not own was dropped silently. It is
  now written to the plate, where the copy reads it.

## [1.67.0] — 2026-11-04

### Changed

- **Every ink is drawn as picked; the Inks as picked switch is gone**
  (format 10). Line inks went through the viewport's ACES curve unless a plate
  switched it on, which was a library default nobody chose: React Three Fiber
  tone-maps its canvas, and the SVG had copied the curve (v1.11.0) so the file
  matched. The switch (v1.34.0) existed so presets kept that look. Now lines,
  ghosts, lids and area fills always skip the curve, and the SVG, the PNG and
  the pen strip write the picked hex. The surface, particles and paper are
  drawn as before.
- **Older plates keep their look.** `softenInks` rewrites each line ink of a
  plate saved before format 10 as the curve drew it (`#39ff6a` is stored as
  `#b6e3c1`). It fills the defaults of the marks the plate draws, resamples a
  gradient that only lines read (the curve bends between stops, so a straight
  blend of curved stops missed by up to 60 levels on Jet), and scales Mineral's
  grain by what the curve kept of it. The 86 bundled presets were converted
  the same way and rendered against their old look: 81 match within two levels
  on average. Neon City, Swiss Topo, Alpine Survey and Compass Rose share their
  gradient with the surface's hypsometric fill, which still draws through the
  curve, so their gradient is kept as stored and their line ramps are more
  saturated now. Their thumbnails are rendered again.
- *Clear PNG* is *PNG α* again.
- **Dependencies updated:** three 0.187.0 (pinned exactly, as before), React
  19.3.1, react-three-fiber 9.8.2, zustand 5.0.16, Vite 8.3.5, Vitest 5.1.0,
  Playwright 1.64.1, ESLint 10.14.0, Tailwind 4.3.4, @vitejs/plugin-react
  6.2.1 and globals 17.14.0. `npm audit` finds nothing in what the app ships.
  Six moderate findings remain in ESLint's own `minimatch`, a lint tool only.

### Fixed

- **The PNG did not match the viewport.** Exports draw into a render target,
  and three.js tone-maps only what it draws to the screen, so every soft ink
  in a PNG missed the viewport's ACES curve and came out
  greener and deeper: `#c8e2d2` showed as `#dadedc` on screen and wrote as
  `#e5f2ea`. The export target now draws as the screen does
  (`utils/screenRead.js`): tone-mapped per material, kept in linear half
  floats, and encoded to sRGB on readback. The PNG, the glTF and 3MF top and
  the web tiles now match the viewport to the byte. The preset
  thumbnails are rendered again through it. `png-color.spec.js` guards it with
  Green Screen: the PNG's phosphor ink must match the viewport's and the hex
  the preset stores. With the fix taken out it failed: the PNG ink read
  `130,255,173` against `182,227,193`.
- **Large exports are drawn in tiles.** The screen-matched target holds 16-bit
  floats with four samples, 40 bytes a pixel, and a 4× capture of a 2560 px
  window asked for 2.3 GB. Chrome left the framebuffer incomplete and the PNG
  came out as paper alone. Each capture (the PNG, its overprint passes and the
  top-down picture for glTF, 3MF and web tiles) now renders in tiles of at most
  2048 px a side, so it needs 168 MB at any size. Each tile draws the whole
  frame through a moved viewport and keeps what lands in it, so the camera and
  every stroke are those of a whole-frame render. A camera view offset per tile
  was tried first: Riso's dots shrank with the tile, because the stroke shader
  reads the projection. Riso Teal tiled against whole differs by 0.004 levels on
  average. `png-color.spec.js` exports from a 2560 × 1600 window. Without the
  tiles it finds no ink.
- **The SVG's scale bar and north arrow are written as picked.** The viewport
  draws them as HTML and the PNG on a 2D canvas, neither through the tone
  curve, but the SVG curved their ink.

## [1.66.0] — 2026-11-04

### Changed

- **Clearer names across the panel.**
  - Sections: *Texture* is *Image Overlay* (beside *Texture Shading*),
    *Satellite* is *Imagery* (it also holds a GeoTIFF band now), *Sunlight* is
    *Sun Hours Tint*, *Scale and North* is *Map Elements*, and the *Land Cover*
    data section is *Land Cover Data*, apart from the draw mode of that name.
    The search still finds each by its old name.
  - Map Elements: *Grid* is *Coordinates*, apart from the Map Grid mode, and
    *Magnetic north* is *Point to magnetic north*.
  - Output: *Sheet* is *Sheet width*, the print size option *Trim* is *Off*,
    *PNG α* is *Clear PNG*, and the buttons say *Save preset*, *Open preset*,
    *Save project* and *Open project*.
  - Presets: the shelf's *Keep* is *Add*, and its count sits at the right.
  - The band buttons are *Image* and *Mask*. Soundscapes' *Analysis* heading
    is *Spectrum*. Help texts say a georeferenced raster, a GeoTIFF or fetched
    terrain, where they said a GeoTIFF.
- **Clearer Presets headings.** *Your preset* and *My presets* read as the same
  thing. They are now *Preset file* (save or open a `.json`) and *Shelf · in
  this browser* (the looks kept here), beside *Styles*.
- `out/`, where local CLI runs write, is ignored by git.

## [1.65.0] — 2026-11-04

### Added

- **My presets.** *Keep* puts the current look on a shelf in this browser,
  with a 320 × 200 thumbnail drawn from the canvas, as its own group in
  Presets. Each entry stores the preset as the text a plate carries, so it is
  read through `parsePreset` and migrated like a file. *Shelf ⬇* and *Shelf ⬆*
  save and open the whole shelf, and a name that is taken gets a number.
- **Project file.** One `.erzberg` zip with the source raster as loaded, the
  Edit Mode clip, the georeference, the look and camera, the vector sources
  and layers, the text, the masks, the land cover and the imagery. Every typed
  array is its own deflated entry, and `project.json` names it, so a raster is
  never turned into text. Save and open it under Output › Project, or open it
  from Presets › Open ⬆, or by drop.
- **PNG at print size.** *Paper › Print size* at 150, 300 or 600 DPI writes the
  whole sheet at the Sheet width times the DPI, untrimmed, with a `pHYs` chunk.
  The camera's view offset renders only the sheet, so A3 at 300 DPI needs no
  oversized viewport. A sheet above the texture limit is written at the
  highest DPI that fits, and the file says that DPI.
- **Lines as GeoJSON.** Output › GeoJSON writes the ground marks in the
  raster's projection: each segment run is traced back to its raster cell and
  its height read from the raster. Each line carries its layer, mode, pen name
  and mean height. Charts, pillars, stems, hair, sprites, Air and the panorama
  are left out. The file has the old `crs` member, which QGIS and GDAL read.
- **Title block.** A block in the sheet's top left, with a title (the file name
  if empty) and the facts the plate has: projection, contour interval in
  metres, height range, source and date. Each line can be switched off, and a
  fact the plate lacks is left out.
- **Coordinate grid.** Ticks or lines along the sheet edge at a 1-2-5 interval,
  in the raster's grid or in degrees, lettered where each line meets the edge.
  Drawn in a plan view only (tilt below 6°). Meridians and parallels are
  sampled, so they bend where the projection bends them.
- **Magnetic north.** The north arrow turns to magnetic north, labelled MN,
  with the declination under it. The turn is the meridian convergence plus the
  declination at the plate's centre today, from
  the World Magnetic Model 2025 (NOAA NCEI and BGS, public domain). The model
  matches all 40 NOAA test values to 0.01°. At the Erzberg in November 2026 the
  declination is about 5° east.
- **Profile along a route.** *Elevation profile* on a GPX layer, or a layer of
  one line, samples the terrain at 400 even steps along the route. The chart
  gives the length, ascent and descent and ticks round distances, and its SVG
  carries them too.
- **A band as imagery or a mask.** *Drape* and *Mask* under each band tile.
  Drape stretches the band to grey and lays it on the clipped grid. Mask is on
  where the band is above the middle of its range, and opens in Mask Studio.
- **glTF and 3MF.** The STL's solid (now `buildSolid`, shared by all three)
  with the plate on top, from an orthographic capture straight down. The `.glb`
  carries it as a texture, the `.3mf` as one colour per vertex, five bits a
  channel. The walls take the paper colour.
- **`erzberg day`.** One plate per hour of a date, with the almanac, Shadow
  Line and Shadow Hatch set to the real sun at the plate's centre, and a
  `day.html` filmstrip. Shadow Hatch takes its sun as an azimuth and an
  altitude, so the run sets both from `solarPosition` for each hour.
- **`erzberg tiles`.** XYZ web map tiles in Web Mercator, traced back into one
  top-down capture, so a plate in any projection lands in place. Empty tiles
  are left out, and `index.html` shows them on a plain ground. It has no base
  map: OpenStreetMap refuses tiles to a page opened from disk.
- **Python package.** `python/` holds `erzberg` for notebooks: `render`,
  `atlas`, `presets` and `modes` call the command line, and a plate shows as
  its PNG in Jupyter. No dependencies. Install with `uv pip install -e python`.
- The CLI writes `.glb`, `.3mf` and `.geojson` too.

### Changed

- **Other files is grouped by kind:** Images (PNG, PNG α), 3D models (STL,
  glTF, 3MF), Map data (GeoTIFF, GeoJSON, Heightmap) and Video (WebM, with its
  length under it). Nine buttons in one grid had no order.
- **Styles folds.** The 86 bundled styles sit in a fold, open at first, so the
  shelf under them is one click from the top.
- **Only SVG keeps a key.** `1` still exports SVG. Keys `2` to `7` (PNG, PNG α,
  STL, WebM, Heightmap, GeoTIFF) are gone, so a stray digit no longer starts a
  download. The browser tests click the buttons instead.

### Fixed

- Saving or opening a project showed nothing while a big raster was packed or
  read. It now uses the export overlay, with progress, and Save can be
  cancelled. `zip` reports the bytes compressed and checks for Cancel between
  entries.
- A preset kept on the shelf got no thumbnail: the canvas was looked up through
  the orbit controls' event element, which is not always the canvas.

## [1.64.0] — 2026-11-04

### Added

- **Lock view.** Camera › Lock view, or the `V` key, keeps the camera where it
  is while everything else changes: presets, modes, the terrain, undo and
  Reset all. Use it to export several plates of one view and layer them later.
  Orbit, pan, wheel zoom, auto-rotate and the camera controls stop while it is
  on. One guard on `setView` keeps the pose (`src/utils/viewLock.js`), so no
  path can move the camera. The lock is not stored in a preset or the session.
  `camera.spec.js` checks that a locked view does not pan and that unlocking
  frees it.

## [1.63.1] — 2026-11-03

### Changed

- **Green Screen preset.** The Printer screen now has a halo of 1 and equal
  bands in place of quantile classes. The Ground occluder has a bias of 200
  and no stroke depth bias.
- **One camera for every preset.** Lava Field, Compass Rose, Pin Art and Green
  Screen had their own tilt, rotation and zoom, so the view jumped when you
  picked one of them. All 86 presets now open at the default camera: tilt 50,
  rotation 0 and zoom 0.75. The four thumbnails are rendered again.

## [1.63.0] — 2026-11-02

### Added

- **Every projection.** Overlays, OpenStreetMap, imagery, the sun and the scale
  bar now work on any EPSG grid that proj4 can define, and on a projection that
  the file defines itself. Austria Lambert, the Austrian Gauss-Krüger strips,
  LAEA Europe (used by the BEV 1 m terrain model), Swiss LV95, OSGB and
  Lambert-93 were refused before. `geotiff-geokeys-to-proj4` turns the code
  into a proj4 definition. `DATUM_SHIFTS` adds the published shift for MGI,
  CH1903, OSGB36 and DHDN. Against PROJ, Vienna, Graz, London and Stuttgart
  land within 0.4 m. Other old datums are placed unshifted and flagged. proj4
  loads only for a raster that needs it, so the main bundle stays the same
  size. The workers are now built as module workers, as the dev server
  already ran them.
- **GeoTIFF export.** Output › Other files › GeoTIFF writes the raster in
  metres as 32-bit floats, with its projection, extent and NoData value. The
  file includes Edit Mode crops and erosion. GDAL reads it, and it reopens here
  with the same range and projection.
- **Band picker.** A GeoTIFF with several bands shows one tile per band, with
  its value range and a preview. A click reloads the file on that band.
- **KML, KMZ and Shapefile overlays.** By drop or by the new buttons under
  Vector Layers. A Shapefile comes as a zip, and every layer in it is read. Its
  `.prj` is read by proj4 with the same datum shifts as rasters, so an ArcGIS
  file in Austria Lambert lands where it belongs.
- **Join gap, Min length and Simplify** under Plotter order, in mm on paper.
  On the default plate, 0.5 mm, 0.5 mm and 0.05 mm take the SVG from 1,769 to
  489 strokes and from 2.7 MB to 0.8 MB. All three are off at 0, so existing
  plates export as before. A dashed layer is not cleaned up.
- Keys `6` and `7` export the heightmap and the GeoTIFF.
- **Atlas.** `erzberg atlas peaks.geojson -p "Swiss Contours" -o
  'sheets/{name}.svg'` renders one plate per feature in one browser. A point
  gets a square of `--box` km. The ground comes from Terrain Tiles, or with
  `--dem` from a window of one GeoTIFF in any projection the app can place.
  A PNG output adds an `atlas.html` index. Three peaks render in about 20 s.
  `window.erzberg` gains `fetchArea` and `loadRasterArea`.

### Changed

- The drop message and the Vector Layers text list KML and Shapefile.
- The build readout (segments, triangles, rebuild time, elevation and
  projection) now shows under Terrain, Surface and Marks too, not only under
  Output.
- The stage rail aligns its numbers and names to the left.

## [1.62.0] — 2026-11-02

### Added

- **51 new presets.** They are built from the draw modes themselves, and
  most use the Ground occluder. Some use mirroring, mode copies, landform
  masks or the ghost occlusion colour.
  - Arcade Tiles, Ash Ridge, Avalanche Runout, Basalt Gold, Blue Engraving
  - Butter Aubergine, Caustics, Chalkboard, Chromotome, Dusk Radar
  - Ember Static, Fern and Blush, Field Book, Flashbulb, Gallery Print
  - Geodesic Bloom, Green Screen, Ice Field, Ink Storm, Leaf Skeleton
  - Local Relief, Medial Axis, Mezzotint, Moire Strata, Moon Plaster
  - Moonlit Hatch, Oblique Atlas, Oil Slick, Ordnance Grid, Overprint
  - Paper Cutouts, Pin Cushion, Pink Crossings, Pistachio Rose, Pressing
  - Red Planet, Red Relief Map, Riso Teal, Sage Shadow, Sakura Night
  - Sashiko, Silver Gelatin, Slope Classes, Solar Flare, Solstice
  - Sonar Bloom, Spectral Flow, Sumi Ink, Survey Sheet, Swiss Contours
  - Swiss Red
- **Riso Overprint.** A new toggle. When it is on, the inks multiply where
  they overlap, as on a Riso press. When it is off, each ink covers the one
  under it.
- **Five new gradient styles:** Magma, Glacier, Vapor, Aurora and Luxe.

### Changed

- **The preset library went from 42 to 86.** The grid shows the strongest
  looks first.
- **Stipple Spacing is in raster pixels.** The slider goes from 0.25 to 4 in
  steps of 0.05, and the default is 1. Before, the spacing was rounded to
  whole grid cells, so most slider values drew the same dots. A plate from
  an older version keeps its rounded dots through `snapStipple`. The 26
  bundled presets with Stipple now store the rounded value. Their renders
  match the old ones pixel for pixel.
- Sliders that only take whole numbers now step by 1: the Swiss hachure
  spacing, Bitplane, Indexed, Mineral, Landform, Cover, Shed, Flashbulb,
  Halation, Retic and ZeroCross.
- New help texts for the Flow Lines Max length and the Curvature Length.
- `PRESET_FORMAT` is 9. A plate before format 9 opens with Overprint off
  and snapped Stipple spacing, so it draws as before.
- The README gallery shows Medial Axis in place of Spectral Ridge.

### Fixed

- **Outrun Glow had no effect.** The core and the halo drew at a size of 1
  at full opacity, whatever the settings. Commit `70b3601` dropped their
  style rules. The rules are back, with an additive halo. A plate before
  format 8 keeps the core it drew with and gets a halo of opacity 0.
- **Riso dot size and opacity had no effect.** They now set the dot weight
  and opacity. Format 8 migrates older plates.
- **Riso inks did not multiply.** The multiply note in the panel was true
  only for the PNG export. The live view now multiplies too.
- **The anaglyph and the Riso overprint drew nothing on a gradient
  background.** The gradient is CSS behind a transparent canvas, so a
  multiplied layer had nothing to darken. When a multiplied layer is on,
  the gradient is now drawn into the frame. The PNG export renders the
  multiplied layers a second time over the paper.
- **Hypsometry showed a Pixel size slider that did nothing.** It is removed.

### Removed

- Seven presets: Cartographer's Draft, Contour Quilt, Geodesic Fan,
  Mirror Lake, Spectral Ridge, Stone Relief and Sunset Ridge. A plate saved
  with one of these looks still opens.
- The gradient styles Fire, Ocean, Cyber, Sunset and Halloween. They were
  too close to each other. A plate that uses one keeps its own stops.

## [1.61.0] — 2026-10-30

### Added

- **Ten new presets.** Each one uses a draw mode that no other preset used,
  draws with an occluder and has no mirroring. The mode is in brackets.
  - Foehn (Wind)
  - Side-Looking Radar (Radar)
  - Triangulated (Roughness mesh)
  - Geodesic Fan (Geodesic fan)
  - Strata (Bedding)
  - Drainage Spines (Spines)
  - Isophote Night (Isophotes)
  - Spectral Ridge (Lines coloured by height)
  - Mineral Plate (Mineral)
  - Lava Field (Flow Lines, Ridges and Network)

### Changed

- **Stone Relief** uses Openness without the red tint, over a warm hillshade
  lit from 315°, with a blur radius of 1. It reads as carved stone.
- **Coral Bloom** draws pale coral contours with a heavier line every fifth,
  thinner coral ridges and only the strong teal valleys.
- **Particles** uses larger points (20) with less float (0.3), more noise (2)
  at a scale of 0.4, a flow speed of 0.6 and a reveal of 0.5.
- **The preset library went from 66 to 42.** The two-column style grid now
  fills every row.
- `scripts/generate-thumbs.js` clicks each style tile by its test id and
  exports through `window.erzberg`. It waited for a "Grid:" readout and for
  section headings that the panel no longer has.
- The README gallery shows Spectral Ridge in place of Copper Plate.

### Removed

- 34 presets. A plate saved with one of these looks still opens, because
  every plate carries its own settings.
  - Aurora, Bathymetric, Catchments, Ceramic Glaze, Chalk Cliff
  - Circuit Board, Copper Plate, Crystal Lattice, Dotted Survey
  - Etched Glass, Heart Surgery, Hologram Drift, Hut Walk, Iron Oxide
  - Long Exposure, Lunar Survey, Magma Chamber, Moss and Granite
  - Nocturne, Obsidian, One Stroke, Origami, Rainfall, Riverbed
  - Sandstorm, Scree Net, Scree Slope, Solar Wind, Sonar Sweep
  - Sun Year, Tide Line, Truchet Weave, Wireframe Ghost, Woodcut

## [1.60.0] — 2026-10-29

### Added

- **First Light opens the app.** Ink ridgelines cut by the Ground occluder,
  warm Flow Lines and Shadow Hatch from a low sun, on faded paper. Two inks,
  three pen layers. `Heightmap.png` is generated by `scripts/build-heightmap.js`
  (`npm run heightmap`, seed 1913). Its curvature matches the old file, so the
  Ridges and Valleys presets still draw. All preset thumbnails were rendered
  again on it. A quiet "Opening First Light" veil covers the canvas until the
  look is drawn, so the first frames no longer show bare defaults.
- **Find a control by its own label.** `scripts/build-section-labels.js`
  writes `sectionLabels.js` from the literal control labels, and the filter
  merges it with `SECTION_TERMS`. Each word of a query must start a word, in
  any order, so "sun altitude" finds Sun altitude and "pen" no longer finds
  "open". The found controls are marked. Enter goes to the first control that
  can take focus, or to the Draw button of a mark that is off. A miss offers
  the nearest words. A search starts at the top of its results, and Clear
  puts the old scroll back.
- **The marks that are on head the sheet.** An On row above the Marks sheet
  names each mark that draws, and each name opens its mark.
- **Keyboard.** The Marks sheet and the preset grid are one Tab stop each,
  walked with the arrow keys. On a mark tile, Space switches the mark and
  Enter opens it, with focus on the way back. Escape returns to the tile. The
  history menu takes focus, walks with the arrows and closes on Escape. A
  slider is one Tab stop: Enter opens its value field, and Enter or Escape
  returns to the slider. `?` on a control with help opens that help. The `?`
  card lists all of these.
- **Drawings are named after their style.** SVG, PNG and WebM files carry the
  preset they started from (`Heightmap-first-light.svg`). The STL, the raster
  and the profile keep the source's name. Output shows the name before export.
- **Shared inks are numbered.** Each pen row says `ink 1 · #5e6d85`, so layers
  that share a pen show the same number. An ink close to the paper colour
  gets a note, and its name opens the mark where the colour is set.
- **The preset toast waits for the rebuild** and names the marks the preset
  switched off. The tile dims and the pill says "Applying" while it builds.

- **Pen layers under the SVG button.** One row per Inkscape layer the file
  will hold, with its ink as the file writes it. A layer coloured per vertex
  (Height, Slope, a gradient) says `mixed` and draws one ramp chip: it is one
  layer, and one pen cannot draw it as shown. An area layer shows a chip per
  ink. The count is exact unless filled areas or hidden lines are drawing. Then
  it says `up to N`, and Preflight counts exactly. On the default plate the
  strip says 3, and Preflight counts 3. Inks as picked is mirrored under it.
  The rows come from `pensOf` (`utils/pens.js`), which reads the geometry the
  exporter is handed. The tone curve moved to `utils/screenInk.js`, so the
  panel does not load the exporter.
- **A warning for a layer in many colours.** When a pen layer is `mixed`, a
  brass line under the strip says so ("Contours has 2 layers in many colours.
  One pen cannot draw them.") with a **One ink** button that sets that mode's
  Colour to Line. The opening plate is such a case: before, its only warning
  was a tooltip. A mode copy's layer is named, but has no button.
- **One count for pens.** The standing line and the strip both print
  `3 layers · 1 ink · 2 mixed`, from the same `penLine`, so they cannot
  disagree. The standing line counted `color*` settings before ("2 inks")
  while the strip counted layers. A mixed layer has no one ink, so it is
  counted apart. Vector and text layers are pen layers, so they are in the
  layer count.
- Empty Overlay sections say what they hold under their header: Vector
  Layers, Text and Particles. Overlay was three headers that each said `–`.

### Changed

- **One way to read an off section.** A section with a switch says "off" by
  the switch. Every other section says `off` in the same header slot. A mark
  that is off keeps its Draw button. Its locked controls fold behind
  "Show them", and a hidden line reads them out to a screen reader.
- **Picked is not focused.** The picked preset carries a check in its corner
  and `aria-pressed`. A picked segment is an outlined tile, not the paper
  fill, which is kept for actions. Search hits on the rail are an outlined
  count, so the filled ore badge only means "on".
- **Type and targets.** The standing line, the header readouts, the fold
  summaries and the SVG and pen counts are 11 px. The rail's stage names are
  10 px. Buttons, segments, colour wells and icons are at least 24 px tall
  (WCAG 2.5.8). Switches and sliders show a solid focus ring.
- **Shorter panel copy.** Land Cover folds its command line behind "How to
  cut one". Masks says one line. The Marks sheet lost its hint paragraph,
  because the `?` card carries the keys.
- The ramp editor shows only while something draws with the ramp, and names
  what does. The Levels histogram uses a square-root scale, so one tall bin no
  longer flattens the rest.

- **Reasons are text, not tooltips.** A segment option that cannot be picked
  (Colour › Class and Plate without a cover plate) stays in the tab order as
  `aria-disabled`, and its reason is a line under the group that the option
  points to (`aria-describedby`). Pen rows say their ink to a screen reader
  ("Crosshatch, ink #c0d5db").
- The Reset all and section-reset toasts say `or ⌘Z`, stay open while the
  pointer or the keyboard is in them, and their Undo button is paper on iron.
- The stats footer (segments, grid, rebuild time) shows on Output only.
  Under every stage it read as part of the open pane.
- The mode pip is a square check box with a tick, not a round dot: any
  number of marks can be on. The glow is gone.
- The Presets stage has no second "Presets" header under its title.
- The hypsometric integral sits in a sunk well with its full name, as a
  measurement rather than a control row. Its help marks the band it falls in.
- The `Style · Alpine Survey` line is 11 px: the name is a button. The
  wordmark and the stage title stay at 13 px; face and case set them apart.
- `GREEN` is now `ON`: the token renders ore.

- **Ore means "on" again.** The primary buttons (SVG, Surprise me, Fetch, Run
  erosion) are the panel inverted, paper on iron, instead of ore. The search
  badge on the rail and the stage numbers are iron as well. The export tiles
  no longer turn ore on hover. Ore stays on switches, pips, selected segments,
  the "on" count badges and the modified bar. `--hm-green-glow` is now
  `--hm-on-glow`.
- **Camera › Projection.** Perspective, Orthographic and Plan oblique are one
  3-way choice, under their own heading. They were two switches indented under
  Centre guides, and both could be on. The choice writes the same two flags,
  so presets reopen unchanged. Pan X, Y and Z are under Target. The view Reset
  left the Top / Front / Iso row and is now `↺ Reset view` at the foot of the
  section.
- **Type.** Mode-tile names, small buttons and segment labels are 11 px, the
  label size. A two-word tile name wraps to a second line instead of losing its
  end. Sentences in Output are 11 px. The 9 and 10 px sizes stay for what is
  only read: the version, indexes and readouts. The stage title is 13 px, one
  step above the 12 px section titles.
- The panel's collapse handle sits beside the header. Half-way down it touched
  the Overlay and Frame tabs and read as part of the rail.
- The Auto-rotate key is drawn as a key cap, like E and /.
- Help texts no longer cite version numbers. Depth tolerance explains itself
  instead of repeating its label.

- **A mark says "on" once.** The `Enabled` row at the top of every mode and
  surface layer is gone. The switch now sits in the section header, where the
  drill-in, a search hit and a shut header all show it. The header's green dot
  goes with it. Headers drop the `Mode:` prefix. A section that is off says how
  to turn it on.
- **A mode opens to its own controls.** Line style, Gradient, Masks, Occlusion
  and Copies fold to one line that carries their setting, for example
  `Height · 1 px` or `occluder`. Line style opens open. A search opens every
  fold that it passes through.
- **Output puts the SVG first.** The plot settings and Preflight come first,
  then one full-width SVG button with what it will hold under it (`3 pen layers
  · 297 mm · 12,400 strokes` after Preflight). PNG, PNG α, STL, WebM and
  Heightmap follow as other files. Preset save and open moved to Presets.
- **The rail is a tab list.** Full stage names (`Terrain`, not `Terr`). The
  arrow keys, Home and End move along it, Tab stops on it once, and `[` `]`
  change the stage from anywhere. The focus ring is inset in the text colour,
  so it no longer looks like the ore bar of the selected stage.
- **Slider fills are iron, not ore.** Ore means "on", and a value is not a
  state. A slider whose range crosses zero (Height scale, Pan, Rotation) fills
  outward from zero, so 0 is an empty track.
- A mode tile's pip says `Draw Contours`, pressed or not, instead of naming
  the action that it would take.
- **Type.** The stage title is set at its intended 800. Its `font-weight:800`
  rule lost to an inline 600, so it differed from a section title only by its
  capitals. Switch and colour labels take the muted colour of slider labels. The mode back
  bar uses the 11 px label size. Readouts that were in the browser's own
  monospace (Zoom, Tiles, Raster, Ground, extent values, feature counts, code)
  are in Overpass Mono. The `?` glyph is 9 px, not 8. Notes are 10 px with a
  line height of 1.5. A long slider label truncates and keeps its slider, which
  used to shrink to 0 px. `index.html` preloads the two panel faces, so labels
  no longer paint first in the wider system face.
- **Colour.** The audio meter's hues live in the theme, with a deeper set for
  paper. The old set was 1.3–2.4:1 there, and the new one clears 4.1:1. Ore
  text (an active fold readout, Plotter order's saving, Edit Mode's result,
  the Mask Studio's coverage) uses the text ore, 5.1:1 on paper. The audio
  meter's canvas labels are set in Overpass at 9 px, not in 7 px system-ui.
- Section titles are `h3` and stage titles are `h2`, so a screen reader can
  walk the panel by heading.
- While a search is typed, a rail tab for a stage with no hits is inactive.
  It leaves the tab order, the arrows skip it, and a click no longer clears the
  query to open an empty pane.
- The panel's base size is 11 px, so an unstyled string lands on the scale and
  not at 16 px. The only visible change is the Preflight button, which is 2 px
  shorter. The rail labels stay at 9 px: at 10 px, Surface and Overlay come
  within 1–2 px of the tab edges.

### Fixed

- **Tab through a value field writes nothing.** A blur that committed an
  unchanged value logged a history step and marked the preset edited.
- **The theme toggle no longer updates the histogram during render**, which
  logged a React error.
- **The `·` separator has width.** `overpass-latin.woff2` classed it as a
  combining mark, so it covered the space after it. See `PROVENANCE.md`.

- **Camera sliders are smooth.** Tilt, Zoom, Rotation and Pan X, Y and Z
  wrote the view into App state at every step, and every step re-rendered the
  whole panel. A drag ran at a few frames a second, with gaps of 100–130 ms in
  a headed Chromium, while the wheel, which moves the camera directly, was
  smooth. Now a dragged camera slider moves the camera through the store
  (`cameraLive`) and writes state once, when it is let go, or after 250 ms
  without a step. During a drag every frame takes about 18 ms. The slider
  shows a local draft while it moves (`onLive` on `Sl` and `InlineSl`).

- **Shortcuts work after a slider.** Clicking a slider focuses it, and every
  key handler stepped aside for any `<input>`. So `[` `]` `/` `\`, the export
  keys, `E`, `Q` and ⌘Z did nothing until a click elsewhere. Only fields that
  take characters (text, search, number, select, textarea) are skipped now
  (`isTyping`, `utils/shortcuts.js`).
- The panel body is the rail's `tabpanel`, labelled by the selected tab. The
  mode pip's target is 24 px, the WCAG 2.5.8 minimum.

- **The wheel zoom is smooth again.** OrbitControls' wheel zoom (three-stdlib,
  through drei) moved a fixed 5% per wheel event and ignored the delta. It
  jumped in one step and wrote the camera into state at each event, which
  re-rendered the whole app. In a headed Chromium, a fast scroll gave a
  55–120 ms React render about every 250 ms. The scene now zooms by the
  wheel delta (5% per 100 px, so a mouse notch is unchanged). It eases over
  about 130 ms and writes state once, 200 ms after the wheel stops. A fast
  flick now zooms farther than a slow one, and a trackpad zooms in small steps.
- Undo after Reset all now also brings back the Surprise-me rolls and the lit
  preset tile.
- The gradient stops' colour inputs have names. A movable stop is a slider to
  the keyboard: the arrows move it 1%, Shift moves it 10%, and Delete removes it.
- A gradient or histogram drag that the browser cancels ends cleanly. Before
  this, the gradient bar ignored clicks until a reload.
- A request that never reaches its server says `Could not reach OpenStreetMap.
  Check the connection, then try again.` and no longer shows the browser's
  `Failed to fetch`. This applies to the place search, the tile fetch,
  Satellite and Vector Layers.
- A mode copy's name is capped at 60 characters, because it becomes an SVG
  layer label.
- `typeScale.test.js` now reads CSS `font-size` as well as JSX `fontSize`, so
  the injected style sheet cannot leave the scale unseen.
- The find field's placeholder uses the panel's muted colour (5.2:1, was 4.47:1).
- `Reset all` and the `Hypso. Integral` label use the 11 px control size of the
  type scale. Keys printed on buttons (`E`, `1`) are drawn as key caps.

## [1.59.1] — 2026-10-16

### Changed

- **The panel reads as a map sheet.** The summit's contour lines lie faint in
  ore behind the panel header, in both themes, and fade out before the first
  control. A stage title is set in spaced capitals over a hairline with ticks,
  like a scale bar. On first load the header, the finder, the stage tabs and
  the pane come in one after the other. The entrance plays once, and it does
  not play when the system asks for reduced motion.
- **Stroke depth bias reads `0.25×`, not `0.25 × width`.** The label and the
  help text already name the unit, and the shorter text gives the track 43 px
  more travel.

### Fixed

- **A slider's track no longer moves while you drag it.** The value field
  beside a slider was as wide as its current text, so a readout that changed
  length (`off`, `0.25`, `3`) resized the track under the pointer. The field
  now takes the width of the widest value that the slider can show
  (`widestReadout` in `panel/ui.jsx`). A typed value can still widen it.
- **`settle()` waits until the canvas shows the new drawing.** The canvas is a
  react-three-fiber root with its own scheduler, so it can commit a new
  geometry after the app does. `settle()` saw no build and a quiet plate, and
  returned while the canvas still showed the old lines. An export or a test
  then read the state before the change. `tests/redraw.spec.js` failed every
  run with this release's heavier panel, which made the gap longer. Now
  `HeightmapLines` records the `lineGeo` that it committed (`drawn` in
  `automation.js`), and `settle()` waits until it is the app's current one.

## [1.59.0] — 2026-10-09

### Added

- **Waveform shows where it reads.** While its section is open, the read line
  lies over the terrain in the accent colour, with a bead at its start, a pin
  where it passes through, and chevrons along it in the reading direction. It is
  a viewport aid and never exported. *Show line* turns it off, and the browser
  remembers that switch. *Through* has a third choice, **point**,
  picked on the terrain, and *Direction* names its compass points
  (`30° NNW→SSE`).
- **Waveform's Chainage.** A two-handle slider moves the start and the end of
  the read line, as fractions of its length, so the waveform can cover one
  ridge or one valley. The guide marks both ends with a bead and draws the rest
  of the line faint. The kept part's own lowest and highest points set the
  widths.
- **Waveform's preview.** A chart at the top of the section draws the ground's
  profile along the line in orange beside the scanlines in grey, from the
  start's compass point to the end's, with the line's length. With Detail at 0
  and Gamma at 1 the bars end on the line, so what moves them off it is plain.

- **A local Overpass server for Austria.** The public servers can take minutes.
  `scripts/overpass-austria.sh` runs an Overpass server in Podman or Docker,
  from Geofabrik's Austria extract, and applies its diffs every hour. Two lines
  in `.env.development.local` point the dev server at it. The app asks it first,
  but only for an extent wholly inside the extract's boundary polygon. A
  bounding box is not enough: the box around Austria holds Munich, where the
  server would answer with no data and no error. If the server is down, the
  public servers answer as before (`utils/overpassLocal.js`).

### Changed

- **Waveform no longer goes flat at a high Detail.** Detail sharpens the profile
  (an unsharp mask), and a sample it pushed past the width was cut there, so a
  run of samples drew a flat edge. Now the overshoot is compressed on a
  logarithmic curve, as a limiter treats a peak: below 70 % of the width nothing
  changes, and only the widest sample reaches it. A plain rescale was tried
  first and dropped, because one spike then made the whole column thinner.
  Plates before this keep the cut (*Clip at width*, preset format 7,
  `migrateWaveformClip`). The help texts now say what each control does to the
  shape.

### Fixed

- **Waveform's Place › line and Sides › one did nothing.** The two button rows
  wrote their labels (`on line`, `mirrored`, `one side`) instead of their values,
  so `line` drew a column, both Sides drew the mirrored shape, and no Sides button
  showed as pressed. The builder and its unit tests were right; nothing pressed
  the buttons. `tests/waveform.spec.js` does now. A preset or session that
  stored a label is read as the value it named (`repairWaveform`).

## [1.58.1] — 2026-10-07

### Fixed

- **Occlusion no longer drops out until the camera moves.** After a change, the
  viewport sometimes showed strokes that the ground must hide, until the next
  orbit or edit. The canvas draws on demand. A layer's draw order, depth state
  and uniforms were set in passive effects, which can run after the frame that
  first shows a new line object. That frame drew the object at the default
  order 0, before the ground's depth, and nothing drew again. These settings
  are now made in layout effects, inside the commit, and each layer then asks
  for a frame (`HeightmapLines.jsx`, `SurfaceMesh.jsx`). `tests/redraw.spec.js`
  slows React's scheduler so the race happens every time. It compares each
  frame on screen with a fresh one.

## [1.58.0] — 2026-10-05

### Added

- **Four chart modes and a Chart family.** Each reads the whole plate and lies
  flat above it, north up, in true metres and degrees (`builders/charts.js`):
  - **Swath Profile**: the mean, highest and lowest height across a strip along
    the plate, the envelope hatched, labelled in metres and kilometres.
  - **Hypsometry**: Strahler's hypsometric curve, its histogram, and the
    hypsometric integral written in the frame.
  - **Aspect Rose**: a rose diagram of the way the ground faces, weighted by
    gradient or area, on an equal-area scale, with labelled rings.
  - **Stereonet**: every slope's pole on a lower-hemisphere Schmidt net, with
    density contours and the 10° graticule.
  The Marks sheet has a seventh family, **Chart**, for these four, Waveform
  and Profile Sheet. Like those two they stay out of Surprise me. A chart's
  rules and a stereonet's poles are pens of their own, and their weights no
  longer rebuild the geometry.
- **Profile Sheet** draw mode, after a hand-drawn surveyor's profile sheet:
  parallel transects drawn as a stack of profiles over a station rule at every
  bend. A profile plots the elevation change so far (the default, a line that
  rises everywhere but on the flat), the climb so far, or the height. Stations
  are the vertices Douglas–Peucker keeps on any profile, so the rules crowd
  where the ground is rough, and they are numbered from the left wherever a
  number fits. A second band holds the cross profiles at the same scale. The
  sheet lies flat above the plate, like Waveform, and is read at a fixed 500
  steps across, so the resolution slider does not change it. It stays out of
  Surprise me: it is a chart of the place, not a look on the ground.
  `buildProfileSheet` in `builders/survey.js`. The numbers are lettered by
  `useScaleLabels`, as Map Grid's are.
- **Stroke depth bias**, in Terrain Style › Occlusion (0–3 stroke widths, 1 on
  a new plate). It lifts each stroke toward the camera by that many of its own
  widths, in depth only, where the terrain hides lines: with a fill on, or
  under *Ground*. The SVG lifts each sample by the same amount.

### Fixed

- **Soundscape streaming is back to its rate.** With Ink Atlas, closed contours
  and smoothing 3, a stream rebuilt 17–18 times a second, under the 18 the
  streaming spec asks for. It now rebuilds 22.8 times a second, as it did when
  that spec was written (22.4). Three causes, measured in the browser:
  - The worker sat idle for about 11 ms of every build, waiting for the busy
    main thread to send the next request. While a soundscape plays, the newest
    request is now posted ahead, and the worker starts it as soon as it
    finishes (`stream` in `useTerrainGeometry`). A slider drag still waits for
    one build at most.
  - Every streamed frame rendered all sixty mode sections of the panel again.
    They are memoised now, with callbacks of a fixed identity.
  - Douglas–Peucker divided once per point; it now divides once per span. Stipple
    computed a power for every cell; it now skips it when the random draw
    already decides. Neither changes a stroke: 60,000 simplifications and all
    61 bundled presets compared byte for byte.
- **Rebuilds with walls are as fast as before v1.57.0 again.** The check that
  keeps a wall out of the air read the ground twice for every segment of every
  mode, and split long segments: on a dense contour plate (494,000 segments)
  the walls took 68 ms a rebuild instead of 21 ms, with 19% more wall quads.
  Only marks and overlays float, so only their walls are checked now. The line
  modes build their walls exactly as v1.56.0 did. Nine bundled presets that
  v1.57.0 changed by 0–1.8% of ink draw as in v1.56.0 again. Only the three with
  Hachure walls in the air keep the change: Cartographer's Draft, Chalk Cliff
  and Heart Surgery.
- **Strokes on steep slopes thinned and broke up** in front of a fill or the
  Ground occluder. A stroke is drawn as a flat band at the depth of its centre
  line, so on a slope seen at a low angle the terrain under its near edge was
  closer than the stroke, and the depth test shaved that edge off. On a filled
  reference plate the bias brings back 36% of the line ink, and nothing shows
  through a ridge. The SVG had the same fault in another form: the depth
  buffer's precision broke strokes into short pieces, and the bias joins them,
  from 820 Lines strokes to 353 on that plate.
- **The halo in the viewport** moved its strokes along view depth, which in
  perspective also moved them on screen, toward the centre, by up to two
  pixels at the edges. It now moves the depth alone, as the SVG does.
- **`window.erzberg.settle()`** returned before a rebuild had started when a
  change was made in the same call, so a script that changed the modes and
  waited in one `page.evaluate` exported the old plate, about one first change
  in three after a raster load. The quiet window now starts no earlier than the
  call. `tests/automation.spec.js` makes that call six times.

### Changed

- Presets, sessions and files from before this version keep the old depth test
  (`PRESET_FORMAT` 6, `migrateStrokeBias`), so the bias changes none of the 61
  bundled presets that draw, in the SVG or in the viewport.

## [1.57.0] — 2026-10-05

### Added

- **Occluder: Lines · Ground**, in Terrain Style › Occlusion. *Lines*, the
  default, is the classic ridgeline model: each occluder stroke hangs a wall,
  and lines hide lines. *Ground* is new: the terrain hides what is behind it,
  with or without a fill, as a depth-only copy of the surface closed into a
  solid by a skirt down to the floor along every edge and NoData hole. Under
  *Lines* with no fill, a plate has only the walls under its own strokes to
  hide with, so a mode with no walls (stipple dots, vector layers) is hidden by
  nothing, and a sparse one hides the lines behind it in comb shapes.
- **An Occlusion block** in every draw mode, after Masks. **Occluder** sets
  whether the mode hangs walls; it shows under *Lines*, and for Pillars under
  both. **Halo** (0–6 px) breaks the lines farther away where they pass behind
  the mode's strokes, as on an engraved map (Appel, Rohlf and Stein, 1979). It
  sits 1% of the plate's reach behind its stroke, so a line on the same patch
  of ground does not break, and the SVG cuts the same gaps and leaves them
  empty, not ghosted.

### Fixed

- **No wall in the air.** Long Hachure ticks on a peak, with no fill, cut white
  slabs out of the Lines behind them. A tick is a flat stick at the height of
  its centre cell, so on a convex peak its ends float, and the wall hung under
  it stood in the air. A wall's top now follows the ground under its stroke,
  and past the raster's edge there is no wall. A stroke on the ground keeps its
  wall as it was. Pillars keep their walls whole, because they are the
  columns' sides (`solid` in `drawModes.js`), under both models.

### Changed

- **Marks are no longer occluders on a new plate**: Hachure, Rock & Scree,
  Truchet, Slope Classes, Line Printer, Hair, Waveform, Radar, Air, Flashbulb,
  Halation, Shadow Hatch and Runout. Their walls cut notches into the lines
  behind them. Presets, sessions and files from before this version keep every
  mode's walls (`PRESET_FORMAT` 5, `migrateOcclusion`), so they keep their look
  apart from the walls in the air. Of the 61 bundled presets that draw, 12
  change, all toward more ink where a floating wall hid it: Chalk Cliff's
  ridges by 42% and its ticks by 7%, the rest by 2.1% or less.
- Under *Ground*, Pillars below the ground and Stems are not hidden by the
  ground, because they stand inside it and the closed ground would hide them
  whole. A filled surface still hides them, in the viewport and in the SVG.

## [1.56.0] — 2026-10-05

### Changed

- **Masks have their own block** at the end of every mode's style, apart from
  "Line style". The three rows — Landforms, Land cover (plate) and Painted
  (Mask Studio) — sat between Dash and Colour with nothing to say they were
  masks, so a row of chips read as a palette. The block says what it does
  ("draw this mode only where the ground passes every mask set here"), counts
  the masks that are on, and names the two that are not there yet and where to
  get them. *All* sits in each row's header, and the landform readout uses the
  fewest words: "ridge, valley", "all but flat", "6 of 10".

- **One structure for every draw mode.** After its own settings, each mode has
  three headed blocks: **Line style**, **Masks** and **Copies**. Line style
  starts with *Colour*, now labelled, because the source decides what the rows
  under it mean: *Base colour* shows for Line, Form, Class and Plate, and the
  gradient for Height, Slope and Aspect. *Dash* is labelled too; both button
  rows had no name. *Duplicate this mode* moved into its own Copies block with
  a count; it used to follow the mask rows with no heading and read as one of
  them. A copy's card no longer repeats its on/off switch as an Enabled row.

### Fixed

- **Weight, opacity and dash work under the Form colour source.** A layer split
  by landform (`Contours-Minor-Ridge`) fell through to the default style, so the
  mode's own Weight did nothing. It now takes the style of the part it was split
  from, as a layer split by land cover always did.

## [1.55.0] — 2026-10-04

### Added

- **Plan oblique relief** (Jenny and Patterson, 2007), in Camera. A straight-down
  parallel view in which each point moves up the sheet by its height over
  tan(*Inclination*): the mountains stand up and lean over the ground behind
  them, as on Imfeld's, Raisz's and Berann's maps, while the ground plane keeps
  its true shape and scale. It is one shear in the orthographic projection
  matrix (`utils/planOblique.js`), so the viewport, the PNG and the SVG follow
  it, and picking uses the slanted ray. Tilt is held at straight down while it
  is on.
- **Local light** in Hillshade. As in Swiss hand shading, the light turns at
  each place to cross the ridges, so a ridge that runs along the light gets a
  lit and a shaded flank instead of two grey ones. The ridge direction is the
  structure tensor of the blurred ground (`localLightField`); the turn is done in
  the shader, capped by *Turn up to*, and fades where the ground has no one
  direction. Moving the azimuth costs no recomputation.
- **Landforms** draw mode: every cell as one of ten landforms by geomorphons
  (Jasiewicz and Stepinski, 2013; the GRASS `r.geomorphon` table) — flat, peak,
  ridge, shoulder, spur, slope, hollow, footslope, valley, pit — one ink each,
  traced into areas for the SVG. The same grid serves every other mode twice:
  a **Landforms** mask in the style block (draw only on chosen landforms) and a
  **Form** colour source (one pen per landform). `utils/landforms.js`.


### Fixed

- **Pen layer names with more than one part.** A split layer read "Contours ·
  Minor- Class3"; each part is now its own word: "Contours · Minor · Class3",
  "Contours · Minor · Ridge".
- **Group headings in sentence case.** Nineteen of them, in Indexed, Outrun,
  Riso, Mineral, Flashbulb, Halation and the four descent modes, were still in
  capitals ("MATERIALS", "PHYSICS"). `labelCase.test.js` now catches the next.
No existing setting, preset or rendering changed.

## [1.54.0] — 2026-10-04

### Fixed

- **Removing a mask can be undone.** Masks were outside the undo history, so
  the ✕ on a mask row threw the painted pixels away for good, while the same
  ✕ on a text or vector row could be undone. The history holds references to
  the mask planes, so a step costs an array, not a raster.

### Changed

- **One audio player.** Soundscapes uses the flock's transport: play, back to
  the start and ±5 s, with the same time readout. The spectrogram stays its
  scrubber. Its own *Play / Pause* button and the unlabelled ■ are gone.
- **One look for a warning and an error** (`Callout`): brass and red from the
  palette. Six boxes had hand-set borders, four of them orange or amber.
- **Every 0–1 amount shows a percentage.** 22 sliders showed a decimal
  (Strength 0.35 beside Strength 70%). Help that named the ends as 0 and 1
  now says 0% and 100%.
- **One group heading** (`Heading`): 12 px above, 4 below, none at the top of
  a block. 22 headings had four different top margins.
- **The selected feature is ore** on the plate, as the selected row is. It was
  the orange of the old palette.

No setting, preset or rendering changed, except the colour of the selection
highlight.

## [1.53.0] — 2026-10-03

### Changed

- **One name for each mode.** The section header and Marks tile said *Flow*,
  *Ridge* and *Valley*; copies, pen layers and the command line said *Flow
  lines*, *Ridges* and *Valleys*. Both now use the longer names. *Network* and
  *Pencil* went the other way, because *Stream network* and *Pencil shading*
  do not fit on a tile; the command line still accepts the old labels.
  *Mode: Land Cover* is in title case like every other header.
  `modeNames.test.js` keeps the two lists equal.
- **One button for a row action.** Masks, text, vector layers and the audio
  track remove a row with the same small ✕ (`RowBtn`), and every one says
  *Remove*. Text layers show and hide with the same eye as vector layers.
- **Help on the rows every mode shares:** Base colour, Weight, Banded and
  Band interval. *Seed* and *Opacity* get the same help wherever a section
  gives them none.
- **Buttons from the shared set.** Surprise me, Edit heightmap, Fetch from
  OpenStreetMap, Run erosion, the Edit and Mask Studio panels, the audio
  transport and the OSM categories use `Btn`; the tool pickers in both studios
  and the vector label *Align* are segmented rows. *Run Erosion* is *Run
  erosion*; *FEATURES* is *Features*; *all*, *none* and *clear* are
  capitalised.
- **Units have a space** before a letter: 12 m, 5 s, 8 px, 40 ms.
- **One disabled look** (`DISABLED_OPACITY`, 0.5) for every control, and one
  for a hidden layer. **Four corner radii**: 3, 5, 10 px and round.
  `typeScale.test.js` now checks the radii too.
- **Bigger arrows.** Section headers, dropdowns, stack rows, the history menu
  and the Marks tiles use one drawn chevron. Dropdowns draw it in place of the
  browser's arrow, which was a speck at 10 px.

### Fixed

- **The drop overlay follows the light theme.** It had dark text on a dark
  card in Paper.

No setting, preset or rendering changed.

## [1.52.0] — 2026-10-03

### Changed

- **Surprise me skips modes that need your input.** Route, Isochrones,
  Viewshed, Panorama and Geodesic fan draw from a point or route you pick, and
  from the default centre they looked arbitrary. Sun hours needs a date and a
  latitude, Map grid a georeference, and Waveform a chosen line. They carry
  `roll: false` in `drawModes.js`. A seed that rolled one of them now rolls a
  different look; every other seed is unchanged.

### Fixed

- **Surprise me can go forward again.** ↩ dropped the roll you left, so it was
  lost. The panel now keeps the last 50 seeds: ↩ and a new ↪ step through
  them, and a new roll goes on the end without dropping any.

## [1.51.0] — 2026-10-03

### Changed

- **Five font sizes.** The chrome used fourteen, from 8 to 16 px in half-pixel
  steps. It now uses 9, 10, 11, 12 and 13 px; only the empty state keeps its
  display sizes. Half pixels rounded up. The scale is written in
  `panel/ui.jsx`, and `tests/unit/typeScale.test.js` fails on any other size.
- **Every control label is 11 px.** Slider labels were 10 px and switch and
  colour labels 12 px. Both kinds of slider now share one grey.
- **One dropdown.** `Select`, `SelectRow` and `FontSelect` replace six
  hand-styled menus. The three font pickers share one component. The
  texture's *Blend* is a segmented row, like every other short choice.

No setting, preset or rendering changed.

## [1.50.0] — 2026-10-03

### Fixed

- **The overlays follow the light theme.** The elevation profile, the feature
  tooltip and the keyboard card had fixed dark backgrounds. In Paper, the
  tooltip and the card put dark text on a dark ground. All three now use the
  same frosted material as the hint and the toast (`GLASS`, now in
  `utils/theme.js`). The audio meter, the play and loop buttons, the "edited"
  badge on a preset and the red of an empty edit or mask also use the palette.

### Changed

- **The audio meter labels are words in sentence case:** Pace, Pulse,
  Shimmer, Size and Burst, the names of their sliders. The colour stays in
  the bar. A coloured label was unreadable on the light ground.
- **Whole words in labels.** *Shadow size*, *Shadow spread* and *Shadow
  colour* in Murmuration. *Stroke length* in Swiss. *Height scale*, *Low cut*
  and *High cut* in Shape. *Strength* and *Rays* under Sky-view factor. The
  *Heightmap* export button. *Centre guides* in British spelling.
- **One name for a move along an axis: Offset.** The texture's *Shift X/Y*
  and the label and text *Offset ↔ / ↕* are now *Offset X* and *Offset Y*,
  as in the frame. The camera keeps *Pan*, the name of the mouse gesture
  that moves the same target.
- **Contours *Interval*** drops "(m)": the value already shows the metres.
- **Sun angles show whole degrees** in every section. Shadow Hatch keeps its
  half degrees, but no longer prints ".0".
- **One load button.** Every button that opens a file picker is a dashed box
  with "↑" and the name of what it loads: *Audio*, *Image*, *Mask image*,
  *Cover plate*. No "Load", no ellipsis. Texture *Clear texture* and
  Symmetry *Reset symmetry* are ordinary buttons in sentence case.

No setting, preset or rendering changed.

## [1.49.0] — 2026-10-02

### Changed

- **Blur is called Blur.** Fifteen modes blur the ground or a field before
  they trace it. Twelve called the slider *Detail*, which runs the wrong way:
  a higher value gives less detail. Three called it *Smoothing*, the name of
  the smoothing passes in seven other modes. All fifteen are now *Blur*. Ridge
  and Valley keep *Radius*, because there it is the size of the neighbourhood.
- **Base colour** in every mode is the same colour row as the other colour
  controls: the same label size, and a name for screen readers.
- **Particle opacity** shows a percentage, as the other opacity sliders do.
- **The Hair seed** runs to 999, as the other seeds do.
- **The Texture switch** is called *Enabled*, as in the other 68 sections.

No setting, preset or rendering changed.

## [1.48.0] — 2026-10-02

### Changed

- **Every exclusive choice is a segmented row.** Fourteen choices were rows of
  separate toggle buttons, mostly in capitals: Hachure style, the Land cover
  ink, Crossings axes, Reticulation and TSP density, Isochrone direction,
  Truchet alignment, Viewshed hatch, Wind stroke, Rugged mesh, the class ink
  palette, filled areas in the SVG, text alignment and the vector stroke
  position. They now look and work like every other choice. The pick-on-map
  buttons, the projection chips and Bold/Italic stay buttons, because they are
  actions or independent switches.
- **Labels are sentence case, in whole words and British spelling.** For
  example: "Band interval" for "Band Dist", "Fill opacity" for "Fill Op.",
  "Focal length", "Lid colour", "Depth tolerance" and "Hidden opacity" for
  "Occ. Dist" and "Ghost Opac", and "Lit weight" and "Shaded weight" for
  Tanaka.
- **The sun has one name.** Its bearing is "Sun azimuth" and its height "Sun
  altitude" in every section. Before, they had six and three names. The
  bearings of a flash, the wind, the radar and a rock bed keep their own
  names.

No setting, preset or rendering changed.

## [1.47.0] — 2026-10-02

### Changed

- **One Colour row for every draw mode**: Line · Height · Slope · Aspect ·
  Class · Plate. It replaces the *Hypsometric* switch and its source row.
  *Banded* and the gradient appear only for a gradient source. *Speed* shows
  only for the four descent modes, the only ones that have a speed.
- **Pillars uses the same row** for each half. Its own *Pillar ink* rows are
  gone. A preset or session with `pillarInk` or `pillarAboveInk` set to class
  or plate reads as that half's Colour source, so it renders as before.
  `PRESET_FORMAT` is now 4.
- **Without a land cover plate**, Class and Plate are shown but disabled, with
  the reason on hover. The Land cover tile cannot be switched on. If a preset
  arrives with it on, it stays on and shows a warning until a plate is open.

## [1.46.0] — 2026-10-01

### Added

- **Mode copies.** *Duplicate mode* at the foot of a mode's section adds a copy
  of the mode with its own settings, mask and pens. For example: dense contours
  on forest and sparse ones on rock, or fine hachures in one painted mask and
  coarse ones elsewhere. A copy is a snapshot, and from then on it changes
  independently. It travels in undo, sessions and presets. The Marks sheet
  counts the copies. → [Copies](docs/Draw-Modes.md#copies)
- A copy shows the mode's own controls, through a scoped `Section`, so the 56
  mode bodies did not change. The dispatcher builds each copy with the same
  builders.

## [1.45.0] — 2026-10-01

### Added

- **Land class as a colour source for every draw mode.** The *Hypsometric*
  source gets **Class** and **Plate**. The layer splits into one pen layer per
  class, named for the class and its ink. Before, only Pillars and the Land
  cover mode could ink by class. One pass after the build does it for every
  mode, from the cell under each stroke, so no builder changed.
  → [Land cover](docs/Land-Cover.md)

## [1.44.0] — 2026-10-01

### Added

- **Command line.** `node scripts/erzberg.js render <heightmap> -o <file>`
  writes SVG, PNG or STL without the panel. A preset, the draw modes and any
  parameter are arguments, and `--stats` prints the plot preflight as JSON. The
  CLI drives the built app in headless Chrome through `window.erzberg`, so its
  files match the UI's. A second renderer in Node would have lost the labels,
  text layers, icons and PNG, which need a browser, and it would drift from the
  UI. → [Command line](docs/CLI.md)
- **`?automation`.** With this query parameter the app reads no stored
  session, skips the opening preset, starts with the panel shut, and installs
  `window.erzberg`. Without it, nothing changes.

## [1.43.0] — 2026-10-01

### Removed

- **Spectrogram.** The relief's spectrum, as ridges or hatched blocks, did not
  earn its place on the sheet next to the other modes. A saved session or preset
  that has it on loads as before, without it. The audio spectrogram is a
  separate feature and is unchanged.

## [1.42.0] — 2026-10-01

Five modes after pictures that were not made from terrain: a line-printer map,
a stem plot, a hair drawing, a spectrogram and a record sleeve of waveforms.
Each draws a value with a mark of its own, and the heightmap supplies the value.

### Added

- **Line Printer** (Marks → Tone). One glyph per character cell, by class of
  elevation or slope, from `·` through `+ x o Θ` to three overprints, as SYMAP
  printed maps. Classes are equal steps or quantiles. The glyphs are strokes in
  the builder, not a font, so a pen draws each in a few passes.
- **Stems** (Marks → Relief). A dotted stem from the mean, middle or lowest
  height to the ground at each cell, with a dot at the tip as its own pen. From
  the side it is a signal about its mean.
- **Hair** (Marks → Tone). A short, seeded random walk that climbs at each cell.
  From the side, the overlap of thousands of hairs is the tone.
- **Spectrogram** (Marks → Line). The relief's spectrum along x: a Hann-windowed
  FFT per window, in log-spaced wavelength bands, as 3D ridges (long waves at
  the back) or as flat blocks hatched by energy. *Whiten* weights each band by
  its frequency. Without it, terrain's roughly 1/f fall leaves every short-wave
  band near zero. It reads one row by default, because the mean of many rows
  averages the variation along x away.
- **Waveform** (Marks → Tone). A column of scanlines read along a line through
  the summit (or the middle), with the short waves of the profile added back to
  the edge. *Direction* turns the line to any angle: 0° reads top to bottom,
  90° left to right. *Place* stands the column upright, lays it as a row, or
  draws it on the ground along the line it reads. *Sides* draws it mirrored or
  one-sided. One plate per peak, side by side, is a record sleeve. The width is
  relative to each line's own range.
- **Contours: Summit and hollow.** A `+` on the highest point and a `−` on the
  lowest, as their own pen. Off by default, so no preset changes.

### Fixed

- **Map Grid scale numbers** get as many decimals as the interval needs. A 5 m
  grid on a sheet over 1 km read 0.01, 0.01, 0.02 for 5, 10 and 15 m, because
  the numbers were rounded to two fixed decimals. They now read 0.005, 0.01,
  0.015.
- **The back bar of a drilled-in mode** said "All 40 marks". It now counts
  the marks on the sheet, 57 today.
- **A shut section's readout ran under its reset button** (for example Water
  Fill, "level 30%"). The header row now keeps room for the button whenever the
  section has one.

## [1.41.0] — 2026-10-01

### Added

- **Map Grid** (Marks → Line). A grid at a round true distance on the ground
  (500 m, 1 km), laid from the south-west corner as a map sheet's is, drawn as
  lines, as crosses at the intersections, or both. *Edge scale* adds the
  sheet's scale round the terrain: a tick at each grid distance on all four
  sides, an outer frame line, and the distances in metres or kilometres, with
  the unit at each corner, in a single-line font a plotter draws in one pass.
  Crosses, scale and numbers are each their own pen. An interval that would
  draw more than 300 lines across is raised to the next round one, and the
  panel says so. It was first built into Crosshatch. It is its own mode
  because Crosshatch is a pattern, stretched to fit and turned to any angle,
  and this is a measurement.
- Crosshatch and Map Grid share the line and cross geometry in `lines.js`.

## [1.40.0] — 2026-10-01

### Added

- **Crosshatch intersections.** A plus sign where the lines cross, as its own
  pen layer ("Crosshatch · Intersections") with its own size, colour, weight
  and dash. *Lines* can be switched off to leave only the crosses, the way
  many maps draw a grid.

### Changed

- **Crosshatch spacing** runs up to the width of the terrain, on a log scale.
  At the top only the lines along the edges are left, a frame round the
  terrain. The old maximum was 100.
- Any slider can now run on a log scale (`InlineSl log`), for ranges that span
  orders of magnitude.

## [1.39.0] — 2026-09-30

Seven new surface layers, and two old ones made honest. All are shader
uniforms or main-thread fields: none of them rebuilds the geometry.

### Added

- **Local Relief** (Surface). The ground minus a blur of itself, in two
  colours. The mountain goes, and what sits on it stays: terraces, benches,
  paths, walls. The standard first look at a LiDAR survey.
- **Curvature Shading** (Surface). Convex ground in one colour, hollows in the
  other, at a chosen scale. The form with no light direction. Curvature was a
  line mode only.
- **Openness** (Surface). Positive minus negative openness, as grey, or as a
  Red Relief Image Map with red in proportion to the true slope. The sky view
  factor was the positive half only, and only as a darkening.
- **Texture Shading** (Surface). Leland Brown's fractional Laplacian of the
  ground, by FFT, which brings out the ridge and gully network at every scale.
  The default order is 0.8: at Brown's 0.5 a mountain range still reads mostly
  as its elevation.
- **Aerial Perspective** (Surface). Low ground fades into haze, as in Imhof's
  Swiss relief maps.
- **Wetness** (Surface). The topographic wetness index as a tint, from a D8
  walk shared with Venation (now in `drainage.js`). Blurred by a cell, because
  D8 runs straight lines across flat ground.
- **Sunlight** (Surface). Hours of direct sun over a year or the Hillshade's
  date, with the shadows of the ridges, as a tint between two colours.

### Changed

- **Slope Shading** reads true degrees, with a *Full at* angle and optional
  bands. It used the normal as drawn, so it moved with the height slider and
  could not say where the ground passes 30°. A plain heightmap takes its pixel
  size and relief in the section, as the draw modes do.
- **Aspect Map** is bivariate: the hue fades to grey as the ground flattens,
  because level ground faces nowhere. A switch turns it back to hue alone.
- **Old plates keep their look.** The preset format is now 3. A preset file,
  embedded plate or saved session from before it opens with *True degrees* and
  *Fade on flat ground* off, which is the old shader branch exactly. Iron Oxide,
  Scarlet Relief and Lunar Survey carry the two switches on disk. Without this,
  Iron Oxide's light scatter of red became a solid slab.

## [1.38.0] — 2026-09-30

Six new draw modes, all first sketched on the Ten More Marks page.

### Added

- **Venation** (Marks → Line). Leaf veins that grow up the wet ground from the
  outlets that drain the most of it, by space colonization. The attractors are
  densest where the wetness index is high, so the veins climb the valley floors
  first. A new node too close to an old one is dropped: without that, a node
  pulled the same way at every step grew in place, and a full raster ran to
  hundreds of thousands of nodes on a few veins.
- **Geodesic Fan** (Marks → Line). Pick a centre. Rays that run straight on
  the ground fan out from it and bend round the mountains, with caustics where
  they cross. *Bend* multiplies the heights, because real ground bends a
  straight line only a little. *Detail* blurs them, because the rays follow
  second derivatives, and on a raw DEM those tangled the rays into loops.
- **Radar** (Marks → Light). The ground as a side-looking radar sees it: range
  ticks, dense on slopes that face the sensor, none in radar shadow. The returns
  are binned in slant range before they become ticks, so foreshortening and
  layover show as brightness. The plate stays in map geometry and draped, like
  every mode.
- **Spines** (Marks → Line). For a stack of levels, the medial axis of the
  ground above each, from an exact Euclidean distance transform. A chamfer
  distance was tried first: its creases drew as long straight false spines.
- **Coral** (Marks → Tone). One closed line grown by differential growth from a
  ring at the summit, folding into a maze on the ground above a level. The fold
  gap halves on steep ground, and the split length follows it; with a fixed
  split length, a steep region stopped growing.
- **Glacier** (Marks → Line). Ice above a snowline on ground not too steep to
  hold it, in three pens as on the Swiss map: the ice edge and blue contours on
  the ice, crevasses across the fall line of steep ice, and moraine rings along
  the edge. The panel shows the share of the ground under ice and the snowline
  in metres.

## [1.37.0] — 2026-09-30

Two new draw modes: the wind over the ground, and the rockfall hazard map.

### Added

- **Wind** (Marks → Line). Streamlines of one wind from a bearing. The air
  turns along a slope instead of going straight up it, the lines crowd over
  the crests where wind is fastest, and the pen lifts in the lee of a steep face.
  Flow Lines follow the fall of the ground and never cross a ridge. Wind
  crosses every ridge, so the two read as different maps of the same ground.
  The turn is capped so that no line turns back, and the slope is in true
  metres, so a setting means the same on any raster. The speed comes from the
  landform: fast on ground that stands above its surroundings, slow in hollows.
  A height above sea level crowded a whole high plateau. *Eddies* (on by
  default) draws curls in the lee. The first version left a bare gap there,
  and it read as a fault in the drawing. *Arrows* and *Streaks* show which way
  the air goes: a plain line has no front and back. Streaks are dashes with
  heads, longer where the air is faster, as on a weather map.
- **Runout** (Marks → Momentum). Where falling rock stops. Paths start in the
  ground steeper than *Release* (40°) and walk down the fall line. A path stops
  where the line back up to its start is flatter than *Reach* (32°), the
  Fahrböschung of Alpine hazard maps, so a higher start runs farther. Each stop
  is a tick across the fall line, and the ticks form a front at the foot of each
  wall. On flat ground a block keeps its heading, because the reach angle and
  not the slope stops it. Paths that join in a gully draw it once. The release
  zones are a second pen, outlined and hatched. The panel shows the number of
  paths and the longest run in metres.

### Changed

- Slope Classes and Runout share one slope calculation in true metres.

## [1.36.0] — 2026-09-29

Three new draw modes from the conventions of real maps: the summit board, the
geological map and the avalanche map.

### Added

- **Panorama** (Marks → Light). Pick an eye on the terrain. Each ridge that
  hides the ground behind it, seen from there, is drawn where it lies, and the
  farthest ground seen in each direction is the skyline, as a second, heavier
  pen. With the camera low behind the eye the ridges stack as on a summit
  board. The flat 360° board itself would be a second kind of output beside
  the 3D scene, so the ridges are draped instead and every mask, pen layer and
  export works as for any other mode. *Min. depth* drops the small bumps: a
  ridge draws only if the ground it hides runs on that far.
- **Bedding** (Marks → Line). Where tilted layers of rock crop out, for a dip
  and a dip direction. At a dip of 0 the lines are contours. Where a layer
  crosses a valley its line bends into a V, as on a geological map. Every Nth
  bed can be a marker bed in its own colour and pen. Dip and distance are true
  metres, so the height exaggeration does not change the angle.
- **Slope Classes** (Marks → Tone). The avalanche map's bands, 30–35°, 35–40°
  and over 40°, hatched sparse, dense and crossed. Each band is its own pen
  layer, named for its degrees, and the panel shows how much of the ground is
  in each. The bounds can move.
- The randomiser can roll Bedding's dip, direction and bed count.

## [1.35.0] — 2026-09-29

Masks from level, one way to work in both editors, and the Section mode removed.

### Added

- **Masks from level** (Mask Studio → Level). A mask of the ground between two
  heights, in metres when the GeoTIFF gives them. The wash previews the result
  live while the From and To sliders move. *Smooth* blurs the heights first, so
  the edge follows the landform and not the noise in the data.
- **Combine** for the Level and Features tools: Replace, Add, Subtract or
  Intersect with the mask, then *Apply to mask*. *Done* and `Esc` also keep
  a preview that is on screen, as one undoable step.
- **Undo in the Mask Studio.** `⌘Z` and `⇧⌘Z`, or the Undo and Redo buttons,
  step through the last ten strokes, shapes and applied regions. Before, a mask
  change could not be undone.
- **Tool keys in Edit Mode:** `C` Crop, `O` Ellipse, `L` Lasso, `P` Polygon,
  `F` Features.
- **Undo in Edit Mode.** `⌘Z` and `⇧⌘Z`, or the Undo and Redo buttons, step
  through changes to the clip. Before, Cancel was the only way back.
- **A Features tool in Edit Mode**, as in the Mask Studio. The outline shows on
  the raster while you pick features, before *Clip to this*.
- The `?` card lists the Edit Mode tool keys and the Mask Studio's keys.
- **Shift draws a circle** with the Mask Studio's Ellipse, as in Edit Mode.

### Changed

- **A mask from features moved into the Mask Studio** (Features tool), with the
  same live preview as Level. The Masks section keeps the list, *+ Draw a mask*
  and *Import…*.
- **Edit Mode and the Mask Studio look and work alike.** One glyph per tool
  across both. Each panel shows only the active tool's controls: in Edit Mode
  the crop fields appear for Crop alone. Both panels show the same Backdrop
  block, with the imagery line and the exposure controls, and a History row.
  The hint bars use the same words. The Studio's subtitle is now "Make a
  stencil", and *Apply to mask* stays grey until there is something to apply.
- In the Studio, `⌘R` and other chords no longer also switch the tool.

### Fixed

- **App shortcuts fired inside the Mask Studio.** `E` switched the eraser and
  also opened Edit Mode over the Studio, and `1`–`5` exported the hidden
  terrain. The Studio now owns the keyboard, as Edit Mode does.

### Removed

- **The Section draw mode.** A level mask with any mode does the same job with
  more control. Presets and sessions that used it load without it. Forty draw
  modes remain.

## [1.34.0] — 2026-09-28

Inks exactly as picked.

### Added

- **Inks as picked** (Surface → Terrain Style). Lines and areas are drawn in
  exactly the colour picked, as its swatch shows it, and the SVG writes that
  colour to each pen layer. Off, as before, inks pass through the viewport's
  filmic tone curve and come out lighter: a land cover class of `#9650a0` drew
  as `#ceaacf`. Off by default, so every preset keeps its look.

## [1.33.1] — 2026-09-28

### Fixed

- **The scale bar and north arrow did not appear** after they were switched
  on, and the panel said "No georeference", until the camera moved. They are
  measured in a frame, and under on-demand rendering nothing asked for one:
  react-three-fiber 9.8.0 drew a frame on the re-render anyway, and 9.8.1,
  updated in v1.33.0, does not. The scene now asks for a frame itself when the
  marks are switched on or the raster under them changes.

## [1.33.0] — 2026-09-28

A review of the whole tool: two fixes it found, one it did not expect, class
inks and presets for the newer modes, and the two largest files taken apart.

### Added

- **Class inks for land cover.** Every class swatch in the Land Cover section
  can be changed, or a palette dealt in class order: Distinct (colour-blind
  safe), Earth or Riso. *Plate* goes back to the plate's own colours. Modes,
  the legend and the SVG pen names all follow.
- **Nine new presets** that show the newer modes: One Stroke, Winter Afternoon,
  Scree Net, Hut Walk, Lookout, Truchet Weave, Lehmann, Sun Year, Catchments.
  65 presets in all.
- **A smoke test for every draw mode.** Each mode alone on the sample plate
  must draw, reach the SVG as its own pen layer, and raise no error. Plus a
  browser test for the terrain pick.

### Fixed

- **Presets could leave modes on.** A preset was laid over the current look, so
  a mode it did not mention stayed as it was. Every preset saved before a mode
  existed left that mode drawing. A preset now lays over the defaults.
- **Anaglyph areas.** Filled areas (Indexed, Mineral, Land cover, Watershed)
  kept their own colours in both eyes, in the viewport and in the SVG, so the
  glasses could not separate them. They now take each eye's ink, with their
  tone as its weight.
- **Valleys drew almost nothing** at their defaults: 10 marks on the sample
  plate. The default threshold is now 0.2, the slider stops at 1, and each tick
  lies along the valley instead of along x.

### Changed

- `geometryBuilders.js` is split into one module per builder family under
  `src/utils/builders/`. Output is identical for every mode.
- The forty mode sections moved out of `Sidebar.jsx` into
  `panel/ModeSections.jsx`.
- Edit Mode and Mask Studio load on first use. three.js and React are their
  own chunks, so a returning visitor downloads only the app after a deploy.
- Patch updates: three 0.186.1, drei 10.7.9, fiber 9.8.1, vite 8.3.1, vitest
  5.0.2.

## [1.32.0] — 2026-09-28

One pen per land cover class for Pillars.

### Added

- **Pillars: one pen layer per land cover class.** With Cover class or Cover
  plate ink, each class gets its own layer, and its own pen layer in the SVG,
  named for the class and its colour (`Pillars · Forest #228833`). The upper
  half gets its own set. Line style ink stays one layer.

## [1.31.0] — 2026-09-28

Pillars as a box: a second half above the ground with its own pen, land cover
inks, and near pillars that finally stand in front of far ones.

### Added

- **Pillars: above the ground.** Each pillar can also run from the ground up to
  a ceiling at the highest point, plus an optional extra height. With both
  halves the pillars fill a box, and a Gap opens a seam that follows the
  terrain through it. The upper half is its own layer and pen, with its own
  colour, weight, opacity, dash and hypsometric tint.
- **Pillars: land cover ink.** Each half can take the colour of its land cover
  class, or of the cover plate's imagery at its cell.

- **Pillars: occlusion width.** Optional depth-only walls around each pillar,
  from none (0, the default) to a solid block (1), so the pillars can hide the
  lines and ground behind them.

### Fixed

- **Far pillars covered near ones.** Lines draw without depth, so the order
  they are emitted in decides which one is on top. Pillars are emitted row by
  row, so seen from behind (away from the front ± 45°), the far rows were drawn
  last and painted over the near ones, in the viewport and in the PNG. It
  showed with more than one ink, such as land cover classes. Pillar lines now
  write depth and test against it, so the nearer line wins.

### Changed

- The Occ. Dist slider (occlusion bias) now goes to 200, up from 50.

## [1.30.0] — 2026-09-26

Tiles that follow the slope, the ground you can see, and the fastest way up.

### Added

- **Truchet.** Quarter-arc tiles turned by the slope, so the arcs link into
  chains that run downhill, across the slope, or at random. Flat ground stays
  blank.
- **Viewshed.** Hatches the ground you can see from one point, or the ground
  hidden from it, and traces its edge. Pick the eye on the terrain and set its
  height. The heights are real metres on a GeoTIFF, and the Earth's curvature
  is included. The panel shows how much of the ground is in view.
- **Route.** The fastest walk between two picked points, by Tobler's hiking
  function. The panel shows the walking time, the distance and the climb.

### Fixed

- Isochrones could cross a wall one cell thick with a knight's move. A move
  now has to pass the two cells it crosses.
- The start cross of Isochrones sank into steep ground. It is now draped.

## [1.29.0] — 2026-09-26

Rings of walking time, and fills a pen can draw.

### Added

- **Isochrones.** Lines of equal walking time from one point, by Tobler's
  hiking function over the terrain. Uphill and downhill differ, so the rings can
  show the time from a point or the time back to it. Ground that is too steep to
  walk is a wall. On a georeferenced GeoTIFF the minutes are real. Pick the
  start with one click on the terrain.
- **Hatched fills in the SVG.** Indexed, Mineral, Land cover and Watershed can
  export their areas as hatch strokes instead of fills, so a pen plotter draws
  the tone. The pitch is set in millimetres on paper. Darker inks are hatched
  denser, the darkest are cross-hatched, and each ink keeps its own pen layer.

### Changed

- Preflight now counts the outlines of filled areas, which it skipped before.
- Sun Hours and Isochrones share one level-set tracer. Sun Hours output is
  unchanged.

## [1.28.0] — 2026-09-26

Three new marks and two new ways to draw old ones: one unbroken line, hatching
that knows where the shadow falls, and a net as rough as the ground.

### Added

- **Single Line.** The whole plate as one unbroken stroke: a weighted stipple
  joined by a travelling-salesman tour (nearest neighbour, then 2-opt). The line
  does not cross itself. One pen-down for a plotter.
- **Shadow Hatch.** Cross-hatching only where the sun cannot reach. The mask is
  the Sun Hours shadow sweep, so valleys under a ridge are hatched too. An
  optional outline draws the shadow edge.
- **Roughness Mesh.** A Delaunay or Voronoi net whose points follow the Terrain
  Ruggedness Index. Scree and crags get small facets, meadows get large ones.
  Triangulation by `delaunator` (ISC).
- **Hachure: Lehmann style.** Downslope strokes confined to contour bands,
  denser on steep ground.
- **Stream Network: weight by flow.** Channels are drawn in more parallel passes
  as more ground drains through them.

## [1.27.0] — 2026-09-25

The panel wears the brand: iron, paper and ore, in the dark and now in the
light. And an anaglyph SVG finally reads through the glasses.

### Changed

- **Ore and Paper.** The panel now wears the brand's own colours instead of
  Tailwind grey and blue: iron `#151412`, slag `#221F1C`, paper `#F0EBE3`,
  taupe `#9A8F85`, and ore `#E8823A` as the one accent. Ore means *on*: a lit
  section, a stage badge, a selected choice, a slider's filled track. Blue and
  green are retired. Text on ore is ink, because white on ore is 2.7 : 1.
  Warnings move to brass, so they cannot read as "on". Nothing moved: every
  control is where it was.
- **Type.** Overpass for the panel's words and Overpass Mono for every number,
  both self-hosted (61 kB). Section, stage and sub-section labels are in
  sentence case instead of tracked capitals. The standing line reads
  "2 marks, 2 inks".
- Hovered mark tiles no longer lift. Hover changes the border only.

### Fixed

- **An anaglyph SVG looked like a faint grey drawing.** Both eyes were in the
  file, but each was written in its tone-mapped screen colour (`#ff2020` became
  a salmon `#f37870`, which the red filter leaks), and the second eye was
  painted over the first instead of combining with it. The eyes are now
  written in their pure filter inks and combine as they do on screen: multiplied
  on paper, screened on a dark ground. Stipple dots take the eye ink too, and
  the background gradient, particles and flock are no longer dropped from an
  anaglyph export.

### Added

- **Light mode.** The toggle in the panel head switches between dark and light,
  and the choice is remembered. The palettes live in `utils/theme.js`. The DOM
  reads them as custom properties, and canvases read `HEX`, which changes in
  place with the theme. The light ore is deeper (`#C8641F`) so a fill clears
  3 : 1 against near-white.

## [1.26.0] — 2026-09-25

A finishing pass on how the panel looks and answers, with nothing moved, and a
dotted line style that draws dots.

### Changed

- **A finishing pass on the panel's look.** Nothing moved. Every control is where
  it was and does what it did.
  - Sliders fill their track up to the value, with a white thumb that grows on
    hover and press.
  - Segmented choices are one well with the chosen option raised in it. Sixteen
    hand-built rows now share one primitive, `SegGroup`.
  - Switches slide with one easing curve and show a focus ring.
  - Section headers use a drawn chevron and lighter tracking.
  - Buttons, tabs and tiles respond to hover and press.
  - Floating chrome over the viewport (the hint, the toast, the computing pill,
    the loading card and the Fit bars) shares one frosted material.
  - Motion stays off under `prefers-reduced-motion`.
- The mark sheet's three columns are equal. Long names such as *Rock & Scree*
  used to widen their column past the panel edge.
- Mark tiles name their mode in normal case, so every name fits.

### Added

- **A real dotted line.** *Dotted* now draws round dots whose diameter is the
  line weight, spaced so a gap stays at any weight. The style that was called
  dotted — short dashes — keeps its look under the name *short*, beside
  *long*. Its stored value is still `dotted`, so presets, OSM path defaults and
  Fall Line's run-in look exactly as before; the new style is stored as `dots`.
  - Builders emit segments in scan order, so the dots walk each stroke end to
    end after `utils/chainSegments.js` joins the pieces by shared endpoints.
    Without that, every grid cell restarted the pattern.
  - The SVG writes each dot as a filled `<circle>`, the way Stipple does.
- `/` focuses *Find a control*, and the field shows the key. Esc clears it, then
  leaves it.

## [1.25.0] — 2026-09-25

A cleanup release. The Mask Studio cursor keeps up with the pointer again, Edit
Mode and the Studio draw the same ground, rebuilds cost the main thread about
half of what they did, and the docs are a third of their old length.

### Changed

- **Edit Mode and the Mask Studio share one backdrop.** Edit Mode showed the
  height as grey. The Studio showed a shaded relief or the satellite scene, at
  full source resolution with no cap. Both now draw from
  `utils/rasterBackdrop.js`, capped at 2048 px, and offer the same choice: Auto,
  Sat, Relief or Height. The choice is shared between the two views.
- The preset *Moss & Granite* is now *Moss and Granite*.

### Fixed

- **The Mask Studio cursor lagged.** In brush mode the cursor is the brush ring
  drawn on the canvas, and every pointer move, hover included, rebuilt the mask
  wash from the whole plane: a new raster-sized canvas, a full loop and an
  upload. On a 3804 × 2558 raster that was about 20 ms and 39 MB per move. The
  wash is now one cached canvas, and a stroke repaints only the brush's
  bounding box. Redraws are batched to one per frame, and the ring is a DOM
  circle moved by a transform, so a hover does no canvas work at all.
- **The session was read on every render.** `useRef(loadSession(…))` evaluates
  its argument each time App renders, so every slider step and orbit sync parsed
  `localStorage` and stringified all defaults. It is now lazy state and runs once.

### Performance

- **Bounding spheres come from the worker.** three.js computed a sphere over
  every vertex on the main thread for the first frustum test after each rebuild,
  and `LineSegmentsGeometry.setPositions` computed a box and a sphere eagerly. The
  worker now measures one sphere per mesh (`sphereOf`) and the main thread sets
  it directly. Main-thread busy time for a 40-step Jitter drag on a production
  build fell from about 690 ms to about 325 ms.

### Removed

- `StatsOverlay`, `modeKeys`, `cacheIconGeometry`, `sourceVertexCount`,
  `visibleVectorLayers`, `isFeatureHidden` and `rasterAcceptsVectors`: nothing
  called them.
- `autoprefixer` and `postcss`: Tailwind 4 runs through its Vite plugin.

### Documentation

- The README and every guide in `docs/` are about a third of their old length.
  The design history they retold stays in this changelog.
- `docs/Draw-Modes.md`: Shadow Line and Sun Hours pointed at each other's
  section numbers.
- `docs/Murmurations.md`: the shadow direction used the light vector from
  before v1.14.0.
- `docs/Architecture.md`: the session also stores text layers.

## [1.24.0] — 2026-09-24

A brief arrived describing erzberg as "limited to local GeoTIFF/DEM files that
the user has to source, crop, and project manually", and proposing a global data
gateway. Three quarters of that gateway shipped in 1.13.0 and 1.19.0. What was
missing was never the fetching: it was **the box**. You could not see the extent
you were about to ask for, and you learned what resolution you had bought after
the download.

### Added

- **A window you draw the box on.** Picking a search result now aims an extent
  rather than fetching one. A map of the surrounding ground appears under the
  search field with the selection drawn on it — drag the middle to move, drag a
  corner to resize, *Wider* and *Closer* zoom the window, and *Fetch this
  ground* downloads exactly the box you placed.

  **The preview is not a basemap, and that is the load-bearing decision.** An
  OpenStreetMap raster basemap is the obvious choice and is wrong three times
  over: it is a fourth network service and the first one that fetches while you
  *pan* rather than when you press something, which is the promise
  `tests/no-third-party.spec.js` exists to keep; it puts this app inside
  OpenStreetMap's tile usage policy, which asks that heavy use go elsewhere; and
  it shows roads and labels when the question on screen is *where is the ground
  interesting*. `utils/extentPreview.js` draws the window from the same terrarium
  tiles the fetch itself uses. No new host, no new CORS question, no new policy —
  and the map is literally the dataset you are about to download, so it cannot
  lie about coverage. It costs labels, which for a tool whose subject is relief
  is the right way to pay.

- **What the box costs, stated before you pay it.** Zoom, tiles against the
  budget, the raster in pixels, and the ground each pixel covers.
  `zoomForExtent` and `tileRange` computed every one of those inside `fetchDem`,
  one line before the download began, and threw the answer away. `describeFetch`
  is that arithmetic hoisted out, and deliberately the same function the fetch
  then runs — a readout derived separately is one that will eventually disagree
  with what arrives.

  It makes one thing legible that was always true and always invisible: **a
  smaller box is not a smaller file, it is a sharper one.** The zoom is always
  the finest that fits the budget, so shrinking the box spends the same 36 tiles
  on less ground. Measured on one drag: 931 × 937 at 13 m/px became
  1 230 × 821 at 6.4 m/px.

- **An `Extent` section in Source, which says what the plate is made of.** The
  place, the degrees unprojected back out of the raster, the size, the
  projection, the metres per pixel — then one row per layer with its state and
  its provenance. The elevation row names the survey the tile host reported
  rather than a fixed credit line, and the rows that hold nothing name the
  section that would fill them.

  It reads and never writes. Moving the extent and having imagery and vectors
  follow is a real feature with real consequences — a moved extent has to
  invalidate or re-align two datasets currently independent of the raster — and
  saying out loud what is already true is a different change. The land cover row
  is the honest one: that plate can never be a button, because its bucket sends
  no `access-control-*` header, and a user staring at a missing button would
  never guess it.

  One new piece of state was needed. `terrainProvenance` is set by both loaders,
  because a GeoTIFF knew its file name and a fetched DEM knew its surveys, and
  both were discarded the moment the raster landed.

- **Masks can be copied.** A **⧉** beside *Edit* duplicates one and drops the
  copy under the mask it came from — a duplicate is nearly always a variation on
  its neighbour, and a list of thirty-two would otherwise make you scroll to
  find what you just made. The pixels are copied rather than shared, because two
  masks pointing at one `Uint8Array` look correct in the list and stay correct
  until the Studio paints into either of them. The copy takes the next colour in
  the run rather than its source's, since colour is how two masks are told apart
  while drawing.

### Changed

- **Shadows and Highlights can no longer cross.** They are the two ends of one
  range. `buildTerrain` already survived a crossed pair — it divides by
  `max(1e-6, wp − bp)` — but surviving is not the same as being usable: past the
  crossing every cell clamps to one end, the plate goes flat, and no control says
  why. Set Shadows to 40 and the floor under Highlights is 41.

  Held two ways on purpose. The sliders' own bounds move, so the limit is
  something felt at the end of the track rather than a value that snaps back
  under the thumb; and both writes clamp, because the histogram's handles are a
  second way in and a restored session is a third.

- **Relief SingleLine Pendot is the default face for lettering.** It was
  designed for a pen, where HersheySans1 was digitised from a 1960s plotter
  table.

  The two places take it differently, and the difference is deliberate. A **text
  overlay** opens on it with single-line *on*, so a new text letters as strokes:
  an outline face plots the edge of every glyph, so the pen goes round twice and
  the counters fill in at small sizes. **Vector layer labels** get it as the
  face waiting behind the toggle, with single-line left *off* — turning it on by
  default would change every exported plate rather than a picker's opening
  value, since labels would leave the SVG as polylines instead of editable
  `<text>` and the Fill control would withdraw. That is a decision about what a
  plate is, not about a default. Contour labels are untouched.

- **The mask Studio is opened by a button called `Edit`, not `Paint`.** The
  Studio erases, fills, inverts, imports and crops as well as painting, so naming
  it after one of its tools undersold the panel and misdescribed what the button
  does to a mask that already has pixels. The test handle moved with it, to
  `mask-edit-*` rather than `edit-*`, because `edit-panel` and `edit-tool-*`
  already belong to Edit Mode and two editors sharing a prefix is a trap for the
  next spec.

### Fixed

- **A drag on the extent box moved it by the wrong amount.** The overlay is an
  SVG whose viewBox is stretched to whatever width the panel gives it, so a raw
  `clientX − left` is in CSS pixels while the box is in viewBox units. The
  handles were reachable and the drag was wrong, which is the worst shape a bug
  can take: it looks like it works.

### Tests

- `tests/levels.spec.js` (light) holds the pair apart in both directions.
- `masks.spec.js` paints before copying, so "pixels and all" is a real claim,
  and checks a second copy does not collide with the first.
- `text.spec.js` gained a second test for the stroke face, and the `<text>` test
  now states which face it exercises rather than leaning on a default.
- `terrain-fetch.spec.js` covers the drawn box, the plan that follows it, and
  the extent readout — including that a PNG heightmap reports no position rather
  than a fabricated one.

## [1.23.0] — 2026-09-23

1.22.0 said React 19 was "a migration of its own, not a version bump". This is
that migration, and it needed no application code at all. What it did turn up is
a cost that had been on the camera's path for a long time, hidden by a
development build that was fast enough to hide it.

### Changed — behind the panel

- **React 19, and the three libraries that had to move with it.** `react` and
  `react-dom` 18.3.1 → 19.3.0, `@react-three/fiber` 8.18.0 → 9.8.0,
  `@react-three/drei` 9.122.0 → 10.7.8, `three` 0.184.0 → 0.186.0, `vitest`
  4.1.11 → 5.0.1, and the React 19 types. Every direct dependency now sits on
  its latest release. No vulnerabilities.

  `@react-three/fiber@8` pinned `react >=18 <19`, which is why all four had to
  land in one commit. Not one source file needed a change for the upgrade. Of
  341 tests, 340 passed untouched; the one failure was a ceiling inside
  `render-perf.spec.js` itself, and it is re-recorded below.

  The counts that decide whether a renderer upgrade cost anything are identical
  to the sample: **12 draw calls and 2 618 928 triangles** for the opening
  plate, **24 and 9 108 010** with three mark layers on. Those are facts about
  what the library submitted rather than about this GPU, so they reproduce
  anywhere. Nothing stopped batching, and drei 10 added no render pass.

- **The development server is about 20% slower, and that is React's own dev
  build.** The same scene holds 241 frames in four seconds in production and
  204 on `npm run dev`. A CPU profile over a 5 s auto-rotate puts 956 ms of
  5 130 ms inside `jsxDEV`, the development JSX runtime React 19 gave
  owner-stack tracking. A production bundle does not contain it. This is a
  slower `npm run dev`, not a slower app.

- **`stats-gl` and `fflate` each resolve to two copies in `node_modules`, and
  neither second copy ships.** `stats-gl` declares `three: "*"` as a dependency
  rather than a peer, so it carries its own `three@0.170.0`. A source-map read
  of the built bundle lists one `three`, and neither `stats-gl` nor `fflate` at
  all. Recorded because a second `three` is exactly the kind of duplicate that
  breaks `instanceof` if it ever does reach a bundle.

### Removed

- **`three-mesh-bvh` is no longer a direct dependency.** It arrived with the
  water simulation and outlived it. Nothing under `src/`, `tests/`, `scripts/`
  or any config imports `mesh-bvh`, `MeshBVH`, `boundsTree`,
  `acceleratedRaycast` or `StaticGeometryGenerator`, and the built bundle never
  contained it. drei keeps its own `three-mesh-bvh@0.8.3` for `<Bvh>`, which is
  drei's business and reaches nothing here. The bundle is unchanged by the
  removal — the same 19 packages before and after — and the notice file lists
  71 packages rather than 72.

### Fixed

- **An orbit re-derived every panel section about seven times a second.**
  `paramsForSection` is a pure function of a fixed section list and a
  module-level key array, so its answer never changes. It was rebuilt on every
  call, and `modifiedSections` calls it once per section.

  That put it on the camera's path. An orbit writes tilt, rotation and zoom into
  `view` at the throttled sync rate, and the Sidebar's `modified` memo depends on
  `view`. For a mark section the inner loop tests every parameter key against
  every mode suffix to find the longest match — about 172 × 34 string
  comparisons, fifty-odd times a second.

  A `WeakMap` keyed on the key array fixes it. Both functions are now absent
  from the profile. In production the worst frame in four seconds fell from
  **37.1 ms to 17.9 ms** and p95 from **28.1 ms to 17.6 ms**, so every frame
  lands inside the 16.7 ms budget. The gain is not React's. React 19's
  development build is only what made the cost visible.

- **The notice file credited four MIT packages to the wrong copyright holder.**
  Six packages in the production closure declare a licence and ship no copy of
  it, so `scripts/licenses.js` borrows the text from a sibling that declares the
  same SPDX id. It preferred the longest candidate, on the reasoning that a
  package appending its own copyright line is a worse source than one that ships
  the licence plain — but an MIT file is a title, a copyright line, then the
  grant, so the longest candidate is precisely the one that names its own
  holder. `dist/THIRD-PARTY-NOTICES.txt` therefore printed, under
  `@react-three/fiber` by Paul Henschel:

      Copyright (c) 2010-2012 Tween.js authors.

  A file whose whole job is correct attribution asserted the wrong holder.

  What is canonical about a licence is its terms, and the copyright line is the
  one part that never transfers. The header block is now stripped of copyright
  lines before the text is borrowed or compared, so the winner is the fullest
  statement of the terms rather than the one with the most attribution attached.
  Ten lines covers the whole header of MIT, BSD and ISC and stops well short of
  the Apache-2.0 appendix, whose `Copyright [yyyy] [name of copyright owner]` is
  an instructional template and stays. Verified: all 215 lines of Apache-2.0
  still reach `lerc`, and no borrowed block carries another package's copyright.

- **Two lint warnings, both real.** The surface material's uniform effect read
  `imageryTex` and did not declare it — harmless only because `p` is a fresh
  object every render and the effect therefore always re-ran. And `MiniBtn`
  moved from `panel/FeaturePicker.jsx` to `panel/ui.jsx`: a module that exports
  a hook and declares a component cannot be hot-reloaded, and the panel's other
  small buttons were already there. `npm run lint` is now silent.

### Changed — the suite

- **`render-perf.spec.js` bounds each build on its own terms.** It measures
  whatever `playwright.config.js` started, which is the development server, and
  a single frame-time ceiling cannot cover two builds that differ four-fold. It
  now detects which one answered — a vite dev server injects its own client
  shim — and asserts 33 ms for production against 120 ms for a dev server. Every
  run prints which build it measured.

  Its baseline block is re-recorded for the new stack, in two columns, with the
  three draw-call and triangle counts left in one because they do not have a
  second.

## [1.22.0] — 2026-09-22

The rail gave the panel seven destinations. This fills them in: six sections
move to the pane they belong in, one section that was doing two jobs splits in
two, and the mark sheet gains the six families that were always in the marks.

A heading level inside a pane was built and taken out again before release —
three headings in Terrain, two in Frame. A pane is already one screen, and a
second level inside it read as structure where there was only a list.

### Added

- **A Presets slot on the rail**, above the pipeline and set apart by a heavier
  rule. It writes style, particles and view in one act, so it belongs to every
  pane downstream and to none of them. It sat in Source only because the load
  block did. Numbered with a lozenge rather than a digit, because a digit in the
  pipeline's own column would claim it was a step, and abbreviated `PRST`
  because the rail has about 29 px once the badge lane is taken out.

  It opens expanded, which it could not afford when 2 346 px of thumbnails sat
  between it and the other fifty-nine sections. Nothing shares its pane now.

- **Six families on the mark sheet.** Line, Tone, Relief, Plate, Light and
  Momentum, each with its own count. The families were always in the marks and
  nothing said so: Fall Line, Berms, Air and Race Line are one idea, and they
  sat among thirty-three unrelated neighbours. Stated in `panel/markFamilies.js`
  — the fifth index over the panel and the only one that is a judgement rather
  than a fact, so a unit suite holds it to covering every mark exactly once.

- **A `Paper` section**, the half of `View` that was about the page.

### Changed

- **`View` split, and `Camera` absorbed its other half.** Fourteen controls
  covered two subjects: tilt, zoom, rotation, auto-rotate and supersampling aim
  the camera, while the paper frame, ratio, format, scale, offsets and margin
  describe the sheet. Orthographic, focal length and pan were in a separate
  `Camera` section four rows below, so framing a shot meant working in two
  places that were never adjacent. Camera is open at defaults, as `View` was;
  Paper is shut, because a sheet is not what you reach for first.

- **Satellite moved from Source to Surface, and Texture from Overlay to
  Surface.** Both composite inside the surface shader, one line apart: the
  satellite drape mixes into the ground's own colour, and a texture mixes on top
  of that, both under every draw mode. Overlay is now what its name says —
  separate geometry drawn after the surface finishes, which is Vector Layers,
  Text and Particles.

  Satellite had three controls that fetch a scene and six that paint it. A drape
  is a surface treatment, whatever fetched it.

- **Masks and Land Cover moved into Terrain.** Neither is elevation. Every draw
  mode reads them to decide where it draws, which is the ground's description
  rather than its shape.

- **Terrain reads in working order**: Fetch, Shape, Levels, Masks, Land Cover,
  Hydraulic Erosion, Soundscapes. Shape and Levels open at defaults, because
  they are the raster's own conditioning and a black point means little without
  the histogram beside it.

- **Three things are renamed.** *Source* is called **Terrain**, which is what it
  holds. The *Terrain* section inside it is **Shape** — resolution, elevation
  scale, blur, jitter and the two cuts all change the shape of the ground before
  anything draws it. And *Fetch Terrain* is **Fetch**, because the stage already
  supplies the noun. `dem`, `terrain` and `fetch` are all search words on it, so
  the filter finds it however you think of it.

  The error message that names it followed: *"Satellite imagery needs a
  georeferenced raster — a GeoTIFF, or one from Terrain → Fetch."* A bare "or
  Fetch" would have read as a verb.

### Added — behind the panel

- **CI runs the checks.** `deploy.yml` built `main` and published it, and never
  ran lint or a test — a push that compiled was a push that shipped. v1.20.0
  went out with five spec files red and stayed that way through a release,
  because nothing but a person running the suite by hand was ever going to
  notice.

  `check.yml` runs lint, the unit suite and the build on every push and pull
  request. It takes seconds, and it covers what goes wrong quietly: the panel's
  indexes agreeing with each other and with the panel's own source, every mark
  having a family, and no spec reaching a control in a pane it never opens.

  The end-to-end suite stays out of it. It drives a real browser against real
  WebGL, serially, and takes about an hour and a half — that is not a per-push
  gate.

### Changed — behind the panel

- **Fourteen dependencies updated**, none of them breaking: Playwright 1.59 →
  1.63, Vite 8.0 → 8.3, ESLint 10.8 → 10.11, Tailwind 4.2 → 4.3,
  `three-mesh-bvh` 0.9.9 → 0.9.15, plus zustand, PostCSS, autoprefixer and the
  React 18 types. No vulnerabilities. The declared floors in `package.json` were
  raised to match, because a lockfile that pins 1.63 beside a range that still
  says `^1.59.1` tells the next person nothing about what was tested.

  React 19 is deliberately not among them. `@react-three/fiber@8` pins
  `react >=18 <19`, so React 19 means fiber 9 and drei 10 in the same commit —
  a migration of its own, not a version bump.

- **`Sidebar.jsx` lost a third of its length**, 5 004 lines to 3 733. What came
  out was never sections: seven components behind Vector Layers went to
  `panel/VectorLayersPanel.jsx`, and `ModeStyleOverride` took its two mask rows
  to a file of its own. Nothing was rewritten — every one already took props and
  closed over nothing, so this is a move.

  `ModeStyleOverride` earned the file: thirty-four mode sections render it and
  so does every vector layer. It lived in `Sidebar.jsx` because that is where
  its first caller was.

### Fixed

- **Every spec that calls `resetToDefaults` was timing out.** The shared helper
  collapsed the Presets grid — a step that existed because 56 tiles added some
  3 000 px to the panel and specs reach controls at measured coordinates. With
  Presets in a pane of its own that height is gone, but the helper still clicked
  the header, now in a pane nobody had selected: hidden, unclickable, sixty
  seconds of timeout on nearly every spec in the project.

  The step is gone, and the guard that watches for this now reads `helpers.js`
  alongside the specs. A shared helper must open what it touches, and when one
  does not, it fails the whole suite rather than one test.

- **The performance benchmark measured five things and asserted one.** Four
  numbers were printed and thrown away, so anything short of a ten-second reset
  shipped in silence. All five have ceilings now, with the measured baselines
  recorded beside them — a smoke gate rather than a budget, and the comment says
  so. It catches "this became unusable", not "this got 30% slower".

  Running it also showed it had been failing since the stage rail: it reaches
  the rotation slider by `aria-label`, and Rotation is in Frame. So the guard
  that watches for this now reads `aria-label` as well as test ids, for labels
  unique to one section — `Opacity` and `Size` appear in a dozen places and name
  no single pane. That found two more specs reaching a pane they never selected.

- **The scale bar and the orientation gizmo shared a corner.** `SheetMarks` is
  ink — it draws at the frame's bottom-left and it reaches an export — and the
  gizmo sits 72 px into the same corner. The gizmo is chrome, so it stands down
  for the sheet marks, exactly as it already stood down for a recording. The
  north arrow does its job anyway, and more precisely: true north rather than
  the world axes.

- **The style link under the load block jumped to the wrong pane.** It moved the
  panel to Ground while Presets had moved to a slot of its own, so the scroll
  aimed at a section that was not on screen.

- **Five spec files had been failing since v1.20.0.** `areas`, `land-cover`,
  `mask-from-features`, `masks` and `vector` reach the export buttons by test id
  rather than through a section, so the grep that scoped the v1.20.0 migration
  never saw them. They are green, and the guesswork is replaced: a check reads
  the test id → section map out of `Sidebar.jsx`, joins it to `stages.js`, and
  reports any spec that touches a control in a pane it never selects.

## [1.20.0] — 2026-09-22

### Added

- **A stage rail.** Six tabs down the panel's edge — Source, Surface, Marks,
  Overlay, Frame, Output — and the body shows one of them at a time. The six
  stages already put the pipeline's order on screen; what they could not fix was
  its proportion. Marks is 35 of the 60 sections, so every trip from Terrain to
  Export crossed about 1 500 px of draw modes. The rail does not shorten Marks.
  It stops the other five stages paying for it: Source is about 290 px, Surface
  180, Overlay 145, Frame 180, and Output is two sections.

  A tab carries a green count of the sections switched on inside it, read off
  the same state the green dots are, because a pane you cannot see is a pane
  whose dots you cannot count. A stage doing nothing carries no badge at all.

  A hidden pane is hidden and never unmounted, so a running OpenStreetMap fetch,
  the controller that can cancel it and a half-set feature filter all survive a
  click on the rail.

- **A sheet of the thirty-four marks.** The Marks stage is now the marks
  themselves — three across, each glyph with its name — in place of the
  thirty-four headers that stood for them. A tile carries two things, shaped
  differently on purpose. The **pip** in the corner switches the mark on and
  fills green while it draws. The **card** — glyph, name, chevron — opens the
  mark, alone, with the whole width of the panel and a back bar above it.

  Switching a mark on leaves you on the sheet, so a second and a third are one
  click each. It is still not a layer stack: nothing reorders, nothing is
  dragged, and a tile reads and writes one boolean and does nothing else.

- **`panel/stages.js`**, the fourth index over the panel. It answers which of
  the six panes holds a section. The 34 draw modes are derived from
  `PANEL_MODES`; the other 26 are stated. `panel.spec.js` holds the two
  together, because a section missing from it would render in no pane at all.

### Changed

- **The panel is 312 px wide**, up from 272. The extra 40 is the rail. The
  controls still get 272, which is the width they have always had — the rail is
  navigation rather than control, so it is paid for out of the window instead of
  out of the sliders. Taking it out of the body would have cost every slider 28%
  of its travel, across some 350 of them, to save 40 px of a roughly 1 900 px
  canvas.

- **The load block and Presets are in Source.** Neither moved relative to
  anything else. They were the top of the body, and with one pane on screen at a
  time the top of the body had to become the top of some pane. Source is the one
  a drawing starts in and the one the panel opens on, so a first visit sees the
  same order it always saw.

- **Switching a mark on no longer scrolls to its section.** It used to, because
  the index it lived in sat above thirty-four headers that were the real way in.
  The sheet is the way in, and opening a mark is its own target on the same
  tile.

- **`scripts/embed-window.js` writes `<name>.landcover.json`** instead of
  `<name>.cover.json`. "Cover" on its own is ambiguous next to cloud cover,
  ground cover and a cover image; the panel and the docs have said "land cover"
  throughout.

  **Plates cut by earlier versions still load**, and nothing had to be migrated
  for that: a plate is recognised by the `kind` in its bytes, so every `.json`
  dropped on the window is offered to the cover reader first and the filename
  was never read. The one place it *is* read — the hint that tells you a file is
  named like a plate but does not parse as one — accepts both spellings.

## [1.19.0] — 2026-09-22

### Added

- **A mask from features you have already loaded.** The shape of a forest, a
  lake or a quarry is something OpenStreetMap and GeoJSON hold exactly, so the
  Masks section now takes a vector layer and rasterises it directly. Areas fill
  with their holes cut out, lines become corridors, points become discs, and
  one distance field means buffer, half-width or radius depending on which is
  picked — a negative buffer shrinks, which no other route to a mask offers.
  Hidden features are left out. The buffer is an exact Euclidean distance
  transform rather than iterated neighbour passes, which at a twenty-pixel
  radius is the difference between a circle and a visible octagon.

- **Edit Mode can clip the heightmap to a map feature.** Pick a loaded
  OpenStreetMap or GeoJSON layer and press **Clip to this**, and the raster is
  cut to a municipality, a district or a lake — previously only answerable by
  tracing a border by hand with the lasso. A new `rings` shape kind carries it,
  because a feature is not one ring: it has holes to cut and is sometimes
  several disjoint pieces, and unlike the hand-drawn shapes it has no editable
  vertices, having come from a survey rather than a pointer. Rings are
  simplified at a third of a pixel on the way in, which is invisible and
  removes about nine tenths of a boundary's nodes. Layers that enclose nothing
  — a road network — are refused with a disabled button instead of producing an
  empty raster. The feature picker is now shared with the Masks section rather
  than duplicated.

- **A boundary counts as an area, not a line.** A layer's `geom` says how it is
  *drawn* — admin boundaries are `line` because you draw a border as a line —
  so masks and clips ask the *geometry* whether it closes instead of asking the
  layer what it is. That needed stitching first: a relation's rings arrive as
  its member ways, and Graz's district Jakomini is seven open segments with not
  one of them closed. `stitchRings` joins them by shared endpoint, in lon/lat
  before projection, where the coordinates are bit-identical and no tolerance is
  needed — a tolerance would weld two districts that merely pass close to one
  another. A **Fill the enclosed area** switch appears for layers whose lines
  close, on by default; off gives the corridor along the border. Multipolygon
  *areas* split across member ways are stitched too, which was the same latent
  bug sitting in `landuse=forest` relations.

- **Particular features can be picked for a mask.** A layer is often not the
  unit you mean — "Admin boundaries · City district" over Graz is seventeen
  districts and a mask of Jakomini is one of them. The picker lists the layer's
  features, filterable and sorted named-first, with all/none; only the ticked
  ones go in, and a mask made from exactly one takes that feature's own name.
  The pick is independent of the layer's hidden list, which only seeds it:
  wanting a mask of one district must not mean hiding the other sixteen from
  the drawing.

- **The Mask Studio now works the way Edit Mode does.** The two are the same
  kind of thing — a full-window direct-manipulation mode over the source raster
  — and had drifted into two different interfaces. The Studio's controls move
  from a floating bar across the picture into a right-hand panel built from the
  same primitives as Edit Mode's, and the canvas gains **scroll to zoom** and
  **alt-drag to pan** on the same gestures and the same clamps, with the same
  bottom-left Fit button and hint bar. The Studio previously had no zoom at
  all, which is the difference that stopped work: a boundary somebody is
  willing to trace by hand is routinely a few raster pixels wide.

- **The satellite exposure controls also appear in the Studio panel.** Aiming at
  a boundary is when they are wanted, and the sidebar that otherwise carries
  them is hidden while the Studio is open.

- **Exposure controls for the satellite drape, and a correction that is on by
  default.** Sentinel-2's `visual` asset is a fixed-gain product exposed for
  cloud and snow, so ordinary ground sits near the floor — over Graz the median
  pixel is 9–17% brightness, and draped under a hillshade it reads as black.
  **Auto levels** stretches the fetched window's own histogram and solves a
  gamma per scene so its median lands on mid-grey: 14.8% → 44.6% measured on
  the real scene. A plain 2–98% stretch was tried first and reaches only 19.7%,
  which is why the gamma is there. **Brightness**, **Contrast** and
  **Saturation** apply on top; all four are render-side, so dragging them costs
  no rebuild. The Mask Studio backdrop runs the identical pipeline, because a
  boundary painted under one exposure and checked under another would move.

### Fixed

- **Admin boundaries missed the districts of a city.** The query asked for
  `admin_level` 2, 4, 6 and 8, and Austria puts city districts at 9 — so
  loading it over Graz returned the province, the city and the surrounding
  municipalities, and none of Innere Stadt, Jakomini, Lend or Gries. Levels 9
  and 10 are now asked for as well, under the general labels "City district"
  and "Locality", since the meaning of each number is a national convention
  rather than a standard. Measured over the whole of Styria this adds 676
  relations to 642, so the category still needs no coarse tier.

  Worth knowing for Graz specifically: the city boundary is at level **6**, not
  8, because a Statutarstadt is its own Bezirk. Level 8 there is the ring of
  neighbouring municipalities.

- **`scripts/embed-window.js` could not see fifteen per cent of the archive.**
  It located an export by probing `<hash>-0000000000-0000000000.tiff`, and 31 of
  the 208 exports in zone 33N have no such tile — so those exports were silently
  absent from the index and a window over one of them reported that AlphaEarth
  does not cover that ground. The bucket listing states which tiles exist, so
  the probe now targets one that does.

- **An export's extent is no longer assumed.** Most are a 2 × 2 grid of
  8192-pixel tiles and plenty are not: zone 33N holds 151 of four tiles, 50 of
  two, six of one and one of three. Crediting an export with ground it does not
  have is the same bug wearing the opposite face — the window is selected, the
  read comes back empty, and the zone that really holds the data is never tried.
  Extents are now the union of the tiles an export actually has, and the read
  itself is what confirms a zone.

- **Neighbouring UTM zones are tried.** A raster's zone is not always the one
  its longitude names: Tre Cime sits eight hundredths of a degree inside zone
  33's band and is distributed in ETRS89 / UTM 32N. The script tries the
  raster's own zone first, then the zone the longitude names, then the
  neighbours, and reports what it tried when none of them holds the ground.

- **Class names that collide are parted properly.** Over the Dolomites four of
  six classes come back "Bare rock" and two of those are both steep, which the
  single slope qualifier could not separate. Collisions now widen in steps —
  slope, then height, then the class letter — and the last step always works.

- **Satellite imagery failed over Graz, and only over Graz.** A few Sentinel-2
  items were never converted to COG, and the catalogue still lists them with
  every asset pointing at the original ESA product on `s3://` in JPEG 2000 —
  a scheme no browser fetches, in a format `geotiff.js` cannot decode. One such
  scene covers Graz and its cloud cover is zero, so the sort by cloud put the
  one unreadable scene in the archive first every time. Scenes are now kept only
  when the `visual` asset is HTTPS and a TIFF.

- **A raster finer than 10 m is no longer refused.** The plate was cut on the
  raster's own grid, so a 4.2 m city raster asked for 9.7 million embedding
  pixels and the script answered with a ceiling and told the user to crop. The
  embeddings are 10 m — that much data never existed to read. The plate is now
  cut at the embeddings' own resolution and the app upsamples it on load, which
  is the path a plate cut for a different raster has always taken. Graz reads
  2.4 million pixels and comes back with the same boundaries.

- **Class names no longer collapse to one word over a fine raster.** The
  OpenStreetMap polygons that name the classes are placed by an affine that
  answers in the *raster's* pixels, so once the plate could be coarser than the
  raster, every polygon landed in its top-left quadrant. It failed quietly, by
  giving each class the same tally: six classes over Graz, each 40% forest and
  26% built-up, each named "Forest". The paint is now scaled to the plate, and
  the same window gives meadow, three grades of forest and two of built-up.

- **Reset all clears the masks and the satellite drape.** The button's own label
  says it returns everything to defaults, and a stack of painted stencils
  surviving it is exactly the state it says it does not produce. A regression
  test now fails without the fix.


## [1.18.0] — 2026-09-21

### Added

- **Masks you draw yourself.** A cover plate answers "what is this ground" for
  the whole window at once. A mask answers a question only you can ask, and is
  spent through exactly the same stencil — `maskedTerrain` now folds in two
  sources of thinning instead of one, and no draw mode changed for it. A layer
  may carry both: cover says what the ground *is*, a mask says which part of the
  picture you meant, and a cell has to satisfy both.

  Masks overlap where classes partition, and that one difference decides the
  rest. Each carries its own plane of bits rather than sharing an index array;
  selecting two means their union; and unlike the classes, selecting *all* of
  them does not collapse to "unfiltered", because the union of the regions you
  drew is some particular shape and almost never the whole raster.

  They live on the *source* raster and are cropped alongside the pixels in
  `derive()`, because an Edit Mode clip can be cleared at any time and a mask
  authored against one would be the wrong size the moment it was.

- **The Mask Studio**, a view of its own rather than a second mode of Edit Mode:
  a clip changes the raster for everything and a mask changes one layer, so
  sharing a window would mean every gesture had to say which it meant. Brush,
  rectangle, ellipse and lasso, with erase and a resizable brush. The brush is
  hard-edged on purpose — a mask is a bit per pixel, so a soft edge would have to
  dither or quantise, and both look deliberate and are not.

- **Satellite imagery**, true-colour Sentinel-2 at 10 m over the extent on
  screen. It drapes on the terrain through a second sampler in the surface
  shader and backs the Studio, where you are drawing around ground you need to
  be able to see.

  Unlike the cover plates this is a button rather than a script, and the reason
  is worth stating: AlphaEarth's bucket serves anonymous ranged reads to anyone
  and sends no `access-control-*` header, so a page is refused where a terminal
  is not. `sentinel-cogs` answers `Access-Control-Allow-Origin: *`.

  Licence chose the source, not resolution. EOX s2cloudless is the same 10 m and
  prettier, and it is CC BY-NC-SA — non-commercial and ShareAlike would attach
  to every plate exported through it. Esri's is sharper again and its
  redistribution terms do not clearly cover a printed plate. NASA GIBS is
  unambiguously open and 250 m, which is sixteen pixels across a 4 km window.
  Copernicus is free, full and open including commercial use, against one line
  of attribution — which travels into any export that draws from it.

  Scenes are searched over the growing season of recent years and *that* is
  sorted by cloud. Cloud alone picks the clearest scene in the archive, which
  over the Erzberg is the first of March under snow.

- **Mask import** from a PNG, JPG or WebP. Luminance above the midpoint is
  inside; alpha counts first, so a cut-out PNG does not read as its own inverse.


## [1.17.0] — 2026-09-21

### Added

- **Land cover.** Every draw mode in this app reads the *shape* of the ground,
  so two pieces of ground at the same gradient have always got the same mark
  whatever was standing on them. A cover plate adds the missing fact: one class
  per pixel, cut from AlphaEarth Foundations' satellite embedding by
  `scripts/embed-window.js`. Three things follow from it.

  *Masks.* Every layer takes a row of class swatches — pick the classes it may
  draw on and it skips the rest. This works for all thirty-four modes, including
  the ones written long before land cover existed, and it needed no change to
  any of them. Every builder already asks `gridMask` whether a cell carries data,
  because a GeoTIFF with a void in it has always been possible. A class filter is
  not a new question to ask at every mark; it is the same question asked of a
  mask with more zeros in it. Only `gridMask` is rebuilt per layer — `halfW`,
  `minElev` and `maxSlope` carry over untouched, or two masked layers over one
  terrain would drift apart on the page and disagree about what colour 1 200 m is.

  *Ink by land class.* One press deals a mark to each class, masks each layer to
  its own, and orders the assignment by measured mean slope. It does not claim to
  know which class is forest: the classes are unnamed and the sign of a principal
  axis means nothing, so any such mapping would be a guess dressed as a fact.

  *A Land cover draw mode*, inking the classes either as the imagery they came
  from or as one flat colour each — the first colour mode in the app that is not
  the heightmap wearing different clothes.

  *A class map*, because a legend that names six classes still cannot say where
  any of them is — and that is the question that decides what to mask a layer
  to. The plate is drawn flat at its own grid, in the classes' own colours.
  Pointing at it names the class under the cursor; pointing at a legend row
  lights that class up on the map. One piece of state drives both directions.

  *Names for the classes*, which a cluster cannot supply about itself. The
  script asks OpenStreetMap which landcover polygons cover the window and
  tallies what each class sits on, so the legend reads *Quarry · gentle — 90%
  quarry* rather than *Class A*. A name needs a 30% majority before it is
  printed, names that collide are parted by the terrain word between them, and
  the runner-up is shown. The mine itself is a `type=multipolygon` relation, so
  this only works at all because relations are queried and their member ways
  stitched back into closed rings — a way-only query found 93 polygons over the
  Erzberg and not one of them the Erzberg.

- **`scripts/embed-window.js`**, with two ways to say where. `--dem` cuts the
  plate to a GeoTIFF you already have, taking the extent, the projection and the
  pixel grid from the file — the raster does not have to be in UTM, because the
  script reads the UTM window covering it and carries the vectors onto its grid.
  `--place` cuts the terrain as well, for when there is no raster yet. Either
  way the plate and the ground are aligned by construction rather than by typing
  the same extent twice, and the Land Cover section prints the exact command for
  whatever is already on screen.

  The fetch cannot happen in the browser, and that is not a limitation of the
  app: the AlphaEarth bucket serves anonymous ranged reads to anyone and sends
  no `access-control-*` header at all, so a page is refused where a terminal is
  not. Only a proxy would bridge that, and a proxy is a server. The script
  reduces 64 bands to one, which is also the difference between a 64 MB download
  and a 40 KB file.

### Changed

- A GeoTIFF carrying eight or more signed 8-bit bands is now refused with a
  message naming the script to reduce it. Such a file used to load silently as
  band `A00` rendered as terrain — a confident landscape built from one arbitrary
  axis of a machine-learned description, with nothing on screen to say so.

- Licence credits for an export are decided in one place, `utils/attribution.js`,
  rather than at each export site. ODbL and CC-BY both attach to the produced
  work rather than to the tool, so the question is whether the data is in *this
  file*: a hidden OpenStreetMap layer and a loaded-but-undrawn cover plate both
  earn no credit.

### Fixed

- Class masks now hold their full range. A layer's selection is one signed
  32-bit integer, and the obvious `(1 << count) - 1` was wrong at both ends: at
  31 classes it goes negative, where `&` coerces to int32 but `===` compares the
  uncoerced number, so ticking every class stopped reading as "all of them"; at
  32 the shift wraps to `1 << 0`, the mask comes out as 0, and *every* selection
  read as unfiltered — picking one class turned the filter off. A plate
  declaring more than 32 classes is refused outright, since past the ceiling the
  bit for class 32 is the bit for class 0.

- `geoCoords.js` imports `./terrain.js` with its extension, so plain Node can
  load it. The script and the app now share one definition of every projection
  instead of two that can drift.

## [1.16.0] — 2026-09-12

### Added

- **The history is a list.** A `▾` beside Undo and Redo opens the stack, newest
  first, with a `now` line between what can be undone and what can be redone.
  Every step is named: *Hillshade*, *Stipple Dots on*,
  *Terrain Style · 3 changes*, *Preset · Blueprint*. Clicking a step jumps
  straight back to it — the picture rebuilds once, not once per step, and
  everything passed over stays on the redo side in order.

  Nothing in the panel was annotated to make this work, and that was the point.
  `useHistory` has always argued against a command-pattern history: several
  hundred mutation sites would each have to describe themselves, nothing would
  keep that honest, and the first control anybody forgot would be silently
  unnamed. All of that is still true. What changed is that there is now a
  complete parameter-to-section index — see the reset below — so a name can be
  *derived* from the diff between two snapshots instead of declared at the
  mutation site. A unit test moves every one of the 672 parameters in turn and
  asserts that all of them come back named.

  One exception, and it is stated as one. A preset moves forty parameters across
  nine sections, which the diff can only report as `9 sections`. Which preset it
  was is the single fact a diff cannot recover, so the loader tags it. Reset all
  and the per-section resets tag themselves for the same reason.

  Jumping several steps is one operation rather than a loop over single steps.
  That is a correctness point: `prev` is only updated by an effect, which does
  not run until React commits, so stepping twice in one tick would push the same
  snapshot into the other stack both times and lose the state in between.

- **Reset one section.** A `↺` appears in a section's header when that section
  differs from its defaults, and puts that section alone back, with the same
  Undo that *Reset all* offers.

  Drawn only where something changed, so the same control is also a map: the
  headers carrying a `↺` are the places where work happened, open or shut. That
  is a question a fifty-five-section panel could not otherwise answer without
  opening all of it.

  The scope comes from a new index, `panel/sectionParams.js`, and being wrong
  here is destructive rather than merely unhelpful — a reset reaching one key too
  far throws away work in a section nobody was looking at. Two thirds of it needs
  no table at all: a draw mode's parameters end in that mode's id, which is the
  convention the worker already reads them by, so 503 of the 672 keys are
  derived. Longest suffix wins, and that is load-bearing — `enabledZeroCross`
  ends in both `Cross` and `ZeroCross`, and a first-match rule would hand twelve
  of Crossings' parameters to Crosshatch.

  The remaining 169 are stated, and a unit suite holds the whole table against
  the panel's own source in both directions: every key has exactly one owner, no
  section claims a control it does not draw, and no section draws a control it
  neither owns nor declares as a read. Three parameters turned out to have no
  control anywhere in the panel — `gridOffsetX`, `gridOffsetY` and
  `autoRotateAxis` — and are now recorded as such rather than being invisible.

- **Drag and drop.** Drop a file anywhere on the window. A GeoTIFF becomes the
  terrain, a GPX or GeoJSON becomes an overlay, a preset restores the look and
  leaves the ground alone. Six file buttons existed and not one of them was
  reachable by dragging a file in, which is the first thing anybody tries with a
  tool that opens terrain.

  A PNG is the one genuinely ambiguous case, because it is both the heightmap
  format and an export format. It is decided from the bytes rather than guessed:
  every plate this app writes carries its whole parameter set in a `tEXt` chunk,
  so a PNG with that chunk is a preset and one without is terrain. Getting this
  backwards would load a picture of a mountain *as* a mountain — plausible on
  screen and entirely wrong — so a browser test drops an exported plate and
  checks both that the look came back and that the grid did not move.

  A file with no route says where it does go. An MP3 points at Soundscapes, a
  JPEG at Texture. Refusing a file the app has a section for is the least useful
  true thing it could say.

- **A keyboard card, on `?`.** Fourteen keys were bound and four were
  discoverable. The card lists all of them, grouped, and the viewport hint gained
  a **? keys** button because a card nobody can find is a card that does not
  exist. `?` is matched on the character rather than the physical key, since it
  is Shift+/ on one layout and Shift+ß on another.

  A unit test reads the source of all four files that listen for a key, collects
  every `KeyboardEvent.code` they compare against, and fails if one is missing
  from the card. Bind a key and forget the list, and the suite says so by name.

  While the card is open the export keys do not fire — `1` underneath it would
  write an SVG from a reading position rather than a working one.

- **What a rebuild costs.** The panel stats now report how long the last rebuild
  took. Measured, not estimated from a cost table: the figure was already being
  computed for the benchmark log and thrown away, and a cost times a grid size is
  a guess about a machine it has never run on. Switch a mode on and watch the
  number — that is a direct answer to *is this the slow one*. Most modes rebuild
  the sample plate in well under a tenth of a second; Sun Hours integrates a
  whole year of sunlight and takes about two.

### Changed

- **Two thresholds for "computing", not one.** A rebuild showed nothing at all
  for a full second and then covered the screen. A quarter of a second now brings
  up a small spinner at bottom right; the blocking overlay waits until nothing
  has come back for 1.2 s. Simply lowering the old threshold would have strobed a
  full-screen dim on every slider drag, which is worse than the silence it
  replaced.

### Fixed

- **The anaglyph combined its two filters the wrong way on a dark ground.** The
  blend was always multiply, which is right on paper — where the eyes cross, the
  ink goes dark — and meaningless on black, where there is nothing left to
  darken. Forcing multiply on a black background drops the ink pixel count in the
  middle of the plate from about 40 000 to *zero*: every mark goes to the ground
  and the plate comes out empty. The blend now follows the background, and the
  panel note says which way the filters are combining.

  The test that pins it reads luminance from the canvas and deliberately asserts
  only the two unambiguous readings. On paper, antialiasing runs from the white
  ground *down* to the ink and can never reach 60, so anything below that is
  multiply. On black it runs *up* and can never reach 250, so anything above that
  is additive. The mirrored pair — nothing light on paper, nothing dark on black
  — is not assertable at all: both are the antialiasing ramp, and a first version
  of this test measured exactly that and called it a result. The sample is also
  restricted to the middle of the plate, because the orientation gizmo renders
  into the same canvas in bright unblended primaries and otherwise reads as the
  brightest thing present whatever the filters did.

## [1.15.0] — 2026-09-11

### Changed

- **Zero Crossings is called Crossings**, and three headers stopped clipping
  their own names.

  A section header is at its tightest when the mode is *on* and the section is
  *shut* — that is when the green dot and the readout both appear and take their
  width out of the title. Measured in that state, three were being ellipsised:
  `Mode: Zero Crossings` by 11 px, `Mode: Shadow Line` by 10 and
  `Mode: Watershed` by 4.

  Two of the three were breaking a rule this file already states. A draw mode
  shows its dial as a **bare number**, because "`MODE: CROSSHATCH` and `every 10`
  do not fit in a 272 px panel together" — and Shadow Line was printing a
  five-character clock while Watershed printed `12 inks`. The convention's own
  excuse for Riso and Mineral is that their titles are short enough to carry the
  word; Watershed's is not, and that was never checked. Both take the bare number
  now, and the label comes back on hover.

  The third needed a shorter name. Only the **label** changed: the id stays
  `ZeroCross`, so every `*ZeroCross` parameter and every saved preset is
  untouched. Exported SVG pen layers are named `Crossings` rather than
  `Zero crossings`. The search index still finds it under *zero*, *sign change*
  and *pitch*.

  The panel was not widened, and 272 px is why: it insets the canvas and sets the
  paper overlay's geometry, so 28 px of drawing area to recover 11 px of header
  is a bad trade.

  `panel.spec.js` now switches every mode on, shuts every section, and asserts
  that no header clips its own name — with the overflow in the failure message.
  It catches the regression it was written for: restoring `12 inks` fails it with
  *Mode: Watershed (cut by 4px)*. It also has to read the innermost span, because
  the outer flex container carries the same text and sizes to content, which is
  why the first two attempts at measuring this found nothing at all.

### Added

- **Anaglyph — a modifier rather than a mode.** Every layer drawn twice, offset
  sideways and inked in two filter colours, so the plate stands up off the paper
  through red/cyan glasses. It works on whatever is already drawing, which makes
  all thirty-three modes new at once for the cost of one loop.

  The depth is real parallax. The offset is a lateral translation in world space,
  and under the perspective camera that moves a near mark further across the page
  than a far one — which is exactly what an eye separation does. Under an
  orthographic camera it degenerates to a rigid double image with no depth in it,
  so the panel says so rather than leaving somebody wondering why the glasses do
  nothing. The separation is a fraction of the raster's own reach rather than a
  world distance, because one that reads on a 400 px quarry is invisible on a
  12 000 px massif.

  **The SVG writes two eyes as two named pen layers**, which is what makes this
  native to a two-pen plotter: load red, plot the first group, load cyan, plot
  the second. That export runs the whole pipeline twice, once per eye, and there
  is no cheaper correct version — the projection, the software Z-buffer, the
  occlusion walk and the paper clip all depend on where the camera is, so a
  stereo pair has to be two complete passes rather than a shifted copy of one.
  The panel states the doubled cost where the switch is.

  Per-vertex colour is replaced by the filter ink in both eyes. A hypsometric
  ramp underneath would be a colour one eye sees and the other does not, which is
  not something a stereo pair can carry.

- **Shadow line — the thirty-third draw mode.** Where the sunlight stops, at one
  instant: the terminator the terrain casts on itself. Set a date, a time and a
  zone, and the line is a shadow that was really there.

  Sun Hours sums the lit moments over a year and contours the total. This asks
  the same question once and traces the single boundary, at the only level a
  lit/unlit field has — a half. There is nothing for a levels control to do here:
  the line is the answer, and the clock is what moves it.

  It was cheap because the expensive half was built last week. Before the shadow
  sweep arrived this needed a ray march per cell; afterwards the single term was
  already inside the sum, and the mode is one call to `litField` plus the tracer
  that Contours, Isophotes and Sun Hours already share.

  A cell counts as lit only if the terrain does not block the sun *and* the
  surface faces it, so the boundary is the cast shadow and the self-shading
  terminator together — which is what "where the sunlight stops" means.

  The shape of the day is the behaviour, and the suite asserts it: a low sun
  reaches under everything and a high one shadows almost nothing. On the
  benchmark raster at midwinter, 5 804 segments at 07:30, **293 at noon**, 4 618
  at 16:30, and nothing at all after the sun sets — where the panel says *below
  the horizon* rather than leaving an empty plate unexplained. Tracing the
  outline of the whole raster instead, which a uniform field of darkness would
  give, would be a lie with a closed boundary round it.

  Unlike Sun Hours it needs a **clock**, and therefore a longitude and a zone as
  well as a latitude. A total does not care when the sun was somewhere, only how
  long it was up. A terminator is a fact about one moment, and both of those
  decide which moment a reading on a clock is naming.

## [1.14.1] — 2026-09-11

### Changed

- **Every sun opens from the north-west now.** 315°, the cartographic
  convention, because light from the upper left is what defeats the
  relief-inversion illusion — and the number the panel has claimed since long
  before it meant anything of the sort.

  v1.14.0 made the scale a true bearing and deliberately left the defaults where
  they rendered, so the migration could change no picture. The number was
  therefore honest and the *light* was still north-east. This is the other half,
  taken separately because this one does change the plate a fresh start and
  `Reset all` give you.

  Five moved: the hillshade, Isophotes, Engraving, Riso and Watershed. Tanaka had
  sat at a true 315° since the day it was written. For the first time every sun
  in the app opens from the same corner.

  **The two bulbs did not move**, and the difference is what the two things are.
  Flashbulb and Halation open at 45° still. A sun is a convention; a bulb is a
  light somebody placed in the scene, and its azimuth was measured together with
  its distance, height, falloff and exposure for a particular ink coverage —
  about 40% of a reference massif, against a first guess that covered 59% and
  came out a black slab. Rotating one member out of a measured set is picking
  again, which is what that measurement exists to avoid.

  **No preset changed.** A preset is a composition and carries its own light.
  Only a fresh start and `Reset all` see this.

## [1.14.0] — 2026-09-11

### Changed

- **Every azimuth in erzberg is a true bearing now.** 0° is north, 90° east,
  315° the classic north-west light. It has never been true before, and the
  panel has been saying it was.

  The light was built as `(cos az, sin alt, sin az)` in world space, where +X is
  the raster's *eastern* edge — so azimuth 0 lit east-facing slopes and the whole
  scale sat a quarter turn from a compass. The default 315° lit from the
  north-east. Every mode with a sun of its own inherited it: Isophotes,
  Engraving, Riso, Watershed, Flashbulb, Halation, the hillshade, the cast
  shadows, the flock's ground shadows and the sun orb in the scene.

  **Tanaka never did.** It has built its light as `(sin, −cos)` since the day it
  was written — a true bearing — so the same 315° has been lighting Tanaka from
  the north-west and the hillshade from the north-east, in the same plate, for as
  long as both have existed. A blanket migration would have swung Tanaka round to
  match a mistake. Seven parameters moved; `tanakaSunAzimuth` did not, and a unit
  test pins that it never will.

  **No plate changed.** Every stored azimuth gained 90°, and the light vector
  became `(sin az, sin alt, −cos az)`. Those two agree exactly —
  `sin(a + 90) = cos a` — so the old number under the old formula and the new
  number under the new one are the same vector. Twelve presets were rendered
  before and after and compared pixel by pixel: ten byte-identical, and the two
  with a residual showed precisely the same residual when the *unchanged* code
  was run twice, which is nondeterminism in those two plates rather than a
  change. The shipped default is 45°, which is the old default's light under a
  true name. Moving it to a genuine 315° is a separate decision, because that one
  does change the plate the app opens on.

  Everything already saved is migrated on the way in, gated on the preset format,
  which went to 2: the JSON `Preset ⬇` wrote, the parameters embedded in plates
  v1.13 exported, and the session in `localStorage`. The bundled presets were
  migrated on disk and stamped `format: 2`, because a file that does not say
  which scale it is on is a file that gets migrated twice — which is exactly what
  the pixel comparison caught before any of this shipped.

  Six specs had the old convention written into them and went red, which is the
  suite doing its job. Four pinned a literal azimuth and were testing a
  *geometry* — a bulb split along x at azimuth 0, a low sun culling shadows at
  315 — so their numbers were migrated the same way a stored preset's were, and
  they test the same light they always did. Two were reading the default's number
  off a slider. `isophotes.spec.js` was left alone: it compares two opposite
  azimuths, so it passed either way, and its `nw`/`se` variables are accurate for
  the first time.

  `lightVector` in `geometryBuilders.js` is the single place the direction is
  built, and it is exported so the unit suite can ask the app which face an
  azimuth lights. The previous test held a hand-copy of those three lines and the
  copy drifted the moment the convention changed, which is the failure it had
  been written to catch, arriving from the other side. The surface shader holds
  the one unavoidable second copy, in GLSL.

### Added

- **Sun Hours says what a rebuild will cost.** Two sampling sliders and the size
  of the grid all multiply, and nothing on screen said so: twenty-four days by
  forty-eight positions over a 1024² raster is 1 152 sweeps and about thirteen
  seconds, which reads as a hang rather than as work. The panel prints the
  position count and an estimate in seconds, and colours it once the estimate
  passes two.

### Fixed

- **Sun Hours recomputed the sun when only the lines had changed.** Three of the
  mode's eight parameters do not touch the field — the contour count picks levels
  off a finished one, and the two smoothing controls act after it exists — and
  every one of them is a geometry parameter, correctly, because they move
  vertices. So each dragged a full rebuild behind it and that rebuild paid for a
  few hundred shadow sweeps to draw the same numbers at different heights. About
  a second a tick on a large grid. The field is cached on what it is actually
  computed from, in the same shape the worker already caches vector geometry in.

- **A moderate advisory in `fflate`,** reached through `three-stdlib`. Two patch
  bumps, lock file only.

### Documentation

- **Three measured figures had gone stale,** and this project treats measured
  figures as load-bearing. The panel is fifty-four sections, not fifty. Closed,
  it is 2 725 px against the 5 037 px it opens at. The draw-mode stack is 2 282
  px. All re-measured against the app as it opens, rather than estimated.

- **`playwright.config.js` justified serial running with a measurement from a
  99-test suite.** It is 297 tests now. The serial half has been re-measured —
  25.3 minutes, one worker — and the parallel half has not, so the note says
  which half is current and that the six-second verdict describes a suite a third
  of this size.

- **Forty-three test call sites waited on `text=erzberg`,** which is a bet that
  the app's own name appears exactly once in the DOM. It need not: a line of
  panel copy naming the app collected the two that used a strict locator, and the
  rest survived only because `waitForSelector` takes the first match. They wait
  on `waitForApp` now, which asks for the heading.

## [1.13.1] — 2026-09-11

### Fixed

- **The almanac lit the plate from the wrong quarter.** A sun set to 08:00 said
  it was at a bearing of 95° — due east — and shaded the *south* faces, leaving
  the north ones black. At noon it said 179° and lit the west. Every hour was a
  quarter turn out, in a feature whose whole point is that the sun is where the
  sun really was.

  `solarPosition` returns a true compass bearing. `hillshadeAzimuth` is not one:
  the app builds its light as `(cos az, sin alt, sin az)` in world space, where
  +X is the raster's eastern edge, so azimuth 0 lights east-facing slopes and
  the whole scale sits 90° from a bearing. The default 315° lights from the
  north-east, and the classic north-west is 225° on it. Every draw mode with a
  sun of its own uses that same scale. The bearing was being copied into it
  rather than converted.

  Nothing warns you, which is the part worth recording. The offset does not
  produce a broken picture — it produces a perfectly plausible one, lit from
  somewhere else, and no shape in the app disagrees with it. The conversion is a
  named function now, `bearingToAppAzimuth`, so the offset is written down in
  one place and there is one thing to delete if the scale is ever made a true
  bearing.

  The test suite had the same blind spot the code did. *Moving the clock moves
  the light* passes whether or not the light is in the right quarter, and so
  does a readout that prints the bearing it was handed. Both did. The suite now
  measures the **picture**: from directly overhead with north up, an eight
  o'clock sun has to light the eastern half of the plate brighter than the
  western half, and a five o'clock sun has to reverse it. It fails against the
  1.13.0 build and passes against this one.

  Sun Hours is unaffected — it carries its own bearing and never went through
  that scale.

## [1.13.0] — 2026-09-11

Six features from one idea sheet, and they share an axis: each replaces a number
the app invented with one the ground already answers. The app has always loaded a
GeoTIFF with a coordinate system and a bounding box, so it has always known where
on earth the terrain is to within a metre — and it spent that on one Overpass
query and nothing else.

### Added

- **Every plate is its own project file.** `Preset ⬇` has always been able to
  write the parameters out as JSON, and almost nobody presses it before the
  interesting plate is exported and the panel has moved on. So the file that
  *does* get kept — the PNG somebody posts, the SVG they hand to the plotter —
  carried no way back to the settings that made it, and "how did you make this"
  had no answer but memory.

  Every PNG now carries the whole parameter set in a `tEXt` chunk, beside the
  OpenStreetMap credit that was already there. Every SVG carries it in a comment
  above the first mark, where an editor shows it and a plotter never draws it.
  Open either file with `Preset ⬆` and the look comes back.

  The terrain does not come back, and that is the point: the raster is yours and
  stays yours. Neither does its *filename*. The promise at the top of the README
  is that your files stay on your machine, and a plate posted to a forum is that
  file leaving by another route — it would otherwise carry
  `Kaisergebirge-private-survey.tif` in a chunk nobody thinks to look in. The
  payload has no field for a filename, which is a stronger guarantee than
  remembering to strip one.

  The bytes are escaped to printable ASCII before they go into either container.
  `tEXt` is Latin-1 and drops what it cannot represent, so a layer named in Greek
  would have cost the whole preset without a word; an XML comment ends at the
  first `-->`, so every `-` followed by another becomes `\u002d`. In valid JSON
  two minus signs in a row can only occur inside a string, where that escape is
  legal and the parser undoes it.

- **The sun can have a date.** Hillshade takes an azimuth and an altitude as two
  free numbers, and the default pair — 315° and 45° — is the cartographic
  convention. It is also a position the sky never offers: swept minute by minute
  across a whole year at the Erzberg's latitude, the sun turns back at about
  **307°** of bearing, at the moment of midsummer sunset.

  The convention is still the right default, because light from the upper left is
  what defeats the relief-inversion illusion. So the almanac stands beside it
  rather than replacing it. Switch *Sun* to **Almanac**, set a date, a time and a
  zone, and the two numbers come from the ground: the real solar position at the
  raster's own latitude, which a GeoTIFF has been carrying all along. The panel
  states the bearing, the elevation above the horizon, and sunrise, solar noon
  and sunset. The cast shadows the surface shader already marches become the
  shadows that fell at that hour.

  NOAA's polynomials, in house — arithmetic only, no dependency and no network —
  with atmospheric refraction applied, because without it a winter afternoon at a
  high latitude reports a negative altitude for light that is visibly on the hill.

  The computed pair overrides the sliders rather than writing to them. Written
  through, an ephemeris would overwrite the numbers you set by hand and put an
  entry in the undo history for every tick of the clock. Switch back to
  *Convention* and the plate you had returns untouched.

- **A draw mode that measures the ground rather than the picture.** *Mode: Sun
  Hours* traces isolines of how long the ground is in direct sun — over a whole
  year, or over one date. It is the same construction as the contours and the
  isophotes, marching squares over a scalar field, and the field is the
  difference: a contour is a height and an isophote is a shading convention,
  while this is the number an alpine hut, a ski aspect or a panel array is chosen
  by.

  A cell counts a sun position when the terrain does not block it *and* the
  surface faces it. The first test is a sweep rather than a ray march: walk the
  grid in the sun's own direction carrying one number — the height a shadow has
  reached — and a cell is dark when that height is above it. One pass per sun
  position instead of one march per cell, which is what makes a few hundred
  positions affordable at all. About 150 ms on a 512² grid, a second on a 1024²,
  and `cost: 7` says so to the randomiser.

  **The levels are round numbers of hours fitted to the field's own range.** The
  range cannot be known in advance — thousands of hours over a year, a handful
  over one winter day — so the panel asks roughly how many lines and the builder
  fits a 1-2-5 hour step inside whatever came out. Counted up from zero instead,
  a year's plate would be nearly empty: a gentle landscape gets almost all of the
  daylight almost everywhere, and all of the shape is in the top fifth. A contour
  map does not start a plateau at sea level either.

  There is always one extra line just above zero, and it is the line the idea was
  for. Marching squares cannot trace the zero region itself — a test of
  `field ≥ 0` puts every cell on the same side of it — so a level at half an hour
  traces its boundary instead. The north face comes out as a closed ring of
  nothing.

  **Its sun is a true bearing, and every other sun in the panel is not.** The
  hillshade builds its light as `(cos az, sin alt, sin az)`, which puts azimuth 0
  at the raster's *eastern* edge — the whole scale sits a quarter turn from a
  compass bearing, and every draw mode with a sun of its own inherits that.
  Changing it would relight all fifty-six presets, so it stands. It cannot stand
  here: a north face that came out sunny would not be a stylistic difference, it
  would be wrong. The panel says which convention this mode uses.

  The shadows are the shadows of the terrain *as exaggerated*, which is the same
  bargain the hillshade's own cast shadows already make. The panel says that too,
  and says what the exaggeration currently is.

- **The sheet can say its scale.** Contours have lettered their heights in metres
  since v0.10, so the plate could always say where it was and never did. A scale
  bar and a north arrow are the two marks that separate a map from a picture of a
  hill, and both were computable from numbers the app has had since it learned to
  read a GeoTIFF.

  Both are ink. They appear in the viewport, they are composited into the PNG,
  and they are written into the SVG as their own Inkscape layer — so a plotter run
  can put the annotation in a different pen from the terrain. The bar is always a
  round distance somebody would say out loud: 200 m, 500 m, 1 km, never 437 m.

  It is honest about what it is. A scale bar is exactly true only for a plan view
  through an orthographic camera; tilt the camera and the far edge of the plate is
  at a different scale from the near edge. So the figure is measured at the centre
  of the scene and the panel says the tilt out loud, in the same register it
  already uses for *assumed UTM*. A raster with no georeference gets no bar at
  all, and is told why.

  The ratio — 1:25 000 — needs the physical size of the sheet, which `frame.js`
  deliberately does not carry, because an export writes pixel dimensions rather
  than millimetres. State the sheet width in the Export section and the ratio
  appears beside the bar.

- **Preflight, and a route for the pen.** The stated audience of this tool is a
  pen plotter, and nothing here ever said what a plot would cost. Two numbers
  decide whether it takes twenty minutes or ninety: the ink laid down, which the
  drawing fixes, and the distance the carriage covers between strokes with the
  pen in the air. The second is an ordering problem and nobody had looked at it —
  the exporter sorts by *depth*, which is correct for occlusion and has nothing
  whatever to do with the carriage.

  *Preflight* runs the whole SVG pipeline and writes no file, so the figures
  describe the drawing a plotter would actually be given: after occlusion has cut
  the strokes and the frame has clipped them. It reports the stroke count, the pen
  count, the ink, the pen-up travel and an estimate in minutes.

  *Plotter order* re-orders the strokes inside each pen layer by greedy nearest
  neighbour, drawing any stroke backwards if its far end is nearer. On the sample
  plate the pen-up travel falls from **52.4 m to 1.4 m**; on 40 000 synthetic
  strokes, from 26.6 M px to 67 k px in 37 ms.

  Two limits are structural rather than cautious. Filled areas are never
  re-ordered, because an area layer's paint order decides what covers what. And
  the switch is off by default: where two strokes of *different* colours cross,
  the order decides which ink is on top, on screen and on paper alike. That is the
  user's call, not the exporter's — which is why the preflight prints what the
  switch would save while it is still off.

- **Terrain by name.** Every session began with a problem the app did not help
  with: finding a heightmap. It would fetch roads, rivers, rail and peaks for an
  extent from OpenStreetMap, and it would not fetch the ground under them.

  Type a place into *Fetch Terrain*, pick one of the answers, and the ground
  arrives georeferenced with real metres — so the contour heights, the vector
  overlay, the scale bar and the almanac's latitude all work on it exactly as they
  do on a file you own. The place search is OpenStreetMap's Nominatim; the ground
  is Terrain Tiles on AWS Open Data, in the Mapzen terrarium encoding. No account,
  no key, and nothing in the bundle to expire.

  The README's promise survives it, and the three rules that keep it there are
  written into the module: nothing happens until a button is pressed — not a
  prefetch, and not an autocomplete on keystroke, which the usage policy of the
  geocoder asks for and which this app has no business doing either way; no key
  and no account; and every existing path is untouched, so the app still works
  with the network unplugged.

  One press may pull at most 36 tiles, at a zoom capped where the underlying
  surveys stop resolving. The cap is a promise to the tile host as much as to the
  user: a request for a whole country at full zoom is not a feature, it is an
  outage somebody else pays for. The tiles are fetched one at a time for the same
  reason, which also makes the progress bar mean something and lets Cancel work
  between any two.

  Each tile reports the survey it came from in a response header the bucket
  exposes, so the credit the panel prints is the provenance of the ground on
  screen — `eudem/eudem_dem_5deg_n45e010.tif` — rather than the full list of
  everything the dataset might contain.

### Fixed

- **A recording carried no OpenStreetMap credit.** `osmAttribution` was asked for
  `style.vectorLayers`, and the layer records are their own state — `STYLE_DEF`
  has never held a key by that name. So the expression asked an `undefined` for
  its contents, decided nothing was owed, and every WebM went out uncredited with
  no warning in the toast either. Found while threading the preset through the
  same call sites.

### Changed

- **`captureAndExportPNG` and `exportSVG` take more.** The PNG writer takes the
  preset text and the sheet marks; the SVG writer takes the preset comment, the
  sheet marks, and the three plotter options. All are optional and default to the
  previous behaviour, so an export with nothing switched on writes the same file
  it wrote before.
- **The panel has two more sections**, both additive and both in the stage they
  belong to: *Fetch Terrain* opens the Source stage, and *Scale and North* sits in
  Frame beside View. Nothing moved and no control changed shape.

## [1.12.0] — 2026-09-04

### Added

- **A shut panel section now states its own setting.** The panel has fifty
  sections and 371 controls over 6 577 px of scroll, against a viewport that
  shows 880 px of it. A closed section used to say its name and nothing else, so
  the tidiest possible panel was also the blindest one: the only way to learn
  that Hillshade was lit at 315° was to open it, and the only way to learn which
  four of the thirty-one draw modes were drawing was to scroll past all
  thirty-one.

  Each header now carries a readout on the right, read off the same state the
  controls inside it are bound to. Hillshade says `315° · 60%`. Terrain Style
  says `hypso · mesh`. Vector Layers says `2 of 3`. Off is an em dash rather
  than the word, because the eye skips a dash and lands on the values, which is
  what turns fifty rows into the handful that are doing something. Close
  everything and the panel is 2 337 px and describes the whole plate.

  A draw mode shows its dial as a bare number. `MODE: CROSSHATCH` and
  `every 10` do not fit in a 272 px panel together, and the half that got cut
  was the section's own name. The label the number lost comes back on hover.

  Export, Analysis and Hydraulic Erosion say nothing at all. They are actions
  rather than settings and hold nothing that survives being closed, and a dash
  there would say that they were switched off, which is a different thing.

  No control moved, no control changed shape, and no section changed position.
  The strings ride the same context that already carries each section's search
  vocabulary, so `Section` looks its own line up by title and not one of the
  fifty call sites in `Sidebar.jsx` was touched.

  Fifty hand-written strings are fifty things that can drift when a parameter is
  renamed, which is the same failure the search index carries and has hit once
  already. `tests/unit/section-summary.test.js` checks the two indexes against
  each other in both directions — a section with no readout, and a readout with
  no section — and asserts that each string moves when the parameter under it
  moves.

- **Export says what the SVG will contain.** One line above the buttons: *SVG
  writes the full canvas*, or *SVG cuts at the frame ↑*. The export cuts at the
  paper frame rather than hiding what falls outside it, so a switch two stages
  away in Frame decides what you get, and nothing else in the panel said so.

  It carries no count. The stats block prints the segment total a few rows
  below, and one number in two places is one number that can look like two.

- **Three sections that could be switched on now say so.** Terrain Style,
  Texture and Mirror all had a value in their header and no green dot beside the
  name, while every other section that can be on had one. The dot is lit by the
  section's own readout now rather than by a second expression next to it, so
  what the header shows and what the dot claims cannot disagree.

- **The head counts what you have composed.** One standing line under the
  wordmark: `4 marks · 3 inks · 2 layers`. Thirty-one draw modes compose
  freely, and nothing on screen ever said how many were drawing — you counted
  green dots down 2 239 px of scroll, or you did not know.

  The ink count is a count of pens rather than of settings. Two modes in the
  same black are one pen. A separation carries a lettered set and contributes
  all of it, and where a mode has both a lettered set and a base colour only
  the lettered ones reach `geometryBuilders`, so the base is not counted as a
  pen nothing draws with. Watershed generates one ink per basin while the
  geometry is built, so there is nothing to name and `inksShed` is the count.

  It is a readout and not a set of links. Every token would want a different
  target and "3 inks" has no single one. The panel already has a filter for
  going somewhere; this is for knowing where you are.

- **Thirty-one draw modes now fit on one screen.** The modes were the largest
  thing in the panel and the least visible: thirty-one sections over 2 239 px,
  each a header that says a noun. The new Draw Modes index is a grid of the
  marks themselves, 188 px for all thirty-one, at the head of the Marks stage.
  The glyphs are not new — `panel/modeMarks.jsx` has drawn every one of them
  since the section headers got icons, one per header, where only one is ever on
  screen at a time. `mark` moved onto `DRAW_MODES` so both views read the same
  fact.

  It is not a layer stack. Nothing reorders, nothing is dragged, and no mode
  becomes a record in a store: a tile reads `style.enabled<Id>` and writes
  `style.enabled<Id>`. The tile and the section's own switch are two views of one
  boolean, which is what separates this from a duplicate control — there is no
  second piece of state that can drift.

  Switching a mode on also opens its section and scrolls to it, because turning
  one on is the first half of tuning it. Switching one off does not: you are
  done with it, and jumping to a section you just dismissed would be the tool
  arguing.

### Changed

- **The panel is in pipeline order, under six stage rules.** *Source, Surface,
  Marks, Overlay, Frame, Output* — each a heavy line that sticks to the top of
  the panel while you are inside that stage. Every section belongs to exactly
  one, and the order is the order the renderer runs them in.

  The order it replaces was the order the sections were written. View and Camera
  sat between Levels and Terrain Style. Mirror sat after Texture. Hydraulic
  Erosion — a source operation — sat at position 48, immediately before Export.
  Nothing was wrong with any one of them, and there was no way to predict where
  the next one would be. Now there is: jitter changes the source, so jitter is
  in Source, and that reasoning works for a control you have never opened.

  A stage rule names its stage and nothing else. A count there would be the
  third counter in the panel — a shut section already states its own setting,
  the Draw Modes header already counts the modes, and the standing line already
  counts the plate.

  Six `position: sticky` siblings in one scroll container do not hand over to
  each other: each stays pinned until its own containing block leaves, and with
  one container that is the whole panel. Measured, Source, Surface and Marks
  were pinned at the top together. Each stage is its own block now, which is
  what makes the next rule push the last one out of the way.

- **Presets is first, and closed.** It is the front door, so it opened by
  default — from tenth place, where 2 346 px of thumbnails sat between the
  surface sections and the draw modes and everything after it had to be scrolled
  past. It is now the first thing under the loaded file, shut, with the style it
  applied named on a permanent line in the head. That is the same
  discoverability for sixteen pixels instead of two thousand.

  Together with the stage rules, the panel opens at **4 678 px** rather than
  6 577 px, with more of it legible: fifty readouts, a plate line, thirty-one
  marks in a grid, and six headings that say where you are.

## [1.11.1] — 2026-09-02

### Fixed

- **A test, not the app.** Nothing here changes what erzberg draws or exports.

  `contour-labels.spec.js` looked for "Labels" in the *display* name of the pen
  layer that carries the elevation numbers. That name is `Contours · Heights`,
  because the control is called "Label heights" and "Labels" reads as a layer of
  labels rather than as the heights themselves. The assertion went red when the
  pen layers gained human names in 1.10.0, and it stayed red for two releases. It
  read as a missing layer the whole time, while the export was correct:
  `layer-Contours-Labels` was there, with 29 `<text>` elements in it.

  Both names are pinned now. The id is what a script matches on. The label is
  what a person sorting a plot by pen reads.

  Nothing pinned the display names at all, which is how a rename reached an
  end-to-end regex before anything nearer the change caught it.
  `tests/unit/layer-names.test.js` covers `layerDisplayName`, so the next rename
  fails against a name rather than against a layer that looks gone.

## [1.11.0] — 2026-09-02

### Fixed

- **The SVG wrote inks that the screen never showed.** The `<Canvas>` comes from
  React Three Fiber, which gives it ACES filmic tone mapping and an sRGB output
  encode, and neither is overridden. Every fragment the renderer draws passes
  through both. The exporter wrote the raw number, so the file and the viewport
  disagreed. They disagreed most where a colour was bright and saturated, because
  that is where the tone curve does the most work. Jet's top stop is `#800000`, and the screen
  shows it as `#ca0006`: a deep red in the tool, a brown in the file.

  `screenInk` applies the same two steps to every ink that the file carries.
  Measured against the running app, exact on every channel:

  | picked | on screen | SVG before | SVG now |
  |---|---|---|---|
  | `#800000` | `#ca0006` | `#800000` | `#ca0006` |
  | `#00cce6` | `#85dcde` | `#00cce6` | `#85dcde` |
  | `#66cf00` | `#c3db50` | `#66cf00` | `#c3db50` |
  | `#ffffff` | `#e2e2e2` | `#ffffff` | `#e2e2e2` |

  Black maps to black, so plain black-on-white line art is unchanged. That is why
  this stood for so long. The background is written raw, because it arrives
  through `setClearColor` and is not tone mapped: white paper stays `#ffffff`
  while white geometry renders `#e2e2e2`.

### Added

- **The area modes export filled polygons.** Indexed, Mineral and Watershed paint
  blocks of colour, and a fill is not a stroke. They left the SVG as unordered
  boundary edges: enough to look at, and nothing to plot, because Inkscape had no
  closed shape to select and its hatch-fill tools had nothing to work on.

  `fillCells` now also ships the lattice that it painted, and `traceAreaRings`
  walks that into closed rings by boundary following. Each ink gets its own
  Inkscape pen layer, named with its hex — `Watershed · ink 03 #e04f2a` — holding
  one closed `<path>`. The line layer for that mode is dropped, because a traced
  ring is the same boundary edges in order.

  The lattice is keyed by **ink**, not by the region that the mode counts by.
  Watershed deals ten inks to the catchments that survive the fold, so two
  neighbouring basins often hold the same colour. Keyed by region they traced as
  two shapes with a shared seam and a doubled stroke: 31 189 of them on the
  reference plate, against the ten flat areas that the screen shows.

  A catchment with a lake in it keeps the lake. The winding puts the region on
  the right of every edge. An outer ring comes out clockwise and a hole
  counter-clockwise, and both are subpaths of one `<path>`. The path carries
  `fill-rule="evenodd"`.

  The fills follow the **Occlusion** switch rather than a new control. With it
  on, a cell whose centre fails the same depth test the lines use is dropped, and
  the ring closes along the silhouette. With it off, every area comes out whole —
  a map rather than a view, which is the file to plot from. The cut edge is a
  cell boundary, so it steps at the lattice pitch.

  A mirrored scene has no lattice, because the lattice describes one octant. Such
  a scene falls back to the boundary lines, which are mirrored with everything
  else.

  Measured on the reference plate: Indexed 6 pen layers and 0.33 MB, Mineral 5,
  Watershed 10. The export takes 0.4 s.

## [1.10.1] — 2026-09-02

### Fixed

- **The panel header.** Five things shared one row 248 px wide inside its
  padding, and they did not fit: "Reset all" wrapped onto two lines, which is
  what made the header look broken rather than tight. Undo and redo tipped it
  over, but the row was already carrying a name, a version, a link and a
  destructive button.

  Identity now has a line and the actions have another. Undo and redo share one
  border, because they are a pair and read as one control. The two glyphs became
  drawn arrows: `↶` and `↷` render as thin hooks, at whatever size and baseline
  the font decides. In a bordered box that looks like a stray pen mark. The new
  header is the height that the wrapped one had already reached.

- **A fresh load offered an undo of the look that it opened on.** The app applies
  its opening preset from an effect on mount, and that is a state change like any
  other. The history recorded it, and the first press of undo left bare defaults. `clear()` now carries its intent across the commit that prompted it.
  A clear on its own empties the stack a moment before the entry that it is meant
  to disown gets pushed.

## [1.10.0] — 2026-09-02

### Added

- **Undo and redo.** Two hundred and fifty parameters and no way back: a slider
  nudged past the good value was gone. `⌘Z` and `⌘⇧Z` now work anywhere outside a
  text box. The buttons sit beside *Reset all*, because a shortcut that nobody is
  told about is a feature only its author has.

  It covers everything that the panel can change: the four parameter objects,
  both gradients, the text layers, the vector layers and the coordinates that
  those layers point at.

  A drag is one step. The panel emits a change per frame, and one entry per frame
  means forty presses to cross one slider. Changes that arrive inside the
  coalescing window thus belong to the same gesture.

  `⌘Z` is the one chord that the app takes, against the rule that every shortcut
  is a bare key. Undo is where that reasoning runs the other way: `⌘Z` means undo
  *in the application* on every platform and in every editor. Inside a text box
  it still belongs to the browser, so a typo in a text layer is taken back on its
  own.

### Fixed

- **Pen layers in the SVG were named after the internal ids.** A stream network
  exported as "Dag", reticulation as "Retic", a watershed as "Shed". Every
  multi-pen mode also carried a stray separator from the regex that spaced out
  the capitals: "Contours- Minor", "Swiss- Scree", "Riso- A".

  The names now come from the mode registry, with the separator that the vector
  layers already used: "Contours · Minor", "Rock & scree · Scree", "Riso · Ink
  A". The label on a pen layer is the only thing that the person at the plotter
  reads, so it is worth being a name.

### Changed

- **The hidden pass is a pen layer of its own.** It used to be a second group
  inside the layer of the visible pass, which reads as one pen with two
  opacities. It is not one: a hidden stroke carries its own colour and its own
  opacity by definition. On paper it is a different pen, or a pass to delete
  before plotting, and either decision needs it separable.

## [1.9.2] — 2026-09-01

### Fixed

- **Reset all now resets everything.** It meant six state objects: terrain,
  style, particles, view and the two gradients. The vector layers and the free
  text were not among them. A reset thus left a fetched province of roads, an
  uploaded track and a typed title on top of bare defaults. That is the
  one state the label of the button says it does not produce.

  The Undo puts all of it back, and for the vectors that means both halves: the
  style records *and* the coordinates that they point at. One without the other
  is a layer list that draws nothing.

  The Overpass response cache is deliberately kept. That is where this differs
  from the clear that runs when a new raster is loaded: there the cached
  responses are keyed to an extent that can never be asked for again, while here
  the raster has not moved. Keeping them makes fetching the same layers back
  instant.

## [1.9.1] — 2026-09-01

### Fixed

- **A high-severity `browserslist` advisory.** 4.28.2 to 4.28.8, with the five
  data packages that come with it. Nothing user-facing changed: the declared
  ranges in `package.json` are untouched, so this is a lock-file move inside them.

  The advisory never reached anybody. `browserslist` arrives only through
  `autoprefixer` and `eslint-plugin-react-hooks`, both of which are build-time,
  and it appears in no file in `dist/`. Both reports also need input that a local
  build does not have: a hostile `browserslist-stats.json`, or an unbounded
  stream of distinct queries.

  It is fixed anyway. A known advisory in the tree is a thing to answer, rather
  than to explain every time somebody runs an audit. `caniuse-lite` feeds
  autoprefixer, so the emitted CSS was the one thing at risk of moving. Every
  one of the 19 built files is byte for byte what it was before.

## [1.9.0] — 2026-09-01

### Added

- **A fetch says how far along it is.** The wait has three phases and only two of
  them can be measured, so the panel reports each one for what it is.

  Between the POST and the first byte there is nothing at all: no length, no
  bytes, not even a status. Overpass withholds response headers until the query
  has finished running. On a province that stretch is most of the wait. It
  reports as indeterminate, with the elapsed time against the budget of the
  server. A bar that sits at 0% for ninety seconds and then races to the end says
  the wrong thing about which part is slow.

  Once bytes arrive they are real progress. The body now reads through a stream
  reader rather than in one call. Overpass sends chunked and rarely declares a
  length, so the count pre-flight supplies the denominator instead, at about
  1.1 kB an element. `JSON.parse` after it is one blocking call that cannot be
  subdivided, so its label is set before it runs rather than animated through it.

### Changed

- **A roll never turns on a murmuration.** A flock is a decision about the scene
  rather than about the drawing. A hundred thousand animated boids with a roost,
  an updraft and an optional predator is not a look that you arrive at by dice.
  Rolled at random it was the one thing that people switched off again. The
  hologram still rolls: a static point cloud in the shape of the terrain is the
  same kind of decision as the rest of a roll.

  No seed changed. The particle draws were the last consumers of the random
  stream. The drawing, the palette and the background of every previously rolled
  seed are thus identical. Checked over 600 seeds: 26 of them used to roll a
  flock, and each one now rolls a hologram instead.

- **Race Line reaches 250 drop-ins.** It stopped at 20. Measured on a 512×512
  grid, 250 drop-ins cost 85 ms, which is the same band as the screened ink
  modes. Each drop-in blanks a radius of Spacing around itself, so that the braids
  do not all start on one summit. A high count thus needs a low Spacing to have
  anywhere to put them. Ask for more than the terrain has room for and you get
  what fits.

### Removed

- **Exploded Frame.** The lattice and the bracing rule went with it, because
  nothing else used them. A comment claimed that Section shared the lattice, and
  the call sites said otherwise. Section is unaffected and now stands on its own in
  the mode documentation.

  A preset that enabled it draws nothing for that layer. No bundled preset did.

## [1.8.0] — 2026-09-01

### Added

- **Text layers.** A contour letters its own height and a peak letters its own
  name. Both are derived: the string comes from the data and the place comes
  from the feature. Neither can put a title on a plate, name a valley that the
  survey never named, or sign it.

  A text layer is that same lettering with the derivation removed. You supply
  the words and the place. Everything else is what a point label already had,
  because it is the same code. That is the four Space Mono faces or any of the
  49 stroke faces, bold and italic, size and alignment. It is also the two
  offsets, the fill with its own colour and opacity, and the outside stroke.
  The plane that it stands in follows the camera, or takes a Tilt and a Spin of
  your own.

  Add as many as you want. Each one is a layer with its own ink, so a recolour
  costs a frame rather than a rebuild. They stack and reorder by drag, exactly
  as the vector layers do. The app appends them last, which is what draws them
  in front of the plate that they annotate. Each one leaves the SVG as real
  `<text>` in its own named pen layer. A plot thus stays separable by pen, and
  the words stay editable in Inkscape.

  Two decisions worth knowing. Placement is a fraction of the plate rather than
  a world coordinate, and the app samples the ground under it. A title placed on
  a summit thus stays on that summit when the resolution or the exaggeration
  moves. A text also restores with the session, but is deliberately absent from
  a *preset*. A preset is a look and travels to the rasters of other people,
  while the words that you typed are content. That is the same line the app already
  draws for hidden features and uploaded icons.

### Changed

- **The pipeline documentation names the lettering pass.** Four passes run
  between the worker and the renderer, and none of them was in the diagram. They
  are on the main thread because a face is fetched rather than computed, and the
  worker has no fonts. An SVG icon also needs a rendered document to flatten. That placement is also what makes size, lift and orientation cost a
  frame rather than a rebuild.

- **`useStackDrag` and `GripIcon` moved out of `Sidebar.jsx`.** Two stacks use
  them now, and a shared control imported from the file that renders both is a
  cycle. The hook lives in `panel/stackDrag.js` rather than beside the
  components, because a hook in a components file breaks fast refresh.

## [1.7.0] — 2026-09-01

Colour. Every draw mode until now took its colour the same way: one scalar, into
one shared gradient, sampled once per vertex. These five break that in five
different places.

### Added

- **Five colour modes.**

  **Indexed** makes colour a lookup rather than a sample. Two terrain quantities
  index one small palette: elevation tier by slope class. A snowfield and the
  cliff beside it thus get different inks. A one-dimensional ramp cannot do that,
  because both of them are high. Between two adjacent entries there is no blend but a
  4×4 Bayer screen, and the checkerboard reads as a colour the palette does not
  contain. It is the dual of Bitplane: that mode quantises geometry and leaves
  colour continuous, this quantises colour and leaves geometry continuous.

  **Outrun** is the first thing in the tool that adds light instead of ink. A
  wide dim halo composites additively under a near-white filament, so where
  contours crowd the halos sum and the ground between them lifts. The two halves
  must be two layers: `layerStyle` resolves one width per layer, so a fat halo
  under a thin core is impossible in one. The halo needs a dark background,
  because additive light cannot darken anything. The filament composites
  normally, so the mode is still legible on paper.

  **Riso** is three spot inks, each carrying a different reading of the terrain,
  each screened at its own angle and multiplied together. Every colour past the
  first three is one the machine never held. Two controls decide which machine
  you are printing on. **Registration** above zero is a duplicator and at zero is
  a press. **Coverage cap** drops the weakest ink per cell once the three of
  them want more than it allows. That is why an overloaded press goes flat in
  the shadows.

  **Mineral** classifies the ground into five materials by slope and curvature,
  and gives each one a flat colour and its own grain. Colour means a rock type
  rather than a height, the way a geological sheet reads.

  **Watershed** labels every cell with the sink that it drains to, and gives each
  catchment one flat ink. The divides are ridgelines, which is why they look
  drawn rather than imposed. Stream Network already walks this graph to
  accumulate flow. This reads the same walk for identity instead of for volume.

- **Speed, as a hypsometric axis.** The descent family carries a velocity that
  nothing outside it can reach. It is a fourth choice beside Elevation, Slope
  and Aspect. Every other mode passes no speed. There the axis falls back to
  slope, rather than a draw of the whole layer at one end of the ramp.

- **Blending on line layers.** `AdditiveBlending` appeared exactly once in the
  whole codebase before this, on the sun indicator. Line layers now take a
  blending mode, which is what Outrun and Riso are built on.

### Fixed

- **The descent family drew a speed ramp and called it Slope.** Fall Line, Berms,
  Air and Race Line filled the second slot of `computeVertexColor` with velocity.
  The button marked Slope thus inked those four modes by speed, and only those
  four.
  Speed has its own name and its own slot now, and Slope in those modes is slope.
  A preset that uses one of the four with a hypsometric Slope tint looks
  different after this change.

- **A layer with fills and no strokes was dropped in silence.** The sub-layer
  dispatch skipped anything with an empty `positions` array, which was correct
  while every layer had strokes. The renderer dropped it a second time. Three of
  the new modes are area and no line, and produced nothing at all.

- **Area-fill cells fought the terrain surface in the depth buffer.** A cell is
  flat at its own elevation while the surface between cells is interpolated, so
  its corners are inside the hill. The lid material carried a positive depth
  bias. That is right for a pillar cap above the ground and wrong for a cell in
  it. Turning Occ. Dist up appeared to fix it because that control
  pushes the *terrain* back, not the cells forward. Surface-hugging fills take
  the bias an area fill takes, so they are correct at any Occ. Dist.

- **Occ. Dist reaches 50.** It was capped at 25.

- **The area modes exported an empty SVG.** The exporter reads strokes and never
  looks at fills. Each cell edge where the ink changes is now a real stroke. The
  plot is thus the outline of each region rather than of each square, and each
  stroke carries the base ink of its region. Measured on the sample plate: Indexed
  plots 6 inks, Mineral 5 and Watershed 10.

- **Surprise me moved under the cursor.** A roll is a preset, and applying one
  opens and shuts every mode section to match. That changes the height of the
  panel, and near the end of the scroll the browser clamps `scrollTop` and the
  whole column slides. Measured before the fix: 60 px of drift on half the rolls,
  which is a whole button. A scroll anchor holds the button still, and the
  sections still track the look.

## [1.6.3] — 2026-08-31

### Changed

- **The documentation is rewritten in Simplified Technical English.** Eleven
  Markdown files now follow ASD-STE100: `README.md`, the seven files in `docs/`,
  `docs/images/README.md`, `public/PROVENANCE.md` and `tests/testdata/README.md`.

  The rules are structural, not cosmetic. A descriptive sentence takes at most 25
  words, and an instruction at most 20. Every sentence is active voice in a
  simple tense. There is no `should`, `would`, `may`, `might` or `could` — only
  `can`, `must`, or the action stated directly. A condition comes before its
  command, and one instruction goes in one sentence.

  The vocabulary is fixed across all eleven files, and one word carries one
  meaning. **parameter**, never `config` or `settings` or `options`. **make sure
  that**, never `check` or `verify` or `ensure` or `confirm`. **show** for the
  interface, and **render** only for 3D geometry. **but** for `however`, **thus**
  for `therefore`, **because** for `since`.

  The facts are unchanged: the rewrite moves style, not content. Every measured
  number, file name and stated reason is the one that was there before. Code
  blocks, math blocks, tables and every internal anchor are unchanged too.

  Two things are deliberately out of scope. The licence files keep their exact
  text, because their own terms require it. British spelling stays. Rule 1.14
  asks for American spelling, but spelling affects nothing that the other rules
  exist to fix.

  This file is untouched. It records what shipped, written at the time that each
  version shipped. A rewrite of a released entry changes the record rather than
  the documentation.

### Fixed

- **`package-lock.json` recorded version 1.4.0.** Each version bump from 1.5.0 to
  1.6.2 changed `package.json` alone. The lock file thus went four releases out of
  date about the version that it locks.

  `npm install --package-lock-only` corrects the two fields, and it changes no
  dependency. That the diff is two lines is the evidence: the tree itself was
  already in sync, and only the version had drifted.

## [1.6.2] — 2026-08-31

### Fixed

- **The logo never rendered in its own typeface.** `logo.svg` asked a browser to
  fetch Space Mono from Google, and the README embeds it as
  `<img src="public/logo.svg">` — a context in which browsers refuse every
  external load, fonts included. Measured: opened as a document the file made two
  requests to Google and rendered correctly; inside an `<img>` it made none and
  fell back to `'Courier New'`. The wordmark has been a slab serif everywhere it
  is actually used.

  `npm run logo` flattens the text to outlines, from the same
  `space-mono-*.json` the 3D labels are lettered with. Nothing to fetch, nothing
  to fall back to, identical in a README, a browser tab and an editor — and
  *more* faithful than the text was: the browser hinted the `b` ascender to
  0.639 em where the font draws it at 0.700, which is where the outlines put it,
  to within a twentieth of a pixel. Run widths are unchanged.

  `og-image.svg` had the same dead import and gets the same treatment. The social
  card itself is `og-image.png`, a separate composition with the wordmark already
  rasterised into it, and is untouched.

## [1.6.1] — 2026-08-31

A licence-compliance pass over what the project ships and what it exports.
Nothing here is a feature; every item corrects something that was already
wrong.

### Fixed

- **The OFL text did not ship with the fonts it covers.**
  `public/fonts/single-line/LICENSE.txt` carried the copyright notices for the
  EMS, Relief SingleLine, Relief Pendot and DearPlotter faces and then pointed
  at somebody else's repository for the licence itself. OFL 1.1 condition 2
  requires each copy of the Font Software to contain "the above copyright notice
  **and this license**", and a pointer is neither. Space Mono's own copy was
  already correct and is unchanged — and, checked while in there: its copyright
  line reserves no font name, so the derived `space-mono-*.json` are free to keep
  the name.

- **No third-party notice survived into the bundle.** `dist/` is published to
  Pages, so it is a distribution of React, three.js, zustand, geotiff, lerc,
  pako and eighty others — every one of which asks that its notice travel with a
  copy. MIT says "included in all copies", BSD and ISC say it in their own
  words, Apache-2.0 §4 wants a copy of the licence. Minification strips all of
  them; measured, exactly one incidental match survived across every chunk.
  `dist/THIRD-PARTY-NOTICES.txt` collects them, and `build` generates it, so a
  `dist` without notices cannot be produced by accident.

  Six packages declare a licence and ship no copy of it, and for one that is not
  merely untidy: `lerc` is Apache-2.0 and does reach the bundle, and §4(a)
  requires giving recipients a copy of the licence — an SPDX identifier is a
  reference, not a copy. The text is taken from a sibling declaring the same
  identifier, which keeps the generator self-maintaining rather than carrying
  licence blobs that drift out of date.

- **Only the SVG credited OpenStreetMap.** OSM data is ODbL, and §4.3 attaches
  its notice to the *Produced Work* rather than to the application — so a plate
  posted as a PNG carried no indication of where its roads came from. Every
  export that can carry the credit now does: a `tEXt` chunk after `IHDR` in the
  PNG, the 80-byte header of the binary STL, a Matroska `Tags` element in the
  WebM. Nothing is drawn into the picture; a credit burned into the pixels is a
  change to the artwork, which is not something a licence obligation gets to
  make on the user's behalf.

  Two are narrower than the rest, deliberately. The STL **plate** is the terrain
  surface and never contains OSM data, so only the ribbons file is credited, and
  only when a layer that actually contributed a ribbon came from OpenStreetMap —
  which is not the same as an OSM layer being visible, since ribbons default to
  GPX. And the WebM says it out loud as well as writing it down: a container tag
  is read by `ffprobe` and by very little a viewer would open.

  The WebM's placement had to be measured, and the obvious answer was wrong.
  Chrome writes the Segment with an unknown size, so nothing records a length an
  insertion would invalidate — but that also means a demuxer has no length to
  seek against and no SeekHead to consult, and parses header elements only until
  the first Cluster. A `Tags` element appended to the end of the file is
  well-formed Matroska that **nothing reads**: ffprobe reported no tag at all
  until the element moved ahead of the first Cluster. A notice nothing reads is
  worse than no notice, because it looks like the obligation was met.

- **The app fetched a webfont from Google on every load.** Space Mono sets two
  words in the panel — the wordmark and Edit Mode's label — and came from
  fonts.googleapis.com. Licence-wise that was fine; it sat badly beside the
  promise that everything runs locally. The claim is about the user's *files* and
  stayed true, but "no server, no upload, no account" reads more broadly, and a
  request to Google reveals a visitor's IP whatever it is fetching. Self-hosted
  now, 9.6 kB, and a spec asserts the property rather than the implementation:
  loading the app issues no request to any host but its own.

### Added

- `npm run licenses`, which `build` runs. Scope is the production dependency
  closure; the dev tooling is not distributed and is not listed.
- `public/PROVENANCE.md`. `Heightmap.png` was the one asset with no stated
  origin — added in the first commit with no note, and its own metadata says
  only that Photoshop created it. A 1024×1024 16-bit greyscale plate is exactly
  what a real DEM export looks like, so an auditor cannot tell an original from
  something traced off Copernicus or swisstopo, both of which require
  attribution. It is original work. Recorded now, because the answer was only
  available by asking.

## [1.6.0] — 2026-08-31

### Added

- **Twelve new draw modes, from fifteen to twenty-seven.** The fifteen that
  existed were all a cartographer's marks — hachures, isophotes, Swiss rock,
  form lines. These read the same scalar field as something else: an arcade
  tilemap, a bare flashbulb, a snowboard, a braced steel frame.

  Twenty were built; seven were cut after being looked at in the app, and the
  pattern in what went is worth recording. Nothing was cut for being slow or for
  failing a test — every one of them worked. They were cut for describing
  something other than the ground: a signal, a display, a structure standing
  where the terrain is. The twelve that stayed all draw the mountain.

  - **Bitplane** — marching squares with the interpolation taken out. Where two
    cells land on different elevation tiers the shared cell *edge* is emitted
    whole and axis-aligned at the higher tier's height, so a curve becomes a
    pixel staircase; that refusal to interpolate is the entire difference from
    Contours. Between the plateaus, a 4×4 Bayer screen over the residual.
    Ordered dither is the wrong screen for a photograph and the right one here:
    a visible regular pattern is what a 16-colour ramp looks like shading a sky.

  - **Sprite Blocks** — the same quantiser drawn as blocks rather than as
    boundaries. Risers go to the *neighbour's* tier, not to a common floor:
    dropping every block to the base plate buries the stack in one mass of
    vertical lines, and what makes a voxel landscape legible is seeing exactly
    one riser per step, its height being the step.

  - **Flashbulb** — the first light in the tool that is not at infinity. Every
    other lit mode shares one convention (azimuth around, altitude pinned at
    45°, parallel rays), and parallel rays have no falloff. This puts a point
    light inside the scene, marches its shadows on the CPU at the same step
    count the surface shader uses, and grains the result with a 64×64
    void-and-cluster blue-noise tile — which carries a tone without printing a
    screen, the one thing that would kill a photograph. **Solarise** folds the
    tone curve for the Sabattier reversal.

  - **Halation** — blown highlights bleeding into the shadow beside them. What
    scatters is the *overexposure*, not the exposure gradient: on real terrain
    every ridge and gully is an edge, so a gradient-sourced bloom covers the
    picture instead of pooling beside the bright parts of it. Two inks — the
    grain with the bloom subtracted from it, and the halo itself — reading the
    blue-noise tile at a half-tile offset so they do not land on the same cells.

  - **Reticulation** — crazed emulsion. Worley cell *walls*, since the mark is
    the boundary between islands and not the islands: F₂ − F₁ < w over jittered
    feature points is nine bucket lookups per sample and yields an edge with
    thickness, which is what a crack has. A tone gate keeps it out of the
    highlights, which is what stops it being wallpaper.

  - **Fall Line, Berms, Air, Race Line** — descent with mass. Flow steps
    `p ← p − α∇H`: a massless particle that points exactly downhill, so it
    cannot overshoot, cannot bank, and stops when the gradient does. These
    integrate a *velocity*, under a yaw limit that means a fast rider physically
    cannot take a tight line. Fall Line draws the track and puts speed in the
    ink; Berms draw only the lateral load, so the straights vanish; Air draws
    the spans where the ballistic path clears the surface, on their true
    parabola; Race Line fans one drop-in into a braid and inks the fastest line
    heavier.

  - **Exploded Frame** — a braced space frame, pulled apart along Y with leaders
    back to place. A pin-jointed rectangular panel is a mechanism: it needs one
    diagonal, and *which* one depends on how it is being racked. The terrain's
    rack is its twist, so the bracing is placed by |h_xy| and oriented by its
    sign — a genuine reading of the ground rather than a texture over it. Three
    pens (chords, bracing, posts), so the SVG export separates by weight for
    free.

  - **Section** — the cut `elevMinCut`/`elevMaxCut` already performs, rendered
    as a drawing: heavy cut face in the plane, 45° hatch over the material
    below, faint outline for the ground beyond.

  - **Zero Crossings** — sign changes of the scanline after its own running mean
    is taken out. The density is the terrain's local *pitch*, which is neither
    slope nor curvature: dense on scree, empty on a glacier, however steep
    either is.

- **Seven new specs, thirty-one tests**, and the fields they run on were most of
  the work. A cone is the obvious test terrain and the wrong one for half of
  these — it is radially symmetric, so every descent runs straight down a fall
  line and Berms, Air and the carve slider all correctly do nothing on it.
  Ramp-then-flat isolates momentum; a rough field gives turns; a sharp step
  gives one lip and a plane gives none. The saddle that proves the frame's
  bracing had to be *H* ∝ (c−c₀)(r−r₀), because the saddle everyone reaches for
  first, x² − y², has h_xy = 0 and braces nothing at all.

### Changed

- **`SECTION_TERMS` moved out of `Sidebar.jsx`** into `panel/sectionTerms.js`, a
  leaf module with no imports, and `panel.spec.js` derives its expected section
  count from it instead of hard-coding one. The number was 33; adding modes made
  it 45, and a magic number was the weaker assertion anyway — it only ever
  caught a section that failed to render, never an index entry pointing at a
  section that does not exist. The leaf has to be import-free for the spec to
  use it at all, or importing the index would drag React and three.js into a
  Node-side test file.

- **`Sub` takes an optional label.** Flashbulb's bulb, tone, grain and shadow
  are four different questions, and thirteen unbroken sliders read as one.
  Existing call sites pass none and render exactly as before.

### Fixed

- **The architecture doc described a dependency list that no longer exists.**
  "Adding things" still named `useTerrainGeometry`'s hand-written array as step
  six and called forgetting it "the classic bug"; `src/params.js` had already
  replaced it with a key derived from `defaults.js`. Three places pointed at
  that array and now point at `GEOMETRY_KEYS`.

- **Both traps that replaced it are now guarded at import.** The rebuild key is
  built by *excluding* render-side params by regex, and several of those
  patterns are unanchored prefixes (`fill`, `point`, `pan`, `rotation`, `frame`,
  `texture`) because they must cover a whole family. A draw mode named
  afterwards can collide with one — `fillLines`, `rotationLines` and
  `pointSizeStipple` all match, all get classified render-side, and all give a
  control that moves while nothing happens. Separately, `geometryKey`
  concatenates into a string, so a non-scalar default stringifies to
  `[object Object]` however it is edited; that is why `gradientStops` is in
  `GEOMETRY_NON_SCALAR`, and nothing stopped a second one being added without
  it. `auditParamSpace` catches both at module load and is exported rather than
  inlined, so the specs can hand it a synthetic parameter space and prove it
  fires — a guard nothing ever proves catches anything is indistinguishable from
  no guard. It earned its place immediately: the render-side prefix list needed
  widening seven times as these modes arrived.

## [1.5.1] — 2026-08-28

### Fixed
- **Reset all is no longer overwritten by the preset the app opens on.** Reported
  against the deployed build: a reset gave bare defaults and then Alpine Survey
  a moment later. The opening preset is applied by an effect that waits for the
  preset files to arrive, guarded so it cannot land on input that got there
  first — but the guard was only set by *parameter* changes. The three paths
  that establish a whole look set neither of the two flags involved: Reset all
  cleared the preset tiles and left them alone, and Surprise me and loading a
  preset file both went through `applyPreset`, which deliberately does not mark
  its own work as an edit. The two flags were one question asked twice, which is
  how three call sites came to miss both; they are now one, spent by every path
  that establishes a look.

  It only showed once deployed because the 56 preset files were fetched in a
  sequential loop — one round trip each, imperceptible on a dev server and
  several seconds on Pages, all of it with a fully usable panel and the opening
  still in flight. That is the window being clicked through. They now load in
  parallel, which collapses it to roughly one round trip, and one unreadable
  preset costs its own tile instead of the other fifty-five.

## [1.5.0] — 2026-08-28

### Added
- **Erosion can be cancelled.** Hydraulic erosion is the third operation long
  enough to need a progress bar — 50 000 droplets by default, two million at the
  top of the slider — and it was the only one of the three with no way out. SVG
  and STL have shared an overlay, a progress channel and a Cancel all along.
  Cancel takes Undo's place while a run is live, since the two are never useful
  at the same moment. Abandoning is not reported as a failure and it disarms
  Undo: nothing was written, and offering to restore an identical raster is a
  promise about nothing.

- **A unit-test layer.** 87 tests over the modules that are just arithmetic — the
  box blur, area resampling, the bilinear tap, Douglas–Peucker, the projections,
  the layer-style cascade and the parameter registry — running in Node in about a
  third of a second. The end-to-end suite is right about what it covers, but it
  meant a deviation bound or a projection was only ever checked through a GPU, a
  dev server and a headed Chrome, eleven seconds into a spec. `npm run test:unit`;
  Playwright keeps `*.spec.js` and these are `*.test.js`, so neither runner can
  pick up the other's files.

### Changed
- **Clicking a control's label now works it.** Every row built a `<span>` for its
  label and handed the input an `aria-label`, so a screen reader was served but a
  pointer was not: clicking the visible word did nothing, on 10 px text. The
  label is a real `<label>` now. It deliberately wraps the text and not the help
  button beside it — wrapping the whole row would have made "what does this do?"
  also do it. Sliders also carry `aria-valuetext`, so a control the panel prints
  as `315°` is announced as `315°` rather than as `315`.

- **The rebuild contract is derived rather than transcribed.** Which parameters
  cost a worker rebuild was a ~180-entry array written out by hand, while the
  worker reads half of them through computed keys — so nothing could reconcile
  the two, and a draw mode added without touching the array got a knob that moved
  and changed nothing. It is now derived from the same registry that routes a
  parameter to its state object and asserts the four groups share no key. The
  derived set was verified identical to the array it replaces, 172 keys either
  way, before it was wired in.

- **The OpenStreetMap response cache is bounded.** It was a module-level Map with
  no cap holding raw Overpass elements — up to 400 000 each, the JSON of a whole
  valley — and every distinct query in a session stayed resident for as long as
  the tab lived. Responses now cap at three and counts at thirty-two, and both
  are dropped when a new raster makes them unreachable anyway.

- **GeoTIFF ingest reads one band and walks rows.** `readRasters()` decoded and
  allocated every band in the file when only the first is ever read — free on a
  single-band DEM, three times the peak on an RGB-packed one. The normalisation
  pass also computed a modulo and a division per pixel, before the branch that
  was their only consumer: 128 M integer divisions on an 8k raster, to maintain a
  bounding box.

### Fixed
- **A failed worker says so.** None of the four workers installed an `onerror`
  handler, so one that threw out rather than posting an error never reached
  `onmessage`. In the geometry hook that left the busy flag set for ever: the
  "Computing geometry…" overlay latched on, and only an unrelated parameter
  change tripping the cancel budget could clear it. Erosion sat on
  "Eroding… 0%" with no way back but a reload. The quieter half is that a failed
  rebuild leaves the *previous* picture on screen, which is exactly what a
  successful-but-subtle one looks like — so the two were indistinguishable.

- **A float DEM using −3.4e38 for voids no longer flattens the terrain.** The
  sentinel list held the positive float maximum but not the negative, and the
  other tests are `!isFinite` and equality with the file's declared
  `GDAL_NODATA`. A raster marking voids with the negative one and carrying no
  such tag read them as real ground 3.4e38 metres down; that single cell then set
  the normalisation range and flattened everything to a plateau. Magnitude is now
  the test, which covers both signs and every writer's variant at once.

- **A panel section header set `style` twice.** JSX keeps the last one and drops
  the rest silently, so a filtering-only cursor override never applied and the
  header went on offering a pointer over a control the filter had already made
  inert. The rule that catches this — `jsx-no-duplicate-props` — is now in the
  lint config, written out rather than installed, since the plugin that owns it
  stops at ESLint 9 and this project is on 10.

## [1.4.0] — 2026-08-25

### Added
- **OpenStreetMap over a whole province.** Fetching an extent the size of Styria
  did not work and could not have: the panel asked for every road class down to
  `footway` and every waterway down to `ditch`, over 16 000 km². Measured against
  the live API, that is about 1.2 million elements and a gigabyte of inlined
  geometry — past Overpass's own 180 s budget, past the 400 000 this can drape,
  and past what a tab can hold. It failed after minutes of waiting, and said only
  that it had failed.

  The extent now picks a **detail tier** by area (a 200 × 5 km valley is a small
  fetch, so area rather than the longer side). Under 2 500 km² nothing changes.
  Between that and 22 500 km² the footways, tracks, ditches and drains go, and
  only woods and lakes with more than a kilometre of shore are asked for. Above
  it, the trunk network, the rivers, the large woods and lakes, the peaks. Styria
  at that tier is 56 000 elements and 72 MB, which arrives in under a minute —
  and is the better sheet anyway, since every footpath in a province plots as a
  black smear. The tier is named in the panel, and one click overrides it.

  Two levers do the narrowing and both are server-side, because what matters is
  what is never sent: fewer tag values, and `(if:length() > n)` to drop small
  polygons and stubs by perimeter. 43 048 forest ways over Styria become 342 at a
  10 km perimeter, and the ones that survive are the forests you would draw.

- **A large fetch is measured before it is downloaded.** `out count;` runs the
  same search and answers with a number instead of a gigabyte, so an extent that
  cannot be draped is refused in seconds instead of after four minutes. Only when
  the answer is no does a second, per-category count run — it buys a refusal that
  names the offender, which is rarely the one you would guess: over Styria the
  heaviest category is not Buildings, which is already off by default, but
  Landuse & natural at 317 758 elements. Below 2 500 km² no count is run at all;
  a fetch that size has never been too large, and Overpass is a volunteer
  service.

## [1.3.3] — 2026-08-24

### Fixed
- **Contour levels are anchored to the ground, not to round world elevations.**
  The ladder started at the first multiple of the interval at or above the
  terrain's floor. World elevation is centred on zero and stretched by the
  exaggeration slider, so where that multiple lands has nothing to do with the
  terrain: on a full-range raster at exaggeration 1 the ground runs −50…50, and a
  30-unit interval put its lowest line 20 units up — two thirds of an interval of
  valley floor with no contour in it. Change the interval, or nudge the
  exaggeration, and the offset jumped to some other fraction of a step, so the
  lines reshuffled instead of subdividing, and the labels — documented as
  multiples of the interval climbing from 0 — read 1, 5, 9.

  Levels now sit at `min + k · interval`. The bottom band is exactly one interval
  thick whatever the interval and whatever the exaggeration, and the numbers are
  the slider's own. Level 0 is the floor itself: on solid ground it draws
  nothing, every corner being at or above it, and on a raster with NoData it
  draws the shoreline. Its threshold is tested a millionth of an interval below
  the floor, because *on* the floor a rounding error either way decides between
  nothing and a hairline traced around every cell at the minimum — which is
  exactly where a lake bed or a quarry floor is.

- **The contour interval slider says "(m)" and now means it.** It passed its
  number through as world elevation units, and a world unit is worth a metre only
  by coincidence: it is the raster's elevation range, clipped by the
  Shadows/Highlights handles, spread over 100 × the vertical exaggeration. On a
  641–2350 m alpine tile the slider's "4.0 m" was drawing contours 40 m apart —
  out by a factor of ten, and by a different factor on the next file.

  The metres are now converted, both ways: displayed from the stored value and
  divided back out of whatever is set. The interval itself is still stored in
  world units — what the marching squares threshold against, and what a preset
  written on a PNG means — so presets, sessions and the worker are untouched. The
  slider's range follows the raster as well, from about a thousand contours down
  to two, which is a usable slider on a 40 m quarry and on a 3000 m mountain.

  The exaggeration is part of that conversion, so moving it changes what the
  interval is worth on the ground and the readout follows the lines rather than
  pinning them. That is the existing behaviour of the interval, now legible
  instead of silent.

- **A contour label ignored the Shadows and Highlights handles.** The printed
  elevation mapped brightness back through the file's full range, but those
  handles clip and restretch it first — brightness 0 is wherever Shadows sits,
  not the file's lowest ground. Every number on a raster with the handles moved
  was wrong, and wrong by a different amount at each end of the range, which is
  precisely the error a reader cannot catch. Slider and labels now share one
  conversion (`metresPerWorldUnit` / `gridValueToMetres`), so they cannot drift
  apart.

- **An inverted terrain lost the contours on its steep ground.** The cell-major
  scan maps a cell's value range to a range of level indices, and read the low
  index off the low value. A negative exaggeration runs the levels *down* the
  brightness range, so the two came out crossed for any cell spanning more than
  one level: gentle ground still drew, cliffs drew nothing, and a full-range
  scarp drew nothing at all. The bounds are now ordered by index.

## [1.3.2] — 2026-08-24

### Fixed
- Dropped an unused loop binding in the single-line font build script, which
  `eslint` flagged; `respace` only ever touched the glyph values, never the
  character keys.

## [1.3.1] — 2026-08-24

### Fixed
- **A square-degree pixel is not square on the ground.** `gdalwarp -t_srs
  EPSG:4326 -tr 0.0005 0.0005` on an Austrian DEM gives a cell 55 m north–south
  and 37 m east–west, because a degree of longitude at 47°N is two thirds of a
  degree of latitude. Nothing about the file is wrong — every GIS draws it
  correctly — which is what makes it the renderer's job to notice.

  The mesh lays one world unit per pixel on *both* axes, so the country came out
  48% too wide, and the surface normals hillshade reads were tilted by the same
  factor. Contours, the STL and the SVG all inherit that grid.

  The correction therefore goes at the raster, before anything measures it. The
  cell's real shape is worked out from the CRS — degrees through cos(lat) for
  longitude and a near-constant 110 574 for latitude, projected units through the
  file's declared linear unit, so a US survey foot grid does not read as oblong
  — and the raster is resampled to whatever shape squares it up. Web Mercator
  needs no special case: its 1/cos(lat) inflation applies to both axes at once,
  so its cell stays square and only the ratio matters here. A 1% tolerance keeps
  already-square files off the resample path entirely.

  The *finer* axis is the one that shrinks. Stretching the coarser one instead
  would keep every sample, at the price of inventing detail along the other and
  paying up to 1/cos(lat) more memory for it — 1.5× in the Alps, 3× at 70°N —
  and nothing isotropic downstream could use resolution that axis does not have.

  The resample is an area mean rather than a nearest sample, because the Alpine
  ratio is 1.474 and divides nothing evenly: rounding to whole rows steps visibly
  on a ramp. NoData is kept out of the mean rather than averaged in — one -9999
  folded into a neighbour drags a real 1000 m cell to -4500 and takes the whole
  normalisation range with it — and a cell with no valid source at all comes out
  NaN, which every NoData test in the loader already rejects.

  The elevation-scale suggestion now reads the resampled column size rather than
  the file's, since squaring the pixel changed how much ground a column covers
  and that is the figure the suggestion turns on.

## [1.3.0] — 2026-08-24

### Changed
- **Isophote smoothing goes to 25 passes.** Worth knowing what that buys: the
  curve converges. Chaikin approaches a quadratic B-spline and each pass halves
  the remaining distance to it, so on the reference terrain total drawn length
  falls 16.4% between 0 and 2 passes and then by under half a percent all the way
  to 25, while cost climbs linearly — 32 ms at 4 against 343 ms at 25. Renders at
  4 and 25 are indistinguishable.

  The between-pass decimation holds segment count flat across the whole range, so
  nothing runs away; the extra passes are simply redundant rather than dangerous.
  **Detail** (`radiusIso`) is the control that actually makes a line broader,
  because it smooths the field before the light is measured off it rather than
  smoothing the trace afterwards. The help text now says so.

- **The SVG and STL exporters load on demand.** Both are pure opt-in paths and
  both are already called behind a deferred boundary with the progress overlay
  up, so there is no user gesture to lose. Entry chunk 1 447 → 1 427 kB raw,
  418 → 410 kB gzipped.

  That is a smaller win than expected, and the reason is worth writing down so it
  is not re-investigated. Measured from a sourcemap build: of 3 493 kB of source
  reaching the bundle, **three is 2 058 kB — 59%** — and React's runtime another
  12%. Both are needed on first paint, because the app is a canvas.

  three also cannot be trimmed from here. Since 0.16x it ships as two prebuilt
  files rather than per-class modules, and its exports map offers only `"."`, so
  the 725 modules under its `src/` are unreachable. As one enormous module it
  barely tree-shakes — `AnimationMixer`, `AudioListener`, `PositionalAudio` and
  `CubeCamera` are all in the output and nothing here uses any of them.

  Which puts the ceiling on splitting app code at roughly 4%. The flock and the
  audio pipeline are therefore left eager on purpose: a Suspense boundary inside
  the canvas and a ref through `React.lazy` is real risk in the most
  timing-sensitive code in the project, and it would buy two or three percent.
  The reasoning now lives in `vite.config.js` beside the raised warning limit,
  which says "this is expected" rather than silencing a problem.

### Fixed
- **The flock's beat impulse no longer scales with frame rate.** `burst` is an
  envelope rather than an event — it stays above zero for several frames after an
  onset — so a fixed kick on each of them added up in proportion to how many
  frames the machine happened to draw. Measured over one onset envelope:

  |            |  30 Hz |  60 Hz | 144 Hz |
  |------------|-------:|-------:|-------:|
  | before     | 1074.3 | 1995.2 | 4574.4 |
  | after      | 2148.7 | 1995.2 | 1906.0 |

  A 144 Hz display hit the flock 2.29× as hard as a 60 Hz one for the same music,
  against the 2.4× this was estimated at when it was first written down.

  The impulse is now scaled by the frame time, normalised to 60 Hz so the tuned
  values keep their meaning: 60 fps is unchanged and every other rate matches it.
  The remaining spread is discretisation — a rectangle sum of a decaying ramp
  sampled six times at 30 Hz against twelve at 60 — and shrinks as the rate
  rises. Edge-triggering would also have removed the dependence, but it turns a
  swell into a pop and would have meant retuning every burst value.

- **`detectBpm` no longer scores long lags on almost no evidence.** The
  autocorrelation divides by the overlap so long and short lags compare fairly,
  which stops being true once the overlap is small: the ceiling of
  `flux.length - 1` meant the longest lag averaged a *single* product and called
  it a correlation, so a clip barely longer than one beat period was handed a
  tempo decided by its own length. Every lag now correlates over at least half
  the signal. A clean 120 BPM pulse still reads 120.

- **Weave's Bands control no longer fights itself on the Onsets source.** An
  onset envelope is one number per frame, so every frequency sub-row of a lap was
  handed the identical value — and because the row budget is split
  `WEAVE_MAX_ROWS / bands`, asking for more of them bought duplicate rows at the
  price of laps. It did not merely do nothing there; it made the output worse.
  Pinned to one for that source, with the help text saying so. Unchanged for
  Energy, where bands are real.

### Added
- **Contour labels.** Each contour's height, printed *into* the line: the contour
  stops, the number sits in the gap at the line's own angle, and the contour
  resumes. Setting the number beside the line is what makes a page of nested
  curves unreadable, and it is the one thing this app's contours have never done.

  Placement runs in arclength along the chained stroke rather than per vertex, so
  labels do not bunch where marching squares happened to emit points closely, and
  each is nudged to the straightest spot in a window around it. A stretch still
  bent at its best is left unlabelled rather than mislabelled — the number sits
  on one baseline, and on a hairpin it would float off the curve it names.

  The work is split across the worker boundary because it has to be. Placing a
  label needs the contour as one chained stroke and breaking the line for it
  moves geometry, both worker work; naming the level needs the raster's real
  elevation range and drawing it needs a font, and neither exists in the worker.
  So the worker emits placements in world coordinates and `useContourLabels`
  letters them, the same division `useVectorLabels` already makes.

  With a GeoTIFF the label is metres. With a PNG it is height above the lowest
  ground — the world elevation is centred on zero, so using it would label half
  of an ordinary hill negative.

  Every contour at the label's level is erased inside the box the digits occupy,
  not just the one the label sits on. Reserving room by cutting the label's own
  chain *by arclength* leaves two ways for a line to end up across the number: a
  contour that hairpins comes back within a few units of the digits while being a
  long way off along the curve, and a different chain at the same level — the far
  side of a narrow ridge, the next ring in a tight nest — was never considered at
  all. On the reference terrain that put a line through 14 of 182 labels; it is
  now 0 of 182, with no placements lost.

  The numbers carry their own **colour**, resolved at draw time like any other
  layer's ink and defaulting to the contours' so they match their lines until
  told otherwise. This is the only draw-mode layer with a flat colour — every
  other is coloured per vertex from the hypsometric buffer, and lettering has no
  such buffer, because a number is not at an elevation the way the line it sits
  on is. Without one it fell through to `color || '#000000'` and came out black
  whatever the contours were set to.

  **Clearance** sets how much blank space each side gets, in the same world units
  as Size, replacing what was a hard-coded fudge factor. 0 lets the line run up to
  the digits; wider costs placements, because a contour that cannot hold the
  number plus its margin is left unlabelled rather than mislabelled — 182 labels
  at the default 4, 93 at 20.

  Outline faces export as editable `<text>` in their own pen layer; a stroke face
  letters its digits as strokes, the same bargain the vector labels take.

- **Isophotes — a fifteenth draw mode.** Lines of constant *illumination*. A
  contour joins points of equal height; an isophote joins points of equal light,
  which is the same construction over a different field and reads nothing like it
  on paper: the lines wrap the terrain the way a reflection wraps a polished
  object, bunching where the surface turns away from the sun and opening out
  where it faces it. Turning the Sun moves every line, which no other isoline in
  this app does.

  The Lambert field it traces is the one Engraving already hatches by, now shared
  rather than written twice. Where Engraving *thresholds* that field, this
  *traces its level set*.

  Two things the mode needs that Contours does not, both consequences of
  illumination being a **slope** rather than a height:

  - **A Detail radius.** A normal is a derivative of elevation, so the field
    inherits every cell-scale bump the DEM has and magnifies it — the same reason
    Ridge and Curvature blur before differentiating. Measured on the reference
    terrain, the level set runs to **1 386 994** segments at radius 0 and
    **87 372** at 6: the difference between a solid black mass and a drawing.
    The default is 6, and the control is exposed because crags and broad forms
    want different answers.
  - **A unit-cell drape.** An isophote is not level, so every vertex is draped
    onto the surface. Smoothing ends in a Douglas–Peucker pass which may replace
    a curve with a chord up to nineteen cells long, and such a chord is
    horizontally faithful while saying nothing about the ground beneath it — its
    two ends land on the surface and the segment cuts through the relief between
    them. Contours may decimate safely because a chord stays on the line. The
    walk now takes unit-cell steps: max span 18.79 cells → 1.41, one diagonal
    grid edge, and no plunging strokes at a clipped edge.

  NoData is a hole rather than a shoreline. Contours deliberately close isolines
  along the edge of the data, which is right for a coastline; there is no
  illumination where there is no ground, so an isophote drawn around a selection
  would be describing the selection rather than the terrain.


## [1.2.0] — 2026-08-23

### Added
- **Single-line fonts for vector labels.** 49 stroke faces, behind a **Use
  single-line font** toggle and a grouped picker on any point layer that letters
  its features.

  Every label face this app had was an *outline* font — Space Mono flattened to
  contours — so a plotted letter is the edge of the letter and the pen goes round
  each glyph twice, laying two lines down every stem and doubling them where
  strokes meet. A single-line face is the skeleton instead: the Hershey 'A' is
  three strokes to the outline 'A''s two closed contours. On the same pair of
  labels the SVG's label layer comes out **4.07× smaller** (14.7 kB against
  60.0 kB).

  The faces are the Hershey originals and Evil Mad Scientist's EMS conversions
  from [oskay/svg-fonts](https://gitlab.com/oskay/svg-fonts), plus the
  [Relief SingleLine](https://github.com/isdat-type/Relief-SingleLine) family —
  the last of these drawn as single-line from the start rather than converted,
  and carrying 423 glyphs against the collection's 216, which is the difference
  between labelling *Präbichl* and not. Relief ships in two cuts: the original,
  and Simon Cozens' **Pendot** fork, which redraws every dot in the font —
  periods, colons, i and j tittles, the accents built on them — as a single short
  stroke a pen can dab rather than a small circle it has to trace.

  Two more groups sit alongside them. **ISO 3098** — regular and italic — is the
  lettering standard for technical drawings, adopted in 1974: the only face here
  that was specified for exactly the kind of drawing this app produces, rather
  than drawn for something else and pressed into service. And three faces that
  were born on a plotter: the **Commodore 1520**, the four-colour ballpoint
  plotter sold for the C64, and the **Apple 410**, whose glyphs sit on a 16×16
  lattice — both recovered from the machines' own ROMs, so their letterforms were
  shaped by the same constraint this app exports for — together with
  **DearPlotter**, which was drawn for pen plotters on purpose rather than by
  necessity.

  Licences travel with the data in `public/fonts/single-line/LICENSE.txt`: the
  Hershey use-restriction requires its acknowledgement be distributed with the
  font data; the EMS, Relief and DearPlotter faces are SIL OFL 1.1; ISO 3098 is
  public domain; the Commodore 1520 is WTFPL and the Apple 410 MIT.

  Two faces needed work beyond reformatting. ISO 3098 is built from elliptical
  arcs — the standard defines the letterforms that way — so the build-time path
  parser learned SVG's `A` command, endpoint parameterisation and all. And its
  metrics had to be rebuilt rather than copied: the face reaches us from a
  specimen sheet on Wikimedia Commons, so all 319 glyphs share one inherited
  advance of 1100 units, which is the pitch of that sheet's grid. Against a mean
  ink width of 437 that set text as `E r z b e r g`. The standard specifies its
  own spacing in terms of cap height — letters `0.2h` apart, words `0.6h` — so
  that is what the advances are now, and the strokes are untouched.

  Unlike the outline faces, these are flattened at build time by
  `npm run fonts:single-line` rather than sampled at runtime. The runtime sampler
  would resample dead-straight strokes into hundreds of points only for
  Douglas–Peucker to throw them away, and would have to *guess* where subpaths
  break — which is the one thing a stroke font states outright, since every `M`
  in it is the pen lifting.

  Label fill is withdrawn while a stroke face is selected, and hidden in the
  panel: `labelFill` triangulates a closed contour, and a centre line encloses
  nothing.

- **Outline labels export as editable `<text>`.** Exporting an SVG with labels on
  used to write the lettering as paths, so a name could be re-coloured in
  Inkscape but never retyped or respelled. Each label now leaves as a single
  `<text>` element, in the face it was lettered in, positioned by an affine built
  from three projected world points — so a perspective label keeps its
  foreshortening without the size being computed twice.

  It is still stroked and unfilled, like every other layer in this export: the
  paths it replaces were the glyph outlines drawn in the label's own ink, and
  filling instead would drop the stroke colour and weight and turn a stroke-only
  label solid.

  Two honest losses against the strokes it replaces. A run is depth-tested at its
  origin only, so a name behind a ridge is present or absent rather than
  disappearing letter by letter — the same bargain the flock's streaks take. And
  a run whose origin falls off the page is dropped whole, where a stroke would
  have been cut at the boundary.

  This applies to outline faces only. A single-line face has no outline to
  reconstruct and no installed font to set it in, so it keeps exporting strokes —
  which is what a plotter wanted from it in the first place.

### Changed
- **The panel's spacing lands on a 4 px rhythm.** Twelve distinct margin values,
  seven gaps and twelve paddings, none of them chosen against the others — 6 px
  next to 8 px next to 5 px, because they were written months apart.

  Rounded to the nearest multiple of four, ties down, with 2 kept as a sub-step
  for hairline gaps. Ties round down because this panel's problem is length
  rather than airiness: thirty-two sections over three and a half thousand
  pixels, so where the scale was ambiguous the tighter step is the better
  default. Margins go from twelve values to five, gaps from seven to three, and
  the panel tightens by 48 px.

  The injected CSS is deliberately untouched: it carries control geometry — a
  3 px track inside a 19 px box, a 20 px help target, the thumb's −5 px margin —
  which is mechanism rather than rhythm.

## [1.1.1] — 2026-08-22

### Fixed
- **A clicked slider now shows that it is armed.** The focus ring was on
  `:focus-visible`, which withholds it until the first keypress — but clicking a
  slider already arms it for the arrow keys, so the state was real from the click
  and simply invisible. The moment you most need to know which of thirty-one
  sliders an arrow will move is the moment right after clicking one, which was
  exactly when the panel would not say. The original reasoning — that a pointer
  user dragging does not need a ring — is true of a drag and false of a click,
  and the click is the one that leaves state behind. Clicking anywhere else
  clears it, as before.

  The colour wells and section headers stay on `:focus-visible`: neither arms
  anything for the keyboard the way a slider does, so the original argument still
  holds for them.

## [1.1.0] — 2026-08-22

*Released together with 1.1.1; 1.1.0 was tagged in the
working branch but never deployed on its own.*

A UI pass over the panel and the picture it frames. The panel's shape is
unchanged — same 272 px column, same thirty-two sections, same order — and
nothing here touches GIS, projection, worker, rendering or export logic.

### Added
- **The app opens on a look rather than on bare defaults.** A monochrome line
  drawing on white is correct and is the least interesting thing this tool does,
  and a first-time visitor decides in about two seconds. Alpine Survey costs no
  more to draw — no particles, no ray-marched shadows, no sky-view pass — and it
  puts the Presets grid's selected tile on screen, which is how anyone learns the
  grid is there. One line under the file name names the current style and jumps
  to the grid. The defaults are untouched: *Reset all* and the randomiser still
  start from them, and a restored session still wins.
- **A `Btn` primitive.** Fifty-seven of the panel's sixty-three buttons carried
  their own font size, padding, radius, border, colour, background and cursor —
  one element, seven decisions, fifty-seven times, which is how one panel came to
  hold four button font sizes and four button radii. `Btn` owns appearance by
  state — quiet, ghost, primary, toggle — and leaves geometry overridable,
  because a full-width export tile and a two-character *all* are not one button
  in different padding. Nine call sites so far; the rest are genuinely bespoke.

### Changed
- **The picture is composed for the part of the window you can see.** The canvas
  spanned the whole window with the panel floating over its right-hand 272 px, so
  every scene was centred in 1440 while only 1168 was visible — the plate ran
  under the panel and off the edge. The canvas is inset now rather than the camera
  offset, which leaves the projection alone and lets every exporter keep reading
  its dimensions from `gl.domElement`. The paper frame follows the canvas too; it
  had been drawing the crop guide half a panel right of where the SVG would cut.
- **Design tokens are CSS custom properties.** One palette, published on `:root`,
  with the JavaScript exports as `var()` references — so all 407 call sites kept
  working untouched while the values became reachable from CSS. Six consumers
  cannot use a custom property (two 2D canvases, one hex-alpha suffix) and take
  the literal palette instead.
- **Thirteen font sizes become four roles.** 7, 8 and 9 px all collapse into
  micro 10; 11, 12 and 13 stay as body, label and display. Forty-seven sites. The
  9 px text was carrying section titles, every hint and every slider readout, and
  at that size on this ground it was a squint. It costs eighteen pixels of panel
  height, measured like for like.
- **Nine radii become three** — 2 for dense inline controls, 3 for small ones, 5
  for buttons, tiles and surfaces. Only 4 and 6 had to move. The Switch's 9 px
  track stays: that is a pill, not a radius on the scale.
- **Every toggle button passes AA.** White on `#3b82f6` is 3.68:1 and these
  labels are 9 and 10 px uppercase; `#2f6fe0` reads 4.7:1 under white and still
  3.77:1 against the panel. The segmented rows have been on the deeper fill since
  v1.0.0 — this is the rest of the panel catching up with a decision that was
  only ever half applied.

### Fixed
- **`Reset all` restored the style but left the section disclosures where the
  previous look had put them.** A style that switched Lines off collapsed that
  section, and the reset then turned Lines back on behind a shut disclosure.
- **The opening preset could overwrite work already in progress.** It is gated on
  fifty-six preset files downloading, so on a slow connection it arrived after
  the panel was usable. It now stands down once anything has been touched.
- **A one-pixel viewport/buffer disagreement at 2× supersampling.** The narrower
  canvas put the DPR clamp on an irrational ratio that three.js and GL rounded
  differently; the clamp is quantised to quarter steps so the buffer lands on
  whole pixels.

### Testing
- `tests/helpers.js` — `resetToDefaults()`, which states the baseline fifteen
  specs had been inheriting from the opening look rather than declaring. Setup
  only; no assertion was weakened. `discovery.spec.js` asserts the shipped
  opening state so that coverage did not disappear with it.

## [1.0.2] — 2026-08-21

### Fixed
- **Auto-rotate lurched before it started turning.** The canvas renders on
  demand, so a still scene draws nothing — but the clock behind `useFrame` keeps
  running, and the first frame after a quiet spell arrives with a `delta`
  covering the whole spell. Integrating that raw spent all of it in one step:
  after nine seconds of stillness the camera swung 96° before the second frame
  ever ran, against a steady rate of 7.8°/s. The frame delta is clamped to 50 ms
  now, so a stall can only ever cost motion rather than add it. The particle
  field had guarded against this all along with its own `Math.min(delta, 0.05)`;
  the clamp is one shared helper rather than two magic numbers.

## [1.0.1] — 2026-08-21

A multi-agent review of the 1.0.0 diff found fourteen defects, most of them in
what 1.0.0 had just added. Four were in the release's headline feature: settings
that survive a reload did not survive an auto-rotating plate, and a first visit
was announced as a restored one. They are fixed here, with regression tests for
the cases the original tests were too agreeable to try.

### Fixed
- **Auto-rotate stopped anything being saved at all.** The camera syncs into
  `view` every 150 ms while the plate spins and the save debounce was 400 ms, so
  every re-run cleared the pending write and scheduled another — it was postponed
  forever. The unattended hour with the scene turning is exactly the one the
  feature exists to protect. The debounce now has a ceiling: a continuous stream
  of changes can hold the write off for at most two seconds.
- **A first visit was reported as a restored one.** Opening the app loads its
  sample plate, which sets `terrain.resolution` — a real state change, so the
  settings were written even though nobody had touched anything, and the *second*
  visit announced that a session had been restored when all that came back were
  the defaults it would have used anyway. A stored set that says nothing the
  defaults do not is now no session at all.
- **Reset all cleared the session and then wrote it straight back.** The six
  state changes in the reset re-ran the save effect 400 ms later, so
  `clearSession()` was dead code.
- **A stored resolution was carried onto a raster it was never measured
  against.** `terrain.resolution` comes from `autoResolution(width, height)`
  exactly as zoom and pan do, and those were already excluded. Ending a session
  on a 12 000 px GeoTIFF and reopening put the ~1024 px sample plate on an 85×85
  grid, with nothing on screen to say why.
- **A restored mode came back drawing with its controls hidden.** `applyPreset`
  calls `syncSectionsToStyle` so that a look's own sections are open when it
  lands; seeding the same style straight into React state at mount skipped it.
- **The transparent-PNG toast named a file that did not exist.** The table said
  `alpha.png` where the writer produces `-alpha.png`, so the one message whose
  entire job is to name what was written said `Heightmap.alpha.png`.
- **A recording that ran its course said nothing.** The duration timer lives
  inside the recorder and calls `stopWebM` with the callback it was handed at the
  start, so wrapping the notification around the *manual* stop meant the ordinary
  case — letting it run out — wrote a file in silence. And `startWebM` swallowed
  a failed `captureStream`, so a browser that refused the canvas was still told a
  recording had begun.
- **A failed PNG capture reported success.** `finally { onPngDone('done') }`
  could not tell a completed export from a thrown one, so a lost context
  announced a file that was never written — and skipped the restore at the end of
  the capture, leaving the live viewport rendering at the capture's dimensions
  with every hairline the wrong width until the page was reloaded.
- **Filtering the panel unmounted sections instead of hiding them.** A collapsed
  section has always kept its children mounted behind a zero-height row, so a
  running Overpass fetch, the controller that could cancel it, the OSM category
  ticks and a layer's feature filter all survived being closed. Typing in the new
  filter threw them away and orphaned the request.
- **A typed value could miss the slider's own step grid.** Only sub-1 steps
  snapped, so 37 typed into a step-5 Azimuth was stored as 37 while the thumb —
  which cannot represent it — sat at 35: two controls for one value, disagreeing
  on screen.
- **A section header click while filtering silently collapsed it.** The filter
  forces every survivor open, so the click looked like it did nothing, and the
  section reappeared collapsed once the field was cleared.
- **A gradient change did not mark the preset as edited.** `applyPreset` writes
  both gradients, so changing one by hand is as much a departure as moving a
  slider — but the panel's gradient controls bypassed the check.
- **`\` stopped working after clicking a section header.** Headers became buttons
  in 1.0.0, and the handler skipped `BUTTON` — a guard `Controls.jsx` needs
  because Space activates a focused button, and backslash activates nothing. The
  shortcut stayed dead until focus moved elsewhere.
- **A section missing from the filter's index would render uncounted.** It is
  reported in development now, rather than showing "No section matches" beside a
  section that plainly matches.

## [1.0.0] — 2026-08-21

The drawing engine has been further along than the interface wrapped around it
for a while. This release is that gap closed: a UX review drove the running app
and came back with seventeen findings, and sixteen of them are here. Nothing in
the panel moved — it is the same 272 px column of collapsible sections, in the
same order — and every change below is additive to something that already
existed.

### Added
- **Settings survive a reload.** Terrain, style, particles, view and both
  gradients are written to the browser as you work and restored on the next
  visit. A look here is built over an hour of nudging a few hundred parameters,
  and a stray ⌘R used to return all of it to defaults with no prompt and no way
  back — the escape hatch existed, *Preset ⬇* writes the same object as JSON, but
  it sits in the Export section and nothing suggested it until after something
  had been lost. The raster is deliberately not stored: it can be a 256 MB typed
  array against a synchronous ~5 MB string store, and the app opens on its sample
  plate anyway. Zoom and pan are left out too — they are derived from the loaded
  image's dimensions, so a zoom carried over from a session that had a 12 000 px
  GeoTIFF open would frame the sample wrongly *and* make the panel's "75%" read
  against a base it was never measured from.
- **Find a control.** One field at the top of the panel narrows thirty-one
  sections to the ones that answer to what you typed, opened, with the control
  inside. Sections answer to a stated vocabulary rather than only their titles,
  because a mode's parameters are only mounted once the mode is on — so a filter
  built from what happens to be rendered could never find `azimuth` while
  Hillshade is off, which is exactly when someone is looking for it. Clearing the
  field puts the panel back exactly as it was.
- **Every draw mode shows its mark.** Thirteen rows reading MODE: ⟨cartographic
  noun⟩ were interchangeable to anyone who did not already know what a
  Strahler-order stream network looks like — which is most people, and exactly
  the people browsing. Each header now carries a 22×13 sample of the mode's
  defining gesture: the direction, rhythm and density of its strokes. Drawn
  rather than rendered, because a shrunk screenshot of the real output is mud at
  that size.
- **Vector Layers is always in the panel.** The section used to be conditionally
  rendered on a georeferenced raster, so the app's largest feature — OpenStreetMap,
  GPX, GeoJSON, labels, icons — was simply absent from the default session. That
  reads as "this tool doesn't do that" rather than "this tool needs a different
  file first". It now shows a disabled state naming the requirement, with the
  GeoTIFF loader in it.
- **The viewport says what it can do.** `grab` at rest, `grabbing` mid-drag,
  `crosshair` while it waits to be told where to cut a section — it was the
  default arrow in all three, which is the cursor a picture has. A hint bar names
  orbit, zoom and pan on first load and goes for good the first time you orbit.
  Edit Mode has had a bar like this all along; the main view is now held to the
  standard the app already set for itself.
- **Exports say what they wrote.** Every export ends with the file name it chose
  — `Wrote graz.svg` — which is the app finally mentioning a genuinely careful
  touch it has always had and never got to show. PNG, PNG α and the heightmap
  writer also put up the overlay while they work: the 4K capture is a synchronous
  render, a pixel read and a trim, long enough to feel like nothing happened,
  which is how three clicks became three queued captures.
- **Slider values can be typed.** A 69 px track spends about 1.4 units of a
  0–100 range on every pixel, and the output is a plot: spacing 4, angle 30°,
  weight 1 are values you set, not values you approach. Click the number, type,
  Enter — clamped to the slider's own range, Escape backs out. Edit Mode's crop
  fields have done this all along.
- **`\` shows and hides the panel.** "Show me the plate with nothing over it" is
  the most-wanted action in a tool that makes pictures, and it used to mean
  aiming at an unlabelled 22 px glyph.

### Changed
- **The panel header's Reset is now *Reset all*, and it offers an Undo.** Three
  other controls use the word for something harmless — the camera preset row, the
  mirror block, the crop — which taught that Reset is harmless, and then the
  fourth one replaced terrain, style, points, view and both gradients with
  defaults on one unconfirmed click. The scope is in the label now, and the whole
  previous state is captured before anything moves, so the toast that follows can
  hand it back. An Undo beats a confirm dialog here: a dialog taxes the deliberate
  case to protect the accidental one.
- **A preset tile says when you have left it.** `lastPreset` was cleared only by
  a *Surprise me* roll, so the highlight survived every slider you moved and every
  reset — in a wall of 56 thumbnails, the one piece of orientation the grid offers
  was also the least trustworthy. The tile keeps its border, because where a look
  started is worth knowing, and adds an *edited* tag rather than claiming the
  settings still match.
- **The panel's secondary text passes AA at the size it is set.** `MUTED` carried
  section titles, every hint and every slider readout at 9–11 px while measuring
  3.67:1 on the panel and 3.08:1 on a surface; it is now 5.53 and 4.65. White on
  the accent was 3.68:1 under 8 px uppercase — the dash-pattern selector, which
  decides how a line reaches paper, was a control you squinted at — so a filled
  accent under white text is two steps deeper at 4.7:1, and the 8 px labels are
  10 px.
- **Every shortcut is a bare key.** A chord belongs to the browser or the OS and
  now passes through untouched. See below for what that was costing.

### Fixed
- **⌘1 silently wrote an SVG, and ⌘5 started a screen recording.** The export
  shortcuts tested the physical key and nothing else: there was a guard for
  typing into a field and none for modifiers, so every accelerator built on
  `1`–`5` or `E` fired the app's handler too. On macOS ⌘1–⌘9 switches browser
  tabs — one of the most-pressed chords there is — so switching to your first tab
  wrote a file to Downloads, and ⌘5 began a WebM capture whose only sign is a
  badge at the top of a screen you have just navigated away from.
- **Turning Identify on hover off left a highlight that could not be dismissed.**
  The teardown cleared the hover but not the selection, and the only way out of a
  selection is a click on empty terrain — through the very listener that teardown
  had just removed. The orange highlight then stayed on the plate for the rest of
  the session: visible, permanent, and absent from every export, so nothing but
  the screen ever showed it was wrong. Clicking an already-selected row in the
  feature list now clears it too, which is the same escape by the other door —
  the list is how a selection is made while Identify is off, so it has to be how
  one is undone.
- **The keyboard could not open a section, so it could not reach what was
  inside.** Section headers were `div`s with an `onClick` — no `tabindex`, no
  `role`, no `aria-expanded` — and a collapsed section is a zero-height grid row.
  A keyboard user could reach the controls in the three sections open by default
  and never any of the rest. They are buttons now.
- **A focused slider looked exactly like an unfocused one.** `.hmr` set
  `outline: none` with nothing replacing it, while arrow-key nudging worked
  perfectly — and it is the only way to set a precise value from the keyboard. In
  a column of 31 identical sliders you pressed an arrow and watched the terrain to
  find out which one had it.
- **89 buttons and 31 sliders had no accessible names between them.** No
  `aria-label`, no `<label for>`, no landmarks, no headings, an unlabelled canvas.
  Voice control had nothing to match on and a screen reader got 31 anonymous
  sliders in a row. The six panel primitives already receive the label string;
  they now pass it on.
- **The inline help was behind the smallest target in the interface.** A 12×12
  `<span>` with an `onClick` — not a button, not focusable, well under any pointer
  minimum — gating some of the best writing in the app. It is a button in a 20 px
  hit box now, the ring unchanged. Sliders got the same treatment: the 3 px track
  left the thumb's overflow as the entire target, and the band is 19 px without
  the hairline moving.
- **A bad preset file arrived as a browser alert.** Every other failure in the app
  goes through a designed banner with a dismiss and a message built by
  `friendlyError()`; this one broke the frame with a system dialog and said only
  that you were wrong. It now names what to check.

## [0.10.1] — 2026-08-20

### Added
- **Vector layers are a stack you can drag.** There was no way to say what covers
  what: a fetch drew in the order OpenStreetMap's catalogue happened to be
  written in, and that was that. The list is now read the way every layer list is
  read — top row is the front of the scene — and a row moves by its grip, or by
  ↑/↓ with the grip focused. What changes with it is the whole picture: which ink
  is on top on screen, and which pen draws last in the SVG.
  A layer's own parts keep their order inside its slot, so a filled area now
  covers the layers below it instead of only tinting them, and a fill at 100%
  stays in the blended pass where the stack decides rather than in the opaque
  one, which would draw it before every line in the scene wherever you dragged
  it. Order travels with a preset. Uploads land on top, where you were looking.
  None of this reaches the worker — the stack is sorted out of its build key, so
  a drag across forty layers of a dense fetch is a frame rather than a re-drape
  of a valley of roads per step.
- **Point features can be drawn as an SVG icon instead of a dot.** Twenty-nine
  summits were twenty-nine identical dots; now they can be twenty-nine triangles,
  which is the surveyor's own symbol for one. Sixteen map-and-terrain marks ship
  in `public/icons/`, all from [Maki](https://labs.mapbox.com/maki-icons) (CC0),
  Mapbox's own POI set — so they are the marks a Mapbox style addresses by name,
  `danger` being the skull and crossbones a style calls `danger-15`. The grid is the whole set at a glance, with the
  category's own suggestion first; anything else is an upload of your own SVG.
  A Lift slider raises a marker off its point with a leader line down to it,
  which is what stops a summit icon being half-buried in the slope behind it.
- **Icons are drawn solid, with their holes cut out.** These are silhouettes, so
  a solid mountain is the mark Maki drew and the hollow outline of one is a
  wireframe of it — Fill is on by default, in the icon's own colour at its own
  opacity, since a summit going solid should not go the blue an area fill starts
  at, and 45% is right for a lake seen through contours and not for a glyph.
  The rings are sorted by containment before triangulation — a ring
  inside an odd number of others is a hole, belonging to the smallest ring that
  contains it — so the skull keeps its eye sockets and the mountain its inner
  peak. Triangulation is three's `ShapeUtils` (earcut with hole bridging) rather
  than the hand-rolled ear clipper this started with, which had no hole support
  at all. Switching Fill off leaves the outline, which is what a plotter draws.
  Viewport and raster exports only: the SVG is a line-art format and a fill is
  triangles.
- **Point features can be labelled with their name and their height.** A peak
  fetched from OpenStreetMap already carries both — its `name` tag, and the
  "1910m" the feature list shows from its `ele` — and they can now go on the
  terrain. The lettering is geometry like everything else here, so it takes the
  layer's colour and weight, the ghost occlusion and every exporter, and lands
  in the SVG as strokes in a pen layer of its own (`Peaks · labels`) — the
  lettering can be a different pen from the marks it labels. A feature with no
  name is left unlabelled rather than numbered, and the panel prints the counts
  ("18 of 29 named") so the gap reads as data rather than as a bug. Size, offset
  across and up, alignment and fill are all live, and the type is inked apart
  from the marks it labels — see the ink entry below. The label does share the
  icon's *plane*, because a name lying flat beside an upright summit triangle
  reads as a bug.
  The face is **Space Mono**, the one the erzberg logo is set in (SIL OFL 1.1),
  in regular, **bold**, *italic* and bold-italic — two switches, with regular as
  neither, each a separate file rather than a slant applied to one of them.
  Outlines cannot come from a browser — nothing hands back the curves of a glyph
  — so `scripts/build-font.js` converts the TTFs ahead of time into ~70 kB of
  path data each, covering ASCII, Latin-1 and the Latin Extended-A letters that
  Austrian, Slovene and Czech place names need, and a face is fetched only when
  a layer asks for it. `npm run font <ttf…>` regenerates them, and refuses a
  proportional face: the layout is a cursor and an addition.
- **An icon and a label each carry their own ink** — colour, stroke width and
  opacity, then fill with its own colour and opacity, and whether that stroke
  sits **outside** the shape or centred on its edge — independent of each other
  and of the layer's. A mark drawn *from* a layer is not the layer: a point
  layer's weight is its dot's **diameter**, 5 for a peak, and five units of
  stroke on a 25-unit mountain is a blob, while the weight that draws that
  mountain well closes up the counters of nine-point type. Amber summits under
  grey lettering is an ordinary thing to want from one layer.
  Everything but the stroke width starts as "the layer's own" and stays that way
  until touched, with a *Match layer* button to put it back; a mark's fill falls
  back through its own stroke colour first, so colouring an icon colours all of
  it. This removed two hacks: choosing an icon — or uploading one — used to write
  into the layer, thinning its weight and claiming its fill colour and opacity,
  because the glyph had no ink of its own. Picking an icon now changes the icon.
- **Strokes on filled marks sit outside the shape**, which is new — a line
  renderer only knows centred, and half a stroke width taken out of every edge is
  what closes up a glyph's counters. There is no geometric fix, since the width is
  in CSS pixels and the offset would be a world distance that moves with the
  camera; paint order does it instead, drawing the line at twice the width and the
  fill over its inner half from a slot after this layer's lines and before the
  next layer's anything. *Centred* is still there per mark. The SVG export writes
  the width the slider says either way: a plotter draws one pass along the
  outline, and doubling the pen would be a lie about the drawing.
- **Icons can be turned in 3D.** *Face camera* keeps them square to the view as
  you orbit; switching it off exposes Tilt and Spin, with a **Match view** button
  that snaps them to the camera — the same drawing, pinned, for composing a frame
  to export.

### Changed
- **A height reads `1910m`, not `1910 m`.** One string serves the feature list,
  the tooltip and the label drawn on the terrain, and at the sizes a plot uses
  the space was a gap as wide as a digit.
- **Hiding a layer is its own control.** The row's colour swatch used to double
  as the visibility toggle, which put "hide" and "delete" at opposite ends and
  left the swatch doing two jobs. There is now an eye beside the ✕, and the
  swatch is a colour chip that dims when the layer is hidden.
- **Each OpenStreetMap request carries a deadline.** One budget per endpoint,
  covering headers and body, set above the server's own `[timeout:180]`. A
  socket that accepted the connection and went quiet used to park the panel for
  ever — and, worse, defeat the mirror fallback, since the loop only advanced on
  a rejection or a bad status. One budget rather than a short connect timeout
  and a long transfer one, because Overpass withholds headers until the query has
  finished running: a tight header deadline would kill the legitimate slow
  queries this tool exists to make.

### Notes
- **The icon set is [Maki](https://labs.mapbox.com/maki-icons/) (CC0), a map set
  drawn filled — which sounds wrong for a line renderer and is not.** Twenty
  open-source sets were flattened through this very pipeline and compared, and
  the first pick was a *stroke* UI set on the reasoning that a stroke flattens
  straight into polylines while a filled glyph arrives as a hollow outline of
  itself. It does arrive as a hollow outline of itself. That is the point: for a
  map symbol the outline of the silhouette *is* the line drawing — the fill
  boundary of a skull and crossbones is a skull and crossbones, and its eye
  sockets are holes in the fill that come out as their own closed marks. The
  stroke set bought a lighter line (`danger` is 111 segments where a stroke skull
  was 52) and paid in vocabulary: no mountain, no volcano, no shelter, no
  viewpoint, and fourteen kinds of arrow instead. Prefer Maki's solid variants to
  its `-stroked` ones — a stroked ring is a filled band, so flattening traces
  both its edges and draws two rings where one was meant.
- **There is no path parser.** Every drawable SVG element is an
  `SVGGeometryElement`, so `<path>`, `<circle>`, `<rect>`, `<ellipse>`, `<line>`,
  `<polyline>` and `<polygon>` all go through `getTotalLength()` +
  `getPointAtLength()` — arcs and béziers exact — and `getCTM()` folds in whatever
  nesting and `transform` an uploaded file carries.
- **Subpaths have to be split, and not by parsing the `d` attribute.**
  `getPointAtLength` walks a multi-subpath path as one continuous
  parameterisation and a move between subpaths has no length, so walking it end
  to end draws a segment from where one subpath stopped to where the next began.
  Splitting `d` is the obvious fix and is wrong: a subpath starting with a
  relative `m` is relative to the previous subpath's end. Detecting the spatial
  discontinuity cannot be fooled — a real segment sampled at step `s` never
  advances more than `s`.
- **Icon geometry is built on the main thread**, because those APIs only answer
  inside a rendered document. That is where it belongs anyway: size, lift and
  orientation become render-side like colour, so dragging them is a frame rather
  than a rebuild, and it is what lets the icons follow the camera at all.
- Choosing an icon also thins an untouched dot weight. A point layer's weight is
  its dot's *diameter* — 5 for a peak — and the same number is the stroke width of
  the glyph replacing it. Five pixels of stroke on a 25-pixel mountain is a red
  blob, which is what the first working version looked like.

### Fixed
- **A query OpenStreetMap refused was then put to every other mirror.** 429 and
  504 are about the server and are worth asking elsewhere; a 400 is about the
  query and asking again only wastes a volunteer's bandwidth. The `throw` that
  said so landed in the same function's own `catch`, which files anything that is
  not an abort as "that endpoint failed" and moves on — so a malformed query was
  re-POSTed down the whole list before the error ever surfaced.
- **A preset saved before the stack existed came back inside out.** `vectorStyles`
  used to be written ground-cover first, and reading one of those arrays as a
  stack order puts landuse in front of roads. New presets carry a
  `vectorStackOrder` flag and only a preset that sets it has its order applied;
  an older one contributes its styles and says nothing about arrangement.
- **A preset that carried an uploaded glyph made its layer vanish.**
  `iconCustom` holds flattened geometry whose polylines are typed arrays, and
  `JSON.stringify` writes those as `{"0":…}` objects with no `length` — so on
  reload every loop over them ran zero times and the layer drew neither its icon
  nor its dots, having been told it had an icon. A preset no longer carries the
  upload, and `icon` falls back with it.
- **An icon whose `viewBox` did not start at `0 0` was drawn off-centre.** The
  origin was subtracted twice — once by `getCTM`, which carries the viewBox's own
  translate, and once by hand — so an uploaded `viewBox="-12 -12 24 24"` file
  landed half its own width out of place and could fall outside the unit box.
  Every bundled icon starts at `0 0`, which is why nothing shipped looked wrong.
- **Labels drew in front of the whole scene.** They are appended to the geometry
  rather than substituted into it, and `renderOrder` comes from the array index,
  so a layer dragged to the bottom of the stack sent its marks behind everything
  and left its lettering on top of everything. A label now sits in its own
  layer's slot, directly behind the marks it belongs to.
- **A second uploaded glyph with the same file name kept drawing the first.** The
  geometry memo told two custom icons apart by name alone, so replacing
  `icon.svg` with a different `icon.svg` changed nothing until some unrelated
  field was touched.
- **A mark came apart into patches of fill and patches of stroke.** An icon or a
  label is a flat drawing planted on a rough surface, so the terrain cuts through
  its plane — and the two halves of it were being cut in different places,
  because the fill carried a `polygonOffset` toward the camera and the stroke
  carried none. Along that intersection the fill survived where the stroke was
  rejected, and which of the two you saw changed with the camera. Both now take
  the same bias, deeper than the one an area fill uses: an area fill is *of* the
  surface and wants to hug it, while a marker stands a whole glyph's worth of
  geometry through the ground it is planted in. Lift is still what stops a marker
  being half-buried; this is what stops it being half-*eaten*.
- **A mark's fill no longer writes depth**, so which of the fill and the stroke
  covers the other is decided by the stroke's Outside/Centred setting rather than
  per-pixel by the depth buffer. Exactly coplanar geometry plus a stroke that is
  really a screen-space quad — its depth interpolated across its width — is a
  coin toss, and it read as one. Area fills are unchanged: they still write
  depth, which is what lets a lake at 100% cover the contours under it.
- The picker reported the *geometry's* id for an icon layer (`vec:7#icons`) where
  hover and selection name a layer, so a picked icon appeared nameless and its
  row unmarked.
- **The flattener sampled invisible geometry.** Icon sets pin their bounds with
  `<path stroke="none" fill="none" d="M0 0h24v24H0z"/>`, and hit areas and
  spacers are the same trick — each one drew a square around the icon it was
  meant to size. It now asks for the *computed* paint, which also catches
  `display:none` and a zero opacity.
- **A fill at 100% opacity was still see-through.** The fill material was
  permanently `transparent` with `depthWrite` off, so it stayed in the blended
  pass no matter what the slider said, and the terrain surface and every layer
  drawn after it composited over the top. At full opacity it is now genuinely
  opaque, which puts it in the depth-sorted pass where it covers what is behind
  it.
- **The flattener scaled by the rendered size, not the viewBox.** `getCTM()`
  includes the viewport transform, so an SVG sized in `em` or `%` — which is
  most of them, and everything an icon CDN serves — came out shrunk by the ratio
  between its CSS size and its viewBox. A 256-unit icon at the default 16 px
  arrived at one sixteenth scale.

## [0.10.0] - 2026-08-18

A GeoTIFF says where on Earth it sits. Until now the only thing that used that
was a single GPX track — one file, one line, one colour. Everything else about a
place, the roads and streams and forest and summits, had to be somewhere else.

This release makes the raster's extent a question you can ask OpenStreetMap, and
turns the answer into layers you can style, filter and point at. A live fetch
over a 12 × 7 km alpine tile came back as 3 476 elements and 112 662 coordinates
in 169 ms, sorted into 41 named layers: *Roads · Track (621)*, *Water · Stream
(558)*, *Landuse · Forest (135)*, *Peaks (29)*.

### Added
- **Vector layers.** With a georeferenced raster loaded, a checklist of OSM
  categories — roads, rail, waterways, water bodies, landuse, buildings,
  aerialways, peaks, boundaries — becomes one Overpass query over the raster's own
  extent. Each tag class that is actually present becomes its own layer, named
  *category · subtype*, with its own colour, weight, opacity, dash, visibility and
  removal. GeoJSON and GPX uploads join the same list.
- **Areas can carry a fill that follows the ground.** Rasterised into a lattice in
  pixel space rather than triangulated, so every corner takes its own elevation
  sample and the fill hugs the slope instead of hanging over it as a flat lid.
  Holes and multi-part polygons fall out of the even-odd rule rather than needing
  a triangulator, which is why this adds no dependency.
- **Per-feature selection.** A layer is no longer the smallest thing: expanding
  one lists its features with a checkbox each, so five peaks can be kept out of
  twenty-nine. Named features sort first, the rest get a stable `Track #118`, and
  a filter box plus a cap on rendered rows keeps a 621-feature layer from becoming
  621 DOM nodes.
- **Pointing at the terrain names what is under the cursor.** Resting on a feature
  shows its name and lights it up; clicking selects it, opens its layer and
  scrolls its row into view. Hovering a row does the same from the other end —
  both write one piece of state, so neither knows about the other.
- **Inverse projection.** `unprojectWgs84`, `isInvertible` and `bboxToWgs84` in
  `utils/geoCoords.js`, which is what lets the extent leave the raster's grid and
  become a query at all.
- Vector layers carry into the SVG export as one named Inkscape layer each — so a
  plot is separable by pen — and into PNG, PNG α and WebM. STL writes a ribbon
  solid for layers that ask for one, `<base>-vectors.stl`, default on for GPX and
  off for everything else.
- GPX track segments are kept apart rather than joined. A `<trkseg>` boundary is
  the recording pausing, and joining two of them draws a straight line across
  whatever lies between — on a mountain, a line through the mountain.

### Changed
- **The GPX Track section is now Vector Layers**, and a GPX file is one source
  among three. Its `colorGpx` / `weightGpx` / `opacityGpx` / `dashGpx` params are
  gone; presets written against them still work, applied to any GPX layer.
- Presets carry `vectorStyles` — the layers' styling and nothing else. Coordinates
  stay out, and so does the per-feature selection: `hidden` holds feature
  *indices*, which mean nothing against a different fetch of the same area, so
  re-applying them would hide five arbitrary peaks rather than the five chosen.
- `trackCoverage` is now `featureCoverage` and reads the flat ring form every
  source normalises to; `isTrackProjectable` is `isProjectable`.
- The stats footer counts area-fill triangles, because they are drawn triangles
  like the surface is.

### Fixed
- **A partial-coverage warning that cried wolf on every OSM fetch.** Overpass
  returns whole ways that cross the bbox edge, so partial coverage is the normal
  outcome there rather than a mismatch. It is now reported only when an upload is
  loaded, where it means something.
- **Peaks were nearly impossible to hover.** Three does not take a pick radius: it
  tests `distance < (linewidth + threshold) / 2` in CSS pixels, so a weight-5 peak
  at the original fixed threshold had a **5 px** target. The threshold is now
  worked backwards from a wanted radius, per layer, so it cancels out however
  thick each one is drawn. Measured across the same sweep of 440 pointer stops:
  **0.5% → 9.5%** hit rate, and peaks reachable **2 of 29 → 22 of 29**.
- **The hover tooltip truncated the names it existed to show.** It wraps now, and
  flips to the other side of the cursor near an edge instead of sliding under the
  sidebar. `Steinfeldspitze-Südwest-Gipfel` renders in full.
- OSM category classification was permissive enough to steal from itself: Water
  bodies ended with an unconditional `|| 'lake'` and swallowed every road and
  stream that reached it, while Landuse claimed `natural=water` and `natural=peak`
  before Water bodies or Peaks ever saw them. Every category now claims only the
  tag values it lists.
- `aerialway=t-bar` is spelled with a hyphen, not an underscore, and read back as
  "Aerial · t-bar".
- The STL exporter returned `undefined` on success rather than `'done'`.

### Notes
- **`bboxToWgs84` samples nine points, not four corners.** A projected extent is
  not a rectangle in WGS84 — a line of constant northing peaks in latitude at the
  central meridian — so an extent straddling its own CM has all four corners
  *below* its true top edge, by a few kilometres on a wide tile.
- **Simplify, then densify.** OSM geometry is drawn rather than recorded, and both
  directions need correcting: a digitised riverbank carries more detail than a
  30 m DEM can express, and a straight motorway can run 400 m between nodes, which
  as one 3D segment puts the road through the ridge between them.
- **Vector layers carry no per-vertex colour buffer.** One colour, resolved at
  render time, so recolouring is a frame rather than a rebuild of all fourteen
  draw modes — pinned by a test that counts worker rebuilds during a colour change
  and expects zero. This is also why they have no hypsometric tint: a feature has
  no elevation of its own, so it could only read the ground underneath, which is a
  different thing from what the draw modes mean by it.
- **The picker stays out of R3F's event system.** Attaching handlers to the line
  objects would put them in its interaction list and raycast every one on every
  pointer move. Raycasting a `LineSegments2` is O(segments) and the
  bounding-sphere early-out never helps here, since every layer's sphere covers
  the whole raster — so hovering is debounced to pointer-rest, a click picks
  immediately, and a drag stays an orbit because the click path measures how far
  the pointer travelled.
- **Three Overpass endpoints, not two.** Both of the first pair were serving
  504 "server is probably too busy" on the day this was written, on a query a
  third instance answered in seconds. Two is not redundancy.
- OpenStreetMap data is ODbL. `© OpenStreetMap contributors` appears in the panel
  whenever OSM layers are loaded, and as a comment in every SVG that carries them.
- Area fills are not exported to SVG. Correct output would need painter-order
  depth sorting of thousands of triangles against the software Z-buffer, and this
  is a line-art format; every filled area's outline is still there.

## [0.9.20] - 2026-08-17

A dense plate could lock the tab hard enough that Chrome offered to kill the page.
Not because the export is slow in any surprising way — a few hundred milliseconds
on an ordinary plate, seconds on a heavy one — but because all of it ran as one
unbroken block. Timestamping every frame during an export showed the shape
exactly: a single 242 ms gap on the *default* scene, with every other frame at a
healthy 17 ms. There was already an "Exporting SVG…" overlay; it simply froze the
instant it appeared, which is why it never seemed to do anything.

### Added
- **The SVG export reports progress and can be cancelled.** It hands the main
  thread back roughly every 24 ms, so the overlay paints, the bar advances through
  its three phases — depth buffer, hiding lines behind terrain, assembling — and
  there is a Cancel button on it. Longest unbroken stretch on the default plate:
  **242 ms → 39 ms**, with no change in wall time. The work was never the problem;
  doing it without pause was.
- **The STL export gets the same, and an overlay it never had at all.** It was the
  quieter version of the same bug: a fine-resolution plate blocked for 122 ms on
  the default heightmap — proportional to raster size, so seconds on a real DEM —
  with nothing on screen to say the app was doing anything rather than broken.
  Now **122 ms → 47 ms**, with a bar and a Cancel. An overlay without the pacing
  would have been the frozen overlay the SVG export already had.
- Cancel unwinds at the next yield and writes nothing. For SVG the download is
  simply the last statement; for STL the ordering is load-bearing, since the plate
  is written before the optional GPX ribbon — the ribbon path takes no pacer, so
  there is no yield after the first file exists and therefore no way to abandon a
  half-written pair.
- `utils/pacing.js`, shared by both writers, so there is one answer to "how does a
  long export stay responsive" rather than two that drift.

### Fixed
- Triggering an export while one is running would previously have been impossible
  — a synchronous block cannot overlap itself — and became possible the moment it
  learned to yield. There is now a single export slot, and the `1` and `4`
  shortcuts and both panel buttons are inert while it is taken. The slot is
  claimed through a ref rather than state: a state updater runs on the next
  render, so two triggers in the same tick would both find it empty and both
  start.

### Notes
- **`scheduler.yield()` is the wrong primitive here, despite being the modern
  one.** It resumes the caller as a *continuation*, ahead of rendering, so the
  work interleaves but the frame never lands. Paced entirely through it the page
  still froze for 121 ms at a stretch; through an ordinary `MessageChannel` task
  boundary, 39 ms. What this needs is not a prompt resumption but a repaint. The
  reasoning is in the code, because it is exactly the sort of thing someone
  optimises back.
- **A time budget is only kept as finely as it is checked.** The first cut
  consulted the clock every 256th item to avoid allocating a promise per
  iteration — but 256 segments carrying 64 occlusion samples each is 100 ms, so a
  24 ms budget was producing 122 ms stalls. The pacer now splits into a cheap
  synchronous `due()` asked on every 16th item and an `async yield()` that
  allocates only when it really yields.
- The flock loops are deliberately left unpaced. They read the *live* particle
  buffers — handed out uncopied so an export catches the frame on screen — so a
  yield mid-pass would splice two moments of the animation into one picture. They
  are small beside the segment walk.
- Output is unchanged, and checked rather than assumed: the same fixture still
  exports 33636 marks with no fill layer and 27178 with hillshade, and the same
  STL still carries 25209 triangles over the same Z range.
- Every new test was confirmed to fail against the unpaced code first — SVG at
  237 ms and STL at 147 ms against a 120 ms threshold, with progress collapsing
  from a smooth `[0, 8, 17, 25, 43, 63, 85, 96]` to `[0, 0, 85]` and `[0]`.
- PNG is deliberately left alone. It is one GPU render and readback at up to 8K,
  so there is no loop to pace — it could gain an overlay to stop the freeze being
  a mystery, but never a truthful progress bar.

## [0.9.19] - 2026-08-17

No new features. This one went looking for what was already wrong, and the honest
summary is that the bugs were not where a reading would have found them.

Sixteen and a half thousand lines of React had never been checked by a linter. The
`// eslint-disable-line` sitting in App.jsx was the tell: it suppressed a rule that
had never once run, which makes it decoration rather than a decision. What a linter
finds in a codebase this careful is not sloppiness — it is the residue of refactors
that landed correctly and left something behind.

Then a file-by-file sweep of the five densest modules. What it turned up were seven
faults sharing one shape: a quantity that is *correct in the ordinary case and
wrong in the exceptional one*, so no fixture could see it. `halfW` is a centring
offset that equals the half-extent on any full grid, and only an off-centre crop
tells them apart. Two longitudes subtract to an angular separation everywhere
except across the dateline. `+null` is 0, which is a real place. A frame is inside
the canvas until someone nudges it out. Each was invisible precisely where it was
tested, which is the argument for sweeping rather than waiting for a bug report.

Two of the four things that looked like regressions along the way were the test
harness starving itself, and one of those had been reporting a frozen canvas as a
feature failure. Both now say what they mean.

### Added
- **ESLint, correctness rules only** (`eslint.config.js`, `npm run lint`). Four
  blocks for the four environments already in the tree: browser for `src`, worker
  globals for `*.worker.js`, Node for the build and tooling, and Node *plus*
  browser for specs and scripts — the bodies of `page.evaluate()` run in the page,
  and pretending otherwise was 44 of the first run's reports.
- No stylistic rules, and none are coming. The house style is settled and a
  formatter would produce a 16.5k-line diff that buries the findings this exists
  to surface.
- The worker block is self-contained rather than an override, because flat config
  *merges* `languageOptions.globals` across every block a file matches: listing
  workers under `src/**` as well left `document` and `window` defined inside them,
  which is the one thing that block exists to forbid. Excluding the workers from
  the app block makes reaching for the DOM in a worker the lint error it should be
  — verified both ways with a throwaway worker.

### Fixed
- **Two mirror handlers that no button had called since `38c3ee8`.** ~45 lines
  implementing a destructive "double the heightmap" transform, orphaned when that
  commit replaced the image-data buttons with the live 3D symmetry arrows. The
  feature was not lost, it was superseded; removing them also orphaned two store
  selectors, which the linter then found in turn.
- Dead bindings elsewhere: an unused `gridMask` in the STL exporter (left over
  from before the NoData sentinel replaced it), two elevation-unit converters and
  the `elevRange` feeding only them, `innerH` in the profile chart, `size` in
  Scene, `devices` in the Playwright config, and a `React` import that the
  automatic JSX runtime made unnecessary.
- A dead store in the flow-field builder: `b0` was written on every step of every
  path walk and read only once, before the loop.
- `uvToWorld` was exported from ProfileOverlay and imported by nobody.
- The popup chart's `PAD` was a fresh object on every render, so the chart
  `useMemo` could not honestly depend on it. Hoisted to module scope beside the
  print sizes it is the counterpart to.
- Both empty `catch` blocks say why they are empty now, rather than reading as
  something forgotten.
- **A murmuration spec that blamed the flock for what the renderer did.** "The
  beat is visible in the flock" failed once in a full-suite run reporting
  `reacting 0.0 (floor 0.0)` while passing alone at its usual ~230. Zero at *every*
  probed frequency is the signature of a flat sample, not of a flock ignoring the
  music: the amplitude is measured on the pixel series minus its mean, so a
  canvas that never changes reads as zero everywhere. Under `frameloop="demand"`
  an occluded window is exactly that — the scene stops redrawing while
  `preserveDrawingBuffer` keeps handing `drawImage` the last frame. The capture
  now reports how many frames it sampled and how many were distinct (421 and
  ~340 in a healthy run) and asserts both before the beat ratios are believed, so
  a throttled window says so instead of accusing the feature.

- **A UTM zone that meets the dateline projected to nonsense.** `wgs84ToUtm`
  subtracted its central meridian from the point's longitude and fed the result
  straight into the Transverse Mercator series. Those are two longitudes, and
  their difference is not yet an angular separation: zone 1's central meridian is
  −177°, so a point at +179° — 4° to its *west* — came out as +356°. The series is
  a small-angle expansion, and A⁵ of 6.2 radians is not small; the easting was
  −9.7e8, which put the point outside any raster and got it dropped as ordinary
  out-of-bounds clipping. Silent point loss is the exact failure the null returns
  in this file exist to prevent. `dlam` is now wrapped into ±180°, which is a
  no-op for every zone that does not touch the antimeridian — the mid-zone control
  is bit-identical either way, and the fixed result matches the same point written
  as −181°, where the question never arises.
- **The GPX parser invented a point at (0, 0) from a `<trkpt>` with no
  coordinates.** `getAttribute` returns null for a missing attribute, `+null` is 0,
  and the `isNaN` guard passed it — so a malformed point became the Gulf of Guinea
  rather than being dropped. It counted in the coverage report's `total` and never
  in `inside`, which is how a track that landed perfectly well reported back as
  'partial' with a warning about a raster that was fine. The coverage tests use
  (0, 0) as their own example of a track in the wrong place, so a fabricated point
  was indistinguishable from a real one.
- A GPX elevation of exactly 0 m read as "no elevation recorded", because the
  parser ended in `|| null`. Sea level is data, and a coastal track starts there.
  Nothing consumes `ele` yet, which is the reason to fix it now rather than after
  something does.
- **The flock sized itself from a midpoint, not an extent, and flew off any
  off-centre crop.** `buildTerrain` returns `halfW = (minC + maxC)·scl / 2`, which
  is where the valid cells' *centre* sits — world X of cell c is `c·scl − halfW`,
  and every other consumer uses it that way. `makeTerrainField` read it as a size.
  For a full grid the two are the same number, since `minC + maxC` and
  `maxC − minC` both come to `cols − 1`, so nothing caught it; a lasso crop of
  columns 800…1000 of 1024 makes the offset 900·scl against a terrain 200·scl
  wide. Every horizontal radius in the simulation is a fraction of that span, and
  `BOUND_SOFT` — whose own comment reads "×the terrain half-extent" — placed the
  containment wall ten times too far out. Measured on a 20×20-cell crop: 32% of
  birds over data before, 96% after. `buildTerrain` now also returns the real
  half-extents as `spanHalfW`/`spanHalfH`, and the offsets are documented as
  offsets so the two cannot be confused again.
- **A new flock track reacted to the previous track's audio.** `loadFile` swapped
  the `<audio>` source and started a fresh analysis without clearing the old
  spectrogram, so for the length of that analysis the flock danced to the last
  track sampled at the new one's playhead — and if the spectrogram worker failed,
  it never stopped, while `source()` reported `'own'` throughout.
- Loading a track over a playing one left the transport showing it as playing:
  `loadFile` paused the element without saying so, and there is no `'pause'`
  listener, only `'ended'`. The first click of the play button then paused
  something already paused, so starting the track you had just loaded took two
  clicks. `release()` had always paired the two; `loadFile` was the outlier.
- **A frame nudged off the canvas exported hidden-line results computed from
  garbage.** With framing on, geometry was culled against the paper rather than
  against the paper ∩ the canvas, and Offset X/Y reach ±50% at Scale 100%. The
  depth sampler clamps its lookup into the buffer, so out there it returned the
  *edge* column's depth — strokes were kept or hidden according to terrain
  somewhere else entirely, with a seam at the boundary. The crop is now
  intersected with the canvas, so overhang is blank paper. The `frame` itself is
  deliberately *not* trimmed: it is the viewBox, and a page that quietly stops
  being the shape you chose would be the worse bug.
- The SVG's `width`/`height` were rounded to whole pixels against a one-decimal
  `viewBox`, which non-uniformly scales the sheet. An ISO 1500 × 1060.66 frame
  emitted `height="1061"` and came out at 1:1.4147 rather than 1:1.41421 — a
  rounding `frame.js` avoids on purpose by storing ratios exactly instead of as
  millimetres.
- `addSeg`, the funnel every segment of every draw mode passes through, allocated
  a rect and recomputed a length it already had on the framing-*off* path, which
  is the default. Verified unchanged by output rather than by inspection: the same
  fixture still exports 33636 and 27178 marks.
- **The suite ran itself 14 ways parallel and starved its own tests.** Playwright
  defaults to half the CPU count, so on a 28-core machine the suite opened 14
  *headed* Chrome windows, each with a real WebGL context and — for the audio specs
  — an AudioContext, against one GPU. Only one window can hold the foreground;
  Chrome throttles `requestAnimationFrame` in the rest and can stop compositing
  them. A warm run failed four tests, and none of them read as starvation: the SVG
  occlusion spec reported 255 105 marks, which is exactly the *unoccluded* total
  because its depth buffer was empty, and the beat spec reported a reaction of 0.0
  against a noise floor of 0.0, which is a canvas that never redrew rather than a
  flock ignoring the music. Two of the four were in behaviour no change here
  touches, which is what identified the harness as the cause.
  `workers: 1` now, and the trade is measured rather than assumed: 14 cold was
  16.3 min, 14 warm was 4.6 min with four failures, one worker is 4.7 min with 99
  passing. Serial costs about six seconds, because workers queueing for a single
  GPU were never buying throughput. The cold/warm gap is the trap — a cold Vite
  server staggers test starts and hides the contention, so the long-standing green
  parallel baseline was evidence about the compile cache, not about concurrency.

### Security
- **`nanoid` 3.3.17 → 3.3.18**, clearing the one advisory `npm audit` reported
  (GHSA-2v37-7h3g-55p8: a custom generator can loop indefinitely at size zero).
  It arrives as a transitive dependency of `postcss`, which allows `^3.3.16`, so
  the fix is a lockfile bump inside the existing range — `postcss` itself stays at
  8.5.25 and `package.json` is untouched. Build-time only: nothing here reaches the
  browser, and the app never calls nanoid with a custom generator. `npm audit` now
  reports 0 vulnerabilities.
- Confirmed inert rather than assumed: Vite content-hashes its assets, and a clean
  rebuild emitted the same `index-BtBz-PVY.css` and `index-pB-hHpda.js` as before
  the bump, so the shipped bundles are byte-identical.

### Notes
- The dateline, GPX-parser and off-centre-crop fixes carry regression tests, and
  each was checked against the unfixed code first — a test that passes either way
  is not a test. Where possible the assertion is an identity rather than a copied
  constant: +179° and −181° name the same meridian, so they must project alike.
- Fixture blind spot worth knowing about: every murmuration fixture built its
  terrain on a full grid, where `halfW` coincides with the half-extent. The new
  test uses an off-centre valid region, which is the only shape that can tell the
  two apart.
- `eslint-plugin-react-hooks` v7 ships the React Compiler ruleset — 16 rules, not
  the 2 this needed. Three of them (`immutability`, `refs`, `set-state-in-effect`)
  are structurally incompatible with react-three-fiber: driving three.js *is*
  mutating material uniforms in an effect, and the audio and worker hooks keep
  latest-value handles in refs read during render. Measured on this tree those
  three produce 47 findings and every one describes working code, so the config
  takes `rules-of-hooks` and `exhaustive-deps` and leaves the rest. The reasoning
  is written into `eslint.config.js` so the next person does not re-derive it.
- The 16 remaining `exhaustive-deps` sites are suppressed individually, each with
  its reason, because in this architecture a narrow dependency list is usually the
  design: a material is built once by a `useMemo` and kept live by a companion
  effect, so depending on the values it seeds would recompile a shader on every
  slider tick. Nothing was auto-fixed. ESLint 10 reports unused disable
  directives by default, so a suppression that stops being true will say so.
- `HeightmapLines`' `resolution` memo is the case that proves the point: ESLint
  calls `size.width/height` unnecessary, but they are the change-signal for an
  imperative `gl.getSize()` read. "Fixing" it would have frozen every line's
  thickness at its mount value.
- **The geometry rebuild contract was audited and is complete.** The 165-entry
  dependency list in `useTerrainGeometry` was diffed against every `p.*` the
  worker actually reads. The 21 apparent gaps are all accounted for: the
  weight/opacity/dash families are resolved render-side by `layerStyle`, and the
  fill switches reach the effect through the precomputed `p.needsSurfaceShading`.
  No knob is silently inert.

### Known, not fixed
Three findings from the same sweep are left as they are, because each is a
decision about how the tool should behave rather than a defect with one right
answer:
- **The beat reaction scales with frame rate.** `heard.burst` is a windowed
  continuous value, not an edge-triggered pulse, so `applyBurst` fires on every
  frame an onset stays above threshold and adds to velocity without a `dt` term.
  A 144 Hz display therefore delivers roughly 2.4× the impulse of a 60 Hz one for
  the same music. Either scaling by `dt` or triggering on the rising edge fixes
  it, and the two feel different — the impulse timing here was tuned across five
  releases, so which one is wanted is a taste call, not a bug fix.
- **Weave's Bands control fights itself when Source is Onset.** Every sub-row gets
  the same scalar `flux[frame]`, yet `bands` still divides the row budget
  (`maxUnits = 512 / bands`), so raising it quarters the lap resolution to
  produce duplicate rows; `bandLo`/`bandHi` are inert on that path too. Whether
  Bands should be disabled there or mean something else is a design question.
- **`detectBpm` scores long lags on very little evidence.** `acc /= flux.length - lag`
  normalises by a support that shrinks toward a single sample, so a clip just over
  the length guard gets a tempo set by `maxLag` rather than by its content. A
  minimum-support floor is the obvious fix; what it should be depends on the
  shortest clip worth reporting a tempo for.

## [0.9.18] - 2026-08-17

The elevation profile answered a question without saying what it was asked
about: two clicks went into the terrain, a chart came out, and nothing in the
scene said which two points it described. Orbit once and the section was
anonymous — a curve you had to take on trust, sitting over a landscape it no
longer pointed at.

### Added
- **The section is drawn on the terrain.** A pin at each end — green for A, red
  for B — and the line between them draped over the surface at the same 200
  samples the chart is built from, so it follows the ground instead of chording
  through it. The pins appear as they are placed: A stands on the terrain while
  you are still hunting for B.
- The line is drawn twice, a white halo under a blue core. The plate background
  is the user's to choose and neither colour survives it alone: on paper the
  halo disappears and the core carries, on an inked plate the halo is what makes
  the core visible. Blue is the chart's own line colour, and the popup's A and B
  labels now carry the pin colours, which is what ties the two together.
- Anchors live as long as the chart does, not as long as the picking mode —
  leaving profile mode is not the same as being done with the result. Closing the
  popup clears both.
- **The profile exports as a standalone SVG**, named after the source like every
  other export (`graz-profile.svg`). Ink on paper rather than the popup's dark
  card: the file exists to sit beside a plotted plate or inside a document, and
  both of those are white. It carries its own background rect so it does not
  composite onto whatever is behind it, plus the axis, the elevation range, the
  sample count and both ends labelled in the pin colours.
- Screen and file are drawn from one `chartGeometry()`, parameterised by size.
  Two copies of that arithmetic would be two charts that disagreed about where
  the line goes.

### Fixed
- Viewport aids stay out of exports. The section is scene geometry, so unlike
  the DOM frame overlay it *would* have been captured by the PNG pass, which
  renders the scene itself — it now carries `userData.viewportOnly` and that
  pass hides it, and it is suppressed during WebM recording as the frame overlay
  already was. SVG and STL never saw it: they read worker geometry.

### Notes
- `material-depthTest` cannot be pierced onto drei's `<Line>`: it builds the
  Line2's material itself, so at the moment R3F applies pierced props there is
  nothing to pierce and the whole Canvas throws. The overlay sets depth state
  through a ref instead.
- The overlay's lines are transparent even at full opacity. Three renders the
  opaque queue before the transparent one, so an opaque core is painted over by
  its own translucent halo whatever the render order says.
- Markers are sized against the terrain's footprint, not its relief: relief is a
  couple of units on a flat spectrogram and a hundred on an alpine plate, and a
  pin scaled to it is either a single pixel or a mast.

## [0.9.17] - 2026-08-14

The tool's main use is plotting, and an SVG export came out as whatever happened
to be on screen: the page was the content's own bounding box, so its shape was
an accident of where the geometry landed, and marks straddling the canvas edge
were written whole — the file already carried strokes outside its own viewBox,
which then had to be deleted by hand in Inkscape.

### Added
- **Paper framing.** A frame overlay showing where a sheet falls over the scene,
  with Scale, Offset X/Y and an inner Margin, and an SVG export that contains
  only what lands inside it. The page becomes the shape you composed for rather
  than the one the geometry happened to occupy.
- The picker lists **shapes, not sheet names**, grouped ISO / US / Ratio: ISO
  A (which is also B and C), US Letter, Legal and Tabloid, square, 4:3, 3:2,
  golden, 16:9, and a custom ratio. Naming A3, A4 and A5 separately — as the
  first cut did — gave three entries that drew an identical frame, because the
  whole point of the ISO series is that halving the long side reproduces the
  1:√2 shape. Since the export carries pixel dimensions rather than millimetres,
  the ratio is genuinely all there is to choose, so each entry shows it. Old
  `a3`/`a4`/`a5` ids in saved presets still resolve to that shape.
- Ratios are stored exactly rather than derived from rounded sheet dimensions:
  ISO is 1:√2 by definition and 297 × 420 mm is itself a rounding of it, so
  going via the millimetres baked in an error of 1e-4 — and rounded to three
  places it made US Letter read 1:1.292 instead of its true 1:1.294.
- **Cut at the boundary, not hidden behind it.** Lines are split at the page
  edge by a Liang–Barsky clip in `addSeg`, the single funnel every segment from
  all fourteen draw modes and the GPX track passes through; dots, particles and
  flock shadows are kept or dropped by their centre, since a pen cannot
  half-draw a dot. Verified by the test: 319 274 coordinates in a framed export,
  none outside the page.
- Dash phase survives the crop. Phase accumulates along a chain of segments, so
  a clipped stroke carries `tHead × length` added to its offset — without that
  the pattern restarts at the paper edge and stutters all along the frame.
- The overlay is DOM (`position: fixed`, `pointerEvents: none`, z-index 500,
  following `CenterGuides`), so it cannot reach either exporter, and it hides
  during WebM recording as the gizmo does. It works in CSS pixels while the
  exporter works in buffer pixels; both go through one `frameRect` that never
  sees a device pixel, which is what keeps them agreeing across DPR and
  supersampling changes.

Framing is off by default and PNG and STL are untouched, so every existing
export path is unchanged.

## [0.9.16] - 2026-08-14

### Fixed
- **Particles are no longer far bigger in an SVG export than on screen.**
  `gl_PointSize` is silently clamped to `ALIASED_POINT_SIZE_RANGE` — 511 on one
  machine here, as little as 63 on others — while the exporter projected the
  unclamped size. Both compute `size · 300 / −z`, so they agreed until that
  product passed the ceiling and then diverged by however far past it the maths
  went: at a close zoom with a large Size the viewport showed a sprite pinned at
  the ceiling and the SVG showed one many times bigger. Measured at a 400% zoom
  with Size 250: 579 px exported against a 511 px ceiling, and proportionally
  far worse on hardware that stops at 63. The exporter now inherits the limit,
  and the median sprite is untouched, so only the ones that were wrong change.
- Applies to the hologram field, the flock and its shadows alike — all three are
  point sprites and all three were clamped on screen but not on paper.

## [0.9.15] - 2026-08-13

### Added
- **A transport for the flock's track.** Play, restart, ±5 s, a scrub bar, a
  loop toggle and a time readout — getting back to the beginning previously
  meant loading the file again. Skipping wraps rather than clamping, so stepping
  back from the first second of a looping track lands near its end.
- Scrubbing seeks on `input` rather than on release, so the flock reacts while
  you drag, which is how you find the bar you are looking for. Nothing
  downstream needs resynchronising: the features are a function of time taken
  from the precomputed spectrogram, not of a running stream, so the next frame
  simply reads a different column.
- The playhead is read in an animation frame and written straight to the DOM —
  the range input's value and one text node. A scrubber backed by React state
  would re-render the whole sidebar several times a second, which for a panel
  this size is the most expensive thing on the page.

## [0.9.14] - 2026-08-13

### Added
- **A range per audio channel**, under its amount: the slice of that signal's
  0…1 which is stretched across the whole response. An amount slider could not
  do this job — the band envelopes are auto-gained against the track's own
  recent peak, so a track that is loud from end to end sits pinned near the top
  and barely moves, and scaling something that is not varying only scales a
  constant. On a synthetic envelope oscillating between 0.86 and 0.94:
  unwindowed it swings 0.08 of its available range; windowed to that slice it
  swings the full 1.0.
- Each channel windows separately, because each is after something different in
  the same track. Burst ships windowed at 0.15–0.90, since raw onset values sit
  low and dense music produces a wall of small ones that disperses the flock;
  Pulse and Size both read bass but are usually wanted at different thresholds.
- The meter draws each window as a bracket behind its band's envelope cap, so
  setting one is a matter of seeing where the track sits and putting the window
  around it rather than guessing.
### Fixed
- **A rolled seed now describes the particle field completely.** `randomPreset`
  seeded `style` from `STYLE_DEF` but `points` from a bare `{ showPoints: false }`,
  and `applyPreset` merges over the previous state — so any particle key a roll
  did not happen to set survived from the roll before it. Stepping back through
  the roll history restored a seed and its style but kept the *later* roll's
  particle colour, which makes the seed not quite the look. Latent since the
  randomiser shipped and rare while that block set three keys; considerably less
  rare since 0.9.9 put a dozen in it.

### Added
- `RangeSl`, a two-handle range control for the panel. Built from two stacked
  native inputs with inert tracks and live thumbs, which keeps keyboard control
  and the native feel a hand-rolled widget would lose. The handles cannot cross.

## [0.9.13] - 2026-08-13

### Added
- **A live meter for the audio reaction.** The spectrum at the playhead with the
  three bands tinted behind it and each band's envelope drawn as a cap, over one
  bar per channel showing its current contribution. The envelope caps are the
  useful half: they are smoothed and auto-gained, so they sit nowhere near the
  raw spectrum, and seeing both is how you tell a kick landing in the bass band
  from one smearing into the mid. The channel bars make the sliders tunable by
  eye — raise Pulse and watch its bar answer every kick, rather than raising it
  and squinting at the flock.
- The bars are derived by running the real `applyAudio` and `audioVisuals` over
  neutral parameters and reading the result, not by restating their formulas in
  the drawing code: a meter that drifts from what it meters is worse than none.
- It draws in one `requestAnimationFrame` loop on a canvas and never re-renders
  React, and an `IntersectionObserver` stops that loop when the section is
  collapsed or scrolled out of view — a collapsed `Section` still renders its
  children, so it would otherwise sample and repaint for a widget nobody sees.

## [0.9.12] - 2026-08-13

### Fixed
- **The flock's reaction to music was both faint and late.** Every mapping went
  through a steering *force*, and a force changes velocity at `acc·dt` bounded
  by the turn-rate limit before it changes position — so the integrator low-pass
  filtered the beat into a vague swell a few hundred milliseconds after it. Two
  new channels bypass it entirely: **Size** is a shader uniform, so sprites
  swell and streaks lengthen on the exact frame the beat lands; **Burst** writes
  velocity directly, throwing the flock outward from its own centre the instant
  an onset arrives, and it re-forms on its own because no flocking rule was
  touched. Envelope attack is down from 35 ms to 10 ms.
- **Startle did nothing in the default configuration.** It acted only by
  widening the predator's fear radius, and the predator is off by default — so
  the most percussive control in the panel was a no-op unless you had found an
  unrelated toggle. Onsets now always drive Burst; Startle is the extra on top
  when a hawk is present.
- Onsets fire on the *rise* of the flux envelope rather than its level, so one
  attack is one trigger instead of a sustain for as long as the transient decays.
- **Sync** reads the spectrogram slightly ahead of the playhead (40 ms by
  default) to cancel the lag the force channels still carry. Lookahead is
  possible only because the whole track is analysed before it plays.

Measured against the test fixture, which bursts once a second: the flock's
on-screen footprint now carries a 1 Hz component of amplitude 358 against a
neighbouring-frequency floor of 41, where the silent flock manages 61 against
34. The beat is a line in the flock's motion rather than a wobble — and there is
a test asserting exactly that, since "is it visible" is otherwise a matter of
opinion.

## [0.9.11] - 2026-08-13

### Fixed
- **Making the flock react to audio no longer replaces your terrain.** 0.9.10
  wired the Particles panel's track loader to `useSoundscape`, and that hook's
  entire purpose is to *become* the landscape — it pushes every analysed frame
  into the heightmap store. So asking the birds to fly to a track silently threw
  away the raster you were working on and put a spectrogram there instead, which
  is not what anyone means by "react to audio". The flock now has its own audio
  (`useFlockAudio`): it decodes, analyses and plays, and touches no store at all.
  A loaded Soundscape is still used as a fallback, so the same file never has to
  be uploaded twice, and the panel says which source it is listening to.
- The flock's own analysis runs at 128 bins rather than the 512 a terrain needs —
  three bands and a flux figure cannot use that resolution, and it analyses in a
  fraction of the time.
- Its track loops by default: a backdrop the flock reacts to should not silently
  stop reacting partway through a session.

## [0.9.10] - 2026-08-13

The flock could be steered by the landscape but not by anything happening in
time. Soundscapes already decodes a track into a full spectrogram and plays it;
this points the murmuration at the same analysis.

### Added
- **The murmuration reacts to live playback.** Load a Soundscape — from the
  Particles panel now, as well as its own section — and the flock flies to it:
  bass opens it out on the kick, highs make it restless through the busy parts,
  overall loudness sets the pace, and onsets widen the hawk's fear radius so an
  accented beat tears the same hole through the flock that a strike does. Four
  amounts plus a master Drive. → [Murmurations](docs/Murmurations.md#listening-to-a-track)
- It reads the *precomputed spectrogram at the playhead*, not an `AnalyserNode`.
  There is no second FFT and no Web Audio graph, which buys three things: the
  flock and the terrain are two readings of one analysis at one instant and
  cannot drift apart; scrubbing works, because the features are a function of
  time rather than of a running stream; and it costs a few hundred array reads
  per frame. The trade is that this is what the file contains, not what the
  speakers emit — the volume slider does not reach it.
- Loudness is auto-gained against a running peak that halves every four seconds,
  so a quiet track still moves the flock and a loud one does not pin every
  slider. Onsets come from spectral flux measured against the last analysis
  frame actually read — the analysis runs at ~86 fps and the renderer at 60, and
  comparing against the last *render* reports zero on the frames where the
  playhead has not reached a new column, which chops every onset into a flicker.
- Audio is a parameter transform on the way into the simulation rather than a
  new set of forces, so `murmuration.js` never learns audio exists and every
  mapping is something that could have been dialled by hand.

## [0.9.9] - 2026-08-13

The Particles section could draw one thing, and that thing did not move —
"animated" meant a noise field displacing each particle around a home cell it
never left. This adds a second field that actually goes somewhere, and fixes
three things found while building it: the draw modes were painting over the
particle field entirely, a mouse pan was writing unrepresentable floats into
integer sliders, and the flock ran at half the speed it needed to.

### Added
- **Murmurations.** A boids flock over the terrain, selected by a new `Field`
  switch in the Particles section. Separation, alignment and cohesion make it a
  flock; four more forces make it a flock *over this landscape*: it holds a
  clearance above the ground (sampled through the NoData-safe bilinear tap, so a
  lasso crop does not pull it into a floor that is not there), orbits a roost
  above the highest cell, rides updraft on steep ground and sinks over the flats
  — reading the slope field `buildTerrain` already produces — and stays inside a
  flight envelope around the roost height. An optional predator pursues the
  flock and tears the waves and holes through it that a smooth boids blob never
  produces on its own. Drawn as points with velocity streaks, up to 100 000 of
  them at 60 fps. → [Murmurations](docs/Murmurations.md)
- Birds fly with their eight nearest neighbours rather than with everything
  inside the perception radius — the topological rule
  [Ballerini et al. (PNAS 2008)](https://www.pnas.org/doi/10.1073/pnas.0711437105)
  measured in real starlings, and the reason a murmuration stays cohesive as it
  compresses and a predator's strike travels through it as a wave. It is also
  what keeps the cost linear in population.
- **The flock exports.** Its positions live on the CPU, so `getPositions()`
  hands the exporter the live flock rather than a snapshot at rest — pause it
  and the SVG is the frame on screen. Birds become `<circle>`
  elements, depth-tested against the same software Z-buffer as the line layers;
  streaks get their own Inkscape layer, `layer-flock`, since a plotter run is
  sorted by layer. PNG and WebM needed no changes. STL still carries no
  particles of any kind.
- Every murmuration control carries a `?` explaining what it does and what
  happens at the ends of its range, and `ColorRow` learned the same `help`
  affordance the other panel primitives already had.
- Rolling a preset can now produce a murmuration. The draw is appended after
  every existing one so the RNG ordering — and therefore every previously rolled
  seed's *style* — is unchanged.
- **The flock casts shadows.** Each bird drops a soft dark disc onto the
  terrain, grown and faded by how high it is flying — which is the whole depth
  cue, and the difference between a flock that reads as airborne and one pasted
  onto the landscape. Not a shadow map: this scene has no lights at all, so the
  shadow is solved analytically, walking from the bird along the sun ray until
  it meets the ground in exactly two terrain taps. The direction is the
  *hillshade* sun, so the flock is lit the way the ground under it is and the
  shadows swing when the azimuth moves. Strength, size, growth-with-altitude and
  colour are all configurable, and the shadows export to SVG as their own
  `layer-flock-shadow` plotter layer. A shadow is drawn only where there is
  ground to receive it: the flock's own height sampler clamps to the grid edge
  (right for a bird, which should not fall off the world), so shadows needed a
  stricter one that reports no-ground outside the raster and inside any hole cut
  from it — otherwise a low sun hung them in mid-air beside the terrain and
  across lasso'd-out gaps. They cost about a third on top of the
  simulation — free at the default 2 000 birds, and the reason the 100 000
  ceiling is a 60 fps flock without them and an 18 fps one with.
- **A Pause button, and `Space`.** Freezing the flock — to study a shape, or to
  export the frame you are looking at — was buried in an `Animate` switch among
  fifteen others. It is now a transport button at the top of the block, and
  `Space` does it from the keyboard. The steering controls no longer fold away
  while paused, since a pause you cannot adjust anything during is a worse pause.
  `setParams` gained a `points` branch, without which the hotkey had nowhere to
  write.
- **Particles have an opacity.** The sprite's alpha was hard-coded in the
  fragment shader — a fixed core-plus-halo falloff with nothing to turn, so the
  only way to make a field fainter was to make it smaller. `Opacity` scales the
  whole falloff, core and halo together, so particles thin out instead of
  hard-edging, and it reaches the murmuration's streaks and the SVG export's
  fill opacity as well. Both fields get it.
- **Pan Z.** The camera panned across the ground plane but never off it. The
  orbit target's height is now a slider alongside Pan X and Y. This also fixes a
  latent bug: OrbitControls pans in *screen space*, so a mouse drag was already
  moving the target vertically — and the state sync threw that away on the next
  tick, snapping the view back to ground level mid-gesture.

### Performance
- **The flock runs 2.2× faster**, which is what makes 100 000 birds a 60 fps
  field rather than a 30 fps one. Two findings, both from profiling. `Math.hypot`
  was **27% of the entire step**: it guards against intermediate overflow that
  cannot arise for three coordinates of a bird, and there were about ten per bird
  per substep. And Reynolds' per-force clamp *provably never fired* — the
  steering delta cannot exceed 2.35·cruise while `maxForce` is 2.5·cruise — so
  removing it was bit-identical output for another 12%.
- Neighbour cells are scanned nearest-first, which is the difference between
  linear and quadratic scaling: a flock occupies a fixed volume however many
  birds are in it, so the naive −1…+1 order walked twenty low-yield corner and
  edge cells before reaching the bird's own. At 50 000 that was ~2 000 rejected
  candidates before the neighbour cap could fire, and 114 ms per substep.
- Cells are built by counting sort rather than a head/next linked list, so a cell
  is walked as a contiguous slice instead of chasing pointers across a 600 KB
  buffer. As a side-effect the update became simultaneous: no bird now sees some
  of its neighbours already moved this substep.
- The hologram's home buffer is released when the mode switches away from it —
  ~25 MB at a 1024² grid, previously held until the next rebuild — and its
  per-cell scan is skipped entirely in murmuration mode.
- Dropped an inert `polygonOffset` from the new particle materials (WebGL exposes
  only `POLYGON_OFFSET_FILL`, so it does nothing for points and lines) and the
  `needsUpdate` flags from their uniform sync, which were rebuilding each
  material's program-cache entry on every slider tick for no reason.

### Fixed
- **A mouse pan no longer leaves the Pan fields showing `-247.38194837`, nor
  jumps the camera on the next click.** The camera is continuous and those
  sliders step by 1, and the orbit sync wrote the raw target straight into them.
  It read wrong, and it behaved wrong: `<input type=range step=1>` snaps its
  value to the step grid, so the thumb sat where the state was not and the first
  click jumped the camera to the snapped value instead of nudging it. The sync
  now rounds to each control's own granularity — 0.1° for tilt and rotation, 1
  unit for the pans — so state, thumb and camera always agree.
- **The draw modes no longer paint over the particle field.** Occlusion in this
  scene is decided by the depth-*writing* geometry — the fill surface and the
  per-layer occlusion curtains — while every layer that paints marks draws with
  `depthWrite: false`. Among those, order is settled entirely by `renderOrder`,
  and the particle field sat at the default `0` while every line layer sets
  `layerIndex + 1`. So the marks were painted over the field unconditionally: a
  flock plainly in the air in front of the terrain came out with the line
  pattern ruled straight across it. The field now paints last. It is still
  depth-tested against the surface and the curtains — which is what actually
  hides particles behind a mountain, and still culls ~39% of a hologram field on
  the default terrain — so this only settles the order against marks that never
  occluded anything in the first place. One bundled preset (Solar Wind) mixes
  particles with a draw mode and will render with the field on top.

### Changed
- The Particles toggle is labelled `Particles` rather than `Hologram`, and
  `Size`, `Opacity` and both colours are now shared by the two fields.
  `Spacing` is a hologram control and shows only in that mode.
- Particle `Size` reaches 250, up from 100.
- Panel sections carry a `data-testid`, since a collapsed section is a
  zero-height grid row and nothing inside it is reachable until it is opened.

## [0.9.8] - 2026-08-13

Edit Mode gained editable vertices and ellipse grips in 0.9.6, and then said
nothing about where any of them were. Every handle in the editor is 7–8 screen
pixels on a busy greyscale raster, and the pointer was a crosshair over all of
them and over the empty space between them alike.

### Changed
- **Edit Mode's cursor names the grab.** Whether a press would move a vertex, resize a box or start a whole new shape was something you found out by trying it. The cursor now answers first: `grab` over a ring vertex (`grabbing` while it moves), `copy` over an edge, where a press *adds* one, a directional resize over each of the eight crop and ellipse grips, `move` inside a movable selection, `pointer` over the vertex that closes a polygon, and `crosshair` wherever a press starts something new. Alt outranks all of them, since panning is what the press would actually do.
- The hit test moved out of `onPointerDown` into a `pick()` that names the gesture a press would start, which both the press and the cursor now read. Two copies of that decision tree would drift, and a cursor promising a grab where the press draws a new shape is worse than no cursor at all. The cursor is written straight to `canvas.style` — a hover must not re-render the panel — and is left alone mid-gesture, since pointer capture lets the pointer wander off the handle it grabbed.

## [0.9.7] - 2026-08-12

A bug-fix release about one mistake made in four places. `buildTerrain` stores
`0` in every cell the grid has no data for, and `0` is not "absent" — it is the
darkest possible ground, which `(b − 0.5)·100·elevScale` maps to the very bottom
of the scene. Anything that read one of those cells without meaning to drew the
edge of the selection instead of the landscape. Clipping with the ellipse and
lasso tools 0.9.6 added made it easy to hit; a GeoTIFF with NoData always could.

### Fixed
- **A clipped selection no longer fringes the draw modes with pillars.** Every mode that drapes itself on *fractional* grid coordinates takes a 2×2 bilinear tap, and a tap straddling the cut blended real ground against the NoData zeros — returning a height near the floor, so each mode drew a segment plunging from the terrain down to the base along the whole edge of the selection. Most visible in Engraving (which hatches at 45° at every setting) and in Lines and Crosshatch at an oblique bearing, where the samples fall between grid cells; at 0°/90° they land exactly on cells, which is why those two angles looked fine. Flow lines, Swiss rock hachures and scree, and GPX draping had the same fault. Sampling is now *normalized*: only the corners that carry data are weighted, and the tap is renormalised against them, so a stroke reaching the cut ends on the ground that is there. A tap with no data under it at all returns NaN, which ends the stroke rather than diving.
- **Blur no longer sags the terrain along a clipped edge.** The box blur averaged real ground against the zeros in NoData, so the last blur-radius' width of the selection ramped down toward the floor — a dark rim on the surface and a genuine slope in the geometry. It is now a normalized convolution (`Σ w·m·v / Σ w·m`) whenever the raster actually has holes; a solid raster keeps the old, cheaper path untouched.
- **Ridge, Curvature and Pencil Shading no longer trace the outline of the selection.** All three differentiate the height field, and a second difference taken against the NoData zeros is the strongest feature anywhere on the terrain — so the border of a crop was found first and drawn as a crest. Worse for Curvature, whose threshold is a fraction of the maximum strength on the terrain: the phantom rim set that maximum, and the mode fell to a handful of strokes clinging to the edge. Stencil taps now read NoData as flat, the convention `buildTerrain` already used for slopes and Engraving for its shading normals.
- **Valley/Ridge (TPI) measures against real ground.** The neighbourhood mean counted NoData as zero elevation, which dragged it down near a clipped edge and made the cells there read as ridges.

Output on a raster with no NoData is bit-identical to 0.9.6 for all fourteen modes.

## [0.9.6] - 2026-08-12

Two additions to Edit Mode, both about not having to start over. Circles and
ellipses previously had to be traced by hand with the lasso, and any selection
that came out slightly wrong had to be redrawn from scratch — the vertices were
thrown away the moment the ring closed.

### Added
- **An ellipse selection in Edit Mode**, with Shift for a perfect circle. It is stored as an ellipse rather than sampled into a polygon: a 128-gon shows visible flats once the raster is a few thousand pixels wide, and the implicit form is both exact and cheaper to fill — solving the ellipse equation for `x` gives each row's span directly, so the fill touches only the pixels it sets instead of testing the 4/π of the bounding box it does not. Shift is read on every pointer move rather than latched when the drag starts, so it snaps to a circle mid-drag and while resizing, not only at the outset.
- **Lasso and polygon selections stay editable after they are closed.** Getting a hand-drawn outline slightly wrong meant redrawing the whole thing. Now the vertices remain: drag one to move it, drag an *edge* to split it and pull the new vertex out in the same gesture, right-click one to remove it (never below the three that still enclose an area). Lassos are additionally decimated on release with the Douglas–Peucker pass already used for contour smoothing (`simplifyFlat`, now exported) — a stroke that emitted 200 near-duplicate vertices comes back as 20-odd editable ones, which also gives the scanline fill fewer edges to cross.

## [0.9.5] - 2026-08-11

A release about finding things. The app could already render 56 curated looks
and any point in a ~250-parameter space, and gave you almost no way to *find*
one: the Presets section was 56 identical grey buttons, and the only route to
anything not on that list was to know in advance what you wanted and go set it.
Presets are now pictures, and there is a button that rolls a look for you.

Also folds in the documentation rewrite that had been sitting unreleased.

### Added
- **Preset thumbnails.** The Presets section was 56 identical grey buttons — every look the app ships with, behind a name and nothing else. Each is now a picture. `npm run thumbs` (`scripts/generate-thumbs.js`, modelled on the existing `update-presets.js`) drives the dev server, applies each preset at the Iso camera and photographs it through the app's *own* 4K PNG exporter, so there is no sidebar and no orientation gizmo in frame, then scales it down in-browser — no image tooling needed on the host. WebP at 320×200: 434 KB for all 56, where PNG was 55 KB for a single stipple tile. A missing thumbnail falls back to the old text button rather than a broken image.
- **Surprise me.** A seeded randomiser. Blind randomness over ~250 parameters produces mud, so this is a recipe: paper or ink, one to three draw modes drawn against a *cost budget* (three cheap layers is a picture, three expensive ones is a slideshow), a palette from the built-in ramps or a generated one, and at most one surface overlay — they compete for the same pixels. Ink is checked against the background's luminance, because roughly a fifth of early dark rolls came back as a black line on a black field: a valid point in the space, and not a picture anybody wanted. Measured over 300 rolls: no empty canvases, no low-contrast layers, 2.1 modes on average. The seed is displayed and the arrow steps back through recent rolls — the seed *is* the look, so the history is a list of integers rather than a stack of 250-key snapshots.

### Documentation
- **The README was rewritten.** It had grown by accretion into a flat list of feature paragraphs — one of them 450 words in a single block — with no images, no usage, and no statement of what the app takes as input. It is now grouped by what someone actually wants to know in order (input → edit → draw → overlays → soundscapes → export → keyboard → performance), and the performance wall of text is a list of the specific claims it was already making.
- **A gallery.** A visual tool with no visuals was the largest gap: six of the bundled presets rendered from the same sample heightmap, plus a shot of Edit Mode. They are produced by the app's own 4K PNG exporter rather than by screenshotting the page, so there is no sidebar and no orientation gizmo in frame — see [docs/images/README.md](docs/images/README.md) for how to regenerate them.
- **[docs/Architecture.md](docs/Architecture.md)** — the map that the five per-feature documents did not have: the file → store → worker → renderer/exporter pipeline, why state lives in three different places, and the three-tier rule for what a change is allowed to cost (geometry rebuild / re-render / nothing). Includes the checklist for adding a draw mode, an overlay, a CRS or a projection, since forgetting to add a new mode's params to `useTerrainGeometry`'s dependency list is the classic silent bug.
- A keyboard-shortcut table, which had never been written down anywhere.

### Changed
- The four default parameter blocks moved out of `App.jsx` into `src/defaults.js`, and the canonical draw-mode list into `src/utils/drawModes.js` (id, label, rebuild cost, randomiser ranges). Both were previously reachable only by importing the root component or by copying the list, and the randomiser needs both to build on. `Sidebar.jsx` now reads its hypsometric-layer list from the same place, so a new draw mode is described once.

## [0.9.4] - 2026-08-11

A feature release: the loaded raster can now be clipped before it becomes
terrain. Until now a heightmap was used whole — the only way to work on part of
one was to crop it in another program and load it again, which cost the GeoTIFF's
georeferencing and could not be undone. Edit Mode does it in place, keeps the
original, and works the same on all three sources.

### Added
- **Edit Mode — clip the loaded heightmap before it becomes terrain.** `E`, or the ✂ button under the loader, switches the viewport to a flat greyscale view of the raster and the sidebar to an edit panel: a crop rectangle with handles, aspect locks and numeric fields, plus lasso and polygon selection for cutting out one massif, one catchment or one arbitrary shape. It applies to all three sources — PNG, GeoTIFF and Soundscapes — because all three write the same store slot. The clipped terrain is centred: `buildTerrain` already derives `halfW`/`halfH` from the bounding box of *valid* cells, so a selection expressed as a NoData mask lands in the middle of the view without any draw mode being taught about selections. Feather (0–64 px) softens the cut as an elevation ramp rather than mask opacity — the geometry mask is binary, so a partial weight has nowhere to live there; fading the value toward the selection's own lowest point instead makes the edge melt down to its base level, which is also what keeps a clipped STL printable.
- The clip is **non-destructive**. The store now holds the raster twice: the source exactly as loaded, and the derived raster everything downstream consumes. Re-opening Edit Mode shows the full original with the selection still live, Cancel costs nothing because nothing is committed until Apply, and Clear restores the whole raster. It is also what lets a *streaming* Soundscape keep its clip: each pushed frame is a new source, re-clipped on the way through, and the clip is dropped only when the raster's dimensions change (freezing a whole track, resizing the window).
- Cropping moves the georeferenced corners with the pixels. A GeoTIFF's bounding box is re-derived over the crop rectangle, so a GPX track stays on the terrain instead of being projected against the extent of a raster that no longer exists.

### Fixed
- **A resolution guard could leave the grid stuck at half the resolution asked for.** `useTerrainGeometry` clamps resolution when new pixels arrive, to stop a value chosen for a 1k raster from building an 8k one as a 64-megacell grid. It keyed on the pixel buffer's *identity* and used a stricter threshold (`/1000`) than `autoResolution` (`/1024`), so any buffer that changed without being a new picture — hydraulic erosion writing its result back, a Soundscape streaming, an Edit Mode clip being cleared — was clamped too, and a 1024² raster at resolution 1 clamped to 2 and stayed there, because nothing afterwards changes `p.resolution` to trigger the corrected rebuild. Now keyed on the raster's dimensions and aligned to the same 1024-cell budget, so the guard and the policy always agree on the value.

### Changed
- The panel's design tokens and control atoms (`Sl`, `InlineSl`, `Tog`, `Section`, …) moved out of `Sidebar.jsx` into `components/panel/ui.jsx` and are imported back. A pure move: Edit Mode's panel needs to look like it belongs to the same tool, and the alternative was a second copy of every control that would drift on the first tweak.
- **Presets moved below Aspect Map in the sidebar**, out of the block of camera and view controls and down to where the surface overlays end — a preset sets the whole look, so it belongs next to what it sets rather than above it.
- The Sidebar is hidden rather than unmounted while Edit Mode is open. Unmounting reset every section's open/closed state and the erosion settings, all of which live in the Sidebar's own state, so leaving Edit Mode silently collapsed the panel back to defaults.

### Documentation
- **[docs/Edit-Mode.md](docs/Edit-Mode.md)** — the source/derived split and when a clip is dropped, why centring falls out of `buildTerrain`'s existing valid-cell bounds, the even-odd scanline fill and why it samples pixel centres, the feather ramp and its chamfer distance transform, the bbox interpolation that keeps GPX tracks placed, how erosion writes back through a clip, and the interaction and memory notes for the canvas.

## [0.9.3] - 2026-08-10

A documentation and test-integrity release. Nothing changes about what the app
computes, draws or exports. 0.9.2 rebuilt how georeferenced input is read and
reported without documenting any of it; that gap is now closed. The one code
change is to a test that had been steering its camera with a key nothing has
listened for since v0.2.13.

### Added
- **[docs/Georeferencing.md](docs/Georeferencing.md)** — the projection readout and what each of its caveats means, the full table of transformable coordinate systems and why the national grids are declined rather than approximated, how a GPX track is placed and the three distinct reasons one fails to appear, the vertical-exaggeration formula with the measurement showing a reprojected DEM renders at the same relief, NoData handling, and the geotiff.js lazy-`fileDirectory` trap that makes a georeferenced file read as unreferenced without ever throwing. Also a note on adding a CRS: one table entry reaches the renderer, the STL exporter and the sidebar together, because all three ask the same classifier.
- **README** — a Features entry for georeferenced input and GPX overlay, which had no coverage at all, and the new document in the Documentation list.

### Fixed
- **Three export tests set their camera by pressing a key nothing listens for.** Each opened with `for (let i = 0; i < 80; i++) page.keyboard.press('KeyX')` and a comment about taking a steep tilt. `KeyX` stepped tilt by 0.5° up to a 90° clamp until v0.2.13 removed it (`hotkey trim`, alongside W/A/S/D, Y, E/R, T, G) — the tests were never updated, so for eleven releases the loop pressed a dead key and every one of them silently ran at the *default* tilt instead. They still passed, because occlusion does bite at 50°, but no test verified the angle it claimed to be testing at. Tilt is now set through the actual slider and asserted afterwards, since a silently ineffective camera control is the precise failure being repaired. Pinned at 50° — the value the thresholds and reference numbers were tuned against, so nothing moved: 255 105 SVG elements, 33 636 → 27 178 marks under Hillshade, both unchanged. Setting it explicitly also means a future change to the default camera fails these tests instead of quietly altering what they measure.

## [0.9.2] - 2026-08-10

A correctness release for georeferenced input. Every fix below is a silent
failure: nothing threw, nothing warned, and the app went on drawing something
plausible. A GPX track laid on a GeoTIFF in most projected coordinate systems
simply did not appear, a raster reprojected with `gdalwarp` came out a third
flatter than the file it was made from, and no GeoTIFF's declared NoData value
had ever been read. The through-line is that geographic metadata was being
trusted without being checked — so alongside the fixes, the sidebar now states
the projection it found and says plainly when a track and a raster do not
describe the same place.

### Fixed
- **A GeoTIFF reprojected to EPSG:4326 rendered visibly flatter than the projected original it was made from.** The vertical-exaggeration hint converted a geographic raster's degrees to metres with a flat `111_320` — metres per degree of longitude *at the equator*. Meridians converge, so at 47°N a degree of longitude is ~75 km, and using the equatorial figure overstated the east–west ground size of a pixel by 1/cos(lat): 1.48× in the Alps, 1.44× at the Matterhorn. The suggested exaggeration was understated by exactly that factor. Measured on `tests/testdata/geotiff.tif` (EPSG:32633, 10 m pixels) against `gdalwarp -t_srs EPSG:4326` of itself — same terrain, same 641.36–2349.51 m range — apparent relief came out at 0.67× the original before the fix and 0.9955× after. Where the projected file's hint was already at the clamp ceiling of 50 the slider could not close the gap either, since the reprojected file started ~11 lower and +10 is the most the offset adds. The latitude now comes from the raster's own bounding box.
- **The declared NoData value was never read.** `fileDirectory.GDAL_NODATA` was accessed as a plain property, but current geotiff.js exposes `fileDirectory` as a lazy object whose tags are reachable only through `hasTag`/`getValue` — plain access returns `undefined` *without throwing*, so every GeoTIFF was treated as declaring no NoData value at all. The sentinel list did not cover the gap: GDAL writes float DEMs with `-3.4028235e+38` and only the **positive** float max was a sentinel, so a void in such a raster was read as real ground 3.4e38 metres down. That sets the normalisation floor, which collapses the entire terrain to a plateau. Rasters with voids — clipped catchments, SRTM holes — are the app's headline input. Tags now go through one accessor that handles both the lazy and the plain-object shape.
- **A GPX track on a GeoTIFF in most projected CRS drew nothing, silently.** `geoToWorld` handled Web Mercator, the WGS84 UTM blocks (`326xx`/`327xx`) and the internal `projected-unknown` sentinel — and for everything else fell through to `bx = lon; by = lat`, feeding degrees into a bounding box measured in metres. Every point then failed the extent test, and points outside the extent are dropped as ordinary clipping (correct for a genuinely clipped track), so the failure produced no error, no warning and no line: identical on screen to a track that simply missed the tile. The worst case was **EPSG:25832 — ETRS89 / UTM zone 32N, the standard CRS for Austrian and German elevation data** — which is a UTM grid the maths already supported and which failed purely because the code lived in a `326xx` regex instead of a zone table. CRS handling is now one classifier, `classifyCRS`, and an unsupported CRS returns `null` from the projection step rather than plausible-looking degrees.
- **A plain TIFF claimed to be WGS84.** The loader defaulted `crs` to `EPSG:4326` before establishing that the file was georeferenced at all, so a TIFF with no tie point, pixel scale or transformation had its pixel grid read as a lon/lat bounding box — which no GPX track can ever fall inside. Georeferencing is now detected first and its absence recorded as `EPSG:none`, which also stops the vertical-exaggeration hint being derived from a pixel size that does not exist.
- **`crs?.startsWith('EPSG:')` was not a support check**, but it was the gate in front of the GPX layer in all three consumers (worker, geometry builder, STL exporter). It admitted `EPSG:none` and every unsupported grid, which is how those reached the fall-through above. All three now call `isTrackProjectable`, which tests the CRS *and* the bounding box for the degenerate and non-finite cases.
- **The sidebar's GPX warning could never fire.** It tested `geoTiffCRS?.startsWith('unsupported')`, a string the loader has never emitted; its text was also wrong, naming only EPSG:4326 and 3857 when UTM had been supported for some time.
- **UPS North (EPSG:32661) parsed as UTM zone 61.** The old `^EPSG:326(\d{2})$` regex accepted any two digits, giving a central meridian past the end of the world. Zone ranges are now bounded per family.

### Added
- **Projection readout in the sidebar metadata**, below the elevation range: the CRS name the file states about itself where it has one, otherwise a built-in name, always with the EPSG code — e.g. `WGS 84 / UTM zone 33N (EPSG:32633)`. It appears only for a GeoTIFF; a PNG heightmap and a frozen soundscape have no projection to report and both clear the field. Where the placement rests on an assumption the line says so rather than implying precision it does not have: `· assumed UTM` when the file records no code, `· datum shift not applied` on an older datum, `· GPX overlay unsupported` when the grid cannot be projected into at all.
- **Track-vs-raster diagnostics.** The three ways a GPX overlay comes up empty used to look identical and need different fixes, so they are now reported separately: the projection cannot be computed (with the `gdalwarp -t_srs EPSG:4326` line that fixes it), the raster is not georeferenced, or the track projected fine and lands somewhere else on Earth — the last reported as a count, `0 of 4 812 track points fall inside this GeoTIFF`, with partial overlap shown as a coverage figure instead of a warning. GPX parse failures and files holding only waypoints are surfaced in the panel too, rather than going to the console as before.
- **More transformable CRS**, all of them cases the previous code either mishandled or dropped: the ETRS89 (`258xx`), NAD83 (`269xx`) and NAD27 (`267xx`) UTM blocks alongside the WGS84 ones; Web Mercator's aliases (3785, 900913, the two ESRI codes); and geographic CRS beyond 4326 — ETRS89, NAD83, GDA94/2020 used unshifted, older datums (NAD27, ED50, MGI, DHDN) accepted but flagged, since ignoring their shift costs 100–400 m and that is worth saying rather than hiding.
- **Load-path cases driven by a real GeoTIFF**, because the lazy-`fileDirectory` bug above is invisible to any unit test — the read returns `undefined` rather than throwing, so only loading an actual file through the actual UI catches it. The fixture (`tests/testdata/geotiff.tif`, 1200×700, EPSG:32633, 10 m pixels) is gitignored like `benchmark.tif`, so these **skip** rather than fail on a clean checkout; unlike `benchmark.spec.js` they announce themselves as skipped instead of going red, since a missing fixture is not a regression. Its being in a projected CRS matters: an EPSG:4326 raster would still pass if CRS detection collapsed back to its old lon/lat default.
- **`tests/projection.spec.js`** — 27 cases over a module that had no coverage at all, including the regression above. Pins the UTM series against its two exactly-defined points (500 000 E on the central meridian, 0 N at the equator) and the standard 45°N check value, Web Mercator against its closed form, and each coverage verdict against a synthetic 10 km raster. The classification, gate and null-return cases fail against the previous code.

### Changed
- Named national grids are **rejected rather than approximated**. A GeoTIFF in Austria Lambert (31287), the Austrian Gauss-Krüger meridian strips (31254–31259), Swiss LV95 (2056), OSGB (27700), Lambert-93 (2154) or LAEA Europe (3035) is now identified by name in the sidebar and declined, because placing those correctly needs Lambert/Gauss-Krüger maths plus a datum shift — and for the MGI-based Austrian grids, an unshifted overlay would sit a few hundred metres off while looking entirely plausible.
- **Projected CRS in feet are no longer read as metres** for the vertical-exaggeration hint; `ProjLinearUnitsGeoKey` is honoured for the US survey foot and the international foot.

## [0.9.1] - 2026-08-09

A library release. The preset shelf triples in size, which is also why the
panel that holds it no longer opens by default.

### Added
- **Forty new style presets**, taking the shipped library from 16 to 56. The set is built to cover the range the draw modes can actually reach rather than to vary one knob forty times: engraving and hatching (Copper Plate, Woodcut, Etched Glass, Chalk Cliff), cartographic (Cartographer's Draft, Compass Rose, Dotted Survey, Contour Quilt, Lunar Survey), instrument readouts (X-Ray, Thermal Camera, Sonar Sweep, Circuit Board, Static), water and light (Bathymetric, Mirror Lake, Tide Line, Riverbed, Rainfall, Aurora, Solar Wind, Long Exposure, Blue Hour), and material studies (Obsidian, Iron Oxide, Bark, Scree Slope, Ceramic Glaze, Magma Chamber, Crystal Lattice, Moss & Granite). Each was round-tripped through the app by `scripts/update-presets.js`, so every file carries the complete current `STYLE_DEF` surface — a preset that omitted a param would silently inherit whatever the previous style had left there, which is how a preset stops being reproducible.

### Changed
- **The Presets section starts collapsed.** At 16 entries the open grid was a reasonable landing spot; at 56 it pushed Style, the draw modes and everything below them off the first screen of the sidebar, so the panel that is meant to be a shortcut became the thing you scroll past. It is the only section whose default changed — its own open/closed state is still remembered for the rest of the session once you toggle it.
- **Particle Size now goes to 100**, up from 20. The shader scales point size by distance (`size × 300 / −z`), so the previous ceiling capped the field well short of the dense, overlapping look large points give. The GPU's own limit is the real ceiling — measured at 511 px here — and 100 stays under it at any normal camera distance. SVG export uses the identical scaling, so exports still match the viewport.

## [0.9.0] - 2026-08-07

A maintenance release: no new features, but the largest correctness pass the
project has had. Two of the bugs below silently corrupted exported files, and
three of the performance items were costing every user something in the default
configuration.

### Fixed
- **Every GeoTIFF with a NoData region exported an unprintable STL.** `buildSurfaceGeometry` parks masked vertices at `y = -10000` as a hide-it sentinel — safe for rendering, because a quad is emitted only when all four corners are valid, so no index ever references them. But `stlExport` scanned the *raw position array*: one voided pixel anywhere set the base plate 10 000 units below the model, and the perimeter walk, which indexes the grid border arithmetically with no mask test, extruded matching side-wall spikes. Measured on a 128² heightmap with a transparent quadrant: Z spanned −10002…28 before, −52…28 after. DEMs with voids — clipped catchments, SRTM holes — are the app's headline input. The floor is now taken over indexed vertices only, the perimeter skips masked cells, and the sentinel is a named constant in `terrain.js` so the write site and its readers cannot drift apart again.
- **SVG export lost terrain occlusion unless *Fill* was on.** The exporter gated its depth buffer on `showFill` alone — the fourth copy of the predicate 0.8.3 consolidated into `hasFillLayer`, one file away and missed. Fill is off by default, so any scene styled with Hillshade, AO, Water, Slope shade or Raw view exported lines the viewport correctly hid behind the mountain. Measured with Stipple as the only draw mode (it produces no occlusion curtains of its own, so the surface is the only possible occluder): 33 636 marks exported both with and without Hillshade before the fix, 33 636 → 27 178 after.
- **The elevation cut meant two different things.** Draw modes cut on elevation normalised to the data's own range; the surface shader discarded on raw brightness. The two agreed only for a heightmap spanning exactly 0–1 — for anything narrower, including any raster with Blur on, the fill boundary and the lowest surviving contour sat at visibly different heights. The surface now uses the same normalisation, reusing bounds already plumbed in for Raw terrain view.
- **`||` swallowed legitimate zeroes in three elevation params.** Dragging *Elev max cut* to 0 fell back to 100, leaving the fill fully visible while every line layer was culled; `svgExport` had the identical bug, so its depth buffer kept triangles the viewport had discarded. Both now use `??`.
- **`elevScale` was unguarded at zero and below**, and both are reachable in a single drag (the effective value is `baseElevScale` plus a signed offset whose slider steps by 0.1 and reaches −10). At exactly 0 the contour builder computed `0/0` → NaN, which made its loop bound NaN so the layer vanished with no error; it now returns "no contours" deliberately, because a flat field has none. Below 0 the elevation bounds crossed, and every consumer's `maxZ > minZ` guard then degraded silently — hypsometric ramps collapsed to a single colour and any elevation cut above 0 culled the whole scene. The bounds are now ordered, so inverting the terrain stays a usable creative move. Separately, two uniforms 27 lines apart disagreed about the same value (`|| 1` versus `?? 1`), so at `elevScale === 0` cast shadows silently stopped while banding carried on at a different scale; both now read one guarded value.
- **Hydraulic erosion wrapped its brush across rows.** Only the flat index was bounds-checked, never the column, so a droplet near column 0 with radius 10 eroded the last ten columns of the *previous* row — both borders developed mirrored streaks unrelated to local slope. The brush now keeps `dx`/`dy` separately and checks both axes.
- **STL export wrote a corrupt file from empty geometry.** Clearing both mirrors on one axis leaves zero octants and so zero vertices; the exporter went on to download megabytes of `NaN` and `Infinity` floats. It now produces nothing, which is what the blank viewport already implied.
- **An object URL leaked on every PNG load** (`useHeightmap`) — never revoked on either the load or the error path, and it is the path every 8-bit PNG takes. It was the only unrevoked one in `src/`.
- Removed two props passed to `exportSVG` that it does not accept (`fillHypsometric`, `gradientStops`); they implied SVG export handles surface colouring, which it does not.

### Performance
- **Hidden particles stopped costing a rebuild.** `ParticleSystem`'s home-buffer memo omitted `showPoints`, and the early return that hides the field sits below every hook — so in the *default* configuration (points off, one particle per cell) every terrain rebuild still scanned the grid twice, allocated ~25 MB and seeded a random per particle for a field nobody could see. Under Soundscapes streaming that ran 30 times a second. The redundant `.slice()` of the home buffer is gone too: nothing writes to it, since all motion is computed from `uTime` in the vertex shader.
- **A quarter-gigabyte of VRAM freed in the default configuration.** The heightmap `DataTexture` — a full-resolution R32F copy of the raster, 268 MB at 8k — was uploaded unconditionally, but only the cast-shadow and AO branches sample it and both default off. It is now built only when one of them is on, and capped at 2048²: both consumers ray-march at most 128 steps with a stride growing to ~14 cells, so they cannot resolve more than that anyway.
- **SVG export is 3.9× faster** — 1042 ms → 265 ms on the reference terrain at a 40° tilt. The per-sample occlusion walk took a flat 64 depth samples per segment regardless of length, which at a typical grid cell of ~2.7 screen px is about 30 samples per *pixel*; it now scales with screen length at two samples per pixel, which is all a per-pixel depth buffer can represent. The projection itself did four mat4 transforms where one suffices (the group matrix, the view matrix for `viewZ`, then `.project()` re-applying the view matrix) and allocated two objects per sample; it is now a single folded MVP plus one dot product for `viewZ`, writing into reused scratch buffers. Output is 255 105 elements against 255 578 — 0.19% fewer, all of them occlusion transitions inside a single pixel that the depth buffer could not have placed accurately.
- **Occlusion curtains are no longer built when nothing will draw them.** They exist only to occlude, and both consumers gate on `depthOcclusion`, but the worker did not know it was off and shipped ~18 MB plus a per-segment loop every rebuild. Toggling that switch now costs one rebuild instead.
- **The full-resolution blur is cached in the worker.** It depends only on the raster and the radius, neither of which moves when a style slider does, yet it re-ran on every message — at 8k the single most expensive step in the pipeline, repeated on every drag tick. Also stopped allocating a third full-size buffer for fractional radii (the common case, since the slider steps by 0.1): the lerp writes back in place, saving 268 MB of peak at 8k.
- **Diagonal path enhancement is O(n²) instead of O(n²·r)** — the similarity matrix is really 2n−1 independent 1-D moving averages, so each diagonal is now walked once with a rolling sum. Bit-identical output, verified against the previous implementation across 64 shape/radius combinations; 59.2 ms → 3.0 ms at size 768 with enhance 32, taking a full Similarity build from 88 ms to 11 ms.
- **Strata skips the features it was told not to draw.** The enabled set is now resolved before the curves are computed rather than after, so noisiness (a `Math.log` per bin per frame — ~10M calls on a real track) and harmony (an entire second pass over the spectrogram) are no longer computed when off, which they are by default.

### Documentation
- **Corrected comments that were false.** Two places described "the 12 draw modes" when there are 14; `boxBlur`'s JSDoc claimed it uses an integral image, which the implementation note directly above it explains it deliberately avoids; and `buildSurfaceUvs` justified its behaviour by matching "the previous main-thread build", a path removed in 0.7.7.
- **Headers for the algorithms that lacked them**, bringing them up to the standard the rest of the file already sets: `buildContours` (the cell-major marching-squares pass and which of chaining, smoothing and ring-closing each option actually pays for), `buildContoursTanaka`, `buildSurfaceGeometry` (the all-four-corners quad rule, the NoData sentinel, and why indices are counted before being written — the three things the STL bug above turned on), `buildDagThinning`, `buildTpiFeatures`, and `buildPillars`.
- **`erosion.js`'s header rewritten.** It was a list of what the code does with none of the why, while `// 1.` … `// 8.` narrated the obvious inside the loop. It now records the constraints that are actually load-bearing — the droplet lifetime cap, the uphill deposition rule that fills pits, the erosion clamp that stops cells going negative — and drops the narration. It also claimed to be "non-destructive"; the result is clamped back into 0–1 at the end, so it is not, and now says so.
- **`minZ`/`maxZ` renamed to `minElev`/`maxElev`.** They hold Y-axis elevations in a Y-up scene where `z` is the row axis, across ~60 references — actively misleading, and directly adjacent to the crossed-bounds bug fixed above.

### Removed
- Dead code, each grep-verified: `lerpRgb` (no importers, sitting beside the pooled version that is used), `lineOpacity`/`baseOpacity` threaded through the layer context and never read by `computeVertexColor` (opacity is resolved render-side by `layerStyle`), and the `uOpacity` particle uniform — declared, initialised to 1.0, never assigned, a direct sibling of the `uOcclusionOnly` removed in 0.8.3.
- *Not* removed: the four `[Benchmark]` console logs. They look like debug leftovers but `tests/benchmark.spec.js` parses all four, so the two that were undocumented are now labelled as the test contract they are.

### Added
- **`tests/stl.spec.js`** — STL export had no content coverage at all. Asserts finite coordinates and sane bounds against a generated heightmap with a transparent quadrant, and that empty geometry produces no download. Both fail against the previous code.
- An SVG occlusion regression test driving the Stipple-only case described above.

## [0.8.3] - 2026-08-06

### Changed
- **"Raw terrain view" now shows the raw terrain.** It did not: the toggle added two hardcoded diffuse lights in the surface fragment shader and multiplied the fill or gradient colour by them, leaving the elevation, every draw mode and every overlay — texture, water, hillshade, AO, aspect, slope shade — untouched on top. The name promised a look at the source data and the feature delivered a differently-lit render. It is now what it claims: the loaded heightmap as a **flat greyscale plane with everything else hidden**, lowest point black and highest white. It draws the grid the pipeline actually works from — after resolution, blur, Levels and the elevation cuts, which still punch holes — so it doubles as a live preview while tuning those, and the greyscale is stretched across the data's real bounds so a raster occupying only the middle of 0–1 reads at full contrast instead of as flat mid-grey. The camera deliberately does not move.
- **Flattening happens in the vertex shader, not the geometry** — which is a correctness point, not a convenience one: `stlExport` builds from `surfaceGeo.positions`, so flattening upstream would have quietly exported a flat slab. Shader-side, the exporters all still see the real terrain and the toggle is a uniform flip. Hiding the rest falls out of a single early `return` in the fragment shader, placed above every overlay, rather than switching seven of them off by hand.
- **Toggling raw view no longer rebuilds geometry.** `needsSurfaceShading` listed `showRawTerrain`, so each toggle cost a full worker rebuild to produce normals and UVs — which the new flat, unlit view never reads. It now sits in `hasFillLayer` (the surface must still rasterize and write depth) but not in `needsSurfaceShading`, making the toggle free. Both predicates were previously the same expression written out three times across `SurfaceMesh.jsx` and `App.jsx`, which is exactly how they would have drifted apart; they are now one definition each in `geometryBuilders.js`. Because raw view can now be the *only* fill layer, the geometry may carry no normals at all — hence the early return sits above `normalize(vNormal)`, which would otherwise be NaN.
- Elevation-profile picking is disabled while raw view is on: the raycast target is the unflattened geometry, so a click would report an elevation from somewhere other than where it was aimed.

### Removed
- **The `uOcclusionOnly` shader uniform**, which never did anything. It was declared in the surface fragment shader, initialised to `false`, and read by an `if` block whose body was a comment explaining that the work happens elsewhere — nothing ever assigned it. The real occlusion-only mechanism is `surfMat.colorWrite = anyFill`, set from `hasFillLayer`. Left in place it reads as a second, parallel switch for surface visibility, which is exactly the wrong thing to believe while changing how that visibility is decided.

## [0.8.2] - 2026-08-06

### Added
- **Whole-track projections — four new ways to freeze a song.** *Freeze Whole Track* had exactly one answer: the spectrogram stretched end to end. That is the literal projection and a poor portrait of a *song* — a four-minute STFT squeezed into 1024 columns is mostly noise with a loud middle. A projection selector now sits above the button, and the other four fold the track so its structure becomes relief. **Disc** winds the track into a record (time around, frequency out to the rim); above one turn it becomes an Archimedean groove, and setting the turn count to the track's bar or phrase count makes every repeat land at the same angle, so verse/chorus structure resolves into visible sectors. **Similarity** compares every moment against every other over 24 log-spaced band energies or 12 pitch classes, so repeated choruses are stripes parallel to the main diagonal and sections are blocks; the **Lag** layout re-plots cell (i, j) at (i, j−i), straightening those diagonals into horizontal ledges. **Weave** folds the track onto its own bar grid — tempo from autocorrelating a half-wave-rectified spectral flux envelope — so repeated patterns stack into vertical ridges and fills and dropped beats read as interruptions. **Strata** gives nine measured qualities plus a chromagram their own horizontal bands over one timeline, drawn as silhouettes or terraces. Every projection is a pure function of the existing analysis returning the same pixels/width/height the store takes, so all fourteen draw modes, hillshade, erosion and every exporter apply unchanged, and **dB Floor** and **Contrast** feed all of them. Documented in [docs/Soundscapes.md](docs/Soundscapes.md#whole-track-projections).
- **Projection settings are a declarative schema, rendered generically.** Five projections carrying up to ten settings each would be several hundred lines of near-identical sidebar JSX, and every future projection would mean writing more of it. Descriptors map onto the existing control atoms — a bare one is a slider, `seg` a segmented row, `tog` a switch, and a shared `group` collapses several toggles into a chip grid rather than a wall of ten labelled switches. Adding a projection is one registry entry: an id, a label, a blurb, a `build()` and its params.
- **Playwright coverage for all five projections** — per-projection freeze shape and filename, the schema-rendered controls actually driving the output, re-rendering in place while frozen, plus a structural-invariants test that drives the projection module directly through the dev server and checks the heightmap contract, squareness of the disc, exact symmetry of the similarity matrix, and tempo detection against a known 120 BPM signal. The committed `sweep.mp3` fixture is a 6 s sweep with no repeats or beat grid to find, so the maths is tested against a synthetic signal generated in-page instead; [tests/testdata/README.md](tests/testdata/README.md) records both that split and the two length artefacts (a three-row weave, and a similarity matrix whose default size collides with the streaming window) that would otherwise read as bugs.

### Changed
- **Two subtleties that decide whether these read as terrain rather than as static.** Similarity gets diagonal *path enhancement* — averaging along the diagonal direction, since a genuine repeat is precisely the case where consecutive moments match consecutive moments, which turns a dotted repeat into a continuous ridge — and is renormalised to its observed min/max, because cosine similarity between non-negative spectra clusters in the top of its range and the raw matrix is a plateau with faint marks on it. The disc's spiral is parameterised by *nearest groove* rather than by ring index: deriving the turn from radius alone tears the image along the seam where the angle wraps, which is exactly where the groove should run on into its next lap.
- **`fitSoundscape` picks terrain resolution from cell count instead of hard-coding 1.** A streamed 512² window must render undecimated or frequency rows are thrown away, but a 1024² disc at resolution 1 is a million-cell grid that the line modes grind through slowly enough to look like a hang. Cell count is what costs — 1024×512 and 768×768 are the same work despite looking very different — so a threshold on the longest side would have decimated the frozen spectrogram, which has always rendered undecimated. The budget is set just above it, and only the genuinely larger projections step up.
- **The gate-then-gamma tone map is one function.** `sliceWindow`, `resampleTime` and every projection applied the same clamp-and-pow expression; it is now `toneMap()` in `spectrogram.js`, with a fast path for the `contrast === 1` case the projections hit tens of millions of times.

## [0.8.1] - 2026-08-05

### Added
- **Mode: Curvature — form-following engraving.** A fourteenth draw mode that traces streamlines through the terrain's principal-curvature direction field, so the strokes wrap the shape rather than the light: where Engraving hatches by illumination and Hachure follows the gradient, this follows form. The Hessian's eigen-decomposition gives the two principal directions per cell, and **Across form** runs along the strongest bending (lines hoop around a ridge) while **Along form** runs along the flattest (strokes comb out along ridges and valleys). Spacing uses the Jobard–Lefebvre criterion — each line claims territory as it advances and stops on reaching another's — so strokes stay evenly separated instead of clumping, with seeds ordered by descending curvature so structurally significant strokes are placed before filler. Documented in [docs/Draw-Modes.md](docs/Draw-Modes.md#14-curvature).

### Fixed
- **Raw terrain view rendered as a flat unlit slab.** The `needsSurfaceShading` optimisation added in 0.8.0 (which skips surface normals and UVs when nothing shades the surface) tested `style.showRawTerrain`, but `showRawTerrain` is the one flag of the seven that lives in the *view* state, not style — so it was permanently `undefined` and, with only raw terrain enabled, the worker shipped geometry with no normals for the shader to light. The flag is now derived from the merged param object rather than from hand-picked source blocks, which is also how `SurfaceMesh` computes the same condition, so a param moving between state blocks can no longer silently read as `undefined`.
- **Supersampling 2× rendered off-centre and cropped on large Retina displays.** A browser that cannot afford the requested WebGL drawing buffer clamps it silently: `canvas.width` keeps reporting the requested size while the real framebuffer is smaller, and Three goes on setting a viewport for the size it asked for, so the scene is drawn past the edge of the buffer that exists. Measured on a 2560×1440 window at devicePixelRatio 2, where 2× requests 10240×5760 and receives 7680×4320. The ceiling is not a constant that can be hardcoded — it depends on the live context's state, and an offscreen canvas with identical attributes probes clean well past where the displayed one clamps — so a guard now measures it when it bites and caps the pixel ratio to what the display will actually deliver. Supersampling degrades gracefully (here to ~1.5×) instead of breaking the view.
- **The sidebar spectrogram did not update after *Freeze Whole Track*.** Nothing in the soundscape state distinguished "streaming a moving window" from "the whole track is the heightmap", so the readout kept drawing the moving-window highlight at the playhead — describing streaming behaviour the terrain was no longer doing, and leaving the panel pixel-identical before and after a freeze. A `frozen` flag now drives the readout, which marks the entire track as the source, and the button reflects the state. Relatedly, changing **dB Floor** or **Contrast** while frozen silently dropped the terrain back to a moving window; those controls now rebuild the frozen heightmap instead.

### Changed
- **All 16 bundled presets regenerated against the current schema.** Presets are merged onto current state rather than replacing it, so a key a preset omits keeps whatever value it already had — meaning Curvature would have stayed on and bled into any preset applied after it. Every preset now carries the full Curvature block, with colour, weight, opacity and dash inherited from the first draw mode that preset actually uses (or, for presets that draw no lines at all, a stroke chosen to read against their background), so enabling the mode after applying one looks coherent rather than defaulting to black on a dark theme. The round-trip also picked up `view.renderScale`, added in 0.7.7 but never backfilled into the presets. Three dead keys were dropped: `style.showRawTerrain` in *Abyss* (the same style-vs-view confusion as the bug above, inert because the view value wins the merge), and five `particle*` keys from a retired particle system that no longer has a single reference in `src/` yet survived every round-trip, because merging them into state meant they were written straight back out on save.
- **`npm run update-presets` uses the same browser as the test suite** (`channel: 'chrome'`, as pinned in `playwright.config.js`) instead of Playwright's bundled Chromium, which is not installed by this project's setup — the script failed at launch before this.

## [0.8.0] - 2026-08-04

### Added
- **Soundscapes — audio as a terrain source.** A new sidebar section takes an MP3 (or WAV / OGG / M4A), decodes it, and analyses the whole track once into a spectrogram off the main thread: Hann-windowed STFT at 75% overlap over a dependency-free radix-2 FFT, with log or linear frequency binning and peak-hold within each band (averaging washes out the narrow partials that read as terrain). Playback then *streams* a scrolling window of that spectrogram into the heightmap store — the same slot a PNG or GeoTIFF occupies — so every existing tool applies unchanged: all thirteen draw modes, the overlays, erosion and every exporter. Transport is play/pause/stop with a seekable readout, and the raw spectrogram is drawn in the panel with a playhead plus a highlight marking the slice currently feeding the terrain (click or drag to seek). Analysis values are stored as dB over a *fixed* range, so **dB Floor** and **Contrast** re-slice the stored result per frame instead of re-running the FFT; only FFT size, frequency scale and bin count re-analyse. **Freeze Whole Track** pauses and writes the entire track as one static heightmap (time axis peak-held to ≤1024 columns) for the tools that need a terrain that holds still — erosion, STL and SVG. Loading a raster releases the soundscape so audio never drives a heightmap it no longer owns. Documented in [docs/Soundscapes.md](docs/Soundscapes.md).
- **Playwright coverage for the new path** — analysis-to-heightmap, playback driving rebuilds *and stopping on pause*, freeze, raster hand-off, and two throughput guards, driven by a generated 6 s MP3 fixture (sweep + drone + bursts) whose spectrogram has verifiable structure.

### Changed
- **Rebuild requests are now coalesced instead of cancelled.** The worker was terminated on every superseding request, which is right for a slider drag over a huge terrain but catastrophic when requests arrive faster than builds complete: streaming at 30/s into 44 ms builds killed every single build and completed **0.2 rebuilds/s**. A newer request now queues (newest wins) and is sent the moment the running build returns. Termination is kept for a build that is a genuine outlier against the current cadence — `max(150 ms, 3× the last completed build)` — so a fixed threshold cannot reintroduce the same collapse at a heavier setting. Measured 0.2/s → 30.0/s at a 512² grid.
- **Contour chaining rewritten around integer grid-edge identity.** Segments were joined by stringifying coordinates into a Map key (`"12.5,7"`), rebuilding two more strings per walk step just to compare tips, allocating a `{c,r}` object per point, and extending chain heads with `unshift()` — O(n) per insert, so quadratic on long rings. Every crossing lies on a specific grid edge and adjacent cells derive a shared edge's crossing from the same corner pair, so an integer id identifies a junction exactly, with adjacency in two flat `Int32Array`s. Worst case at 512² with a 1-unit interval: **Close contours 312 ms → 37 ms**, smoothing 4 529 ms → 92 ms. Output is bit-identical on realistic terrain.
- **Smoothed contours are decimated with Douglas–Peucker.** Chaikin doubles the point count per pass, so 4 passes turn 444k segments into 7.1M — almost all of them under a pixel from the chord through their neighbours. DP now runs between passes (so no pass blows up) and once at full tolerance at the end, over reused ping-pong scratch buffers rather than a fresh allocation per chain per pass. **7119k → 179k segments (40×)** for a measured maximum deviation of 0.031–0.057 grid units, about 0.07 px on a 512-unit terrain. A cheaper greedy flatness test was tried and rejected: it only bounds error against adjacent points, so a gently curving contour looks locally collinear everywhere, all of it gets dropped, and the line drifts — 547× "reduction" into straight chords.
- **Surface normals and UVs are skipped when nothing shades the surface.** They exist only for the terrain shader — STL export derives its own facet normals and SVG needs just positions and indices — so with no fill layer on they were ~8 ms of pure waste per rebuild. Note the trade: `needsSurfaceShading` is now a rebuild dependency, so toggling a fill layer (Fill, Hillshade, Slope, Water, AO, Aspect) triggers one geometry rebuild where it previously triggered none. Individual fill *styling* params remain render-side and still rebuild nothing.
- **Soundscapes streaming rate defaults to 30/s and reaches 60/s**, at a 512 bins × 512 window default. Pacing is deadline-based rather than elapsed-time: ticks only arrive on rAF boundaries, so an elapsed test can only produce rates of 60/n and a request for 45/s silently delivered 30/s. Measured 30.0, 44.6 and 55.4 per second for requests of 30, 45 and 60.

### Fixed
- **The "Computing geometry…" overlay latched on permanently while streaming.** It was keyed on `isComputing`, which under a continuous stream never falls because the rebuild queue never drains — so the overlay appeared after its 1 s delay and stayed, covering a terrain that was in fact updating 30× a second. It now keys on frames actually delivered, so it appears only when the terrain genuinely stops updating.

## [0.7.8] - 2026-08-04

### Fixed
- **Loading an overlay texture disposed the terrain shader material and the heightmap DataTexture.** A single `useEffect` cleanup released `surfMat`, `overlayTex` and the heightmap texture but was keyed on only `[surfMat, overlayTex]`, so every overlay-texture change ran it against still-live resources — forcing a full shader recompile and a re-upload of the (float, full-resolution) heightmap on a control that should touch neither. Split into one cleanup per resource, each keyed on what it actually owns.
- **A failed file pick threw a `TypeError` on top of the error banner.** `load()` / `loadGeoTiff()` swallow errors and resolve `undefined`, but the pickers passed that straight to `.then(onLoaded)` and every callback destructures its argument. Both loaders now resolve `null` explicitly and the pickers gate `onLoaded` on it.
- **Two high-severity npm audit findings.** `postcss` (arbitrary `.map` file disclosure via `sourceMappingURL`) and `vite` (`server.fs.deny` bypass on Windows alternate paths) bumped to patched versions within their existing `^` ranges — no breaking changes.
- **Sun indicator leaked three GPU materials per toggle.** R3F only auto-disposes objects it creates from JSX; materials passed via the `material` prop are the component's to release. The gradient texture was likewise never released on unmount.

### Changed
- **The geometry worker is now persistent and caches the source raster.** Every param change previously terminated the worker, spawned a fresh one (re-parsing the 32 kB worker chunk) and structured-cloned the entire heightmap through `postMessage` — a 256 MB copy per rebuild for an 8k GeoTIFF, on a raster that does not change when a style slider moves. The worker now caches the pixels and the main thread ships them only when the loaded file actually changes; an idle worker is reused instead of respawned. Terminate-to-cancel is kept for genuinely in-flight builds, so responsiveness during a drag is unchanged. Measured on the default 1024² heightmap over 8 consecutive rebuilds: worker round-trip 930 ms → 780 ms, with per-rebuild cost falling from a flat ~120 ms to ~65 ms once the worker is warm. The saving scales with raster size.
- **`useTerrainGeometry` subscribes per field instead of calling `useStore()` bare**, so unrelated store writes (overlay texture, GeoTIFF metadata) no longer re-render it.
- **fsevents install scripts explicitly approved** (`allowScripts` in `package.json`) so macOS dev builds keep native file-watching instead of falling back to polling under npm's install-script gate.

## [0.7.7] - 2026-07-02

### Added
- **Supersampling control (View → Supersampling, 1×–2×).** Dense 1px line fields are denser than the pixel grid can represent, so they "boil" (shimmer/flicker) while panning or rotating — most visibly where lines cross. Measured attribution showed ~99.8% of the hard per-frame pixel flips come from this temporal aliasing (the depth-occlusion curtains contribute ~0.2%, so depth-bias tweaks don't help). The new slider renders the canvas internally at up to 2× the device pixel ratio and cut hard pixel flips during slow rotation by ~93% in measurement. Render-side only: dragging it never triggers a geometry rebuild, and it round-trips through presets like any view param.
- **MSAA alpha-to-coverage on line materials** for (near-)opaque lines — smoothstep edge alpha instead of a hard shader discard, giving properly antialiased dash caps and line edges. Translucent lines keep plain blending (coverage would dither their body alpha).

### Changed
- **Surface mesh normals and UVs are now computed in the geometry worker** and transferred zero-copy, instead of `computeVertexNormals()` + a UV loop on the main thread after every rebuild. That was the largest remaining main-thread stall (~160 ms at a 1024² grid, scaling with mirror octants); the worker-side normals match three.js output to 1e-15. Slider drags that rebuild geometry no longer hitch the UI on dense terrain.
- **Box blur rewritten as a separable sliding-window mean** (horizontal prefix sums + vertical rolling column sums). Mathematically identical to the previous integral-image blur (max deviation ~1e-7) at the same speed, but without allocating a `Float64Array((W+1)×(H+1))` over the full-resolution image — ~512 MB for an 8k GeoTIFF, now ~40% less peak memory.
- **Flow Lines no longer pre-allocates two worst-case `rows×cols×6` buffers** (~48 MB per rebuild at a 1024² grid regardless of how many segments the mode actually emits) — it now uses the same growable typed-array writers as every other builder. Output is bit-identical.
- **Perspective camera near plane raised from 1 to 5** (with `minDistance` on the orbit controls so free scroll-zoom stays clear of it) — 5× finer depth-buffer precision for the line-occlusion curtain system. The zoom slider's maximum still keeps the camera ≥50 units out, so nothing clips.

### Fixed
- **4K PNG export could exceed the GPU texture limit on very large windows** — the 4× capture scale is now clamped to the renderer's `maxTextureSize`, so the export degrades to the largest possible resolution instead of failing.

## [0.7.6] - 2026-06-17

### Fixed
- **Projected (UTM) GeoTIFFs loaded almost flat, needing a large manual elevation-scale boost.** The auto vertical-exaggeration heuristic classified the pixel size as geographic *degrees* whenever it was `< 1.0`, then multiplied it by 111,320 to "convert" to metres. For a projected CRS (UTM, Web Mercator, …) the pixel size is *already* in metres, and high-resolution / lidar data legitimately has sub-metre pixels — so a 0.5 m pixel was inflated ~111,320× to ~55 km, collapsing the suggested elevation scale to the `0.1` clamp floor and rendering steep terrain as flat. Degrees-vs-metres is now decided by the **CRS** (via the same geokey detection used for GPX projection), not by pixel-size magnitude: a geographic CRS still converts degrees→metres, while a projected CRS uses the reported metre pixel size as-is. The `< 1.0 ⇒ degrees` test is gone.

## [0.7.5] - 2026-06-15

### Fixed
- **File pickers accepted the wrong formats.** The PNG heightmap picker used `image/*`, so you could select a GeoTIFF (or JPEG) that then failed to load on the PNG decode path; it is now restricted to PNG. The texture picker had the same latent issue — it loads via `THREE.TextureLoader` (an `<img>` element), which cannot decode TIFF — and is now limited to browser-decodable raster formats (PNG, JPEG, WebP, GIF, BMP, AVIF). The GeoTIFF picker now also offers the `image/tiff` MIME type alongside the `.tif`/`.tiff`/`.geotiff` extensions. GPX (`.gpx`) and preset import (`.json`) were already correct.

### Added
- **Contour smoothing ("form lines")** — a Smoothing control in the Contours mode (0–4 Chaikin corner-cutting passes) turns the crisp marching-squares staircase into soft, flowing illustrative isolines. 0 keeps the exact original lines; higher values round the corners progressively. When smoothing or *Close contours* is on, each level's segments are chained into polylines, smoothed, and optionally ring-closed in a shared pass (the default still emits segments inline, so nothing slows down when smoothing is off). Smoothing does not apply to the Tanaka path.

### Changed
- All bundled presets regenerated to carry the new `smoothingContours` param (default 0 — no visual change).

### Changed
- **Crosshatch rectangles now close on the grid boundary** — previously the lines started at one grid corner and stepped by a fixed spacing, leaving a variable partial gap at the far edges (half-open rectangles along the right and bottom). Each crosshatch family now pins its first and last line exactly to the grid edges and nudges the step so a whole number of intervals spans the grid, so the cells close flush on all four sides. The requested spacing is honoured as closely as an integer interval count allows. Single-direction Lines mode is unchanged.

### Fixed
- **Crosshatch border lines missing at axis-aligned angles** — with the boundary-closing above, the edge lines sit exactly on the grid border, where the march direction's floating-point drift (`cos 90°` is `6e-17`, not `0`) accumulated along each line and pushed its samples just outside the `[0, cols-1]` bounds. At Angle 0 this clipped the entire left border line and part of the right, varying with heightmap size. The march direction is now snapped to exact `0/±1` at multiples of 90°, so the boundary samples land precisely on the inclusive edge and the border lines render fully.

## [0.7.2] - 2026-06-13

### Fixed
- **Scarlet Relief / Stone Relief presets silently disabled all draw modes** — both presets carried `"showLines": false`, a hidden master visibility switch over every line layer that had no UI control anywhere. After applying either preset, enabling any draw mode built geometry but rendered nothing, with no way back except Reset or another preset. The `showLines` param has been removed entirely (app state, preset apply, renderer gate, SVG export, and all 17 bundled preset files) — line visibility is now governed solely by the per-mode Enabled toggles.
- **GeoTIFF CRS detection never read the projection geokey** — `image.geoKeys` is undefined in the bundled geotiff.js, so `ProjectedCSTypeGeoKey` was never picked up (now read via `image.getGeoKeys()`) and CRS detection always fell back to the bbox heuristic. GPX overlays only worked when the UTM zone inferred from the track's longitude happened to match the file's zone; for files whose coordinates lie outside their nominal zone (e.g. zone 32 with eastings near 1,000,000), every track point clipped and the GPX layer silently vanished.

## [0.7.1] - 2026-06-11

### Added
- **Particles preset** — a pure pointillist take: an animated black hologram particle field (one mote per terrain cell, warm glow) over a white background, no line work or fill at all.

### Changed
- **Preset lineup reworked** (16 presets):
  - **Dark Survey renamed to Embers** — the dotted ember-red flow trails on a dark navy night never looked like a survey.
  - **Burnt Paper redesigned** around the new Engraving mode: slope-driven sepia cross-hatch plus fine charcoal stipple grain on the aged-paper background, replacing the previous lines + contours + fill combination.
  - **Coral Relief, Magma, and Aurora removed.**
  - Stone Relief moved next to Scarlet Relief in the preset list.
  - All presets regenerated through the live app; stripped a stray `shiftCross` key that the X/Y→Lines migration had introduced (Crosshatch has no shift parameter).

## [0.7.0] - 2026-06-11

### Changed
- **X Lines + Y Lines merged into a single "Lines" mode with a bearing angle** (13 draw modes total). The new mode draws parallel terrain-draped ridgelines at any angle: 0° reproduces the old X Lines exactly, 90° the old Y Lines, and everything between unlocks diagonal compositions that previously required external rotation of the heightmap. Lines sit at perpendicular grid positions `k·spacing + shift` along the rotated normal and are sampled in unit-cell steps with bilinear elevation interpolation (exact grid samples at 0°/90°). Elevation jitter works at any angle.
- **Crosshatch gains the same angle control** — it now draws the Lines builder at `angle` and `angle + 90°`, so the cross-grid can be rotated as a whole.
- **Param schema change**: `enabledX`/`spacingX`/`shiftX`/`colorX`/… and the `*Y` equivalents are replaced by `*Lines` plus `angleLines`; Crosshatch adds `angleCross`. All bundled presets were migrated: X-only presets became Lines @ 0° (Blueprint, Dark Sun, Neon City, Unknown Pleasures, Burnt Paper), and Alpine Survey's identical X+Y pair became Crosshatch (visually unchanged). User-saved preset files containing the old X/Y keys load without error but those layers no longer render — re-save the preset after re-enabling Lines.

## [0.6.1] - 2026-06-11

### Fixed
- **Hypsometric gradient unreachable without fill** — every draw mode offers hypsometric colouring, but the gradient editor only appeared in Terrain Style when *hypsometric fill* was enabled (the alternative `lineHypsometric` condition was a dead legacy key), so styling a mode's hypso colours required enabling fill first. The shared gradient editor (presets + stop picker) now renders directly inside each mode's Hypsometric panel — labelled as shared, since one global gradient drives fill and all hypsometric layers — and the Terrain Style copy appears whenever *any* hypsometric consumer is active, fill or not.

## [0.6.0] - 2026-06-11

### Added
- **Engraving draw mode** — copperplate-style illumination cross-hatch. Per-cell darkness is computed as 1 − Lambert shading from a configurable sun azimuth; up to four hatch layers at the base angle, +90°, +45°, and +135° draw only where darkness exceeds each layer's threshold, so lit slopes carry sparse single-direction strokes while shadows accumulate dense stacked cross-hatching. Strokes are continuous polylines marched across the grid at any base angle, draped on the terrain, and break wherever the surface is too bright. Controls: spacing, base angle, levels, sun azimuth, and a contrast (tone-curve) exponent.
- **Rock & Scree draw mode** — swisstopo-style alpine rock depiction in two sub-layers: cliff hachures (short downslope strokes perpendicular to the contours on cells steeper than the cliff threshold, with seeded hand-drawn wobble) and slope-graded scree dots on the band below the cliffs, denser toward the rock faces. Controls: spacing, cliff threshold, stroke length, scree density, and scree dot size.
- **Seeded randomness** — Stipple and Rock & Scree each get a Seed slider in their mode section. All stochastic geometry (Stipple jitter/density, cliff-stroke wobble, scree placement) now runs on a seeded mulberry32 PRNG instead of `Math.random()`, so a given seed always reproduces the identical pattern — essential for reproducing prints.

### Changed
- All presets round-tripped to carry the new mode/feature params with defaults.

## [0.5.8] - 2026-06-10

### Added
- **Abyss preset** — a drowned mountain range as a deep-sea sonar chart: Tanaka contours (sun-facing rims bright, shadow strokes thin and dark) coloured by a bathymetric depth gradient (abyss blue → teal → pale cyan → white summits) over a dark slate fill with directional hillshade, translucent depth-darkened water flooding the basins, ghost contour rings behind ridges, and an abyssal blue-black sky. The first preset to use water fill and Tanaka contours.
- **Particles section activity dot** — the Particles section header now shows the same green indicator dot the draw modes use when the hologram field is enabled.

## [0.5.7] - 2026-06-10

### Added
- **Aurora Borealis preset** — a midnight terrain under a northern-lights sky: drainage flow lines coloured by an aurora gradient (deep teal valleys → spring green → mint → violet → pale magenta-white peaks) over a near-black fill with faint multi-directional hillshade, dim-violet ghost lines glowing behind ridges, a navy horizon-glow background gradient, and a sparse field of animated cyan hologram motes drifting above the surface. The first preset to use the hologram particles, ghost occlusion, and multi-directional hillshade.
- **Particle spacing control** — new "Spacing" slider in the Hologram section sets the grid-cell stride between particles (1 = one per terrain cell, as before). Previously the field always spawned one particle per cell, which on a typical grid meant a ~260 000-point carpet that read as static noise and was the only possible density; sparse fields (and far lighter GPU loads) are now a slider away.

### Changed
- **Preset buttons now apply particle settings** — `applyPreset` only merged the `style` block and gradient stops, so no preset could enable or configure the hologram field. The `points` block is now applied too; since every preset carries `showPoints`, switching presets also correctly turns the particles off again.

## [0.5.6] - 2026-06-10

### Fixed
- **SVG export broken when zoomed in** — exporting while zoomed in produced an effectively blank SVG. The exporter projected *every* line segment through the camera and sized the document around all of them: geometry outside the canvas inflated the bounding box, and geometry **behind the near plane** projected to mirrored garbage coordinates millions of pixels out (a perspective-divide artefact), exploding the viewBox to absurd dimensions (observed: 3 490 267 × 1 174 252 px) in which the actual content was a sub-pixel sliver. The same behind-camera projections were rasterised into the software z-buffer, stamping wrong depths that could cull even on-screen lines. The exporter now clips segments against the camera's near plane, drops segments/dots/particles entirely outside the canvas (which also skips their 64-sample occlusion tests — zoomed-in exports are much faster and roughly halve in file size), rejects behind-camera and off-canvas triangles from the z-buffer, and clamps the final viewBox to the canvas rect. The export now always mirrors exactly what the viewport shows; zoomed-out exports keep their tight content crop unchanged.

## [0.5.5] - 2026-06-10

### Changed
- **Locked 60 fps camera interaction** — zooming in and panning around on the default terrain previously dropped to ~23 fps (and ~34 fps for rotation) at Retina resolution; all three interactions now hold a solid 60 fps with no frame over 18 ms. Three independent causes were fixed:
  - **Occlusion curtains anchored to the terrain** — every line segment hangs an invisible depth-curtain for hidden-line occlusion, and each one extended a fixed 500 world-units down regardless of terrain size. A curtain only ever needs to reach the lowest rendered content (`minZ`, minus `pillarDepth` when pillars are enabled), so it now stops there — cutting depth-only GPU overdraw roughly 10× for a typical ±50-unit terrain. Rendered output is pixel-identical.
  - **Throttled camera ⇄ state sync** — OrbitControls moves the camera directly, but every change event also pushed camera values into React state, re-rendering the entire app (sidebar included) up to 60×/s during a drag. The orbit → state sync is now a trailing 150 ms tick plus a final sync on gesture end, and state updates that are pure echoes of an orbit sync no longer snap the camera back mid-gesture. Auto-rotate drives the camera through a ref each frame instead of `setParams`.
  - **No-op surface pass skipped** — with fill disabled (the default) the surface mesh still rasterised the full triangle mesh through the heavyweight hillshade/AO fragment shader every frame while writing neither colour nor depth. The mesh is now skipped entirely unless a fill layer is active (or profile mode needs it as a raycast target).
- **Geometry builders rewritten on growable typed-array writers** — all 12 draw modes (plus GPX and the surface mesh) previously accumulated geometry in plain JS arrays via `push(...spread)` and converted to `Float32Array` at the end: megabytes of boxed doubles, GC churn, and a final copy on every rebuild. They now append straight into doubling `Float32Array`/`Uint32Array` writers and return subarray views with no final copy. Differential-tested bit-identical against the previous output across all modes, masks, mirroring, and colour settings.
- **Single-pass marching-squares contours** — `buildContours` and `buildContoursTanaka` re-scanned the entire grid once per contour level (O(levels × cells)). They now visit each cell once and only test the levels that can cross its value range (O(cells + segments)): **18× faster** standard contours and **16× faster** Tanaka contours at a 1-unit interval on a ~1 Mcell grid (759 ms → 41 ms / 766 ms → 47 ms).
- **Faster surface + mirror geometry** — `buildSurfaceGeometry` pre-counts valid quads and fills exact-size buffers instead of growing JS index arrays and re-concatenating per mirror octant (6–7× faster; 645 ms → 89 ms for 8 octants), and both the line and surface paths skip the octant copy loop entirely when no mirroring is active (the default).
- **Render-side params no longer rebuild geometry** — `showLines` and all fill/surface styling params (`showFill`, `fillColor`, `fillBanded`, `fillHypso*`) were in the worker-rebuild dependency list although the worker never reads them; dragging the fill colour spawned a full terrain + 12-mode + surface recompute on every tick. They are excluded now: fill edits react in ~25 ms, and a Reset that only touches render-side params completes in ~45 ms with no recompute at all.
- **Per-vertex colour sampling without allocation** — interpolated gradient samples inside the worker now come from a small rotating scratch pool instead of allocating a fresh `[r,g,b]` per vertex.
- **Dashed-line distances computed lazily** — `computeLineDistances()` (O(segments) on the CPU plus a fresh GPU buffer) ran on every weight/opacity/dash slider tick, twice per layer on the same shared geometry. It now runs at most once per geometry and only when a dashed style actually needs it. Forced material recompiles (`needsUpdate`) on plain uniform/render-state changes were removed alongside.
- **Particle home positions** are written into a pre-sized `Float32Array` instead of a growing JS array (runs on the main thread on every terrain change).

### Fixed
- **Pan position now persists** — `setParams` silently dropped the `panX`/`panY` keys the orbit sync sends after a pan. State could never catch up to the camera, which both re-fired the sync (and a full app re-render) on every subsequent orbit event forever, and snapped the pan back to centre on the next tilt/rotation/zoom change.
- **`benchmark.spec.js` Phase 4** updated for the new reset behaviour: a Reset that only touches render-side params legitimately triggers no worker rebuild, so the test now measures reset completion via the UI instead of requiring a rebuild log.

## [0.5.4] - 2026-06-06

### Changed
- **On-demand rendering** — the canvas now uses `frameloop="demand"` instead of redrawing 60 times a second whether or not anything changed. Frames are only drawn in response to actual state changes; the continuous animations that still need a live loop (auto-rotate, the hologram particle field, and WebM capture) keep it alive by calling `invalidate()` each frame. The particle loop additionally gates on `showPoints`, so a hidden-but-"animated" field no longer pins the renderer at 60 fps doing nothing. The result is a near-idle GPU (and far less battery/fan) whenever the scene is static.
- **Faster geometry rebuilds** — the mirror/octant expansion in `buildLineGeometry()` was rewritten to write straight into pre-sized typed arrays instead of growing JS arrays with repeated `push()`/`concat()`. Curtain quads are now built once into sized `Float32Array`/`Uint32Array` buffers and the per-octant copy is a single sized allocation filled by offset — eliminating the O(octants²) reallocation churn and the millions of `push()` calls a dense layer previously made on every rebuild.
- **Zero-copy worker transfers** — the geometry worker now transfers the curtain, lid, and terrain-grid buffers (the largest arrays in the payload) as Transferables instead of structure-cloning them on every rebuild. A `Set` guards against transferring the same `ArrayBuffer` twice.

### Fixed
- **Depth-occluder render order** — clarified and preserved the curtain occluder's place in the transparent render queue (it writes depth but no colour). Keeping it transparent ensures it renders after the transparent fill surface; promoting it to opaque would punch depth holes through the fill where curtains hang in front of farther terrain.

## [0.5.3] - 2026-06-01

### Changed
- **Hologram particle system** — the particle layer has been reworked from a CPU spring/gravity simulation into a GPU-driven holographic point cloud, adapting the technique from [cortiz2894/hologram-particles](https://github.com/cortiz2894/hologram-particles) (a WebGPU/TSL project) to erzberg's WebGL/R3F renderer. The old per-frame loop mutated and re-uploaded a `Float32Array` every frame; all motion now lives in the vertex shader, driven by a single `uTime` uniform, so the position buffer is uploaded once and never touched again. An inline 3D simplex-noise helper drives per-particle float plus two-octave fractal-noise displacement gated by a moving "scan" mask; the soft-glow look (bright core, glow-tinted halo, travelling scanline shimmer) is faked entirely in the fragment shader, so no post-processing pass is added and the SVG/PNG/STL export paths are unaffected. New params: glow colour, shimmer, float, noise amount/scale, flow speed, and reveal contrast.

### Removed
- Classic particle controls that no longer apply to the hologram field: spring noise/damping, gravity (+ strength), the mouse-interaction push/glow, additive-blend toggle, and peaks-&-valleys-only sampling.

## [0.5.2] - 2026-05-29

### Changed
- **Line style changes no longer rebuild geometry** — `weight`, `opacity`, and `dash` are purely render-side, so they are now applied directly to the `LineMaterial` (and read from live params by the SVG exporter) instead of being baked into the worker geometry. Dragging these sliders previously terminated the worker and rebuilt the terrain grid + all 12 draw modes + surface mesh on every tick; they now update instantly with no recompute. Resolved via a single `layerStyle(id, p)` source of truth in `geometryBuilders.js`.
- **Faster per-vertex colouring** — the gradient sampler used once per vertex inside the geometry worker no longer re-sorts the gradient-stop array and re-parses `#rrggbb` strings on every call. Stops are sorted/parsed once per build and hex colours are cached, cutting redundant work across the hundreds of thousands of per-vertex colour computations a rebuild performs.

### Removed
- Dead code: the unused `noise.js` value-noise module, an unused `sampleGradient` import, the unused `DASH_SVG` export, two unused Zustand store actions (`clearTextureImage`, `clearHeightmap`), and leftover Leva panel CSS.

### Fixed
- Renamed the leftover Leva-era parameter bridge (`levaGet`/`levaSet` → `getParams`/`setParams`) and corrected stale documentation (`CLAUDE.md`, `README.md`, `GEMINI.md`, store CRS comment).
- **`grid.spec.js`** updated to the current 1024×1024 default heightmap (it had assumed an obsolete 500×500 image and asserted the wrong grid dimensions).

## [0.5.1] - 2026-05-27

### Fixed
- **Blur slider resolution** — the Blur slider now responds to every 0.1-step increment. Previously, fractional radii were rounded to the nearest integer via `Math.round`, so values like 0.6 were indistinguishable from 0.5. Fractional blur is now computed by linearly interpolating between the two adjacent integer-radius box-blur passes.
- **Stipple dots missing from SVG export** — stipple dots are modelled as near-zero-length segments in 3D; the SVG exporter's sub-0.1 px segment filter silently dropped all of them. The exporter now detects the stipple layer (`isPoints` flag) and emits each dot as an SVG `<circle>` element instead, with radius proportional to the layer's weight. Depth occlusion and ghost opacity are respected.

## [0.5.0] - 2026-05-27

### Added
- **Multi-directional hillshade** — new "Multi-direction" toggle in the Hillshade section averages lambert from 8 evenly-spaced azimuth directions (Swiss-style). Eliminates directional bias; azimuth slider and cast-shadow controls are hidden while active.
- **Sky View Factor** — ray-marches the sky hemisphere from each surface point to darken valleys, gullies, and other concavities where surrounding terrain blocks the sky. Controlled by Strength and Rays sliders, nested inside the Hillshade section alongside Cast Shadows.
- **Tanaka contours** — "Tanaka illumination" toggle inside the Contours mode. Splits contour lines into thick bright segments (sun-facing slopes) and thin dark segments (shadow slopes) based on a configurable sun azimuth. Separate Bright Weight and Dark Weight sliders.
- **Aspect map overlay** — circular HSL hue-wheel coloring by terrain facing direction. N-facing slopes one hue, E another, etc. Opacity slider; runs as a fragment shader pass after hillshade.
- **Water fill** — flood all terrain below a configurable level threshold with translucent, depth-darkened water. Separate Level, Opacity, and Color controls.
- **Elevation profile** — Analysis section at the bottom of the sidebar. Click "Elevation Profile", then click two points on the terrain canvas to sample a 200-point bilinear cross-section. Displays an SVG chart panel with real metre labels when a GeoTIFF is loaded.
- **Hypsometric Integral** — stat row in the Terrain section showing HI = (mean − min) / (max − min). Inline help panel explains the geomorphological interpretation (> 0.6 young/rugged, ≈ 0.5 equilibrium, < 0.4 mature/eroded). Updates live when hydraulic erosion is applied.

### Changed
- All 16 presets updated to include new param keys with defaults.

## [0.4.6] - 2026-05-27

### Added
- **Scarlet Relief preset** — slope-driven red shading on a neutral warm-gray base. Flat areas remain gray (`#c8c2ba`); steep slopes grade to vivid red (`#d61900`) via full-opacity slope shading. No line work, no hillshade.
- **Magma preset** — thermal-glow hypsometric with near-black valleys (`#030201`) graduating through deep crimson → burnt orange → amber → near-white peaks (`#fffbe8`). Paired with a dramatic low-angle hillshade (22 °, exaggeration ×9, full cast shadows) and thin golden ridge lines (`#f8c840`, Hessian detection) tracing the crests against the dark terrain.

### Changed
- **Default view on startup** — opening tilt changed from 40 ° to 50 °; default zoom set to 75 % (user-loaded heightmaps continue to auto-fit to the viewport).
- **Default heightmap** — replaced with a higher-resolution sample terrain.
- Updated Dark Survey preset (flow lines: wider spacing, longer paths, dotted dash, aspect-based hypsometric colouring).
- Updated Swiss Topo preset (banded fill enabled, hypsometric weight set to 0).

## [0.4.5] - 2026-05-27

### Added
- **16-bit PNG heightmap support** — PNG files with 16-bit depth are now decoded natively, bypassing the browser canvas (which silently downgrades all images to 8-bit). The raw PNG bytes are parsed directly: IDAT chunks are decompressed with the browser-native `DecompressionStream` API (no new dependency), all five PNG filter types are reconstructed, and 16-bit samples are extracted at full precision. Supports grayscale, RGB, gray+alpha, and RGBA colour types; transparent pixels become NoData. Raises elevation precision from 256 to 65 536 distinct levels. 8-bit PNGs, JPEGs, and other image formats continue to use the existing canvas path unchanged.

## [0.4.4] - 2026-05-27

### Added
- **Elev min/max cut in 0.1 % steps** — the elevation cut sliders now move in 0.1 % increments (previously 1 %), allowing precise isolation of narrow elevation bands.

### Fixed
- **Depth occlusion disabled in several presets** — Alpine Survey, Coral Relief, Dark Survey, Ink Atlas, Stone Relief, and Teal Matrix all had `depthOcclusion: false`; corrected to `true`.

## [0.4.3] - 2026-05-26

### Added
- **Coral Relief preset** — hypsometric relief shading inspired by Aerialod-style renders. Teal valleys (`#00b8a8`) transition through cream to coral and deep terracotta at peaks, with strong directional hillshading, cast shadows, and a white background. No line work.

### Fixed
- **Gradient stop colour pickers opening in top-left corner** — the single globally-positioned hidden `<input type="color">` was placed at `top: 0; left: 0`, causing the OS picker to anchor there on every click. Each gradient stop now has its own `<input type="color">` rendered in-place inside its bar handle and swatch, so the browser opens the picker at the correct element position on the first and every subsequent click.
- **Preset export missing trailing newline** — exported `.json` preset files now always end with a newline character.

### Changed
- Removed USGS Classic preset.
- Updated Alpine Survey, Burnt Paper, Dark Survey, Ink Atlas, Swiss Topo, and Teal Matrix presets.

## [0.4.2] - 2026-05-26

### Fixed
- **Flow Lines: incomplete coverage at small spacings** — seeds were processed in row-major order, so early rows' flow paths masked downstream cells before they could be seeded. At spacing ≤ 1 this produced large empty regions in the lower half of the terrain. Seeds are now sorted by descending elevation before tracing begins: ridges and peaks seed first, their paths fill the terrain naturally from high to low, and only genuinely uncovered cells become secondary seeds.
- **Flow Lines: spacing slider 0.5 increments had no effect** — `lineStep` was computed with `Math.round(spacing / scl)`, collapsing pairs of consecutive 0.5-step values (e.g. 1.5 and 2.0) to the same integer. Replaced with a floating-point seed accumulator so every 0.5-step increment produces a distinct seed grid.
- **Flow Lines: hard segment cap** — a fixed `MAX_TOTAL_SEGMENTS = 3 000 000` constant caused the outer seed loop to abort early on dense settings, cutting off large parts of the terrain. The cap is removed; the occupancy mask mathematically guarantees `totalSegments ≤ rows × cols`, so the buffer is sized exactly to that tight bound.

## [0.4.1] - 2026-05-26

### Added
- **Sun ray indicators** — 14 line segments radiate from the sun orb sphere in all spatial directions (6 axis-aligned + 8 cube-corner diagonals), creating a starburst effect. Rays start just outside the core sphere and extend to ~4.5× the core radius. Same amber colour as the core (`#ffcc00`), 70% opacity, `depthTest: false` so they are always visible regardless of terrain geometry.

## [0.4.0] - 2026-05-26

### Added
- **Hillshade: ray-march cast shadows** — ridgelines now physically occlude sunlight. From each surface fragment a ray is marched across the heightmap toward the sun using progressive step sizes (linear stride growth) that give far-field reach within a fixed step budget. The shadow test compares the maximum horizon angle along the ray against the sun altitude, expressed in degrees so that the penumbra width is camera-independent. Controls: Darkness (shadow floor), Softness (penumbra width in degrees), Quality (step count 16–128×). Requires a loaded heightmap image.
- **Sun indicator** — an amber sphere and orange glow halo placed in the scene at the configured hillshade azimuth/altitude, toggled independently via **Show Sun**. Visible regardless of terrain depth (depthTest: false) and correctly sized relative to the terrain's geographic extent. Renders consistently on both light and dark backgrounds (saturated `#ffcc00` core with additive halo).
- **Elevation scale slider range widened** — upper and lower bounds extended from ±5 to ±10, allowing more dramatic vertical exaggeration on low-relief terrain.

### Fixed
- **Hillshade lighting direction wrong for non-90° azimuths** — the vertex shader was transforming terrain normals to view space (`normalMatrix × normal`), while the fragment shader computed `lightDir` in world space from the azimuth angle. The X axis happens to be preserved between the two spaces when camera rotation is 0°, which is why azimuth 90° appeared correct while 0°/180°/270° were wrong. Since the terrain group never rotates (only the camera orbits), model space equals world space; changing the vertex shader to `vNormal = normal` aligns both vectors and makes all azimuths correct.
- **Cast shadow V-axis flipped in heightmap texture** — `DataTexture` defaults to `flipY = false`, placing image row 0 (North) at UV V = 0 in GPU texture space, while the surface mesh UV convention has North at V = 1. This caused the shadow ray to sample terrain from the geographically reversed North/South side. Setting `flipY = true` on the DataTexture corrects the alignment. The bug was masked on symmetric test terrain (cylinders) but would have produced incorrect shadow lengths on north/south-facing ridges.
- **Sun orb not visible** — three independent bugs caused it to be invisible: (1) placement distance `halfExtent × 2.5 + 60` put the orb ~42° off the camera's centre, outside the 30° half-FOV; corrected to `halfExtent × 1.1`. (2) Core material lacked `depthTest: false`, allowing terrain to occlude it from behind. (3) Near-white core colour `#fffbe8` plus additive blending on a white background rendered as white-on-white; changed to saturated amber `#ffcc00` with normal blending.

## [0.3.7] - 2026-05-14

### Fixed
- **SVG export: fill enabled causes bloated files and missing occlusion** — when the terrain fill was enabled, the SVG exporter was projecting the entire surface mesh as individual `<polygon>` elements (one per triangle), making exported files enormous on complex terrain. Fill is now used purely as a depth occluder: the surface geometry is rasterised into the software Z-buffer so that lines behind the terrain are culled, but no fill polygons are written to the SVG output. The Z-buffer is also now built unconditionally when fill is enabled, regardless of the separate *Depth Occlusion* toggle.

## [0.3.6] - 2026-05-14

### Changed
- **Export filenames derived from uploaded file** — all exporters now use the uploaded heightmap's filename as the base name (extension stripped). For example, uploading `graz.tif` produces `graz.svg`, `graz.png`, `graz-alpha.png`, `graz.stl`, `graz-gpx.stl`, `graz.webm`, and `graz-heightmap.png`. Previously every exporter used the hardcoded prefix `heightmap`.

## [0.3.5] - 2026-05-12

### Added
- **SVG export loading indicator** — a spinner overlay ("Exporting SVG…") is now shown while the SVG is being computed. The export runs synchronously on the main thread; without a visual cue the UI appeared frozen for complex scenes. A `setTimeout` in the export effect yields to the browser so the overlay renders before computation begins.

### Changed
- **SVG export: dashed / dotted / long-dash rendered as real segments** — instead of relying on `stroke-dasharray` / `stroke-dashoffset`, each SVG line segment is now split into actual sub-segments covering only the "on" portions of the dash cycle. The existing cumulative-length `dashOffset` tracking keeps the pattern phase continuous across connected terrain lines. The exported file now faithfully matches the LineMaterial dash rendering in the viewport and is fully editable in Inkscape / Illustrator without any special SVG dash knowledge.

## [0.3.4] - 2026-05-11

### Fixed
- **Viewport not updating after contour param change on large files** — the geometry worker queued every intermediate slider value and processed them all sequentially. On a large GeoTIFF with 1 m contours each rebuild could take several seconds, so the correct final result sat deep in a backlog and the viewport appeared frozen. The worker is now terminated and restarted on every param change, ensuring only the latest value is ever computed. A generation counter (`_gen`) echoed through the worker message discards any stale result that arrives after a restart.
- **Major Weight slider visible when major contours are disabled** — the slider is now hidden when *Major Every* is set to 0 (None), consistent with how *Major Offset* is already hidden in that state.

## [0.3.3] - 2026-05-11

### Fixed
- **SVG export: dash / dotted / long-dash modes rendered as solid lines** — SVG resets the `stroke-dasharray` phase at the start of each `<line>` element. Because terrain lines are stored as many short connected segments, every segment started within the first "on" portion of the dash cycle and appeared solid. The exporter now tracks cumulative screen-space length along each connected chain of segments and writes `stroke-dashoffset` on every `<line>`, making the dash pattern flow continuously across the full terrain line — matching the `LineMaterial` behaviour in the live viewport.

## [0.3.2] - 2026-05-04

### Added
- **Open Graph & Twitter meta tags** (`index.html`) — `og:type`, `og:title`, `og:description`, `og:image`, and the matching `twitter:card` / `twitter:title` / `twitter:description` / `twitter:image` tags. Also adds a standard `<meta name="description">` for search engines. All descriptions open with the tagline "Digital terrain artistry."

## [0.3.1] - 2026-05-04

### Fixed
- **PNG / SVG exports re-triggered after settings change** — `activeCamera` was listed as a dependency of the SVG, PNG, and PNG-α `useEffect` hooks in `Scene.jsx`. Because `activeCamera` is a plain local variable (`p.orthographic ? orthoRef.current : persRef.current`) it gets a new object reference on every render; any settings change that caused a re-render after a trigger counter had been incremented re-fired the export effect and downloaded an unexpected file. Removed `activeCamera` from all three dependency arrays — the closure already captures the correct camera from the render that incremented the trigger, so there is no staleness risk.

## [0.3.0] - 2026-05-04

### Added
- **GPX Track overlay** — load a `.gpx` file when a GeoTIFF is active to render the GPS track as a coloured line on the terrain. The "GPX Track" sidebar section appears only when a GeoTIFF is loaded (geographic extent is required). Controls follow the same style stack as every draw mode: colour, line weight, opacity, dash pattern, and full hypsometric colouring by elevation.
- **Geographic coordinate projection** (`src/utils/geoCoords.js`) — converts WGS84 lat/lon to terrain world-space for any of the common GeoTIFF coordinate systems: EPSG:4326 (geographic, pass-through), EPSG:3857 (Web Mercator), EPSG:326xx / EPSG:327xx (all 120 standard UTM zones, WGS84 Transverse Mercator formulas), and an `EPSG:projected-unknown` fallback that infers the UTM zone from the point's longitude. Includes bilinear terrain-elevation sampling for surface-snapping.
- **GPX parser** (`src/utils/gpxParser.js`) — browser-native `DOMParser`-based parser with no added dependencies. Collects `<trkpt>` elements from all `<trk>/<trkseg>` chains; falls back to `<rtept>` if the file contains only a route.
- **GPX in SVG export** — the track appears automatically as a named Inkscape layer in exported SVGs (it is a standard `lineGeo` layer and participates in the existing depth-occlusion pipeline).
- **GPX ribbon in STL export** — when a GPX track is present, a second file `heightmap_gpx.stl` is downloaded alongside `heightmap.stl` for multicolour 3D printing (Bambu Studio / PrusaSlicer: import both, assign different filaments). The ribbon is 2 world-units tall and 6 world-units wide. Each segment is an independent closed rectangular prism (12 triangles, all 6 faces) so the mesh is unconditionally manifold.

### Fixed
- **GeoTIFF CRS detection** — `ProjectedCSTypeGeoKey` is now read directly from `image.geoKeys` regardless of `GTModelTypeGeoKey`, which is absent or unreliable on many real-world files. A bbox-value heuristic (coordinates outside ±360° / ±90°) provides a further fallback for files that lack geokey metadata entirely. Previously, projected GeoTIFFs (e.g. Austrian/Alpine UTM files) were silently mis-classified as EPSG:4326, causing GPX coordinates to map to the wrong location.

## [0.2.14] - 2026-04-29

### Fixed
- **PNG export colours darker than viewport** — three.js r152+ no longer applies `outputColorSpace` (sRGB conversion) when rendering to a `WebGLRenderTarget`, so exported pixels were in linear colour space. Image viewers interpret PNG bytes as sRGB, making the result appear darker than the live view. Adding `colorSpace: THREE.SRGBColorSpace` to the render target opts back into the sRGB output conversion, matching the main canvas.

## [0.2.13] - 2026-04-29

### Fixed
- **Pan X / Pan Y sliders not updating viewport** — `p.panX` and `p.panY` were missing from the `updateCameraFromSliders` `useEffect` dependency array in `Scene.jsx`.
- **Camera reset incomplete** — Reset button now restores `zoom`, `fov`, `panX`, and `panY` in addition to `tilt` and `rotation`. `orthographic` mode is intentionally preserved.

### Changed
- **Keyboard shortcuts trimmed** — removed `W/A/S/D` (pan), `Y/X` (tilt), `E/R` (rotate), `T` (camera reset), `G` (guides). Remaining hotkeys: `Q` (toggle auto-rotate), `1` SVG, `2` PNG 4×, `3` PNG α, `4` STL, `5` WebM.

## [0.2.12] - 2026-04-29

### Fixed
- **PNG export: scene cropped at top** — replaced the `gl.setSize` / `gl.setPixelRatio` resize approach with a `WebGLRenderTarget`. The old approach created an intermediate framebuffer at `targetSize × devicePixelRatio` before resetting the DPR to 1, which on retina displays produced a buffer up to 2× the intended size that could be silently clamped by the GPU, cutting off the top of the scene.
- **PNG export: lines too bold** — `linewidth` is no longer scaled during capture. The LineMaterial shader formula `pixels_wide = linewidth × targetH / resolution.y` reproduces the same on-screen pixel width as the live viewport when only `resolution` is updated to match the render target dimensions. Previously scaling by `captureScale = 4` made lines 4× bolder at 100% zoom.
- **PNG export: particles blurry in live viewport after export** — removed `uSize` mutation during capture. The point-size shader already handles depth-based scaling; mutating the shared material reference caused visible size bleed into the next live frame.
- **PNG export: lines pixelated / no antialiasing** — added `samples: 4` MSAA to the `WebGLRenderTarget`. Three.js resolves the multisampled buffer to the target texture automatically at the end of `gl.render()`, so `readRenderTargetPixels` receives the antialiased result without an extra blit pass.
- **Default heightmap loads at resolution 2 instead of 1** — the mount-time load now calls `autoResolution` in its `.then()` callback, matching the behaviour of user-initiated loads.

## [0.2.11] - 2026-04-29

### Fixed
- **No UI feedback on broken / oversized GeoTIFF** — loading failures previously swallowed the error silently (console only). A dismissible red banner now appears at the bottom of the screen with a friendly message. Out-of-memory (`RangeError: Array buffer allocation failed`) shows "File is too large to load in the browser. Try a smaller or lower-resolution GeoTIFF."; invalid elevation data shows "GeoTIFF contains no valid elevation data."; all other errors surface the raw message as a fallback.

## [0.2.10] - 2026-04-29

### Added
- **Contours: Close contours** — new toggle in the Contours mode that closes open contour lines at the heightmap boundary. When enabled, the marching-squares segments for each elevation level are first chained into polylines, then any open endpoints on the grid border are paired by clockwise position and connected via a border-walking path (inserting grid corners where needed). Pairing is per-level and uses the planar winding argument — consecutive clockwise border endpoints at the same elevation always bound the same region, so the algorithm never connects endpoints from different elevation levels.

## [0.2.9] - 2026-04-29

### Added
- **Texture blend modes** — six GPU blend modes for the texture overlay: Normal (previous behaviour), Multiply, Screen, Overlay, Soft Light, and Add. Implemented as a `uniform int` branch in the surface fragment shader with no CPU overhead.
- **Texture opacity** — 0–100% opacity slider for the texture overlay. Multiplies the texture's own alpha channel so both controls compose correctly.
- **Texture scale extended** — minimum scale lowered from `0.1` to `0.01` (step `0.01`), allowing 10× more texture repetitions for high-res tiling.

## [0.2.8] - 2026-04-29

### Fixed
- **Rotation slider unresponsive after selecting Top view preset** — spherical coordinate singularity at `tilt = 0°` caused `setFromSphericalCoords` to collapse the azimuth term, placing the camera at `(0, dist, 0)` regardless of rotation. Clamping `phi` to `≥ 0.001°` keeps the `lookAt` cross product non-degenerate so rotation works correctly at top-down.
- **Main thread blocked during geometry rebuild** — geometry state updates from the Web Worker were applied as urgent React renders, blocking user input (e.g. rotation slider) for up to 8 s on heavy recomputes. Wrapping the worker `onmessage` state updates in `startTransition` marks them as low-priority background work, so React can interrupt and process user input immediately.
- **Auto-resolution grid target updated** from 1000 × 1000 to 1024 × 1024 cells, aligning with power-of-two texture sizes.

### Changed
- Upgraded `three-mesh-bvh` from `0.7.8` (deprecated) to `0.9.9` — the latest version compatible with three.js `0.184.0`.
- Added `data-testid="sidebar-toggle"` to the sidebar toggle button; performance test now uses attribute-based selectors instead of fragile text matchers.

## [0.2.7] - 2026-04-28

### Added
- **Brand identity** — new ErzbergMark: a terraced-mountain logo inspired by the real Erzberg open-pit mine profile, rendered as 12 horizontal line segments grouped into 4 terrace bands. Amber `#E8823A` on dark `#131210`.
- **Logo** (`public/logo.svg`) — horizontal lockup: ErzbergMark + "erzberg" wordmark in Space Mono 700 with tagline. Transparent background.
- **Favicon** (`public/favicon.svg`) — redesigned using the same ErzbergMark viewBox and strokeWidth as the logo so line proportions are identical at all sizes. Transparent background.

### Changed
- Sidebar "erzberg" wordmark updated to **Space Mono 700**, `-0.02em` letter-spacing, warm off-white `#F0EBE3` — matching the Dark/Iron logo variant.
- Texture section button renamed from "↑ Upload Image" to "↑ Load Image" to accurately reflect that files are opened locally, not sent to a server.
- README: added privacy statement (*everything runs locally in your browser — no server, no upload, no account*) and logo image.

## [0.2.6] - 2026-04-28

### Added
- **Slope Shading** — new surface overlay that tints the terrain by steepness. Blends a configurable two-colour gradient (flat → steep) over the existing fill with an opacity slider. Works standalone or combined with hillshade and fill.
- **SVG layer export** — exported SVGs now wrap each draw mode in a named `<g>` group with `inkscape:groupmode="layer"` metadata. Opening the file in Inkscape or Illustrator shows each mode as a separate, independently editable layer.

### Changed
- "Creative" section in the sidebar renamed to "Mirror".

### Fixed
- Suppressed spurious Vite chunk-size warning caused by Three.js and GeoTIFF libs exceeding the default 500 kB threshold. Raised `chunkSizeWarningLimit` to 1500 kB to reflect the expected bundle weight.
- Texture overlay now shows an amber warning in the sidebar when Fill is disabled, since the texture is not rendered without an active fill pass.

## [0.2.5] - 2026-04-28

### Added
- **Pillars: Cuboid and Cylinder shapes** — the Pillars draw mode now supports three shapes selectable per-mode: Line (original), Cuboid (rectangular prism with 12 wireframe edges), and Cylinder (N-gon prism, configurable polygon segments). Both 3D shapes include a closed solid lid on the top face rendered as a filled mesh. Size controls the cross-section as a fraction of spacing; Segments controls polygon resolution for cylinders.
- **Pillars: Lid Color** — independent colour picker for the solid top-face lid on Cuboid and Cylinder pillars, defaulting to white.

### Changed
- Stipple draw mode renamed to "Stipple Dots" in the sidebar.

### Fixed
- Resolution slider could not be set below the auto-safe minimum after loading a file wider than 1000 px. The safety clamp now applies only on the render where new pixels arrive (the race window), not on subsequent user-driven slider changes.

## [0.2.4] - 2026-04-27

### Added
- **Stipple draw mode** (mode #12): stochastic dot-density map driven by slope, elevation, or their inverses. Each dot is placed on a jittered grid and accepted with probability proportional to the chosen terrain attribute raised to a configurable gamma exponent. Exposed controls: Spacing, Gamma, Jitter, Density mode, plus the full per-mode colour / weight / opacity / dash / hypsometric stack.
- **Hillshade**: GPU surface shader that computes Lambertian illumination from a configurable sun direction (azimuth + altitude). Blends over the existing fill colour with adjustable intensity, opacity, and normal exaggeration. Separate colour pickers for highlights and shadows allow full tonal control (e.g. warm orange highlights + cool blue shadows for painted-relief aesthetics).

### Fixed
- Stipple mode parameters (`spacingStipple`, `stippleDensityMode`, `stippleGamma`, `stippleJitter`, and all hypsometric sub-params) were missing from the `useTerrainGeometry` dependency array, so the viewport did not update reactively when they changed.

## [0.2.3] - 2026-04-25

### Added
- Auto-resolution on file load: the geometry grid is capped at 1000×1000 cells automatically. Resolution is preserved across Reset.
- Benchmark test suite (`tests/benchmark.spec.js`): measures GeoTIFF parse time, display time, rotation responsiveness, colour reactivity, and full-reset recompute time, with per-phase screenshots.
- Timing instrumentation: `[Benchmark]` and `[Perf]` console logs in `useHeightmap`, `useTerrainGeometry`, and `SurfaceMesh` for test-driven performance measurement.

### Changed
- Elevation scale on GeoTIFF load: the GeoTIFF-derived scale is now applied internally. The UI slider shows an additive offset (default `+0.0`) rather than the raw multiplier, keeping the control range human-scale regardless of the file's intrinsic elevation ratio.
- Zoom on file load: the fit-to-screen zoom is stored as a baseline; the UI always shows 100% after loading any file. The zoom slider and OrbitControls both adjust relative to that baseline without interfering with each other.

### Fixed
- Race condition on large GeoTIFF load: the geometry worker could fire with the previous (uncapped) resolution before the terrain state update committed, causing an `Invalid array length` crash for images whose pixel dimensions exceed the default grid limit. The worker now derives a safe resolution directly from the pixel dimensions in the Zustand store before dispatching.

## [0.2.2] - 2026-04-22

### Fixed
- Contour interval anchoring: precisely identifies and renders 0.0 m elevation levels.
- Shoreline tracing: contours now accurately trace the boundary of terrain (NoData handling).

## [0.2.1] - 2026-04-22

### Fixed
- Line weights and particle sizes in 4K PNG exports now match the visual thickness seen in the viewport.

## [0.2.0] - 2026-04-22

### Added
- Dedicated camera section with orthographic projection, focal length (FOV) control, and precise X/Y target panning.
- Content-based centering and auto-zoom for GeoTIFFs and PNGs (ignoring NoData and transparent areas).
- Omnidirectional occlusion via refactored bi-directional curtain geometry (360° tilt support).
- Dynamic browser tab titles based on current filename.
- Terrain fill disabled by default.

## [0.1.0] - 2026-04-21

### Added
- Eleven algorithmic draw modes for topographic feature extraction.
- Curtain-based ghost occlusion for line-to-line depth ordering.
- Droplet-based hydraulic erosion simulation.
- Export suite: 4K PNG, SVG, STL, heightmap PNG.
