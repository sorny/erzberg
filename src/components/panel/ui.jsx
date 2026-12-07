/**
 * Shared right-hand-panel primitives.
 *
 * These started out inside Sidebar.jsx and were lifted here when Edit Mode grew
 * a second panel: EditPanel has to look like it belongs to the same tool, and
 * the alternative was a second copy of every token and control that would drift
 * on the first tweak. Nothing here knows about terrain — it is the panel's
 * design system and nothing else.
 */
import { useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { ModeCopiesPanel, PanelStage, SectionFilter, SectionScope, sectionMatches } from './filter'
import { PRESETS_STAGE, STAGES } from './stages'
import { FAMILIES } from './markFamilies'
import { GLASS, HEX, PALETTES } from '../../utils/theme'

// ── Design tokens ─────────────────────────────────────────────────────────────
/**
 * Ore and Paper, published twice.
 *
 * The palettes live in `utils/theme.js`, which is the only place a panel colour
 * is written down. `PanelStyles` publishes the active one as custom properties,
 * and the exports below are `var()` references — so every inline
 * `style={{ background: SURF }}` follows the theme without knowing there is one.
 *
 * `HEX` is the live palette as literal colours, for a 2D canvas, which resolves
 * nothing. It changes in place with the theme; read it at draw time.
 */
export { HEX, GLASS }

// Written out rather than generated: fast refresh only carries a module whose
// non-component exports are literal constants, and `v('bg')` is a call.
export const BG          = 'var(--hm-bg)'
export const SURF        = 'var(--hm-surf)'
export const BORDER      = 'var(--hm-border)'
export const TEXT        = 'var(--hm-text)'
export const DIM         = 'var(--hm-dim)'
export const MUTED       = 'var(--hm-muted)'
export const ACCENT      = 'var(--hm-accent)'
export const ACCENT_DEEP = 'var(--hm-accent-deep)'
/** Text on an accent fill. Ink, not white: white on ore is 2.7 : 1. */
export const ON_ACCENT   = 'var(--hm-on-accent)'
/** The accent as a text colour, which on light paper has to be deeper than the fill. */
export const ACCENT_TEXT = 'var(--hm-accent-text)'
/** "Switched on". Ore, like every other on-state: one colour means on. */
export const ON       = 'var(--hm-on)'
/** The wordmark and anything else set in the strongest ink. */
export const STRONG      = 'var(--hm-strong)'
/** A well sunk into the panel: segmented choices, the rail, help boxes. */
export const SUNK        = 'var(--hm-sunk)'
/** A hover wash over whatever is underneath. */
export const VEIL        = 'var(--hm-veil)'
export const DESK        = 'var(--hm-desk)'
export const DANGER      = 'var(--hm-danger)'
export const DANGER_TEXT = 'var(--hm-danger-text)'
export const DANGER_BG   = 'var(--hm-danger-bg)'
export const DANGER_BORDER = 'var(--hm-danger-border)'
export const WARN        = 'var(--hm-warn)'
export const WARN_BG     = 'var(--hm-warn-bg)'
export const WARN_BORDER = 'var(--hm-warn-border)'
export const GLASS_BG    = 'var(--hm-glass-bg)'
export const GLASS_BORDER = 'var(--hm-glass-border)'
export const GLASS_TEXT  = 'var(--hm-glass-text)'
export const SCRIM       = 'var(--hm-scrim)'
// Text laid over a picture (the preset thumbnails). Fixed in both themes on
// purpose: the picture does not change with the theme, so neither can the
// scrim that keeps the name readable over it.
export const ON_IMAGE       = '#f4f4f5'
export const ON_IMAGE_SCRIM = 'linear-gradient(to top, rgba(0,0,0,.92) 0%, rgba(0,0,0,.78) 45%, rgba(0,0,0,0) 100%)'
export const ON_IMAGE_SHADOW = '0 1px 2px rgba(0,0,0,.9)'

export const FONT        = 'var(--hm-font)'
export const MONO        = 'var(--hm-mono)'
// The wordmark's face, as the logo and the 3D text set it. One name for three headers.
export const WORDMARK    = "'Space Mono', monospace"

/*
 * The type scale: five whole-pixel sizes, nothing between them.
 *
 *   9   badges, chart ticks
 *   10  notes, credits, hints, segmented choices, the rail's stage names
 *   11  every control label, buttons, load boxes, and the readouts a plot
 *       depends on (the standing line, fold summaries, the SVG and pen counts)
 *   12  section titles, floating chrome (hint, toast, studio toolbars)
 *   13  dialog and card titles, the wordmark, close glyphs
 *
 * The empty state alone is display type (14, 16, 22, 56).
 *
 * Corner radii, four of them: 3 for chips, swatches and small buttons, 5 for
 * controls and boxes, 10 for cards and floating panels, 999 for anything
 * round (pills, switches).
 *
 * `tests/unit/typeScale.test.js` fails on any other size or radius.
 */

/*
 * A number, not a colour — it is arithmetic (`right: open ? W : 0`).
 *
 * `W` is what the panel costs the drawing, and every consumer reads it: the
 * canvas inset in App.jsx, the paper overlay's geometry, the collapse handle,
 * the Edit panel that stands in the sidebar's place.
 *
 * It was 272 for the whole life of the panel, and 272 is still the width the
 * *controls* get — `BODY_W` below. The extra 40 is the stage rail, which is
 * navigation rather than control and so is paid for out of the window instead of
 * out of the sliders. Taking it out of the body would have cost every slider in
 * the panel 28% of its travel, across some 350 of them, to save 40 px of a
 * roughly 1 900 px canvas.
 */
/*
 * How a control that cannot be used right now looks: there, but faded. One
 * value for every button, choice and tab, so "unavailable" reads the same way
 * everywhere. A layer that is merely hidden fades less (`HIDDEN_OPACITY`).
 */
export const DISABLED_OPACITY = 0.5
export const HIDDEN_OPACITY = 0.45

export const W      = 312   // panel width px, rail included
export const RAIL_W = 40    // the stage rail
export const BODY_W = 272   // what the controls get, unchanged

// ── Injected styles (pseudo-elements can't be set inline) ─────────────────────
/** One palette as custom-property declarations. */
function themeVars(P) {
  const kebab = (k) => k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())
  return Object.entries(P).map(([k, v]) => `--hm-${kebab(k)}: ${v};`).join(' ') +
    ` --hm-focus-ring: ${P.text}66; --hm-on-glow: ${P.on}88;`
}

/*
 * The panel's watermark: a summit drawn as its own contours.
 *
 * Nine closed rings around an off-centre peak, each pushed in and out by a few
 * sines, so the lines crowd on one flank and open on the other the way a real
 * mountain's do. It is a mask, not an image, so it takes the theme's ore through
 * `background-color` and needs no second copy for the light panel.
 */
function contourMask() {
  const cx = 236, cy = 34, rings = []
  for (let k = 1; k <= 9; k++) {
    const r = 9 + k * 13, pts = []
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2
      const w = 1 + 0.16 * Math.sin(3 * a + k * 0.5) + 0.09 * Math.sin(5 * a - k) + 0.22 * Math.cos(a - 0.6)
      pts.push(`${(cx + Math.cos(a) * r * w * 1.25).toFixed(1)},${(cy + Math.sin(a) * r * w).toFixed(1)}`)
    }
    rings.push(`<path d="M${pts.join('L')}Z" stroke-width="${k % 5 === 0 ? 1.4 : 0.8}"/>`)
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="312" height="150" fill="none" stroke="#000">${rings.join('')}</svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}
const CONTOURS = contourMask()

