# Plotting

The plot view shows the sheet as the plotter will draw it. It holds every
setting that only a plot needs. Open it with `P`, or with *Output › Plot ›
Open plot view*. `Esc` closes it.

---

## The sheet

The sheet is the SVG that the SVG button saves. The view builds the same file
as a string, after occlusion, the paper frame, the clean-up and the hatch, and
shows it as an image. With pens on, every stroke has its pen's colour and line
width on paper, and every dot has its pen's tap size. Where two pens cross, the
screen multiplies the inks, as ink does on paper. The saved file does not
contain this blend.

- Scroll to enlarge. Drag to move. *Fit* shows the whole sheet. *1:1* shows it
  at real size. The status line gives the size as a percentage of real size.

### Measure the screen

The browser assumes 96 pixels per inch, which few screens have. On a Mac
display, 1:1 by that guess is often a quarter too small or too large. To make
1:1 real size, measure the screen once:

1. Click *Measure screen* in the sheet's tool bar.
2. Select *Ruler, 100 mm* or *Bank card, 85.6 mm*.
3. Hold the ruler or the card to the screen, with its left end at the left end
   of the bar.
4. Drag the right end of the bar until the bar has the length of the ruler or
   the card. The arrow keys move the end by one pixel, and by ten with Shift.
5. Click *Save*.

The browser keeps the measure for this screen. It stays true at any browser
zoom in Chrome, because Chrome reports a zoom as a change of the pixel ratio.
On another screen, 1:1 goes back to 96 pixels per inch, and the status line
says that the measure is from another screen. *Forget the measure* removes it.
- The view builds the sheet again half a second after a change. From the
  moment of the change, the old sheet fades and the view shows *Updating the
  sheet…* with the progress. Its numbers wait for the new sheet.
- The view takes the place of the panel while it is open. To change the
  plate, close the view with *Close* or `Esc`. The panel keeps its stage and
  its open sections, and the view builds the new sheet when you open it again.

## Paper

*Paper* sets the sheet that the plot is drawn on.

- *Size* gives a real sheet: A5 to A2, US Letter, US Legal or US Tabloid. A size
  turns the paper frame on in that shape and sets the sheet width. A4 portrait
  is 210 × 297 mm, and A4 landscape is 297 × 210 mm.
- *Orientation* turns the sheet and keeps its size.
- *Sheet width* sets any other width. The size then shows as *Custom width*.
- *Margin* is the blank border, in mm. The SVG cuts every stroke at it.
- *Canvas shape* turns the paper frame off. The page then takes the shape of
  the canvas, which is not a real sheet.

The line under the settings gives the sheet and its drawing area. To move or
scale the paper over the plate, close the view and open *Frame › Paper*.

## Pens

*Plot with pens* maps each ink of the plate to a real pen. It is off by
default. When it is off, the SVG keeps the plate's inks and stroke widths, as
before.

Each ink, and each layer in many inks, has a row with a pen menu.

- *Nearest* picks the library pen nearest in colour (CIE Lab). Pens within
  ΔE 10 of the nearest count as the same colour, and the first of them in the
  library wins. So with four black fineliners, the first one draws every dark
  ink.
- *Map by colour* removes the pens that you set by hand.
- *Carousel* lists the pens in use. Each pen gets the next free slot in plot
  order, unless you set its slot. If two pens share a slot, or if more than 8
  pens are in use, the view warns.

## The pen library

The library belongs to you, not to a plate. The browser stores it under
`erzberg.pens.v1`. Each pen has these values, which you measure on a test plot
with your plotter, pen, ink and paper:

| Value | Meaning | How to measure |
|---|---|---|
| line | Line width on paper, in mm | Plot a few lines and measure one with a loupe. |
| tap | Diameter of one tap, in mm | Plot single taps and measure one. |
| cm/s | Pen-down speed that draws clean | Plot lines at rising speeds. Take the fastest that does not skip. |
| solid | The coverage at which hatching first looks solid, in % | Plot squares hatched at rising coverage (line width ÷ spacing). Take the first square that looks solid. |

Erzberg starts with six generic pens: fineliners of 0.3 and 0.5 mm in black, a
0.8 mm felt tip, and 0.3 mm fineliners in red, green and blue. They are not
measured: their line and tap are the nib size, and they have no solid point.
Replace them with your own pens. *Starting pens* puts the generic pens back,
after it asks you to confirm.

### The setup file

Your pens and your plotter values stay in your browser. *Export setup*, in the
*Plotter* group, saves both as one JSON file, `erzberg-plotter-setup.json`.
*Import setup* loads such a file and replaces the plotter values and the pen
library. Use the file to keep a copy, or to move your setup to another browser
or machine. Keep it out of a public repository: the pattern `*.local.json` is
in `.gitignore`, so a name such as `plotter-setup.local.json` is safe in the
project folder.

## The file with pens

The SVG has one top layer per pen. Its label gives the slot, the ink, the speed
and the width, in this order:

```
03 · #16161a · 10 cm/s · 0.30 mm · Fineliner 0.3 black
```

The first number is the carousel slot. Past eight pens the numbers wrap: layer
N goes in slot 1 + (N − 1) mod 8. The speed and the width follow. The pen's name comes last,
because a plotter driver takes the first match of each value. The layers that the pen
draws are inside, without their own numbers.

- A dot is a tap: a zero-length path `M x,y h0`, drawn with the pen's tap
  size. The plotter draws it as one pen-down. With *Plotter order* on, the taps
  are in nearest-neighbour order and the layer has `data-sorted="1"`.
- The scale bar, the north arrow and the legend go into the layer of the pen
  of their ink, at that pen's width. A filled block, such as a scale bar
  segment or a legend swatch, keeps its outline and gets the pen's hatch.
