import { theme } from '../theme.js'
import { useIsNarrow } from '../useIsNarrow.js'

// Section navigation for the tracker. The tabs fill the row (no scroll, no dead space) and
// share it BY THE LENGTH OF THEIR LABELS: in seven equal shares "Guess the Packer" ran out of
// the right edge on a desktop (Dec 2026) and a bold "Season" clipped at 320px. Each label
// reserves its bold width (a hidden twin), so selecting a tab never nudges its neighbors.
// The active tab is green and bold over a gold bar; the others answer a hover with a hairline
// (colors and hover live in styles.css, `.tab`). Full ARIA tabs contract: roving
// tabindex (one Tab stop for the whole bar), arrow keys move + select, Home/End jump, and each
// tab points at its panel (App wraps tab content in the matching role="tabpanel").
// On narrow screens a tab's `short` label (when provided) stands in for the full one — five
// equal shares of 375px can't hold "Season stats" without clipping.
export default function TabBar({ tabs, active, onChange }) {
  const narrow = useIsNarrow()
  const select = (id) => {
    onChange(id)
    document.getElementById(`tab-${id}`)?.focus()
  }
  const onKeyDown = (e) => {
    const idx = tabs.findIndex((t) => t.id === active)
    let next = null
    if (e.key === 'ArrowRight') next = (idx + 1) % tabs.length
    else if (e.key === 'ArrowLeft') next = (idx - 1 + tabs.length) % tabs.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = tabs.length - 1
    if (next == null) return
    e.preventDefault()
    select(tabs[next].id)
  }
  return (
    <div role="tablist" aria-label="Sections" style={{ display: 'flex', borderBottom: `1px solid ${theme.rule}`, margin: '6px 0 22px' }}>
      {tabs.map((t) => {
        const on = t.id === active
        return (
          <button
            key={t.id}
            id={`tab-${t.id}`}
            role="tab"
            aria-selected={on}
            aria-controls={`panel-${t.id}`}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(t.id)}
            onKeyDown={onKeyDown}
            className="tab"
            style={{
              flex: '1 1 auto', minWidth: 0, cursor: 'pointer',
              // Six tabs share a ~310px embed: tighter padding and a point off the type keep
              // every label whole (at 14px with 6px padding, "Season" and "Sched." clipped).
              padding: narrow ? '11px 1px' : '12px 6px 11px', marginBottom: -1,
              fontFamily: theme.sans, fontSize: narrow ? (tabs.length > 7 ? 11 : tabs.length > 6 ? 12 : tabs.length > 5 ? 13 : 14) : 15, fontWeight: on ? 700 : 500, letterSpacing: narrow ? 0 : '0.01em',
              textAlign: 'center', whiteSpace: 'nowrap',
            }}
          >
            <span style={{ display: 'inline-grid' }}>
              <span style={{ gridArea: '1 / 1' }}>{narrow ? t.short || t.label : t.label}</span>
              <span aria-hidden="true" style={{ gridArea: '1 / 1', fontWeight: 700, visibility: 'hidden' }}>{narrow ? t.short || t.label : t.label}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