export function PanelStyles() {
  return (
    <style>{`
      /* The indeterminate fetch bar. A query Overpass has not answered yet has
         nothing to measure, so the stripe travels rather than fills. */
      @keyframes hm-indet { from { transform: translateX(-40%) } to { transform: translateX(240%) } }
      .hm-indet { animation: hm-indet 1.15s ease-in-out infinite; }
      @media (prefers-reduced-motion: reduce) { .hm-indet { animation: none; opacity: 0.5; } }
      /*
       * The head is a corner of a survey sheet: the summit's contours in ore,
       * faint, fading out before they reach the first control. Behind the
       * children, which the panel's own stacking context allows (z-index -1).
       */
      #hm-panel::before { content:''; position:absolute; inset:0 0 auto 0; height:150px;
        z-index:-1; pointer-events:none; background-color:var(--hm-accent);
        -webkit-mask:${CONTOURS} no-repeat top right; mask:${CONTOURS} no-repeat top right;
        opacity:.16; animation:hm-survey 1.4s var(--hm-ease) both; }
      :root[data-hm-theme="light"] #hm-panel::before { opacity:.22; }
      #hm-panel::after { content:''; position:absolute; inset:0 0 auto 0; height:150px; z-index:-1;
        pointer-events:none; background:linear-gradient(to bottom, transparent 30%, var(--hm-bg) 100%); }
      @keyframes hm-survey { from { opacity:0; transform:scale(1.06); transform-origin:76% 22% } }

      /*
       * One entrance, on first load only: the head, then the finder, then the
       * rail tab by tab, then the pane. The animation is on elements that never
       * remount, so changing stage or theme does not play it again. The fill
       * is backwards and never both: a transform that outlives the entrance
       * makes each block a stacking context, and the head's history menu then
       * opens underneath the pane.
       */
      @keyframes hm-rise { from { opacity:0; transform:translateY(6px) } }
      @keyframes hm-slide { from { opacity:0; transform:translateX(-6px) } }
      #hm-panel > div { animation:hm-rise .5s var(--hm-ease) backwards; }
      #hm-panel > div:nth-of-type(2) { animation-delay:.08s; }
      #hm-panel > div:nth-of-type(3) { animation:none; }
      #hm-panel-body { animation:hm-rise .55s var(--hm-ease) .32s backwards; }
      [data-testid="stage-rail"] .hmtab { animation:hm-slide .4s var(--hm-ease) backwards; }
      ${[0, 1, 2, 3, 4, 5, 6].map((i) => `[data-testid="stage-rail"] .hmtab:nth-child(${i + 1}) { animation-delay:${(0.14 + i * 0.04).toFixed(2)}s; }`).join('\n      ')}

      /*
       * A stage title is set like the title block of a map sheet: capitals,
       * tracked open, over an ore index. The rule under it is a scale bar, a
       * hairline with a tick every 12 px, in the border's colour.
       */
      .hmstagehead .hmstagetitle { text-transform:uppercase; letter-spacing:.14em; font-weight:800; }
      .hmstagehead::after { content:''; position:absolute; left:14px; right:14px; bottom:-1px; height:4px;
        pointer-events:none;
        background:linear-gradient(var(--hm-muted), var(--hm-muted)) left bottom / 100% 1px no-repeat,
                   repeating-linear-gradient(to right, var(--hm-muted) 0 1px, transparent 1px 12px) left bottom / 100% 4px no-repeat;
        opacity:.45; }

      @media (prefers-reduced-motion: reduce) {
        #hm-panel::before, #hm-panel > div, #hm-panel-body, [data-testid="stage-rail"] .hmtab { animation:none !important; }
      }
      /*
       * Space Mono Bold, self-hosted.
       *
       * It sets two words — the erzberg wordmark and Edit Mode's "edit" — and it
       * used to cost a request to fonts.googleapis.com on every load, which
       * revealed each visitor's IP to a third party. That sat badly beside the
       * promise at the top of the README that everything runs locally: the claim
       * is about the user's *files* and stayed true, but "no server" reads more
       * broadly than that, and 9.6 kB of woff2 is a cheap way to mean it.
       *
       * The Latin subset, as Google Fonts serves it — the full weight rather
       * than the eight glyphs actually set, so adding a word to the header
       * cannot silently produce tofu. SIL OFL 1.1, which expressly permits
       * bundling; the licence ships beside it at public/fonts/OFL.txt.
       *
       * BASE_URL rather than a rooted path: this deploys to a project page under
       * /erzberg/, where /fonts/… would be a 404.
       */
      @font-face {
        font-family: 'Space Mono';
        font-style: normal;
        font-weight: 700;
        font-display: swap;
        src: url('${import.meta.env.BASE_URL}fonts/space-mono-700-latin.woff2') format('woff2');
      }

      ${['dark', 'light'].map((m) => `${m === 'dark' ? ':root' : ':root[data-hm-theme="light"]'} {
        color-scheme: ${m};
        ${themeVars(PALETTES[m])}
      }`).join('\n')}
      :root {
        /* Overpass carries the lettering of road signs, so the vernacular of maps;
           Overpass Mono sets every number, so digits hold their width while a
           slider moves. Both self-hosted, like Space Mono: no request on load. */
        --hm-font: 'Overpass', system-ui, -apple-system, sans-serif;
        --hm-mono: 'Overpass Mono', ui-monospace, 'SF Mono', Menlo, monospace;
        --hm-ease: cubic-bezier(.2,.8,.2,1);
      }
      @font-face { font-family:'Overpass'; font-style:normal; font-weight:300 800; font-display:swap;
        src:url('${import.meta.env.BASE_URL}fonts/overpass-latin.woff2') format('woff2'); }
      @font-face { font-family:'Overpass Mono'; font-style:normal; font-weight:300 700; font-display:swap;
        src:url('${import.meta.env.BASE_URL}fonts/overpass-mono-latin.woff2') format('woff2'); }

      /* A focus ring on everything the keyboard can reach, at zero specificity
         so a control with its own ring keeps it. In the text colour, not ore:
         ore means "on", and a ring in it read as one more lit control. The
         panel toggle sits outside the panel and is named on its own. A text field
         without a type attribute is a text field too. */
      :where(#hm-panel, [data-testid="edit-panel"], [data-testid="mask-panel"]) :is(button, a, input[type=search], input[type=text], input:not([type]), select):focus-visible,
      [data-testid="sidebar-toggle"]:focus-visible {
        outline:2px solid var(--hm-text); outline-offset:1px; }

      /* A field's edge in \`field\`, which clears 3 : 1; the hairline \`border\`
         it was drawn in is 1.3 : 1, and an empty field all but vanished.
         Important, because nearly every field sets its border inline. A field
         drawn with no border keeps none, and \`.hmval\`, a readout until it is
         hovered, keeps its own. */
      :where(#hm-panel, [data-testid="edit-panel"], [data-testid="mask-panel"])
        :is(input:is([type=text], [type=search], [type=number], [type=date], :not([type])), select, textarea):not(.hmval) {
        border-color:var(--hm-field) !important; }
      :where(#hm-panel, [data-testid="edit-panel"], [data-testid="mask-panel"])
        :is(input:is([type=text], [type=search], [type=number], [type=date], :not([type])), select, textarea):not(.hmval):focus {
        border-color:var(--hm-dim) !important; }

      /* The element is 19 px tall and transparent; the 3 px track is drawn by the
         track pseudo-element inside it. Same hairline as before, in a band a
         pointer can actually land on — the old 3 px box left the thumb's 13 px
         of overflow as the entire target. */
      /* The filled part of the track is the value, readable at a glance down a
         column of sliders. It runs from \`--a\` to \`--p\` (0–100%): from the left
         end, or from zero on a slider whose range crosses it, so a Pan at 0 is
         an empty track rather than a half-full one. Iron, not ore: ore means
         "on", and a value is not a state. The thumb is a disc on a hairline
         shadow, which reads on either. */
      .hmr { --a:0%; --p:0%; -webkit-appearance:none; appearance:none; flex:1; min-width:0; width:0;
        height:20px; padding:0; background:none; outline:none; cursor:pointer; }
      /* Two rules, not one list: an engine drops a whole rule over one pseudo-
         element it does not know, so a shared list would style neither. */
      .hmr::-webkit-slider-runnable-track { height:4px; border-radius:999px;
        background:linear-gradient(to right, var(--hm-border) 0 var(--a), var(--hm-fill) var(--a) var(--p), var(--hm-border) var(--p) 100%); }
      .hmr::-moz-range-track { height:4px; border-radius:999px;
        background:linear-gradient(to right, var(--hm-border) 0 var(--a), var(--hm-fill) var(--a) var(--p), var(--hm-border) var(--p) 100%); }
      .hmr::-webkit-slider-thumb { -webkit-appearance:none; width:14px; height:14px;
        margin-top:-5px; border-radius:50%; background:var(--hm-thumb); border:none; cursor:grab;
        box-shadow:0 0 0 1px var(--hm-shadow), 0 1px 3px var(--hm-shadow);
        transition:transform .15s var(--hm-ease), box-shadow .15s var(--hm-ease); }
      .hmr:hover::-webkit-slider-thumb { transform:scale(1.12); }
      .hmr:active::-webkit-slider-thumb { transform:scale(1.2); cursor:grabbing; }
      .hmr::-moz-range-thumb { width:14px; height:14px; border-radius:50%;
        background:var(--hm-thumb); border:none; box-shadow:0 0 0 1px var(--hm-shadow), 0 1px 3px var(--hm-shadow); }
      /* :focus, not :focus-visible.
         Clicking a slider arms it for the arrow keys, so the state is real from
         the click — and :focus-visible withholds the ring until the first
         keypress, which hides it for exactly as long as it is the only thing
         telling you which of thirty-one sliders an arrow key will move. */
      /* A solid ring with a gap, in the text colour: the translucent halo was
         nearly the thumb's own colour and barely showed. */
      .hmr:focus::-webkit-slider-thumb { box-shadow:0 0 0 2px ${BG}, 0 0 0 4px ${TEXT}; }
      .hmr:focus::-moz-range-thumb     { box-shadow:0 0 0 2px ${BG}, 0 0 0 4px ${TEXT}; }
      .hmc { -webkit-appearance:none; appearance:none; width:32px; height:24px;
        border:1px solid ${BORDER}; border-radius:5px; cursor:pointer;
        padding:2px; background:${SURF}; transition:border-color .15s var(--hm-ease); }
      .hmc:hover { border-color:${MUTED}; }
      .hmc::-webkit-color-swatch-wrapper { padding:0; }
      .hmc::-webkit-color-swatch { border:none; border-radius:3px; }
      .hmc:focus-visible { outline:2px solid ${TEXT}; outline-offset:1px; }
      /* Iron, not ore: a hover is not a state, and ore means "on". */
      .hmeb:hover { border-color:${MUTED} !important; color:${TEXT} !important; }
      .hmsb.on { background:${ACCENT_DEEP} !important; color:${ON_ACCENT} !important; border-color:${ACCENT_DEEP} !important; }
      .hmsb:hover:not(.on) { background:${BORDER} !important; color:${DIM} !important; }
      .hmload:hover { background:${SURF} !important; color:${TEXT} !important; }
      /* A 10 px gutter a pointer can find, drawing a 4 px thumb inside it. */
      #hm-panel-body::-webkit-scrollbar { width:10px; }
      #hm-panel-body::-webkit-scrollbar-thumb { background:${BORDER}; border-radius:999px;
        border:3px solid transparent; background-clip:content-box; }
      #hm-panel-body::-webkit-scrollbar-thumb:hover { background-color:${MUTED}; }
      /* A 20 px hit box around a 12 px ring: the padding is transparent, so the
         mark keeps its size and only the target grows. */
      .hmi { -webkit-appearance:none; appearance:none; background:none; border:none;
        /* 24 px, the WCAG 2.5.8 target, with the extra 4 px given back in
           margin so the label row keeps its height. The glyph inside is unchanged. */
        padding:0; width:24px; height:24px; margin:-2px 0 -2px 0; cursor:pointer; flex-shrink:0;
        display:inline-flex; align-items:center; justify-content:center; }
      .hmi > span { display:inline-flex; align-items:center; justify-content:center;
        width:12px; height:12px; border-radius:50%; border:1px solid ${BORDER};
        font-size:9px; line-height:12px; color:${MUTED}; transition:all .1s; }
      .hmi:hover > span { color:${TEXT}; border-color:${MUTED}; }
      .hmi.on > span { background:${BORDER}; color:${TEXT}; }
      .hmnum { background:${SURF}; border:1px solid ${BORDER}; color:${DIM}; border-radius:3px;
               font-size:10px; padding:3px 5px; width:100%; outline:none;
               font-family:var(--hm-mono); font-variant-numeric:tabular-nums; }
      .hmnum:focus { border-color:${DIM}; }
      /* The readout beside a slider, once it accepts a typed value. Reads as a
         label until it is hovered or focused — the panel would be a wall of
         boxes otherwise. */
      .hmval { -webkit-appearance:none; appearance:none; background:none;
        border:1px solid transparent; border-radius:3px; padding:1px 3px; margin:-1px -3px;
        color:${MUTED}; cursor:text; text-align:right;
        font:inherit; font-family:var(--hm-mono); font-variant-numeric:tabular-nums; outline:none; }
      .hmval:hover { border-color:${BORDER}; }
      .hmval:focus { border-color:${DIM}; color:${TEXT}; background:${SURF}; }
      /* Disclosure header. A button, so the keyboard can open a section — every
         control in a collapsed one is otherwise unreachable. */
      .hmsec { -webkit-appearance:none; appearance:none; background:none; border:none;
        font:inherit; color:inherit; text-align:left; }
      .hmsec { transition:background .15s var(--hm-ease); }
      .hmsec:hover { background:${VEIL}; }
      .hmsec .hmsectitle, .hmsec .hmchevron { transition:color .15s var(--hm-ease), transform .2s var(--hm-ease); }
      .hmsec:hover .hmsectitle, .hmsec:hover .hmchevron { color:${DIM}; }
      /* A shut, empty section's blurb is part of its header: one veil over both,
         and a click on either opens it. The veil sat on the button alone and
         stopped at the blurb's top edge, cutting the header off its own line. */
      .hmsechead { cursor:pointer; transition:background .15s var(--hm-ease); }
      .hmsechead:hover { background:${VEIL}; }
      .hmsechead .hmsec:hover { background:none; }
      .hmsechead:hover .hmsectitle, .hmsechead:hover .hmchevron { color:${DIM}; }
      /* An open header has its body straight under it, so a veil there is a band
         cut off on the body's first line — it only closes cleanly on the rule
         under a shut section. Open, the hover is the ink alone. Important,
         because the title and chevron carry their colours inline. */
      .hmsec[aria-expanded="true"]:hover { background:none; }
      .hmsec[aria-expanded="true"]:not([aria-disabled]):hover .hmsectitle,
      .hmsec[aria-expanded="true"]:not([aria-disabled]):hover .hmchevron { color:${TEXT} !important; }

      /* Stage tabs: a quiet hover, and the selected tab joined to its pane. */
      .hmtab { transition:background .15s var(--hm-ease), color .15s var(--hm-ease); }
      .hmtab:hover:not([aria-selected="true"]):not([aria-disabled="true"]) { background:${VEIL}; color:${DIM} !important; }
      /* The rail's own ring: inset, in the text colour. The global outline
         read as a second selected tab, because a bar on this edge already
         means "the pane on screen". Doubled class, because the global ring's \`:is()\`
         carries the weight of \`input[type=search]\` and outranks one class. */
      .hmtab.hmtab:focus-visible { outline:2px solid ${TEXT}; outline-offset:-4px; border-radius:3px; }

      /* Switch: the input is the hit target, the two spans are the picture. */
      .hmsw .hmswtrack { transition:background .2s var(--hm-ease), box-shadow .2s var(--hm-ease); }
      .hmsw .hmswknob { transition:transform .22s var(--hm-ease); }
      .hmsw:hover .hmswtrack { filter:brightness(1.12); }
      .hmsw input:focus-visible { outline:none; }
      /* An outline, not a box-shadow: the track's inline inset shadow won over
         the old focus shadow, and a switch took focus with nothing to show it. */
      .hmsw input:focus-visible + .hmswtrack { outline:2px solid ${TEXT}; outline-offset:2px; }

      /* Segmented control: one well, the choice a raised pill inside it. */
      /* A locked block dims what you would move, not what it is called: at
         half opacity the labels fell to 2.4:1, and they are what a search
         lands on. */
      .hmlocked :is(input, button, select, svg, .hmsw, [role="group"]) { opacity:${DISABLED_OPACITY}; }
      .hmlocked [role="group"] :is(button, svg) { opacity:1; }
      /* A fold's header is a name, so it stays readable; its chevron dims. */
      .hmlocked .hmfold { opacity:1; }
      .hmlocked .hmfold svg { opacity:${DISABLED_OPACITY}; }
      /* A section scrolled into view lands below the sticky stage head, not
         under it, where its first line was hidden. */
      [data-section] { scroll-margin-top:44px; }
      .hmseg { transition:background .15s var(--hm-ease), color .15s var(--hm-ease), box-shadow .15s var(--hm-ease); }
      .hmseg:hover:not([aria-pressed="true"]):not([aria-disabled]) { color:${DIM} !important; background:${VEIL} !important; }
      .hmseg:focus-visible { outline:2px solid ${TEXT}; outline-offset:-1px; }
      .hmfold { -webkit-appearance:none; appearance:none; background:none; border:none; font:inherit;
        display:flex; align-items:baseline; gap:6px; width:100%; padding:0; margin:0 0 2px; cursor:pointer; text-align:left; }
      .hmfold:focus-visible { outline:2px solid ${TEXT}; outline-offset:2px; border-radius:3px; }
      /* A gradient stop the keyboard can move. It is a div, so the global ring
         does not reach it. */
      /* Code in the panel is set in the panel's mono, not the browser's. */
      #hm-panel code { font-family:var(--hm-mono); }
      .hmstop:focus-visible { outline:2px solid var(--hm-text); outline-offset:1px; border-radius:3px; }
      .hmfold .hmfoldchev { transition:transform .2s var(--hm-ease); }

      /* Buttons: one response to hover and press, whatever their colours. */
      .hmbtn { transition:filter .12s var(--hm-ease), transform .08s var(--hm-ease), border-color .15s, color .15s; }
      .hmbtn:not(:disabled):hover { filter:brightness(1.2); }
      .hmbtn.hmprimary:not(:disabled):hover { filter:none; background:var(--hm-dim) !important; border-color:var(--hm-dim) !important; }
      .hmbtn:not(:disabled):active { transform:translateY(.5px) scale(.985); }
      .hmeb, .hmsb, .sym-btn, .hmload { transition:background .15s var(--hm-ease), border-color .15s var(--hm-ease), color .15s var(--hm-ease), transform .08s; }
      .hmeb:active, .hmsb:active, .sym-btn:active { transform:scale(.97); }

      @media (prefers-reduced-motion: reduce) {
        .hmsec, .hmsechead, .hmfoldchev, .hmtab, .hmsw *, .hmseg, .hmbtn, .hmeb, .hmsb, .hmr::-webkit-slider-thumb { transition:none !important; }
      }
      .hmsec:focus-visible { outline:2px solid ${TEXT}; outline-offset:-2px; }
      /* The per-section reset. Revealed on hover rather than drawn outright,
         and that is a width decision rather than a taste one: a header is at
         its tightest when its mode is on and the section is shut, and reserving
         room for this clipped ten of them by up to 25 px. It costs no layout at
         all — the mark beside it is what says a section has something to reset
         while the pointer is elsewhere. */
      .hmreset { opacity:0; transition:opacity .12s; }
      [data-section]:hover .hmreset, .hmreset:focus-visible { opacity:1; }

      /*
       * A tile on the mark sheet: a pip and a card.
       *
       * The tile carries two actions — switch the mark on, open its settings —
       * and the first build gave them one look. People found the second by
       * accident, which is not finding it.
       *
       * The fix is shape. The pip is a small check box that fills ore when
       * lit. Everything else is a card with a chevron on it, and a chevron
       * means it goes somewhere. Hover separates them again: the card lifts as
       * one piece, and the pip lights its own 24 px target inside it. Nobody has to be told which is which,
       * because they no longer look alike.
       *
       * Styles rather than inline hover handlers: this is forty tiles with
       * two targets each, so handlers would be sixty-eight closures rebuilt on
       * every render of the sheet. A backtick in this comment would also end the
       * template literal the whole stylesheet is written in.
       */
      .hmcard { transition:border-color .15s var(--hm-ease), background .15s var(--hm-ease), transform .15s var(--hm-ease), box-shadow .15s var(--hm-ease); }
      .hmcard:hover { border-color:${MUTED}; }
      .hmcard:hover .hmchev { color:${TEXT}; }
      .hmcardhit { -webkit-appearance:none; appearance:none; background:none;
        border:none; font:inherit; color:inherit; text-align:left; width:100%;
        height:100%; display:flex; flex-direction:column; padding:0; cursor:pointer; }
      .hmcardhit:focus-visible { outline:2px solid ${TEXT}; outline-offset:-2px; }
      .hmpip { -webkit-appearance:none; appearance:none; background:none; border:none;
        padding:0; cursor:pointer; border-radius:3px; transition:background .12s; }
      .hmpip:hover { background:var(--hm-veil-strong); }
      .hmhead:first-child { margin-top:0 !important; }
      .hmrow:hover:not(:disabled) { background:var(--hm-veil-strong); color:${STRONG} !important; }
      .hmpip:hover .hmpipdot { border-color:${TEXT}; }
      .hmpip:focus-visible { outline:2px solid ${TEXT}; outline-offset:-1px; }
      .hmpipdot { transition:background .12s, border-color .12s, box-shadow .12s; }

      /* Dual-handle range. Two native inputs stacked: the tracks are inert and
         only the thumbs take the pointer, which keeps keyboard control and the
         native feel that a hand-rolled two-thumb widget throws away. */
      .hmrr { -webkit-appearance:none; appearance:none; position:absolute; left:0; top:0;
        width:100%; height:13px; margin:0; background:none; pointer-events:none; outline:none; }
      .hmrr::-webkit-slider-thumb { -webkit-appearance:none; pointer-events:auto; width:13px;
        height:13px; border-radius:50%; background:var(--hm-thumb); border:none; cursor:grab;
        box-shadow:0 0 0 1px var(--hm-shadow), 0 1px 3px var(--hm-shadow);
        transition:transform .15s var(--hm-ease); }
      .hmrr:hover::-webkit-slider-thumb { transform:scale(1.12); }
      .hmrr::-moz-range-thumb { pointer-events:auto; width:13px; height:13px; border-radius:50%;
        background:#fafafa; border:none; cursor:grab; box-shadow:0 0 0 1px rgba(0,0,0,.35), 0 1px 3px rgba(0,0,0,.5); }
      .hmrr:focus::-webkit-slider-thumb { box-shadow:0 0 0 3px var(--hm-focus-ring); }
      .hmrr:focus::-moz-range-thumb     { box-shadow:0 0 0 3px var(--hm-focus-ring); }
      .hmrr::-webkit-slider-runnable-track { background:none; border:none; }
      .hmrr::-moz-range-track { background:none; border:none; }

      .sym-btn { background:${SURF}; border:1px solid ${BORDER}; color:${MUTED}; border-radius:5px;
                 cursor:pointer; display:flex; flex-direction:column; align-items:center;
                 justify-content:center; font-size:12px; font-weight:700; transition:all 0.1s; aspect-ratio:1/1; }
      .sym-btn.on { background:${ACCENT_DEEP}; color:${ON_ACCENT}; border-color:${ACCENT_DEEP}; }
      .sym-btn:hover:not(.on) { border-color:${MUTED}; color:${DIM}; }
      .sym-label { font-size:9px; margin-top:2px; opacity:0.9; }
    `}</style>
  )
}

