/**
 * The preset shelf, as React state over `utils/presetShelf.js`.
 *
 * Every change is written to the browser at once. If the browser refuses (its
 * storage is full), the shelf on screen keeps the change and the user is told,
 * so nothing vanishes without a word.
 */
import { useCallback, useMemo, useState } from 'react'
import { presetToText } from '../utils/presetFile'
import {
  addToShelf, freeName, mergeShelf, readShelf, removeFromShelf, renameOnShelf, shelfFromText,
  shelfPreset, shelfToText, thumbnailOf, writeShelf,
} from '../utils/presetShelf'

export function usePresetShelf({ exportPreset, paper, canvasRef, applyPreset, notify }) {
  const [shelf, setShelf] = useState(() => readShelf())
  // The entry applied last, for its tile's picked mark.
  const [active, setActive] = useState(null)

  const commit = useCallback((next) => {
    setShelf(next)
    if (!writeShelf(next)) notify('The browser would not store the shelf. It may be full: remove a preset, or save the shelf to a file.')
  }, [notify])

  const keep = useCallback((name) => {
    const canvas = canvasRef.current
    const entry = {
      // A name already on the shelf gets a number, so Add never replaces a look.
      name: freeName(shelf, (name || '').trim() || 'My preset'),
      text: presetToText(exportPreset),
      thumb: canvas ? thumbnailOf(canvas, paper) : null,
      saved: new Date().toISOString(),
    }
    commit(addToShelf(shelf, entry))
    notify(`Kept as “${entry.name}” on the shelf.`)
    return entry.name
  }, [shelf, exportPreset, paper, canvasRef, commit, notify])

  const apply = useCallback((entry) => {
    const d = shelfPreset(entry)
    if (!d) { notify(`“${entry.name}” could not be read.`); return }
    applyPreset(d, entry.name)
    setActive(entry.name)
  }, [applyPreset, notify])

  const rename = useCallback((from, to) => {
    const want = (to || '').trim()
    if (!want || want === from) return from
    const { list, name } = renameOnShelf(shelf, from, want)
    commit(list)
    if (active === from) setActive(name)
    return name
  }, [shelf, active, commit])

  const remove = useCallback((name) => {
    const before = shelf
    commit(removeFromShelf(shelf, name))
    if (active === name) setActive(null)
    notify(`“${name}” removed from the shelf.`, { action: 'Undo', onAction: () => commit(before) })
  }, [shelf, active, commit, notify])

  const saveFile = useCallback(() => {
    const url = URL.createObjectURL(new Blob([shelfToText(shelf)], { type: 'application/json' }))
    const a = Object.assign(document.createElement('a'), { href: url, download: 'erzberg-presets.json' })
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }, [shelf])

  const openFile = useCallback(() => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.json' })
    input.onchange = async (e) => {
      const file = e.target.files[0]; if (!file) return
      const incoming = shelfFromText(await file.text())
      if (!incoming) { notify('That file is not an erzberg preset shelf. Open the file written by Shelf ⬇.'); return }
      const next = mergeShelf(shelf, incoming)
      commit(next)
      notify(`${next.length - shelf.length} preset${next.length - shelf.length === 1 ? '' : 's'} added to the shelf.`)
    }
    input.click()
  }, [shelf, commit, notify])

  return useMemo(() => ({ shelf, active, keep, apply, rename, remove, saveFile, openFile }),
    [shelf, active, keep, apply, rename, remove, saveFile, openFile])
}
