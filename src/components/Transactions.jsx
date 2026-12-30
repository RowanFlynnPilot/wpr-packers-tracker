import { useEffect, useState } from 'react'
import { theme } from '../theme.js'
import { fetchTransactions } from '../api.js'
import Section from './Section.jsx'

// A transaction's date is a day, not a moment (the feed stamps 08:00Z) — read it in UTC so it
// never slides to the day before.
export const moveDay = (iso) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })

// "Latest roster moves" — the club's transaction wire: signings, releases, injured-reserve
// moves, by date. It is the one part of the page that keeps changing after the last game, so it
// rides on the Season tab once the season is over and through the offseason, and on the
// Schedule tab (beside the injury report) while games are being played. Fail-soft and owns its
// Section: no moves, or a failed read, renders nothing.
export default function Transactions() {
  const [days, setDays] = useState(null)
  const [all, setAll] = useState(false)

  useEffect(() => {
    let alive = true
    fetchTransactions().then((d) => { if (alive) setDays(d) }).catch(() => {})
    return () => { alive = false }
  }, [])

  if (!days?.length) return null
  const FIRST = 4
  const shown = all ? days : days.slice(0, FIRST)
  return (
    <Section kicker="The roster" title="Latest roster moves">
      <div style={{ borderTop: `2px solid ${theme.green}` }}>
        {shown.map((d) => (
          <div key={d.date} style={{ display: 'grid', gridTemplateColumns: '58px minmax(0, 1fr)', columnGap: 12, padding: '10px 0', borderBottom: `1px solid ${theme.rule}` }}>
            <div style={{ fontFamily: theme.sans, fontSize: 12, fontWeight: 700, color: theme.goldText, letterSpacing: '0.04em', textTransform: 'uppercase', paddingTop: 2 }}>{moveDay(d.date)}</div>
            <div>
              {d.moves.map((m, i) => (
                <div key={i} style={{ fontFamily: theme.serif, fontSize: 15.5, color: theme.ink, lineHeight: 1.4, marginTop: i ? 3 : 0, textWrap: 'pretty' }}>{m}</div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
        {days.length > FIRST && !all
          ? <button type="button" onClick={() => setAll(true)} className="link-hover"
              style={{ cursor: 'pointer', background: 'none', border: 'none', padding: '6px 0', fontFamily: theme.sans, fontSize: 13, fontWeight: 700, color: theme.green }}>
              Show {days.length - FIRST} earlier dates
            </button>
          : <span />}
        <span style={{ fontFamily: theme.sans, fontSize: 10.5, color: theme.muted }}>From ESPN’s transaction wire.</span>
      </div>
    </Section>
  )
}