// ── UI Atomic Components ───────────────────────────────────────────────────────

export function HelpBox({ text }) {
  return (
    <div style={{
      fontSize: 10, color: MUTED, background: SUNK,
      padding: '6px 8px', borderRadius: 5, marginBottom: 8,
      border: `1px solid ${BORDER}`, lineHeight: 1.5
    }}>
      {text}
    </div>
  )
}

/**
 * A standing caveat about a mode, always visible.
 *
 * `HelpBox` is the body of a help toggle: it appears when someone asks a
 * question. This is the answer to a question they have not asked yet — that
 * Outrun does nothing on white paper, that Riso does nothing on a black one.
 * A control whose result depends on a setting in a different section has to say
 * so where it is, or the first thing it does is look broken.
 */
export function Note({ children }) {
  return (
    <div style={{
      fontSize: 10, color: MUTED, lineHeight: 1.5, marginTop: -4, marginBottom: 10,
      paddingLeft: 6, borderLeft: `2px solid ${BORDER}`,
    }}>
      {children}
    </div>
  )
}

/**
 * The smallest button the panel has: a bare word, used in a row of two or three.
 *
 * It lives here rather than beside its one caller because `FeaturePicker` is a
 * hook, and a file that exports a hook and declares a component cannot be
 * hot-reloaded — Fast Refresh needs a module whose exports are all components or
 * none. Its siblings are here anyway.
 */
/**
 * A warning or an error, said in the panel. Brass for a warning, red for an
 * error, both from the palette, so neither reads as ore ("on") and both follow
 * the theme. Six boxes were drawn by hand before, with four fixed borders.
 */
export function Callout({ kind = 'warn', testId, role, style, children }) {
  const danger = kind === 'danger'
  return (
    <div data-testid={testId} role={role ?? (danger ? 'alert' : 'status')} style={{
      fontSize: 10, lineHeight: 1.5, padding: '5px 8px', borderRadius: 5, marginBottom: 8,
      color: danger ? DANGER_TEXT : WARN, background: danger ? DANGER_BG : WARN_BG,
      border: `1px solid ${danger ? DANGER_BORDER : WARN_BORDER}`,
      ...style,
    }}>{children}</div>
  )
}

export function MiniBtn({ onClick, testId, children }) {
  return <Btn size="xs" onClick={onClick} data-testid={testId} style={{ flexShrink: 0 }}>{children}</Btn>
}

export function HelpBtn({ label, active, onClick }) {
  return (
    // Out of the Tab order: on a slider row it was the third stop after the
    // range and its value. `?` on the control opens it instead (App.jsx).
    <button type="button" className={`hmi${active ? ' on' : ''}`} onClick={onClick} tabIndex={-1}
      title={label ? `What ${label} does. Or press ? on the control.` : 'What this does'}
      aria-expanded={!!active} aria-label={label ? `What ${label} does` : 'What this does'}>
      <span aria-hidden="true">?</span>
    </button>
  )
}

/**
 * The number beside a slider, typed rather than dragged.
 *
 * A 69 px track spends about 1.4 units of a 0–100 range on every pixel, and the
 * output is a plot — spacing 4, angle 30°, weight 1 are values you set, not
 * values you approach. Editing shows the raw number rather than `fmt`'s "100%"
 * or "50.0°": a formatted string has no reliable inverse, and a field that
 * cannot read back what it prints is worse than one that prints plainly.
 */
/**
 * The most characters a slider's readout can print, over the slider's own grid.
 *
 * Every grid value when there are few of them, and 64 evenly spaced ones when
 * there are many, plus both ends. Sixty-four is enough to find the long ones:
 * a readout's length changes with its digits and its words, and both move
 * slowly along a track.
 */
function widestReadout(fmt, min, max, step) {
  const grid = step || 1
  const n = Math.max(0, Math.round((max - min) / grid))
  const ks = n <= 64 ? Array.from({ length: n + 1 }, (_, i) => i) : Array.from({ length: 65 }, (_, i) => Math.round((i * n) / 64))
  let most = 0
  for (const k of ks) {
    const v = Math.min(max, parseFloat((min + k * grid).toPrecision(12)))
    most = Math.max(most, String(fmt ? fmt(v) : v).length)
  }
  return most
}

function ValueField({ value, onChange, fmt, min, max, step, width, label }) {
  const [draft, setDraft] = useState(null)
  const ref = useRef(null)
  // Escape clears the draft and blurs, and the blur handler runs before React
  // re-renders — so without this it would still see the abandoned draft and
  // commit the value the user just backed out of.
  const abandoned = useRef(false)
  const editing = draft != null

  useEffect(() => { if (editing) ref.current?.select() }, [editing])

  const commit = () => {
    const n = parseFloat(draft)
    setDraft(null)
    // Untouched, nothing is written. Tab passes through this field on its way
    // down the panel, and a blur that committed the value it already had
    // logged a history step and marked the preset edited, or snapped an
    // off-grid preset value to the slider's grid.
    if (draft === String(value) || !isFinite(n)) return
    // Snapped to the slider's own grid, counted from `min` the way an
    // `<input type=range>` counts. Only sub-1 steps used to snap, so typing 37
    // into a step-5 Azimuth stored 37 while the thumb — which cannot represent
    // it — sat at 35: two controls for one value, disagreeing on screen.
    const grid = step || 1
    const snapped = Math.round((n - min) / grid) * grid + min
    const clamped = Math.min(max, Math.max(min, snapped))
    // Float steps land on 0.30000000000000004 without this.
    const next = Number.isInteger(grid) ? Math.round(clamped) : parseFloat(clamped.toPrecision(12))
    if (next !== value) onChange(next)
  }

  const shown = editing ? draft : (fmt ? String(fmt(value)) : String(value))
  // The field's width, fixed for the whole travel. Sized to the current text it
  // grew and shrank while the thumb moved ("off", "0.25 × width", "3 × width"),
  // and the track beside it, which takes what is left of the row, moved under
  // the pointer. A draft can still widen it, because typing is not dragging.
  const widest = Math.max(widestReadout(fmt, min, max, step), String(fmt ? fmt(value) : value).length)
  return (
    <input
      ref={ref}
      className="hmval"
      type="text"
      inputMode="decimal"
      // One Tab stop per slider: the range takes Tab and the arrows, and Enter
      // on it opens this field (Sidebar.jsx). Every slider used to cost two.
      tabIndex={-1}
      aria-label={label ? `${label} value` : 'Value'}
      // Sized to the widest thing it can print, floored at the old fixed width:
      // "100.0%" is wider than "0", and an input does not grow to its content
      // the way the span this replaced did.
      style={{
        minWidth: width, width: `calc(${Math.max(3, editing ? shown.length : 0, widest)}ch + 10px)`,
        flexShrink: 0,
        fontSize: 10, color: editing ? TEXT : MUTED,
      }}
      value={shown}
      onFocus={() => setDraft(String(value))}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (abandoned.current) { abandoned.current = false; setDraft(null); return }
        if (editing) commit()
      }}
      onKeyDown={(e) => {
        // Back to the slider it belongs to, so the keyboard does not fall out
        // of the panel after typing a value.
        const back = (el) => {
          const range = el.parentElement?.querySelector('input.hmr')
          if (range) range.focus(); else el.blur()
        }
        if (e.key === 'Enter')  { e.preventDefault(); commit(); back(e.currentTarget) }
        if (e.key === 'Escape') { e.stopPropagation(); abandoned.current = true; setDraft(null); back(e.currentTarget) }
      }}
    />
  )
}

