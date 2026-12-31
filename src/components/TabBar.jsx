import { theme } from '../theme.js'
import { useIsNarrow } from '../useIsNarrow.js'

// Section navigation for the tracker. Tabs flex to equal shares of the full width (no scroll,
// no dead space); the active tab gets a gold underline. Full ARIA tabs contract: roving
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
    <div role="tablist" aria-label="Sections" style={{ display: 'flex', borderBottom: `1px solid ${theme.rule}`, margin: '4px 0 22px' }}>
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
            style={{
              // On a phone the tabs share the row by the length of their labels, not equally: in
              // seven equal shares of a 320px screen, "Season" in bold did not fit its 41px.
              flex: narrow ? '1 1 auto' : 1, minWidth: 0, cursor: 'pointer', background: 'transparent', border: 'none',
              // Six tabs share a ~310px embed: tighter padding and a point off the type keep
              // every label whole (at 14px with 6px padding, "Season" and "Sched." clipped).
              padding: narrow ? '11px 1px' : '10px 6px', marginBottom: -1,
              fontFamily: theme.sans, fontSize: narrow ? (tabs.length > 7 ? 11 : tabs.length > 6 ? 12 : tabs.length > 5 ? 13 : 14) : 14, fontWeight: on ? 700 : 400, letterSpacing: narrow ? 0 : '0.02em',
              color: on ? theme.green : theme.muted,
              borderBottom: `3px solid ${on ? theme.gold : 'transparent'}`,
              textAlign: 'center', whiteSpace: 'nowrap',
              transition: 'color 0.15s ease, border-color 0.15s ease',
            }}
          >
            {narrow ? t.short || t.label : t.label}
          </button>
        )
      })}
    </div>
  )
}
