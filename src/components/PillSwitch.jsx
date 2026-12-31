import { theme } from '../theme.js'

// The house switch for choosing one of a few views INSIDE a tab — the tab bar's pills at a
// smaller size: a soft track, the chosen option a solid green pill with a gold foot, the others
// lifting to white on hover (colors in styles.css, `.tab`, shared with the tab bar so the two
// can't drift). `tabs` makes it a tablist (the options switch a panel, as on the playoff
// bracket); otherwise the options are pressed-state buttons (a filter or a scope).
// Reach for this before styling another row of toggle buttons.
// `fill` spreads the options across the full width with tight padding — for a phone, where
// four round names side by side otherwise run off a 320px screen.
export default function PillSwitch({ options, value, onChange, label, tabs = false, fill = false, style }) {
  return (
    <div role={tabs ? 'tablist' : 'group'} aria-label={label}
      style={{ display: fill ? 'flex' : 'inline-flex', maxWidth: '100%', gap: fill ? 0 : 2, background: theme.wash, borderRadius: 20, padding: 3, ...style }}>
      {options.map((o) => {
        const on = o.id === value
        return (
          <button key={o.id} type="button" className="tab" onClick={() => onChange(o.id)}
            {...(tabs ? { role: 'tab', 'aria-selected': on } : { 'aria-pressed': on })}
            style={{ cursor: 'pointer', fontFamily: theme.sans, fontSize: fill ? 12.5 : 13, fontWeight: on ? 700 : 500, padding: fill ? '8px 3px' : '8px 13px', flex: fill ? '1 1 auto' : '0 0 auto', minWidth: 0, minHeight: 34, borderRadius: 17, whiteSpace: 'nowrap' }}>
            <span style={{ display: 'inline-grid' }}>
              <span style={{ gridArea: '1 / 1' }}>{o.label}</span>
              <span aria-hidden="true" style={{ gridArea: '1 / 1', fontWeight: 700, visibility: 'hidden' }}>{o.label}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