/**
 * The filled part of a slider's track, as two stops along it.
 *
 * From the left end, or from zero when the range crosses zero: Height scale,
 * Pan and the like are signed, and their neutral is the middle of the track.
 */
function fillOf(value, min, max) {
  const at = (v) => Math.max(0, Math.min(100, max > min ? ((v - min) / (max - min)) * 100 : 0))
  const p = at(value)
  const zero = min < 0 && max > 0 ? at(0) : 0
  return { '--a': `${Math.min(zero, p)}%`, '--p': `${Math.max(zero, p)}%` }
}

/*
 * Help for the labels that mean the same thing wherever they appear. A control
 * with its own `help` keeps it; one without gets this, so a label never has a
 * `?` in one section and none in the next.
 */
const STOCK_HELP = {
  Seed: 'Picks the random pattern. The same seed always draws the same pattern.',
  Opacity: 'How strongly this layer shows: 0% hides it, 100% is full strength.',
}

/**
 * A slider that moves something while it is dragged, and writes it once.
 *
 * Without `onLive` a slider is a plain controlled input: every step calls
 * `onChange`. That is right for almost everything, and wrong for the camera —
 * a step re-renders the whole panel, and a camera drag stuttered at a few
 * frames a second while the wheel, which moves the camera directly, was smooth.
 *
 * With `onLive` the thumb follows a local draft, each step calls `onLive` (which
 * moves the thing directly), and `onChange` is called once: when the pointer or
 * key is let go, on blur, or after a quarter of a second without a step, so a
 * pause mid-drag or a run of arrow keys still lands in state.
 */
function useLiveSlider(value, onChange, onLive) {
  const [draft, setDraft] = useState(null)
  const timer = useRef(0)
  const last = useRef(null)
  const pending = useRef(false)
  // The committed value has arrived: let go of the draft. Keyed on the value,
  // so the thumb never shows the old number for a frame in between.
  useEffect(() => { if (pending.current) { pending.current = false; setDraft(null) } }, [value])
  useEffect(() => () => clearTimeout(timer.current), [])
  if (!onLive) return { shown: value, step: onChange, end: undefined }
  const end = () => {
    clearTimeout(timer.current)
    timer.current = 0
    if (last.current == null) return
    const v = last.current
    last.current = null
    // No change to wait for when the value is already in state.
    if (v === value) setDraft(null)
    else pending.current = true
    onChange(v)
  }
  const step = (v) => {
    last.current = v
    setDraft(v)
    onLive(v)
    clearTimeout(timer.current)
    timer.current = setTimeout(end, 250)
  }
  return { shown: draft ?? value, step, end }
}

export function Sl({ label, hint, help, min, max, step = 1, value: committed, onChange, onLive, fmt, col2, testId }) {
  help = help ?? STOCK_HELP[label]
  const live = useLiveSlider(committed, onChange, onLive)
  const value = live.shown
  const [showHelp, setShowHelp] = useState(false)
  const id = useId()
  const parsed = (v) => step < 1 ? parseFloat(v) : parseInt(v)
  return (
    <div style={{ marginBottom: 8, ...(col2 && { gridColumn: '1/-1' }) }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'baseline', marginBottom: 3 }}>
        <span style={{ fontSize: 11, color: MUTED, display: 'flex', alignItems: 'center' }}>
          {/* The label wraps the text and NOT the help button: a `?` inside a
              `<label>` would toggle the control it explains on every click. */}
          <label htmlFor={id} style={{ cursor: 'pointer' }}>{label}</label>
          {help && <HelpBtn label={label} active={showHelp} onClick={() => setShowHelp(!showHelp)} />}
        </span>
        {hint && <span style={{ fontSize: 10, color: MUTED }}>{hint}</span>}
      </div>
      {showHelp && help && <HelpBox text={help} />}
      <div style={{ display:'flex', alignItems:'center', gap: 7 }}>
        {/* aria-valuetext: what the panel prints, not the raw number. A slider
            reading "50.0°" or "100%" was announced as "50" or "1" — the value a
            screen reader heard and the one beside it disagreed, and `fmt` was
            already in scope. */}
        <input type="range" className="hmr" id={id} data-testid={testId} aria-label={label}
          aria-valuetext={fmt ? String(fmt(value)) : undefined}
          min={min} max={max} step={step} value={value} style={fillOf(value, min, max)}
          onChange={e => live.step(parsed(e.target.value))}
          onPointerUp={live.end} onKeyUp={live.end} onBlur={live.end} />
        <ValueField label={label} value={value} onChange={onChange} fmt={fmt}
          min={min} max={max} step={step} width={36} />
      </div>
    </div>
  )
}

export function Tog({ label, hint, help, checked, onChange, small: _small, testId }) {
  const [showHelp, setShowHelp] = useState(false)
  const id = useId()
  const fs = 11
  // Muted, as a slider's label is: both are control labels, and a switch read
  // brighter than the slider above it. `small` no longer changes the colour.
  const tc = MUTED
  return (
    <div style={{ marginBottom: 8 }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom: showHelp ? 4 : 0 }}>
        <span style={{ fontSize: fs, color: tc, display: 'flex', alignItems: 'center' }}>
          <label htmlFor={id} style={{ cursor: 'pointer' }}>{label}</label>
          {hint && <span style={{ fontSize: 10, color: MUTED, marginLeft: 6 }}> {hint}</span>}
          {help && <HelpBtn label={label} active={showHelp} onClick={() => setShowHelp(!showHelp)} />}
        </span>
        <Switch id={id} label={label} checked={checked} onChange={onChange} testId={testId} />
      </div>
      {showHelp && help && <HelpBox text={help} />}
    </div>
  )
}

export function Switch({ id, label, checked, onChange, testId, enable }) {
  return (
    <label className="hmsw" style={{ position:'relative', display:'inline-block', width:34, height:18, flexShrink:0, cursor:'pointer' }}>
      <input type="checkbox" id={id} checked={checked} aria-label={label} data-testid={testId}
        data-enable={enable ? 'true' : undefined}
        onChange={e => onChange(e.target.checked)}
        // The hit area runs 3 px past the 18 px track above and below, for a
        // 24 px target (WCAG 2.5.8); the track drawn under it is unchanged.
        style={{ position:'absolute', top:-3, bottom:-3, left:0, right:0, width:'100%', height:'calc(100% + 6px)', opacity:0, margin:0, cursor:'pointer', zIndex:1 }} />
      <span className="hmswtrack" style={{
        position:'absolute', inset:0, borderRadius:999, pointerEvents:'none',
        background: checked ? ON : BORDER,
        boxShadow: checked ? 'none' : 'inset 0 1px 2px var(--hm-shadow)',
      }}>
        <span className="hmswknob" style={{
          position:'absolute', width:14, height:14, borderRadius:999, background: checked ? ON_ACCENT : 'var(--hm-thumb)',
          top: 2, left: 2, transform: checked ? 'translateX(16px)' : 'none',
          boxShadow:'0 1px 2px var(--hm-shadow)',
        }} />
      </span>
    </label>
  )
}

export function ColorRow({ label, help, value, onChange, testId }) {
  const [showHelp, setShowHelp] = useState(false)
  const id = useId()
  return (
    <div style={{ marginBottom: 8 }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
        <span style={{ fontSize: 11, color: MUTED, display:'flex', alignItems:'center' }}>
          <label htmlFor={id} style={{ cursor: 'pointer' }}>{label}</label>
          {help && <HelpBtn label={label} active={showHelp} onClick={() => setShowHelp(!showHelp)} />}
        </span>
        <input type="color" className="hmc" id={id} data-testid={testId} aria-label={label}
          value={value} onChange={e => onChange(e.target.value)} />
      </div>
      {showHelp && help && <HelpBox text={help} />}
    </div>
  )
}

/**
 * A calendar field.
 *
 * The panel is otherwise sliders and switches, and a date is neither: there is
 * no useful continuum between 21 June and 22 June that a drag along a track
 * would express, and the one thing a user wants to type is a solstice. So this
 * is the browser's own date control, which brings a picker and a keyboard entry
 * path with it and needs no calendar of ours.
 *
 * `colorScheme: dark` is not decoration — without it Chrome draws its calendar
 * glyph in near-black on the panel's near-black surface, and the control looks
 * like an empty box.
 */
export function DateRow({ label, help, value, onChange, testId }) {
  const [showHelp, setShowHelp] = useState(false)
  const id = useId()
  return (
    <div style={{ marginBottom: 8 }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap: 7 }}>
        <span style={{ fontSize: 11, color: MUTED, display:'flex', alignItems:'center', whiteSpace:'nowrap' }}>
          <label htmlFor={id} style={{ cursor: 'pointer' }}>{label}</label>
          {help && <HelpBtn label={label} active={showHelp} onClick={() => setShowHelp(!showHelp)} />}
        </span>
        <input type="date" id={id} data-testid={testId} aria-label={label}
          value={value ?? ''} onChange={e => onChange(e.target.value)}
          style={{
            flex: 1, minWidth: 0, fontSize: 11, padding:'3px 5px', borderRadius: 3,
            background: SURF, color: DIM, border: `1px solid ${BORDER}`,
            fontFamily: 'inherit',
          }} />
      </div>
      {showHelp && help && <HelpBox text={help} />}
    </div>
  )
}

export function TogColor({ label, hint, help, checked, onToggle, color, onColor }) {
  const [showHelp, setShowHelp] = useState(false)
  return (
    <div style={{ marginBottom: 8 }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom: showHelp ? 4 : 0 }}>
        <span style={{ fontSize: 11, color: MUTED, display: 'flex', alignItems: 'center' }}>
          {label}{hint && <span style={{ fontSize: 10, color: MUTED }}> {hint}</span>}
          {help && <HelpBtn label={label} active={showHelp} onClick={() => setShowHelp(!showHelp)} />}
        </span>
        <div style={{ display:'flex', alignItems:'center', gap: 8 }}>
          {onColor && <input type="color" className="hmc" aria-label={`${label} colour`}
            value={color} onChange={e => onColor(e.target.value)} />}
          <Switch label={label} checked={checked} onChange={onToggle} />
        </div>
      </div>
      {showHelp && help && <HelpBox text={help} />}
    </div>
  )
}

export function InlineSl({ label, hint, help, min, max, step = 1, value: committed, onChange, onLive, fmt, testId, log = false }) {
  help = help ?? STOCK_HELP[label]
  const live = useLiveSlider(committed, onChange, onLive)
  const value = live.shown
  const [showHelp, setShowHelp] = useState(false)
  const id = useId()
  const parsed = (v) => step < 1 ? parseFloat(v) : parseInt(v)
  // A log scale, for a range that runs over orders of magnitude: a spacing from
  // 1 to the width of a 4 000 px raster left the useful end, 1 to 20, in the
  // first half-percent of the track. The track runs 0…1000 and maps through
  // min·(max/min)^t; the value field still takes and shows the real number.
  const L = log && min > 0 && max > min
  const toTrack = (v) => (L ? Math.round(1000 * Math.log(Math.max(min, v) / min) / Math.log(max / min)) : v)
  const fromTrack = (t) => {
    if (!L) return parsed(t)
    const v = min * Math.pow(max / min, Number(t) / 1000)
    return Math.min(max, Math.max(min, Math.round(v / step) * step))
  }
  return (
    <div style={{ marginBottom: 8 }}>
      <div style={{ display:'flex', alignItems:'center', gap: 7, marginBottom: showHelp ? 4 : 0 }}>
        {/* Capped, so a long label truncates and the slider keeps the rest of
            the row; without the cap the range input collapsed to 0 px. */}
        <span style={{ fontSize: 11, color: MUTED, whiteSpace:'nowrap', minWidth: 52, maxWidth:'55%', display: 'flex', alignItems: 'center' }}>
          <label htmlFor={id} title={label} style={{ cursor: 'pointer', overflow:'hidden', textOverflow:'ellipsis', minWidth:0 }}>{label}</label>
          {hint && <span style={{ fontSize: 10, color: MUTED, marginLeft: 3 }}>{hint}</span>}
          {help && <HelpBtn label={label} active={showHelp} onClick={() => setShowHelp(!showHelp)} />}
        </span>
        {/* aria-valuetext: what the panel prints, not the raw number. A slider
            reading "50.0°" or "100%" was announced as "50" or "1" — the value a
            screen reader heard and the one beside it disagreed, and `fmt` was
            already in scope. */}
        <input type="range" className="hmr" id={id} data-testid={testId} aria-label={label}
          aria-valuetext={fmt ? String(fmt(value)) : undefined}
          min={L ? 0 : min} max={L ? 1000 : max} step={L ? 1 : step} value={toTrack(value)}
          style={L ? fillOf(toTrack(value), 0, 1000) : fillOf(value, min, max)}
          onChange={e => live.step(fromTrack(e.target.value))}
          onPointerUp={live.end} onKeyUp={live.end} onBlur={live.end} />
        <ValueField label={label} value={value} onChange={onChange} fmt={fmt}
          min={min} max={max} step={step} width={32} />
      </div>
      {showHelp && help && <HelpBox text={help} />}
    </div>
  )
}

