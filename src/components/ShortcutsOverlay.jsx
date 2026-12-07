/**
 * The keyboard, on screen.
 *
 * Opened with `?`, dismissed with `?`, Escape or a click anywhere. A modal
 * dialog to assistive technology: it takes focus on its close button, keeps
 * Tab there, and gives focus back to where it was when it closes.
 *
 * The list comes from `utils/shortcuts.js`, which a unit test keeps in step
 * with the handlers.
 */
import { useEffect, useRef } from 'react'
import { SHORTCUTS } from '../utils/shortcuts'
import { BG, DIM, FONT, GLASS_BORDER, MONO, MUTED, SCRIM, TEXT } from './panel/ui'

/** One key, drawn as a key. */
function Cap({ children }) {
  // The mouse rows are words rather than keys — "right-drag" in a keycap would
  // be claiming there is a button on the keyboard with that written on it.
  const isWord = /[a-z]{3,}/.test(children) && children !== 'Enter' && children !== 'Space'
  if (isWord) return <span style={{ color: MUTED, fontStyle: 'italic' }}>{children}</span>
  return (
    <kbd style={{
      display: 'inline-block', minWidth: 20, textAlign: 'center',
      background: 'var(--hm-veil-strong)', border: `1px solid ${GLASS_BORDER}`,
      borderRadius: 3, padding: '2px 6px',
      fontFamily: MONO,
      fontSize: 11, lineHeight: 1.4, color: TEXT,
    }}>{children}</kbd>
  )
}

export function ShortcutsOverlay({ onDismiss }) {
  const closeRef = useRef(null)
  useEffect(() => {
    const before = document.activeElement
    closeRef.current?.focus()
    return () => { if (before instanceof HTMLElement && before.isConnected) before.focus() }
  }, [])
  return (
    <div
      data-testid="shortcuts-overlay"
      onClick={onDismiss}
      style={{
        position: 'fixed', inset: 0, zIndex: 4000,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: SCRIM, backdropFilter: 'blur(3px)',
        fontFamily: FONT,
      }}
    >
      {/* Stops the click that would dismiss it, so text inside stays selectable. */}
      <div role="dialog" aria-modal="true" aria-labelledby="shortcuts-title"
        onClick={(e) => e.stopPropagation()}
        // The close button is the one thing to reach, so Tab stays on it.
        onKeyDown={(e) => { if (e.key === 'Tab') { e.preventDefault(); closeRef.current?.focus() } }}
        style={{
        background: BG, border: `1px solid ${GLASS_BORDER}`, borderRadius: 10,
        padding: '18px 22px 20px', maxHeight: '86vh', overflowY: 'auto',
        boxShadow: '0 18px 50px var(--hm-shadow)',
      }}>
        <div style={{
          display: 'flex', alignItems: 'baseline', justifyContent: 'space-between',
          gap: 24, marginBottom: 14,
        }}>
          <span id="shortcuts-title" style={{ fontSize: 13, color: TEXT }}>Keyboard</span>
          <button ref={closeRef} onClick={onDismiss} data-testid="shortcuts-close" aria-label="Close"
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              color: MUTED, fontSize: 13, lineHeight: 1, padding: 2,
            }}>✕</button>
        </div>

        {/* Two columns on purpose. Four groups stacked is a card taller than a
            laptop viewport, and this is a thing to glance at rather than read. */}
        <div style={{
          display: 'grid', gridTemplateColumns: 'repeat(2, auto)',
          columnGap: 34, rowGap: 16, alignItems: 'start',
        }}>
          {SHORTCUTS.map((g) => (
            <div key={g.group}>
              <div style={{
                fontSize: 12, fontWeight: 600,
                color: DIM, marginBottom: 7,
              }}>{g.group}</div>
              <table style={{ borderCollapse: 'separate', borderSpacing: '0 4px' }}>
                <tbody>
                  {g.rows.map((r) => (
                    <tr key={r.label + r.keys.join()}>
                      <td style={{ paddingRight: 12, whiteSpace: 'nowrap', verticalAlign: 'top' }}>
                        {r.keys.map((k) => <Cap key={k}>{k}</Cap>)}
                      </td>
                      <td style={{ fontSize: 12, color: MUTED, lineHeight: 1.5 }}>
                        {r.label}
                        {r.note && (
                          <span style={{ color: MUTED }}>{` — ${r.note}`}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>

        <div style={{ marginTop: 16, fontSize: 11, color: MUTED }}>
          Keys are ignored while the cursor is in a text field.
        </div>
      </div>
    </div>
  )
}
