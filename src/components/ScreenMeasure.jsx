/**
 * Measure the screen once, so the plot view's 1:1 shows the sheet at its true
 * size.
 *
 * You hold a ruler or a bank card to the screen and drag the end of a bar
 * until the bar matches it. The measure is stored for this screen
 * (utils/screenScale.js), so a browser zoom does not undo it.
 */

import { useEffect, useRef, useState } from 'react'
import { ACCENT, BG, BORDER, Btn, DIM, FONT, GLASS_BORDER, MONO, MUTED, SCRIM, TEXT } from './panel/ui'
import { MEASURE_MAX, MEASURE_MIN } from '../utils/screenScale'

const REFERENCES = [
  { id: 'ruler', label: 'Ruler, 100 mm', mm: 100, hint: 'Hold a ruler to the screen, with 0 at the left end of the bar.' },
  { id: 'card', label: 'Bank card, 85.6 mm', mm: 85.6, hint: 'Hold a bank card or ID card to the screen, its long edge on the bar, left ends together.' },
]

/**
 * @param {{start: number, measured: boolean, onSave: (pxPerMm: number|null) => void, onClose: () => void}} props
 *   `start` the CSS pixels per mm to start from; `onSave(null)` forgets the measure
 */
export default function ScreenMeasure({ start, measured, onSave, onClose }) {
  const [pxPerMm, setPxPerMm] = useState(start)
  const [refId, setRefId] = useState('ruler')
  const ref = REFERENCES.find((r) => r.id === refId)
  const bar = useRef(null)
  const handle = useRef(null)
  const box = useRef(null)
  const dragging = useRef(false)
  const back = useRef(null)

  // The focus goes in on open, and back where it was on close.
  useEffect(() => {
    back.current = document.activeElement
    handle.current?.focus()
    return () => { if (back.current instanceof HTMLElement) back.current.focus() }
  }, [])

  const clamp = (v) => Math.min(MEASURE_MAX, Math.max(MEASURE_MIN, v))
  const dragTo = (e) => {
    const left = bar.current.getBoundingClientRect().left
    setPxPerMm(clamp((e.clientX - left) / ref.mm))
  }
  // Every key stays in the dialog: Escape closes it, not the plot view, and
  // the app's shortcuts do not act behind it. Tab goes round inside it.
  const onKeyDown = (e) => {
    e.stopPropagation()
    if (e.key === 'Escape') { e.preventDefault(); onClose(); return }
    if (e.key === 'Tab') {
      const items = [...box.current.querySelectorAll('button, [tabindex="0"]')].filter((el) => !el.disabled)
      const i = items.indexOf(document.activeElement)
      const next = items[(i + (e.shiftKey ? -1 : 1) + items.length) % items.length]
      e.preventDefault()
      next?.focus()
    }
  }

  return (
    <div data-testid="screen-measure" onClick={onClose} style={{
      position: 'fixed', inset: 0, zIndex: 4000, display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: SCRIM, backdropFilter: 'blur(3px)', fontFamily: FONT,
    }}>
      {/* Focusable, so a click inside keeps the keys here and not on the page behind. */}
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby="screen-measure-title" tabIndex={-1}
        onClick={(e) => e.stopPropagation()} onKeyDown={onKeyDown}
        style={{
          background: BG, border: `1px solid ${GLASS_BORDER}`, borderRadius: 10, padding: '18px 22px 20px', color: TEXT,
          width: Math.max(440, ref.mm * pxPerMm + 80), maxWidth: 'calc(100% - 32px)', boxSizing: 'border-box',
        }}>
        <h2 id="screen-measure-title" style={{ margin: 0, fontSize: 13, fontWeight: 600 }}>Measure the screen</h2>
        <p style={{ margin: '6px 0 12px', fontSize: 12, color: DIM, lineHeight: 1.5 }}>
          {ref.hint} Drag the right end of the bar until the bar is exactly {ref.mm} mm long.
        </p>
        <div role="radiogroup" aria-label="What you measure with" style={{ display: 'flex', gap: 4, marginBottom: 10 }}>
          {REFERENCES.map((r) => (
            <Btn key={r.id} role="radio" aria-checked={r.id === refId} on={r.id === refId}
              data-testid={`screen-ref-${r.id}`} onClick={() => setRefId(r.id)}>{r.label}</Btn>
          ))}
        </div>
        <div style={{ padding: '8px 0', overflow: 'hidden' }}>
          <div ref={bar} data-testid="screen-bar" style={{ position: 'relative', height: 32, width: ref.mm * pxPerMm }}>
            <div style={{ position: 'absolute', top: 8, bottom: 8, left: 0, right: 0, background: TEXT }} />
            {/* Ticks every 10 mm, so a ruler can be checked along the way. */}
            {Array.from({ length: Math.floor(ref.mm / 10) + 1 }, (_, i) => (
              <div key={i} style={{ position: 'absolute', top: 0, width: 1, height: 8, background: MUTED, left: i * 10 * pxPerMm }} />
            ))}
            <div ref={handle} role="slider" tabIndex={0} aria-label="Bar length"
              data-testid="screen-bar-end"
              aria-valuemin={Math.round(MEASURE_MIN * ref.mm)} aria-valuemax={Math.round(MEASURE_MAX * ref.mm)}
              aria-valuenow={Math.round(ref.mm * pxPerMm)}
              title="Drag, or use the arrow keys"
              onPointerDown={(e) => { dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId) }}
              onPointerMove={(e) => { if (dragging.current) dragTo(e) }}
              // Any end of the drag stops it: release, a cancelled touch, or a lost capture.
              onPointerUp={() => { dragging.current = false }}
              onPointerCancel={() => { dragging.current = false }}
              onLostPointerCapture={() => { dragging.current = false }}
              onKeyDown={(e) => {
                const step = (e.shiftKey ? 10 : 1) / ref.mm
                if (e.key === 'ArrowRight') { setPxPerMm((v) => clamp(v + step)); e.preventDefault() }
                if (e.key === 'ArrowLeft') { setPxPerMm((v) => clamp(v - step)); e.preventDefault() }
              }}
              style={{
                position: 'absolute', right: -8, top: 0, width: 16, height: 32, borderRadius: 3, boxSizing: 'border-box',
                border: `1px solid ${ACCENT}`, background: 'rgba(255,255,255,.08)', cursor: 'ew-resize', touchAction: 'none',
              }} />
          </div>
        </div>
        <div data-testid="screen-ppi" style={{ fontSize: 11, color: MUTED, fontFamily: MONO, fontVariantNumeric: 'tabular-nums', margin: '4px 0 6px' }}>
          {(pxPerMm * 25.4).toFixed(0)} pixels per inch.
        </div>
        <p style={{ margin: '0 0 12px', fontSize: 11, color: MUTED, lineHeight: 1.5 }}>
          The arrow keys move the end by one pixel, with Shift by ten. The measure is kept for this screen, at any browser zoom.
          On another screen, 1:1 goes back to the browser&rsquo;s guess until you measure that screen.
        </p>
        <div style={{ display: 'flex', gap: 4, borderTop: `1px solid ${BORDER}`, paddingTop: 12 }}>
          <Btn variant="primary" data-testid="screen-save" onClick={() => onSave(pxPerMm)}>Save</Btn>
          <Btn data-testid="screen-cancel" onClick={onClose}>Cancel</Btn>
          {measured && <Btn data-testid="screen-forget" style={{ marginLeft: 'auto' }} onClick={() => onSave(null)}>Forget the measure</Btn>}
        </div>
      </div>
    </div>
  )
}