/**
 * Two-handle range, laid out like InlineSl.
 *
 * For windowing a signal: the pair says which slice of an input's 0…1 actually
 * drives something. A single "amount" cannot express that — on a track that is
 * loud all the way through, scaling a signal that never varies just scales a
 * constant, and the only way to get movement back is to say that only the top
 * of the range counts.
 *
 * The handles cannot cross: each clamps against the other with a gap, since an
 * inverted or zero-width window has no sensible reading.
 */
export function RangeSl({ label, hint, help, lo, hi, onChange, fmt, min = 0, max = 1, step = 0.01, testId }) {
  const [showHelp, setShowHelp] = useState(false)
  const GAP = step * 2
  const pct = (v) => ((v - min) / (max - min)) * 100
  const f = fmt ?? ((v) => v.toFixed(2))
  return (
    <div style={{ marginBottom: 8 }}>
      <div style={{ display:'flex', alignItems:'center', gap: 7, marginBottom: showHelp ? 4 : 0 }}>
        <span style={{ fontSize: 11, color: MUTED, whiteSpace:'nowrap', minWidth: 52, maxWidth:'55%', display:'flex', alignItems:'center' }}>
          <span title={label} style={{ overflow:'hidden', textOverflow:'ellipsis', minWidth:0 }}>{label}</span>{hint && <span style={{ fontSize: 10, color: MUTED, marginLeft: 3 }}>{hint}</span>}
          {help && <HelpBtn label={label} active={showHelp} onClick={() => setShowHelp(!showHelp)} />}
        </span>
        <div style={{ position:'relative', flex:1, height:13, minWidth:0 }}>
          <div style={{ position:'absolute', top:4.5, left:0, right:0, height:4, background: BORDER, borderRadius:999 }} />
          <div style={{ position:'absolute', top:4.5, height:4, borderRadius:999, background: 'var(--hm-fill)',
                        left:`${pct(lo)}%`, width:`${Math.max(0, pct(hi) - pct(lo))}%` }} />
          <input type="range" className="hmrr" data-testid={testId && `${testId}-lo`}
            aria-label={`${label} lower bound`} aria-valuetext={String(f(lo))}
            min={min} max={max} step={step} value={lo}
            onChange={(e) => onChange(Math.min(parseFloat(e.target.value), hi - GAP), hi)} />
          <input type="range" className="hmrr" data-testid={testId && `${testId}-hi`}
            aria-label={`${label} upper bound`} aria-valuetext={String(f(hi))}
            min={min} max={max} step={step} value={hi}
            onChange={(e) => onChange(lo, Math.max(parseFloat(e.target.value), lo + GAP))} />
        </div>
        <span style={{ minWidth: 52, textAlign:'right', fontSize: 10, color: MUTED, fontFamily: MONO, fontVariantNumeric:'tabular-nums' }}>
          {f(lo)}–{f(hi)}
        </span>
      </div>
      {showHelp && help && <HelpBox text={help} />}
    </div>
  )
}

/** Segmented button row — one exclusive choice, laid out like InlineSl. */
export function SegRow({ label, help, options, value, onChange, testIdPrefix, testIdOf, columns }) {
  const [showHelp, setShowHelp] = useState(false)
  return (
    <div style={{ marginBottom: 8 }}>
      <div style={{ display:'flex', alignItems:'center', gap: 7 }}>
        <span style={{ fontSize: 11, color: MUTED, whiteSpace:'nowrap', minWidth: 52, maxWidth:'55%', display:'flex', alignItems:'center' }}>
          <span title={label} style={{ overflow:'hidden', textOverflow:'ellipsis', minWidth:0 }}>{label}</span>
          {help && <HelpBtn label={label} active={showHelp} onClick={() => setShowHelp(!showHelp)} />}
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <SegGroup label={label} options={options} value={value} onChange={onChange}
            nameButtons testIdOf={testIdOf ?? (testIdPrefix ? (v) => `${testIdPrefix}-${v}` : undefined)}
            columns={columns} />
        </div>
      </div>
      {showHelp && help && <HelpBox text={help} />}
    </div>
  )
}

/**
 * A dropdown, for a choice too long for a segmented row: a paper size, a font,
 * a feature layer. One look for all of them. `children` are the `<option>`s.
 */
export function Select({ value, onChange, testId, label, children, style }) {
  // The browser's own arrow scales with the 10 px text and was a speck; this
  // one is the panel's chevron, drawn over a select with no arrow of its own.
  return (
    <span style={{ position: 'relative', display: 'flex', flex: 1, minWidth: 0, ...style }}>
      <select value={value} onChange={(e) => onChange(e.target.value)} data-testid={testId}
        aria-label={label} style={{
          flex: 1, minWidth: 0, background: SURF, color: DIM, border: `1px solid ${BORDER}`,
          borderRadius: 5, fontSize: 10, padding: '3px 22px 3px 6px', cursor: 'pointer', fontFamily: 'inherit',
          appearance: 'none', WebkitAppearance: 'none', MozAppearance: 'none',
        }}>
        {children}
      </select>
      <span style={{ position: 'absolute', right: 6, top: 0, bottom: 0, display: 'flex',
                     alignItems: 'center', pointerEvents: 'none', color: MUTED }}>
        <Chevron size={12} />
      </span>
    </span>
  )
}

/** A `Select` with its label on the left, laid out like `InlineSl` and `SegRow`. */
export function SelectRow({ label, help, value, onChange, testId, children }) {
  const [showHelp, setShowHelp] = useState(false)
  return (
    <div style={{ marginBottom: 8 }}>
      <div style={{ display:'flex', alignItems:'center', gap: 7 }}>
        <span style={{ fontSize: 11, color: MUTED, whiteSpace:'nowrap', minWidth: 52, display:'flex', alignItems:'center' }}>
          {label}
          {help && <HelpBtn label={label} active={showHelp} onClick={() => setShowHelp(!showHelp)} />}
        </span>
        <Select value={value} onChange={onChange} testId={testId} label={label}>{children}</Select>
      </div>
      {showHelp && help && <HelpBox text={help} />}
    </div>
  )
}

/** The single-line font picker, grouped as `fonts` groups itself. */
export function FontSelect({ fonts, value, onChange, testId }) {
  const groups = {}
  for (const f of fonts ?? []) (groups[f.group] ??= []).push(f)
  return (
    <SelectRow label="Font" value={value} onChange={onChange} testId={testId}>
      {Object.entries(groups).map(([group, faces]) => (
        <optgroup key={group} label={group}>
          {faces.map((f) => <option key={f.id} value={f.id}>{f.family}</option>)}
        </optgroup>
      ))}
    </SelectRow>
  )
}

/**
 * One exclusive choice, drawn as a well with the chosen option raised in it.
 *
 * The panel had sixteen hand-built rows of this, each with its own padding,
 * radius and border. This is the one shape they share. `columns` lays the
 * options out as a grid instead of one row, for sets too long to fit.
 */
export function SegGroup({ options, value, onChange, label, capitalize = false, columns, testIdOf, style, nameButtons = false }) {
  /*
   * An option can be shown but not pickable: `{ disabled, title }` as its third
   * element. It used to be a `disabled` button with the reason in `title`, so a
   * keyboard skipped it and a screen reader never heard why it was there. Now it
   * stays in the tab order as `aria-disabled`, and the reason is a line under
   * the group that the option points to with `aria-describedby`. Options that
   * share a reason share the line.
   */
  const noteId = useId()
  const reasons = [...new Set(options.filter(([, , o]) => o?.disabled && o?.title).map(([, , o]) => o.title))]
  const group = (
    <div role="group" aria-label={label} style={{
      display: columns ? 'grid' : 'flex',
      ...(columns && { gridTemplateColumns: `repeat(${columns}, 1fr)` }),
      gap: 2, padding: 2, borderRadius: 5,
      background: SUNK, border:`1px solid ${BORDER}`,
      ...style,
      ...(reasons.length && { marginBottom: 4 }),
    }}>
      {options.map(([lbl, v, opt]) => {
        const on = value === v
        const off = !!opt?.disabled
        const why = off && opt?.title ? `${noteId}-${reasons.indexOf(opt.title)}` : undefined
        return (
          <button key={String(v)} onClick={off ? undefined : () => onChange(v)} type="button" className="hmseg"
            data-testid={testIdOf ? testIdOf(v) : undefined} aria-disabled={off || undefined}
            aria-describedby={why}
            aria-label={nameButtons && label ? `${label}: ${lbl}` : undefined} aria-pressed={on}
            style={{
              flex: 1, fontSize: 11, padding:'2px 2px', minHeight: 24, borderRadius: 3, border:'none',
              cursor: off ? 'not-allowed' : 'pointer', fontFamily:'inherit', whiteSpace:'nowrap',
              opacity: off && !on ? DISABLED_OPACITY : 1,
              ...(capitalize && { textTransform:'capitalize' }),
              fontWeight: on ? 600 : 500,
              // A raised tile in the text colour, not ore: the picked option is
              // a choice, and ore means "on". Not the paper fill either, which
              // is the panel's action (SVG, Draw): a choice is not a command.
              background: on ? SURF : 'transparent',
              color: on ? TEXT : MUTED,
              boxShadow: on ? `inset 0 0 0 1px ${MUTED}, 0 1px 2px var(--hm-shadow)` : 'none',
            }}>{lbl}</button>
        )
      })}
    </div>
  )
  if (!reasons.length) return group
  const names = (r) => options.filter(([, , o]) => o?.disabled && o?.title === r).map(([l]) => l).join(' and ')
  return (
    <>
      {group}
      {reasons.map((r, i) => (
        <div key={r} id={`${noteId}-${i}`} data-testid="seg-reason"
          style={{ fontSize: 11, color: MUTED, lineHeight: 1.5, marginBottom: 8 }}>
          {names(r)}: {r}
        </div>
      ))}
    </>
  )
}

/**
 * A collapsible block of the panel.
 *
 * `icon` is an optional mark drawn left of the title — the draw modes use it to
 * show what they actually put on paper, since thirteen rows reading MODE: ⟨noun⟩
 * are otherwise interchangeable.
 *
 * `terms` are the words this section should answer to beyond its own title:
 * "azimuth" has to find Hillshade even while Hillshade is switched off and its
 * controls are not rendered, so the index is stated rather than scraped from
 * whatever happens to be mounted.
 *
 * `summary` is what the header says while the section is shut — see
 * `sectionSummary.js`. Like `terms` it arrives through the context rather than
 * as a prop, so the fifty call sites in Sidebar.jsx are untouched; passing it
 * directly still works, for a section whose state the panel cannot see.
 *
 * `onEnabled` puts the section's on/off switch in its header. A mark or a
 * surface layer used to carry it as an `Enabled` row at the top of its body, so
 * the drilled-in pane said "on" three times: the tile's pip, the header's dot
 * and the row. The header is the one place that is on screen in every view of
 * the section — the sheet's drill-in, a search hit, a shut header in Surface —
 * so the switch lives there and the dot goes. `enableTestId` is the handle the
 * old row carried, where it had one.
 */
/** The reset button's width, and the room the header row keeps free for it. */
const RESET_W = 24
/** The header switch's width, and the gap that keeps it off the reset mark. */
const SWITCH_W = 34

/** What a header prints. `Mode: ` is a key the panel files marks under, not a word. */
const sectionName = (title) => (title.startsWith('Mode: ') ? title.slice(6) : title)

/**
 * What an opened mark says while it is off: its glyph at size, the family it
 * belongs to, and the one button that turns it on. The tile that opened it is
 * the large target in the sheet, so the pane it opens must not be empty.
 */
const FAMILY_OF = new Map(FAMILIES.flatMap(([fam, gloss, names]) => names.map((n) => [n, [fam, gloss]])))
function OffMark({ name, icon, onDraw }) {
  const [fam, gloss] = FAMILY_OF.get(name) ?? []
  return (
    <div data-testid="off-note" style={{ display:'flex', alignItems:'center', gap:14, margin:'2px 0 12px' }}>
      {icon && (
        <span aria-hidden="true" style={{ flexShrink:0, width:56, height:34, display:'flex', alignItems:'center', justifyContent:'center',
          background: SURF, border:`1px solid ${BORDER}`, borderRadius:5, color: DIM }}>
          <span style={{ transform:'scale(2)', display:'flex' }}>{icon}</span>
        </span>
      )}
      <div style={{ minWidth:0 }}>
        {fam && (
          <div style={{ fontSize:11, color: DIM, lineHeight:1.4, marginBottom:6 }}>
            <span style={{ color: TEXT, fontWeight:600 }}>{fam}</span>{' · '}{gloss}
          </div>
        )}
        <Btn variant="primary" data-testid="off-draw" onClick={onDraw}>Draw {name}</Btn>
      </div>
    </div>
  )
}

/**
 * A block of controls that cannot be used while their section is off.
 *
 * `inert`, so nothing in it takes focus or a click. That also hid it from a
 * screen reader, while the search count said "1 locked", so a hidden line
 * before it reads out what is in it: each control's name and value, from the
 * rendered labels.
 */
