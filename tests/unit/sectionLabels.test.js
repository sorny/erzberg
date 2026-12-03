import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { buildModule, helpIn, labelsIn, OUT } from '../../scripts/build-section-labels.js'
import { SECTION_HELP, SECTION_LABELS } from '../../src/components/panel/sectionLabels.js'
import { sectionMatches } from '../../src/components/panel/filter.js'
import { SECTION_TERMS } from '../../src/components/panel/sectionTerms.js'

describe('section labels', () => {
  it('match the panel source — run `npm run section-labels` if this fails', () => {
    expect(readFileSync(OUT, 'utf8')).toBe(buildModule())
  })

  it('name only sections the stated index knows', () => {
    const orphans = Object.keys(SECTION_LABELS).filter((t) => !(t in SECTION_TERMS))
    expect(orphans).toEqual([])
  })

  it('find a control by its label, which the stated terms alone did not', () => {
    const azimuth = Object.keys(SECTION_LABELS).filter((t) => SECTION_LABELS[t].includes('azimuth'))
    expect(azimuth).toEqual(expect.arrayContaining(['Hillshade', 'Mode: Isophotes', 'Mode: Engraving']))
  })

  it('reads only the literal labels between a section and its close', () => {
    const src = `<Section title="A"><InlineSl label="Sun azimuth" /></Section>
      <Tog label="Outside" />
      <Section title="B"><SegGroup label="Dash" /><X label={dyn} /></Section>`
    expect(labelsIn(src)).toEqual({ A: 'sun azimuth', B: 'dash' })
  })

  it('keeps the help words a label does not already hold, without common words', () => {
    const src = `<Section title="A"><InlineSl label="Sun azimuth" help="The azimuth of the sun, a compass bearing from north, which every plate reads." /></Section>`
    expect(helpIn(src)).toEqual({ A: 'bearing compass north plate reads' })
  })

  it('name only sections the stated index knows, in the help index too', () => {
    expect(Object.keys(SECTION_HELP).filter((t) => !(t in SECTION_TERMS))).toEqual([])
  })

  it('find a word only a help text holds, and not when a label answers', () => {
    const labelled = (q) => Object.keys(SECTION_TERMS).filter((t) => sectionMatches(t, `${SECTION_TERMS[t]} ${SECTION_LABELS[t] ?? ''}`, q))
    const helped = (q) => Object.keys(SECTION_TERMS).filter((t) => sectionMatches(t, `${SECTION_TERMS[t]} ${SECTION_LABELS[t] ?? ''} ${SECTION_HELP[t] ?? ''}`, q))
    expect(labelled('carriage')).toEqual([])
    expect(helped('carriage')).toContain('Plot')
  })
})
