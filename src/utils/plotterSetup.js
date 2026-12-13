/**
 * A setup file: the plotter profile and the pen library in one JSON file.
 *
 * Both belong to the person and live in the browser. The file is how they
 * move to another browser or machine, and how a person keeps their measured
 * pens out of a repository: export once, import anywhere.
 */
import { sanitizePen } from './penLibrary'
import { sanitizePlotter } from './plotterProfile'

export const SETUP_FORMAT = 'erzberg-plotter-setup'
export const SETUP_VERSION = 1

/** The file's text. */
export function setupFile(plotter, pens) {
  return JSON.stringify({
    format: SETUP_FORMAT,
    version: SETUP_VERSION,
    plotter: sanitizePlotter(plotter),
    pens: pens.map(sanitizePen),
  }, null, 2) + '\n'
}

/**
 * The plotter and pens in a file's text. A file that is not a setup file, or
 * is from a newer version, throws an Error with a sentence for the person.
 *
 * @returns {{plotter: object, pens: object[]}}
 */
export function readSetupFile(text) {
  let raw
  try { raw = JSON.parse(text) } catch { throw new Error('The file is not JSON.') }
  if (raw?.format !== SETUP_FORMAT) throw new Error('The file is not an Erzberg plotter setup.')
  if (!(raw.version <= SETUP_VERSION)) throw new Error('The file is from a newer version of Erzberg.')
  const pens = Array.isArray(raw.pens) ? raw.pens.map(sanitizePen) : []
  if (pens.length === 0) throw new Error('The file has no pens.')
  // Two pens with one id would share a slot and a mapping: the later one gets a new id.
  const seen = new Set()
  for (const p of pens) {
    if (seen.has(p.id)) p.id = `${p.id}-${seen.size}`
    seen.add(p.id)
  }
  return { plotter: sanitizePlotter(raw.plotter), pens }
}
