import { useState } from 'react'
import { theme } from '../theme.js'
import { KEY_DATES } from '../config.js'
import { downloadDates } from '../calendar.js'
import { useIsNarrow } from '../useIsNarrow.js'
import Section from './Section.jsx'

// 'YYYY-MM-DD' as a day, never a moment: read and printed in UTC so it can't slide.
const utc = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10))
const fmt = (d, opts) => new Date(utc(d)).toLocaleDateString('en-US', { timeZone: 'UTC', ...opts })
const span = (k) => (k.end
  ? `${fmt(k.date, { month: 'short', day: 'numeric' })} – ${fmt(k.end, k.end.slice(5, 7) === k.date.slice(5, 7) ? { day: 'numeric' } : { month: 'short', day: 'numeric' })}`
  : fmt(k.date, { weekday: 'short', month: 'short', day: 'numeric' }))

// "What's next" — the offseason's clock. With no kickoff to count down to, the page counts down
// to the next date on the league calendar (playoff rounds, the tag window, free agency, the
// draft) and lists the ones after it, each addable to a calendar. The dates are KEY_DATES in
// config.js, set by hand once a year from the league's published calendar; items the league
// hasn't dated yet (`when`) are listed without a countdown. On the Season tab once the season
// is over and through the offseason. Owns its Section: nothing left to list, nothing renders.
export default function OffseasonClock() {
  const narrow = useIsNarrow()
  const [added, setAdded] = useState(false)
  // "Today" is Green Bay's date, wherever the reader is.
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date())
  const dated = KEY_DATES.filter((k) => k.date && (k.end || k.date) >= today)
  if (!dated.length) return null
  const [lead, ...rest] = dated
  const days = Math.round((utc(lead.date) - utc(today)) / 86400000)
  const later = [...rest, ...KEY_DATES.filter((k) => !k.date)]
  const add = () => { if (downloadDates(dated)) { setAdded(true); setTimeout(() => setAdded(false), 2500) } }

  return (
    <Section kicker="The offseason" title="What’s next">
      <div style={{ background: '#fff', border: `1px solid ${theme.rule}`, borderTop: `3px solid ${theme.gold}`, borderRadius: 6, padding: narrow ? '14px 14px 12px' : '16px 20px 14px', display: 'flex', alignItems: 'center', gap: narrow ? 14 : 22 }}>
        <div style={{ textAlign: 'center', flexShrink: 0, minWidth: 64 }}>
          <div style={{ fontFamily: theme.serif, fontSize: days > 0 ? 44 : 26, lineHeight: 1, color: theme.green }}>{days > 1 ? days : days === 1 ? '1' : days === 0 ? 'Today' : 'Now'}</div>
          {days > 0 && <div style={{ fontFamily: theme.sans, fontSize: 11, letterSpacing: '0.12em', textTransform: 'uppercase', color: theme.muted, fontWeight: 700, marginTop: 4 }}>{days === 1 ? 'day' : 'days'}</div>}
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontFamily: theme.serif, fontSize: narrow ? 19 : 22, color: theme.ink, lineHeight: 1.2, textWrap: 'balance' }}>{lead.label}</div>
          <div style={{ fontFamily: theme.sans, fontSize: 13, color: theme.muted, marginTop: 4, lineHeight: 1.4 }}>
            {span(lead)}{lead.note ? ` · ${lead.note}` : ''}
          </div>
        </div>
      </div>
      <div style={{ marginTop: 6 }}>
        {later.map((k) => (
          <div key={k.label} style={{ display: 'grid', gridTemplateColumns: `${narrow ? 96 : 118}px minmax(0, 1fr)`, columnGap: 12, padding: '9px 0', borderBottom: `1px solid ${theme.rule}`, alignItems: 'baseline' }}>
            <span style={{ fontFamily: theme.sans, fontSize: 12, fontWeight: 700, color: theme.goldText, letterSpacing: '0.03em' }}>{k.date ? span(k) : k.when}</span>
            <span>
              <span style={{ fontFamily: theme.serif, fontSize: 15.5, color: theme.ink }}>{k.label}</span>
              {k.note && <span style={{ fontFamily: theme.sans, fontSize: 12, color: theme.muted }}> · {k.note}</span>}
            </span>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
        <button type="button" onClick={add} className="link-hover"
          style={{ cursor: 'pointer', background: 'none', border: `1px solid ${theme.green}`, borderRadius: 18, padding: '7px 14px', fontFamily: theme.sans, fontSize: 13, fontWeight: 700, color: theme.green }}>
          {added ? 'Calendar file saved' : 'Add these dates to your calendar'}
        </button>
        <span style={{ fontFamily: theme.sans, fontSize: 10.5, color: theme.muted }}>From the NFL’s published calendar; dates can change.</span>
      </div>
    </Section>
  )
}