function LockedControls({ children }) {
  const ref = useRef(null)
  const [said, setSaid] = useState('')
  // After every render, because any render can change a value inside; the
  // comparison below is what stops it looping.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const parts = [...el.querySelectorAll('label[for]')].map((l) => {
      const c = document.getElementById(l.htmlFor)
      const v = !c ? '' : c.type === 'checkbox' ? (c.checked ? 'on' : 'off')
        : (c.getAttribute('aria-valuetext') ?? c.value ?? '')
      return v ? `${l.textContent.trim()} ${v}` : l.textContent.trim()
    }).filter(Boolean)
    const next = parts.length ? `Locked: ${parts.join(', ')}.` : ''
    if (next !== said) setSaid(next)
  })
  return (
    <>
      {said && <div data-testid="off-controls-said" style={{
        position:'absolute', width:1, height:1, overflow:'hidden', clip:'rect(0 0 0 0)', whiteSpace:'nowrap',
      }}>{said}</div>}
      <div ref={ref} data-testid="off-controls" className="hmlocked" inert>{children}</div>
    </>
  )
}

/**
 * `preview`: the section's controls show dimmed while it is off, as every
 * mark's do. Only for sections whose controls are hidden while off; a section
 * whose controls stay live when off (Texture) must not set it.
 */