- Text that is not in the Line font does not plot. The view says so.
- Flock shadows are a tone, not a stroke, so they are left out.
- The anaglyph keeps its two filter inks, and pens do not apply to it.

## Hatch from the pen

With pens on, every filled area is hatched with its pen. The spacing of the
lines comes from the pen, not from a slider.

1. The tone *c* of the area is its darkness on a scale where the paper is 0
   and the pen's ink is 1, measured in CIE L\*. An area in the pen's own colour
   has *c* = 1. Below *c* = 0.03, the area gets only its outline.
2. One direction of lines at pitch *p* covers *w* / *p* of the paper, where
   *w* is the pen's line width. The pen's response *R*, from its solid point
   *s*, turns this nominal cover into the cover that the eye sees.
3. For one direction, *p* = *w* / *R*⁻¹(*c*). An area in the pen's colour is
   therefore hatched at *w* / *s*, as close as the pen needs to look solid,
   and not closer.
4. *Cross* (Auto) adds a second direction at a right angle for tones above
   one half. Each direction then covers *a* = 1 − √(1 − *c*). A solid area stays
   one direction, because a second direction adds ink but no tone.

The view gives the pitch and the tone of each area ink under its pen menu.

If the solid point is measured with taps and not with lines, Erzberg uses it
for lines too, as an approximation.

## Ink on the sheet

A pen cannot draw a line lighter than its ink. The sheet in the plot view
therefore shows every layer at full ink, also a layer that you set to a lower
opacity. *Will not plot as shown* lists those layers. With pens on, the file
also writes them at opacity 1. To make a layer lighter on paper, give it a
lighter pen.

The sheet mixes the inks as transparent ink mixes on paper. Each stroke
multiplies onto what is already on the paper: red over green turns dark brown,
and any colour over black stays black. Transparent inks give the same mix in
either order. Pigment and gel inks cover what is under them, and the sheet does
not show that.

With pens on, the sheet draws every stroke on its own. Where a pen crosses its
own line, overlaps it, or draws it again with *Passes*, the ink gets darker, as
it does on paper. The sheet is drawn again when you stop zooming or moving it.
While it moves, you see the flat version for a moment. With pens off, and on
dark paper, the sheet shows only the flat version.

## Plotting one pen at a time

In *Carousel*, each pen in use has a check box. If you clear it, the pen is
left out of the sheet and of the exported file, and its strokes, ink and time
leave the totals. The pen keeps its slot, so the other pens do not move. This
lets you plot a sheet in parts: for example, the black first, and the colours
in a second run on the same sheet.

## Strokes

*Recommended values* turns *Plotter order* on and fits the clean-up to each
pen. The rule is that the pen cannot show what is removed, and the clean-up
changes nothing that the pen can show. For a pen of line width *w*:

| Clean-up | Value | Why |
|---|---|---|
| Join gap | *w* | Two round pen ends *w* apart already touch, so the pen stays down. |
| Dedupe | *w* / 2 | Two strokes that close draw as one line. |
| Simplify | *w* / 6 | A point that close to the line is inside the ink either way. |
| Min length | *w*, or off | A stroke shorter than the nib plots as a blot. |

- Each layer gets the values of its own pen. A plate drawn with a 0.3 mm
  and a 0.6 mm pen gets two clean-ups.
- Min length is decided per layer. When the short strokes carry more than 2 %
  of a layer's ink, they are the drawing (hachures, ticks), and min length is
  off for that layer.
- A pen continues where it stopped. Its next layer starts its plotter order
  from the end of its last one, and the step between them counts as travel.
- A line that two layers of one pen both draw is drawn once.
- A hatched area is one meander. Its hatch lines join along the area's edge
  when the step is at most three pitches, and its outline runs straight into
  the meander. The step lies on the outline, so no ink is added.
- Without pens, the clean-up fits *Pen tip*, which the view then shows.
- The table under the button gives the values per pen. *Adjust by hand* sets
  the sliders to the values of the finest pen, so you can change them.
- *As drawn* turns plotter order and all clean-up off.

## The cost

*Result* gives the strokes, the taps, the ink length, the pen-up travel and the
plot time. With pens, each pen has its own row, and its time uses its own
speed. The time also counts one lift per stroke or tap, and 5 s for each
automatic carousel change.

The pen-up speed, the lift time and the pen-down speed (used with pens off)
belong to the plotter, not to a plate. The browser stores them under
`erzberg.plotter.v1`, and every plate uses them. They open on typical values:
0.1 s per lift, 400 mm/s pen-up and 100 mm/s pen-down. *Typical values* puts
these values back. To measure the lift time, time a plot of 1,000 taps and
divide by 1,000. You can name the plotter, and the setup file carries the name
with the values.

## Settings in the view

| Group | Settings |
|---|---|
| Paper | Size, Orientation, Sheet width, Margin |
| Pens | Plot with pens, the pen of each ink, the carousel slots, the pen library |
| Strokes | Recommended values, As drawn, Adjust by hand, Pen tip (fitted, pens off), Layers (pens off), Plotter order, Join gap, Min length, Simplify, Dedupe, Passes |
| Areas | Fill or Hatch and Pitch (pens off), Angle, Cross (pens on) |
| Plotter | Pen-down speed (pens off), Pen-up speed, Lift time |

*Pen preview* stays in *Output › Plot*, because it changes the 3D viewport.
With pens on, it draws each ink at its own pen's width. With pens off, it uses
*Pen tip*, which shows only then.

Under the SVG button, *Inks* lists the layers of the file. With pens on, each
row also names the pen that draws it.
