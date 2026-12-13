/**
 * Writes src/components/panel/sectionLabels.js: the label of every control in
 * every panel section, so the filter finds a slider by its own name.
 *
 * `sectionTerms.js` is written by hand and names what a section is about. It
 * cannot keep up with what a section *holds*: "azimuth" found Hillshade and
 * missed five marks with an Azimuth slider. Scraping the rendered panel is no
 * answer either, because a mark's controls mount only while it is drawing,
 * which is exactly when nobody is searching for it. So the labels are read
 * from the source, between each `<Section title="…">` and its `</Section>`.
 *
 * Only literal `label="…"` props count. The shared Line style block that every
 * mark renders (ModeStyleOverride) is not inside any one section's source, so
 * "weight" does not match all sixty marks.
 *
 * Usage:
 *   node scripts/build-section-labels.js      # rewrite the module
 *
 * `tests/unit/sectionLabels.test.js` fails when the module is stale.
 */
import { readFileSync, writeFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
export const SOURCES = [
  'src/components/Sidebar.jsx',
  'src/components/panel/ModeSections.jsx',
  'src/components/panel/ErosionSection.jsx',
  'src/components/panel/TextSection.jsx',
]
/**
 * Views that hold a section's controls outside the panel, read whole as that
 * section: the Plot section opens the plot view, and the view draws its
 * controls, so a search for "carriage" still finds Plot.
 */
export const VIEWS = {
  'src/components/PlotView.jsx': 'Plot',
}
export const OUT = 'src/components/panel/sectionLabels.js'

/** `{ title: 'label label …' }` for every section in one source text. */
export function labelsIn(src) {
  const out = {}
  // Every opening and closing tag, in order. Sections do not nest, but a
  // stack costs nothing and makes a nested one fail loudly rather than quietly.
  const tags = /<Section\s+title="([^"]+)"|<\/Section>/g
  const open = []
  let m
  while ((m = tags.exec(src))) {
    if (m[1]) { open.push({ title: m[1], from: tags.lastIndex }); continue }
    const sec = open.pop()
    if (!sec) throw new Error(`</Section> without an opening tag at ${m.index}`)
    if (open.length) throw new Error(`Section "${sec.title}" is nested in "${open.at(-1).title}"`)
    const body = src.slice(sec.from, m.index)
    const words = new Set(out[sec.title]?.split(' ') ?? [])
    for (const [, label] of body.matchAll(/\blabel="([^"]+)"/g)) {
      for (const w of label.toLowerCase().split(/[^a-z0-9α-ω°%-]+/)) if (w.length > 1) words.add(w)
    }
    if (words.size) out[sec.title] = [...words].join(' ')
  }
  if (open.length) throw new Error(`Section "${open[0].title}" is never closed`)
  return out
}

/*
 * Words a help text uses everywhere. Words of three letters or fewer are
 * dropped as well. Without this list "which" or "every" would find most of
 * the panel, and the help index is only useful when a word is specific.
 */
const COMMON = new Set(`about after again also always another because been before being below between
both cannot could does down each either even every from further have here into itself just keeps less
like makes many more most much never once only other over same should shows some still such than that
their them then there these they this those through under until upon very what when where which while
whole will with without would your`.split(/\s+/))

/**
 * `{ title: 'word word …' }`: the words of every literal `help="…"` inside each
 * section, for the filter's second try. A word the section's labels already
 * hold is left out, and so is a word in `COMMON`.
 */
export function helpIn(src, labels = labelsIn(src)) {
  const out = {}
  const tags = /<Section\s+title="([^"]+)"|<\/Section>/g
  let open = null
  let m
  while ((m = tags.exec(src))) {
    if (m[1]) { open = { title: m[1], from: tags.lastIndex }; continue }
    if (!open) continue
    const body = src.slice(open.from, m.index)
    const have = new Set(labels[open.title]?.split(' ') ?? [])
    const words = new Set(out[open.title]?.split(' ') ?? [])
    for (const [, help] of body.matchAll(/\bhelp="([^"]+)"/g)) {
      for (const w of help.toLowerCase().split(/[^a-z0-9α-ω°%-]+/)) {
        const t = w.replace(/^-+|-+$/g, '')
        if (t.length > 3 && !COMMON.has(t) && !have.has(t)) words.add(t)
      }
    }
    if (words.size) out[open.title] = [...words].sort().join(' ')
    open = null
  }
  return out
}

/** The module text for every source together, sorted so the file diffs cleanly. */
export function buildModule() {
  const all = {}
  const help = {}
  for (const f of SOURCES) {
    const src = readFileSync(resolve(ROOT, f), 'utf8')
    const labels = labelsIn(src)
    Object.assign(all, labels)
    Object.assign(help, helpIn(src, labels))
  }
  const merge = (a, b) => [...new Set([...(a?.split(' ') ?? []), ...(b?.split(' ') ?? [])])].filter(Boolean)
  for (const [f, title] of Object.entries(VIEWS)) {
    const src = `<Section title="${title}">${readFileSync(resolve(ROOT, f), 'utf8')}</Section>`
    const labels = labelsIn(src)
    all[title] = merge(all[title], labels[title]).join(' ')
    const have = new Set(all[title].split(' '))
    help[title] = merge(help[title], helpIn(src, labels)[title]).filter((w) => !have.has(w)).sort().join(' ')
  }
  const rows = Object.keys(all).sort().map((t) => `  ${JSON.stringify(t)}: ${JSON.stringify(all[t])},`)
  const helpRows = Object.keys(help).sort().map((t) => `  ${JSON.stringify(t)}: ${JSON.stringify(help[t])},`)
  return `/**
 * The labels of the controls inside each panel section, for the filter.
 *
 * Generated by scripts/build-section-labels.js from the panel source. Do not
 * edit; run \`npm run section-labels\` after a label changes. A leaf module, for
 * the reason sectionTerms.js gives.
 */
export const SECTION_LABELS = {
${rows.join('\n')}
}

/**
 * The words of each section's help texts that its labels do not hold. The
 * filter reads these only when no title, term or label answers a query.
 */
export const SECTION_HELP = {
${helpRows.join('\n')}
}
`
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeFileSync(resolve(ROOT, OUT), buildModule())
  console.log(`Wrote ${OUT}`)
}