export function Section({ title, terms, summary, open, onToggle, enabled, onEnabled, enableTestId, icon, blurb, preview = false, headless = false, children }) {
  const ctx = useContext(SectionFilter)
  const [showLocked, setShowLocked] = useState(false)
  const scope = useContext(SectionScope)
  const copies = useContext(ModeCopiesPanel)
  // A mode copy's body: only the scoped section, with no header. See filter.js.
  // The copy's card carries the switch, so the body is the controls alone.
  if (scope) return title === scope ? <div data-copy-body={title}>{children}</div> : null
  const name = sectionName(title)
  const q = ctx?.q ?? ''
  /**
   * A filtered-out section is *hidden*, never unmounted.
   *
   * Returning null looked equivalent and was not: a collapsed section has always
   * kept its children mounted behind a zero-height grid row, so the panel's local
   * state — a running Overpass fetch and the AbortController that could cancel
   * it, the OSM category ticks, a layer's feature filter — survived being closed.
   * Unmounting on a keystroke threw all of it away, and orphaned the request.
   */
  const ownTerms = terms ?? ctx?.terms?.[title]
  // The panel counts matches from its own index, so a section missing from it
  // would render while the counter said "No section matches". Cheap to notice
  // here and invisible in a build.
  if (import.meta.env.DEV && ctx && terms === undefined && ctx.terms?.[title] === undefined) {
    console.warn(`[panel] Section "${title}" has no SECTION_TERMS entry — the filter will only match its title.`)
  }
  const matches = sectionMatches(title, ownTerms, q)
  /*
   * Marks is a sheet, so its thirty-five headers are behind it.
   *
   * The sheet stands in for the whole stage: with nothing drilled into, the only
   * Marks section on screen is `Draw Modes`, which is what holds the sheet.
   * Open one mode and the sheet's own section goes too, so the mode has the
   * pane to itself — which is the point of drilling in at all.
   *
   * Hidden on the same terms as a filtered-out section, and for the same reason:
   * these sections own local state and a click on a tile must not throw it away.
   * One rule here rather than a prop on thirty-five call sites, and the rule is
   * written from the titles because that is what the sheet is built from too.
   */
  const inMarks  = title === 'Draw Modes' || title.startsWith('Mode: ')
  const drill    = ctx?.drill ?? null
  // A search is flat and crosses every pane, so it outranks the sheet.
  const sheetOut = !q && inMarks && (drill ? title !== drill : title !== 'Draw Modes')
  // While filtering, a surviving section is open: the point of finding it is to
  // reach the control inside, and a hit that still needs a click is half an answer.
  // A drilled-in mode is open for the same reason — you asked for its controls.
  // `headless`: a section that is the whole of its stage, and so needs no
  // header of its own — Presets, whose stage title already says "Presets".
  // It keeps everything else a section has (search, the stage index, the
  // handle specs reach it by) and is always open.
  const isOpen = headless || q || (drill && title === drill) ? true : open
  /**
   * The readout, and only while the section is shut.
   *
   * An open section has its controls on screen saying the same thing in full, so
   * a summary beside the title would be a second, shorter copy of what is
   * already there — and it would move under the cursor on the way to the header,
   * which is the one place it must not.
   */
  const raw = isOpen ? null : (summary ?? ctx?.summaries?.[title])
  // A summary is a string, or `{ text, hint }` where the hint names the
  // parameter the number came from — a bare `10` is short enough to fit beside
  // MODE: CROSSHATCH, and the label it lost comes back on hover.
  // `—` says "off", which a header with its own switch already shows.
  const shown = typeof raw === 'string' ? { text: raw } : raw
  /*
   * What an empty section is for, said under its header while it is shut and
   * holds nothing. Overlay was three headers that each said `–` over empty
   * space, which read as a pane that had failed to load. The line replaces the
   * dash: both say "nothing here", and only one says what could be.
   */
  const showBlurb = !!blurb && !isOpen && !enabled && !q
  // Where it stays, the dash is said as a word. A bare `—` beside a header read
  // as "not loaded" as easily as "off", and the mark rows already say `none`.
  // A section with a switch says "off" by the switch. Every other one says it
  // in words in the same slot, blurb or not, so "is this on?" reads one way in
  // every pane.
  const readout = onEnabled && shown?.text === '—' ? null
    : shown?.text === '—' ? { ...shown, text: 'off' } : shown
  /*
   * The reset, and why it is not on every header.
   *
   * Fifty-five identical icons down the panel would be chrome. Drawn only where
   * a section differs from its defaults, the same control is information: shut
   * or open, the mark says *this is one of the places you changed something*,
   * which is the question a panel this size cannot otherwise answer.
   *
   * `modified` is computed in the Sidebar from `sectionParams.js` and arrives
   * through the context, so a section that holds no settings never has one.
   */
  const canReset = !q && !!ctx?.onReset && !!ctx?.modified?.has(title)
  return (
    /*
     * `data-section` is a handle, and it exists because the specs had to reach a
     * section without one. They matched `#hm-panel-body > div` on its text,
     * which is a bet on how deep in the tree a section happens to sit — and the
     * stage wrappers moved every section down one level and collected that bet:
     * seven specs went red on a change that altered nothing they were testing.
     */
    <div data-section={title}
         data-testid={headless ? `section-${title.toLowerCase().replace(/\s+/g, '-')}` : undefined}
         style={{ position: 'relative', borderBottom: `1px solid ${BORDER}`, ...(headless && { paddingTop: 12 }),
                  ...(matches && !sheetOut ? null : { display: 'none' }) }}
         data-filtered-out={matches ? undefined : 'true'}
         data-sheet-out={sheetOut ? 'true' : undefined}>
      {/* A collapsed section is a zero-height grid row, so nothing inside it is
          clickable until it is opened — the header needs a handle a spec can
          find without matching on its uppercase-by-CSS title text. It is a
          button because the keyboard needs a way in: everything inside a
          collapsed section is unreachable otherwise. */}
      {/* Inert while filtering: the filter already forces every survivor open, so
          a click here changed only the state behind it — and the section it had
          silently collapsed reappeared that way once the field was cleared. */}
      {/* A heading, so a screen reader can walk the panel section by section;
          the button inside it is the disclosure. */}
      {!headless && (<div className={showBlurb ? 'hmsechead' : undefined}>
      <h3 style={{ margin:0, fontSize:12, fontWeight:600 }}>
      <button type="button" onClick={q ? undefined : onToggle} className="hmsec"
        aria-expanded={!!isOpen} aria-disabled={q ? true : undefined}
        aria-describedby={showBlurb ? `blurb-${title.toLowerCase().replace(/\s+/g, '-')}` : undefined}
        data-testid={`section-${title.toLowerCase().replace(/\s+/g, '-')}`} style={{
          display:'flex', justifyContent:'space-between', alignItems:'center', gap:10,
          padding:'10px 14px', userSelect:'none', width:'100%',
          // One `style`, not two. This element used to carry the prop twice —
          // a filtering-only `{ cursor: 'default' }` and then this object — and
          // JSX keeps the last one, so the override above it never applied and
          // the header went on showing a pointer over a control the filter had
          // already made inert.
          cursor: q ? 'default' : 'pointer',
        }}>
        <span className="hmsectitle" style={{ fontSize:12, fontWeight:600, color: DIM, display:'flex', alignItems:'center', minWidth:0 }}>
          {/* The dot says "on" for a section whose switch is somewhere else. A
              section with its own switch in the header has said it already. */}
          {enabled && !onEnabled && <span style={{ width:6, height:6, borderRadius:'50%', background: ON, marginRight:8, flexShrink:0, boxShadow:'0 0 6px var(--hm-on-glow)' }} />}
          {icon && <span aria-hidden="true" style={{ display:'flex', marginRight:8, flexShrink:0, opacity: enabled ? 1 : 0.75 }}>{icon}</span>}
          <span style={{ overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{name}</span>
        </span>
        <span style={{ display:'flex', alignItems:'center', gap:8, flexShrink:0, minWidth:0 }}>
          {/* 11 px, MUTED, tabular: the header's state ("off", "none", a value)
              is what a scan down the pane reads, so it takes the readout size
              the fold summaries use, not the 10 px of a note. Capped so a long line truncates
              rather than pushing a section's name off its header; with the
              readouts as short as they are, nothing reaches the cap. */}
          {readout && (
            <span data-testid={`summary-${title.toLowerCase().replace(/\s+/g, '-')}`}
              title={readout.hint} style={{
                fontSize:11, fontWeight:400, color: MUTED, fontFamily: MONO, fontVariantNumeric:'tabular-nums',
                maxWidth:104, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap',
              }}>{readout.text}</span>
          )}
          {/* Room for the reset button, which floats over this row rather than
              sitting in it (see below). Without it the readout ran under the
              button. Reserved whenever the button can appear, not only on
              hover, so the readout does not jump sideways under the pointer. */}
          {canReset && <span aria-hidden="true" style={{ width: RESET_W, flexShrink:0 }} />}
          {onEnabled && <span aria-hidden="true" style={{ width: SWITCH_W, flexShrink:0 }} />}
          {/* A drawn chevron in a 22 px box: the header's height and the reset
              button beside it are both measured from that box. */}
          <span aria-hidden="true" className="hmchevron" style={{
            width:16, height:22, display:'inline-flex', alignItems:'center', justifyContent:'center',
            color: MUTED, flexShrink:0, transform: isOpen ? 'none' : 'rotate(-90deg)',
          }}>
            <Chevron size={14} />
          </span>
        </span>
      </button>
      </h3>
      {/* The keyboard opens the section from the button, which the blurb
          describes, so the blurb's own click is for the pointer alone. */}
      {showBlurb && (
        <div data-testid="section-blurb" id={`blurb-${title.toLowerCase().replace(/\s+/g, '-')}`}
             onClick={onToggle}
             style={{ fontSize:11, color: MUTED, lineHeight:1.4, padding:'0 14px 10px', marginTop:-4 }}>
          {blurb}
        </div>
      )}
      </div>)}
      {/* Two marks, both siblings of the header rather than children of it. The
          header is a button — it has to be, or a collapsed section is
          unreachable from the keyboard — and a button inside a button is
          invalid markup that browsers resolve by dropping one of them.

          Both are pinned to the top of the section and given the header's own
          box: `10px` of padding either side of a `22px` line, which is exactly
          what the header's padding and its chevron come to. So they stay
          centred on the header without anything here knowing its height, and
          they move with it if that padding ever changes. */}
      {canReset && (<>
        {/* The mark. Zero width, so no header loses a pixel to it, and visible
            whether or not the pointer is anywhere near — which is what lets a
            scroll down the panel show where the work is. */}
        <span aria-hidden="true"
          data-testid={`modified-${title.toLowerCase().replace(/\s+/g, '-')}`}
          style={{
            position:'absolute', left:0, top:0, width:2, height:42,
            // Muted, not ore: modified is not "on", and an ore bar on an off
            // mark (or on Camera, which has no switch) read as a lit one.
            background: MUTED, opacity:0.7, pointerEvents:'none',
          }} />
        <button type="button" className="hmreset"
          data-testid={`reset-${title.toLowerCase().replace(/\s+/g, '-')}`}
          onClick={() => ctx.onReset(title)}
          title={`Reset ${name} to its defaults`}
          aria-label={`Reset ${name} to its defaults`}
          style={{
            position:'absolute', right: onEnabled ? 30 + SWITCH_W + 8 : 30, top:0, width: RESET_W,
            background:'none', border:'none', cursor:'pointer',
            padding:'10px 0', lineHeight:'22px', textAlign:'center',
            color: MUTED, fontSize:12, borderRadius:3,
          }}>↺</button>
      </>)}
      {/* The switch, a sibling for the same reason as the reset: it cannot sit
          inside the header button. It answers to the section's name, so a
          screen reader says "Contours, on" rather than "Enabled, on" in a pane
          of sixty identical labels. */}
      {onEnabled && (
        <span style={{ position:'absolute', right:38, top:12, display:'flex' }}
          title={enabled ? `${name} is drawing` : `${name} is off`}>
          {/* "Draw Contours" for a mark, so the switch is not a second
              control named "Contours" beside the header button. */}
          <Switch label={title.startsWith('Mode: ') ? `Draw ${name}` : name} checked={!!enabled} onChange={onEnabled}
            testId={enableTestId ?? `enable-${name.toLowerCase().replace(/\s+/g, '-')}`} enable />
        </span>
      )}
      <div style={{ display:'grid', gridTemplateRows: isOpen ? '1fr' : '0fr', overflow:'hidden', transition:'grid-template-rows .2s ease' }}>
        {/* Inert while shut, as a Fold is: a zero-height body still took Tab,
            so focus walked into fields nobody could see. */}
        <div inert={!isOpen} style={{ minHeight:0, overflow:'hidden', padding: isOpen ? '0 14px 12px' : '0 14px' }}>
          {onEnabled && !enabled && (title.startsWith('Mode: ')
            ? <OffMark name={name} icon={icon} onDraw={() => onEnabled(true)} />
            // The header switch is the one way on for any other section: a
            // second, larger "Turn on" button under it asked the same question
            // twice. A section that previews its controls says "off" in the
            // locked line below instead, so this line is for the rest.
            : !preview && (
              <div data-testid="off-note" style={{ fontSize:11, color: MUTED, lineHeight:1.5, marginBottom:4 }}>
                Off. The switch in the header turns it on.
              </div>
            ))}
          {/* Off, the controls still show — dimmed and locked — so an opened
              mark says what it can be tuned for before it is switched on. Only
              for the one mark on screen: sixty hidden copies of every control
              would put sixty "Blur" fields in the page for a screen reader and
              a selector alike. While filtering, every section that matches is
              on screen, so each one shows the controls the search found. */}
          {onEnabled && !enabled && (preview || title.startsWith('Mode: '))
            ? ((q ? matches : isOpen && !sheetOut) && (<>
                {/* Said, not only dimmed, and folded until asked for: a page of
                    faded sliders under every mark that is off was noise, and
                    the button above is what that pane is for. A search opens
                    the fold, because the control it found is in there. */}
                <div data-testid="off-controls-note" style={{ display:'flex', alignItems:'center', gap:8, fontSize:11, color: MUTED, lineHeight:1.5, margin:'0 0 6px' }}>
                  <span style={{ flex:1 }}>Its controls are locked while it is off.</span>
                  {/* A text link, not a button: it is a look, not a decision,
                      and a third button beside the switch and Draw asked the
                      same question again. */}
                  {!q && (
                    <button type="button" data-testid="off-controls-toggle" onClick={() => setShowLocked((v) => !v)}
                      aria-expanded={showLocked}
                      style={{ background:'none', border:'none', padding:0, cursor:'pointer', fontFamily:'inherit',
                        fontSize:11, color: DIM, textDecoration:'underline', textUnderlineOffset:3, textDecorationColor: MUTED }}>
                      {showLocked ? 'Hide them' : 'Show them'}
                    </button>
                  )}
                </div>
                {(q || showLocked) && <LockedControls>{children}</LockedControls>}
              </>))
            : children}
          {copies && title.startsWith('Mode: ') && enabled && copies.render(title)}
        </div>
      </div>
    </div>
  )
}

/**
 * One stage of the pipeline: a heavy sticky line, and the sections under it.
 *
 * The panel's fifty-four sections are the render pipeline written out, and they
 * used to be in the order they were written rather than the order they run:
 * View and Camera between Levels and Terrain Style, Hydraulic Erosion at 48
 * immediately before Export. Nothing was wrong with any one of them, and there
 * was no way to predict where the next one would be.
 *
 * Six rules put that order on screen. `Where is jitter` becomes `jitter changes
 * the source, so it is in Source`, and that reasoning works for a control you
 * have never opened — which is the thing a search box cannot give you.
 *
 * It names the stage and nothing else. A count here would be the third counter
 * in the panel: a shut section already states its own setting, the Draw Modes
 * header already counts the modes, and the standing line already counts the
 * plate. This one is about *order*.
 *
 * Sticky, so the stage you are inside is always named at the top of the panel.
 * It sits directly inside `#hm-panel-body`, which is the scroll container, and
 * carries an opaque background because it passes over content rather than
 * pushing it. Hidden while filtering: the filter is a flat list of hits, and a
 * stage heading over none of its own sections is furniture pointing nowhere.
 *
 * ── One pane at a time ───────────────────────────────────────────────────────
 * The rail selects a stage and the other five hide. The rule they hide by is the
 * filter's rule and not a new one: `display: none`, never an unmount. A
 * collapsed section has always kept its children mounted so that a running
 * Overpass fetch, its cancel controller and a half-set feature filter survive
 * being shut, and a stage is five of those at once. Returning `null` here would
 * throw all of it away on a click of the rail.
 *
 * The rule stays on screen above the sections even though the rail already names
 * the stage. The rail names it in 9 px; this rule names it where the pane
 * starts, at the size of a heading.
 */
export function Stage({ n, title, children }) {
  const q = useContext(SectionFilter)?.q ?? ''
  const sel = useContext(PanelStage)
  // A fragment, not the bare children: the caller renders this among siblings.
  // A search crosses all six panes, so while one is typed there are no panes.
  if (q) return <>{children}</>
  // No rail mounted is the old panel: every stage at once, in pipeline order.
  const shown = !sel || sel.stage === n
  return (
    /*
     * The wrapper is not decoration — it is the mechanism.
     *
     * Six `position: sticky` siblings sharing one scroll container do not hand
     * over to each other. Each one sticks from the moment it reaches the top
     * until its *containing block* leaves, and with a single container that is
     * the whole panel, so all six pile up at the top: measured, Source, Surface
     * and Marks were pinned at y=0 together. Giving each stage its own block is
     * what makes the sixth push the fifth out of the way.
     */
    <div data-stage={n} data-stage-hidden={shown ? undefined : 'true'}
         style={shown ? undefined : { display:'none' }}>
      <div data-testid={`stage-${title.toLowerCase()}`} className="hmstagehead" style={{
        position:'sticky', top:0, zIndex:2,
        display:'flex', alignItems:'center', gap:10, padding:'9px 14px',
        background:'var(--hm-stage-bg)', backdropFilter:'blur(10px) saturate(1.2)',
        WebkitBackdropFilter:'blur(10px) saturate(1.2)',
        borderTop:`1px solid ${BORDER}`, borderBottom:`1px solid ${BORDER}`,
      }}>
        {/* The lozenge again, for the reason the rail carries one: Presets is a
            destination and not a step, and `00` in the pipeline's own column
            would say it was the step before Ground. */}
        {/* Muted, not ore: a stage number is an index, and ore means "on". */}
        <span style={{ fontSize:10, fontWeight:600, color: MUTED, fontFamily: MONO, fontVariantNumeric:'tabular-nums' }}>
          {n === PRESETS_STAGE ? '◇' : String(n).padStart(2, '0')}
        </span>
        {/* 13, a step above the 12 px section titles under it. */}
        <h2 className="hmstagetitle" style={{ margin:0, fontSize:13, color: TEXT }}>
          {title}
        </h2>
      </div>
      {children}
    </div>
  )
}

/**
 * The stage rail: six tabs down the panel's edge, one pane on screen.
 *
 * The six stages put the pipeline's *order* on screen and that worked. What they
 * could not fix is its *proportion*. Marks is 35 of the 60 sections, so every
 * trip from Terrain to Export crossed 1 500 px of draw modes, and the other five
 * stages paid for a stage they were not using. The rail does not shorten Marks.
 * It stops the rest of the panel paying for it: Source is 290 px, Surface 180,
 * Overlay 145, Frame 180 and Output two sections.
 *
 * ── Why the badge is a count of lit sections ─────────────────────────────────
 * A pane you cannot see is a pane whose "on" marks you cannot count, and
 * "something is switched on somewhere I am not looking" is the one thing hiding
 * five sixths of the panel could genuinely cost. The badge is that cost paid
 * back: it reads the same `enabled` the dots read, so the rail and the dots
 * cannot disagree, and a stage doing nothing carries no badge at all rather than
 * a zero — for the reason a shut section says `—` and not the word.
 *
 * ── While the filter is typed ────────────────────────────────────────────────
 * A search crosses all six panes, so the tabs stop being a selection and become
 * a tally: each one says how many of its sections the query found, and the ones
 * that found none go quiet. The pane selection is untouched underneath, so
 * clearing the field puts the panel back exactly where it was.
 *
 * @param {object}   props
 * @param {number}   props.stage    the selected stage number
 * @param {Function} props.onStage  (n) => void
 * @param {object}   props.live     stage number → count of lit sections
 * @param {object}   [props.hits]   stage number → filter hits, while filtering
 */
export function StageRail({ stage, onStage, live, hits }) {
  const filtering = !!hits
  const refs = useRef({})
  /*
   * A tab list, read the way a tab list reads: one stop in the tab order, on the
   * selected stage, and the arrows walk the rail from there. It was seven plain
   * buttons with `aria-pressed`, so Tab went through all seven to reach the pane
   * and the arrows did nothing. Moving selects, as `[` and `]` do: a pane is
   * shown by `display`, so selecting one on the way past costs nothing.
   */
  // While a search is typed, a stage it found nothing in is not a place it can
  // take you: inactive, out of the tab order, and skipped by the arrows. It was
  // only faded, and a click on it cleared the query and opened an empty pane.
  const reachable = (n) => !filtering || (hits[n] || 0) > 0
  const stops = STAGES.map(([n]) => n).filter(reachable)
  // The one tab stop: the pane on screen, or while searching the first stage
  // with a hit in it.
  const stop = filtering ? (stops[0] ?? null) : stage
  const onKeyDown = (e) => {
    const order = stops
    // Searching, nothing is selected, so the walk starts from the focused tab.
    const from = filtering ? Number(e.target.dataset.tabStage) : stage
    const at = Math.max(0, order.indexOf(from))
    const to = e.key === 'ArrowDown' ? order[Math.min(order.length - 1, at + 1)]
      : e.key === 'ArrowUp' ? order[Math.max(0, at - 1)]
      : e.key === 'Home' ? order[0]
      : e.key === 'End' ? order[order.length - 1]
      : null
    if (to == null) return
    e.preventDefault()
    // While searching, the arrows move focus between the stages with hits and
    // leave the query alone; Enter or a click is what goes there.
    if (!filtering) onStage(to)
    refs.current[to]?.focus()
  }
  return (
    <nav data-testid="stage-rail" aria-label="Pipeline stage"
      style={{
        width: RAIL_W, flexShrink:0, display:'flex', flexDirection:'column',
        background: SUNK, borderRight:`1px solid ${BORDER}`,
        overflow:'hidden',
      }}>
      <div role="tablist" aria-orientation="vertical" aria-label="Pipeline stage" onKeyDown={onKeyDown}
        style={{ display:'flex', flexDirection:'column' }}>
      {STAGES.map(([n, title]) => {
        const sel   = !filtering && stage === n
        const count = filtering ? (hits[n] || 0) : (live[n] || 0)
        // Two different numbers wear two different colours, because they answer
        // two different questions. Lit sections are ore, the colour of the "on"
        // they are counting. Filter hits are not a state, so they take the
        // inverse, as a primary button does.
        const badge = count > 0
        return (
          <button key={n} type="button" className="hmtab" role="tab" id={`hm-tab-${n}`}
            ref={(el) => { refs.current[n] = el }}
            data-testid={`stage-tab-${title.toLowerCase()}`}
            data-tab-stage={n}
            onClick={reachable(n) ? () => onStage(n) : undefined}
            aria-selected={sel}
            aria-disabled={reachable(n) ? undefined : true}
            aria-controls="hm-panel-body"
            tabIndex={stop === n ? 0 : -1}
            aria-label={`${title}${count > 0 ? `, ${count} ${filtering ? 'found' : 'on'}` : ''}`}
            title={filtering
              ? `${title} — ${count} match${count === 1 ? '' : 'es'}`
              : `${title}${count > 0 ? ` — ${count} on` : ''}`}
            style={{
              position:'relative', padding:'11px 0 12px', border:'none',
              // The heavier rule under Presets is the one piece of furniture
              // that says the pipeline starts below it.
              borderBottom: n === PRESETS_STAGE ? `2px solid ${BORDER}` : `1px solid ${BORDER}`,
              background: sel ? SURF : 'none',
              // The selected tab is marked on the edge it shares with the body,
              // so the rail reads as a set of tabs handing over to one pane
              // rather than six buttons one of which is highlighted.
              boxShadow: sel ? `inset -2px 0 0 ${TEXT}` : 'none',
              color: sel ? TEXT : MUTED,
              cursor: reachable(n) ? 'pointer' : 'default', textAlign:'left', paddingLeft:4, fontFamily:'inherit',
              // A pane with nothing on, while the query found nothing in it, is
              // not a place this search can take you.
              opacity: filtering && !badge ? 0.35 : 1,
            }}>
            {/* Number and name start at the same left edge, so the column
                reads as one list. The badge sits at the top right, clear of
                the two-digit number. */}
            {/* A lozenge, not `00`. Presets is a destination and not a step
                the renderer runs, and a digit in the pipeline's own column
                would claim it was one. */}
            <span style={{ display:'block', fontSize:10, fontWeight:600, fontFamily: MONO, fontVariantNumeric:'tabular-nums' }}>
              {n === PRESETS_STAGE ? '◇' : String(n).padStart(2, '0')}
            </span>
            {/* The whole word, across the whole tab. `Terr`, `Surf` and `Pre`
                were clipped to clear the badge lane, and the lane is only in
                the way of the number above. At 9 px the longest name, Surface,
                is 32 px of the tab's 39. */}
            <span style={{ display:'block', fontSize:10, fontWeight:600, marginTop:3, letterSpacing:'-0.03em', whiteSpace:'nowrap' }}>
              {title}
            </span>
            {badge && (
              <span aria-hidden="true" style={{
                position:'absolute', top:6, right:4,
                minWidth:13, height:13, borderRadius:5, padding:'0 3px',
                // Marks that are on are live state, so a filled ore chip.
                // Search hits are not a state, so they are a different shape:
                // an outlined count in the text colour, which no "on" ever wears.
                background: filtering ? 'transparent' : ON,
                color: filtering ? TEXT : ON_ACCENT,
                boxShadow: filtering ? `inset 0 0 0 1px ${TEXT}` : 'none',
                fontSize:9, fontWeight:700, lineHeight:'13px', fontFamily: MONO,
                fontVariantNumeric:'tabular-nums',
              }}>{count}</span>
            )}
          </button>
        )
      })}
      </div>
    </nav>
  )
}

/**
 * The panel's button.
 *
 * Fifty-seven of the sixty-three buttons in the panel carried their own inline
 * font size, padding, radius, border, colour, background and cursor — the same
 * element, seven decisions, fifty-seven times, which is how one panel ended up
 * with four button font sizes and four button radii.
 *
 * What this owns is *appearance by state*: the four looks a button can have and
 * what each does when it is hovered, pressed or disabled. Geometry stays
 * overridable through `style`, because these sit in rows of genuinely different
 * shapes — a full-width export tile and a two-character `all` are not the same
 * button wearing different padding.
 *
 *   quiet    the default — a surface with an edge
 *   ghost    no ground of its own; for dismissers and inline actions
 *   primary  the panel inverted: paper on iron in the light theme, iron on
 *            paper in the dark. Not ore — ore means "on", and an action is
 *            not a state.
 *   toggle   `on` decides which of the two it is
 */
// 11 px from xs up: a control you click takes the label size. 9 and 10 px are
// for what you only read — indexes, readouts, the version.
// The two small sizes keep their look and take a 24 px minimum height, the WCAG
// 2.5.8 target size: `xs` was about 17 px tall and `sm` about 20.
const BTN_SIZES = {
  xs: { fontSize: 11, padding: '1px 6px', borderRadius: 3, minHeight: 24 },
  sm: { fontSize: 11, padding: '3px 6px', borderRadius: 3, minHeight: 24 },
  md: { fontSize: 11, padding: '5px 7px', borderRadius: 5 },
  // The main action of a block: Surprise me, Run erosion, Apply.
  lg: { fontSize: 11, padding: '8px 8px', borderRadius: 5, fontWeight: 600 },
}

export function Btn({
  variant = 'quiet', size = 'sm', on = false, block = false,
  style, children, ...rest
}) {
  // ACCENT_DEEP, not ACCENT: white on ACCENT is 3.68:1 and these labels are 10 px
  // uppercase. The deeper fill reads 4.7:1 under white and still 3.77:1 against
  // the panel, so the button's own edge stays visible.
  const look = variant === 'toggle'
    ? (on ? { background: ACCENT_DEEP, color: ON_ACCENT, border: `1px solid ${ACCENT_DEEP}` }
          : { background: SURF, color: MUTED, border: `1px solid ${BORDER}` })
    : variant === 'primary'
      ? { background: STRONG, color: BG, border: `1px solid ${STRONG}` }
      : variant === 'ghost'
        ? { background: 'none', color: MUTED, border: 'none' }
        : { background: SURF, color: MUTED, border: `1px solid ${BORDER}` }

  return (
    <button type="button" {...rest} className={`hmbtn${variant === 'primary' ? ' hmprimary' : ''}${rest.className ? ` ${rest.className}` : ''}`} style={{
      ...BTN_SIZES[size], ...look,
      cursor: rest.disabled ? 'default' : 'pointer',
      fontFamily: 'inherit',
      ...(block && { flex: 1 }),
      ...(rest.disabled && { opacity: DISABLED_OPACITY }),
      ...style,
    }}>{children}</button>
  )
}

/**
 * An indented group of controls under a section.
 *
 * `label` is optional and older call sites pass none, which renders exactly what
 * they rendered before. It earns its place on the modes carrying a dozen
 * parameters — Flashbulb's bulb, tone, grain and shadow are four different
 * questions, and an unbroken run of thirteen sliders reads as one.
 */
/**
 * The grip a stack row is dragged by.
 *
 * Lives here rather than in the sidebar because two different stacks use it
 * now — the vector layers and the free text — and a shared control imported
 * from the file that renders both would be a cycle.
 */
/**
 * The one disclosure and dropdown arrow. A drawn chevron rather than a text
 * glyph: ▾ and › at 9–10 px were too small to see, and each font drew them a
 * different size. `dir` is where it points.
 */
const CHEVRON_TURN = { down: 0, right: -90, up: 180, left: 90 }
export function Chevron({ dir = 'down', size = 12, style }) {
  return (
    <svg width={size} height={size} viewBox="0 0 10 10" fill="none" stroke="currentColor"
      strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
      style={{ flexShrink: 0, transform: `rotate(${CHEVRON_TURN[dir]}deg)`, ...style }}>
      <path d="M2 3.5 5 6.5 8 3.5" />
    </svg>
  )
}

export function EyeIcon({ off }) {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor"
         strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z" />
      <circle cx="12" cy="12" r="2.6" />
      {off && <path d="M3.5 3.5 20.5 20.5" />}
    </svg>
  )
}

/**
 * An action on one row of a stack — show or hide, duplicate, remove. A glyph
 * in a 20 px target, no border, so a row of them stays quiet beside the name.
 * `label` names it for screen readers and on hover; removing is always
 * "Remove", in every stack.
 */
export function RowBtn({ label, title, children, style, ...rest }) {
  return (
    <button type="button" className="hmrow" aria-label={label} title={title ?? label} {...rest} style={{
      background: 'none', border: 'none', padding: 0, width: 20, height: 20, borderRadius: 3,
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
      color: MUTED, fontSize: 11, lineHeight: 1, fontFamily: 'inherit',
      cursor: rest.disabled ? 'default' : 'pointer', ...(rest.disabled && { opacity: DISABLED_OPACITY }),
      ...style,
    }}>{children}</button>
  )
}

export function GripIcon() {
  return (
    <svg width="10" height="13" viewBox="0 0 10 13" fill="currentColor" aria-hidden="true">
      {[2, 6.5, 11].map((cy) => (
        <g key={cy}><circle cx="2" cy={cy} r="1.1" /><circle cx="8" cy={cy} r="1.1" /></g>
      ))}
    </svg>
  )
}


/**
 * A group heading inside a section: "Ink", "History", "Labels". One size and
 * one spacing — 12 px above, 4 below, none above when it opens its block. They
 * were drawn by hand in 26 places with four different top margins.
 */
/**
 * A block inside a section that shuts to one line: its name, its readout and a
 * chevron.
 *
 * A mark's section is its own controls and then four blocks every mark shares —
 * Line style, the gradient, Masks, Occlusion — and Copies. Open, Contours ran to
 * some twenty-five rows in one column, and the shared four were most of them.
 * Each block already printed its own readout beside its heading (`none`,
 * `occluder · halo 2 px`), so shut, the readout is the block: what it is set to,
 * on the line where you would look for it.
 *
 * Open while a search is typed, for the reason a section is: a hit behind a
 * second click is half an answer. The body stays mounted and goes `inert` when
 * shut, so a tab never lands on a control nobody can see.
 */
export function Fold({ title, readout, active, defaultOpen = false, testId, children }) {
  const [open, setOpen] = useState(defaultOpen)
  const q = useContext(SectionFilter)?.q ?? ''
  const isOpen = open || !!q
  return (
    <div data-testid={testId} data-fold={isOpen ? 'open' : 'shut'}
      style={{ marginTop: 8, borderTop: `1px solid ${BORDER}`, paddingTop: 8 }}>
      <button type="button" className="hmfold" aria-expanded={isOpen}
        data-testid={testId ? `${testId}-fold` : undefined}
        onClick={q ? undefined : () => setOpen(!open)}>
        <span style={{ fontSize: 11, color: DIM, fontWeight: 600, whiteSpace: 'nowrap' }}>{title}</span>
        <span style={{ flex: 1, minWidth: 0, textAlign: 'right', fontSize: 11, fontFamily: MONO, fontVariantNumeric: 'tabular-nums',
          // ACCENT_TEXT, not the ore fill: 10 px text on paper needs the deeper ore.
          color: active ? ACCENT_TEXT : MUTED, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{readout}</span>
        <span aria-hidden="true" className="hmfoldchev" style={{ display: 'flex', color: MUTED, alignSelf: 'center',
          transform: isOpen ? 'none' : 'rotate(-90deg)' }}><Chevron size={10} /></span>
      </button>
      <div style={{ display: 'grid', gridTemplateRows: isOpen ? '1fr' : '0fr', transition: 'grid-template-rows .2s var(--hm-ease)' }}>
        <div inert={!isOpen} style={{ minHeight: 0, overflow: 'hidden', paddingTop: isOpen ? 4 : 0 }}>
          {children}
        </div>
      </div>
    </div>
  )
}

/**
 * A key, drawn as the find field draws `/`: a hairline cap with a heavier
 * bottom edge. A bare letter after a label read as part of the label —
 * "Edit heightmap E" — and a cap says it is something to press.
 */
export function Key({ children }) {
  return (
    <kbd aria-hidden="true" style={{
      display:'inline-block', minWidth:15, padding:'0 4px', borderRadius:3, textAlign:'center',
      // The button's own colour, at full strength: a faded cap read 2.7 : 1.
      border:'1px solid currentColor', borderBottomWidth:2,
      fontFamily:'inherit', fontSize:10, fontWeight:400, lineHeight:'13px', marginLeft:6,
      verticalAlign:'1px',
    }}>{children}</kbd>
  )
}

export function Heading({ children, style }) {
  return (
    <div className="hmhead" style={{ fontSize: 11, color: DIM, fontWeight: 600, margin: '12px 0 4px', ...style }}>
      {children}
    </div>
  )
}

export function Sub({ label, children }) {
  return (
    <div style={{ marginLeft: 6, borderLeft: `1px solid ${BORDER}`, paddingLeft: 5, marginBottom: 12 }}>
      {label && (
        <Heading>{label}</Heading>
      )}
      {children}
    </div>
  )
}

/**
 * A button that opens a file picker: a dashed drop-target box, "↑ " and the
 * name of what it loads — a file type or a thing, never the word "Load".
 * `block` fills the row; without it the button shares a flex row.
 */
export function LoadBtn({ children, block = true, style, ...rest }) {
  return (
    <button type="button" className="hmload" {...rest} style={{
      ...(block ? { width: '100%' } : { flex: 1 }),
      padding: 8, background: SURF, color: MUTED, border: `1px dashed ${BORDER}`,
      borderRadius: 5, fontSize: 11, fontFamily: 'inherit',
      cursor: rest.disabled ? 'default' : 'pointer',
      ...(rest.disabled && { opacity: DISABLED_OPACITY }),
      ...style,
    }}>↑ {children}</button>
  )
}

/** `shortcut` is a key, drawn as the SVG button draws its `1`; `hint` is a line of text under the label. */
export function ExpBtn({ label, hint, shortcut, onClick, active, testId }) {
  return (
    <button className="hmeb" onClick={onClick} data-testid={testId} type="button" style={{
      flex:1, padding:'8px 0', textAlign:'center',
      background: active ? ACCENT_DEEP : SURF,
      color: active ? ON_ACCENT : DIM,
      border:`1px solid ${active ? ACCENT_DEEP : BORDER}`, borderRadius:5,
      cursor:'pointer', fontSize:11, fontWeight:600,
    }}>
      {label}
      {shortcut && <Key>{shortcut}</Key>}
      {hint && <span className="hmeh" style={{ display:'block', fontSize:10, color: active ? ON_ACCENT : MUTED, opacity: active ? .75 : 1, fontWeight:400, marginTop:2, fontFamily: MONO }}>{hint}</span>}
    </button>
  )
}
