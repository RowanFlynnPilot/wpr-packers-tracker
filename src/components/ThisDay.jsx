import { useEffect, useRef, useState } from 'react'
import { theme } from '../theme.js'
import { SEASON, TEAM_NAMES } from '../config.js'
import { rankThisDay } from '../games.js'
import { Loading } from './Status.jsx'
import Section from './Section.jsx'

// "This day in Packers history" — a single highlight: the most fun game the Packers played on
// today's date across past seasons (back to 1999). Self-contained and fail-soft: it owns its
// Section chrome, so a failure hides the heading too — and in the long offseason most dates
// simply have no games, so the section sits out until the calendar comes back around.
// The games come from src/gamesHistory.js, GENERATED once a year by scripts/games-history.mjs
// and loaded (17 KB) only when the section nears the viewport. It used to sweep 27 seasons'
// schedules in the reader's browser: ~30 requests and 9 MB for this one sentence (Dec 2026).
// Finished seasons never change — the lambeauHistory precedent, not a data cron. If the file
// falls more than a season behind, the section hides rather than skip a year in silence.

export default function ThisDay() {
  const ref = useRef(null)
  const [armed, setArmed] = useState(false)
  const [items, setItems] = useState(null)
  const [error, setError] = useState(false)

  // NFL games only happen August–February; from March through July the ~27-season fan-out is
  // guaranteed to come back empty, so skip the whole section (no requests, no heading flash).
  const offMonth = new Date().getMonth() + 1
  const darkSeason = offMonth >= 3 && offMonth <= 7

  // Arm the fetch when the section approaches the viewport. Attach the observer only after a beat,
  // so the still-loading (short) page doesn't report the section as visible at the very top.
  useEffect(() => {
    if (darkSeason || armed || !ref.current) return
    // No IntersectionObserver (rare webviews/readers) → load immediately rather than never.
    if (typeof IntersectionObserver === 'undefined') { setArmed(true); return }
    const el = ref.current
    let io
    const t = setTimeout(() => {
      io = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) { setArmed(true); io.disconnect() }
      }, { rootMargin: '300px' })
      io.observe(el)
    }, 1200)
    return () => { clearTimeout(t); if (io) io.disconnect() }
  }, [armed, darkSeason])

  useEffect(() => {
    if (!armed) return
    const now = new Date()
    const md = `-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    import('../gamesHistory.js').then(({ PACKERS_GAMES, GAMES_THROUGH }) => {
      if (SEASON - GAMES_THROUGH > 1) throw new Error('gamesHistory.js is a season behind — rerun scripts/games-history.mjs')
      setItems(rankThisDay(PACKERS_GAMES.filter((g) => g[0].endsWith(md)).map(([day, opp, gb, them, post, ot, note]) => ({
        // Noon local on the day, so the year reads right in any time zone.
        game: { id: `${day}-${opp}`, date: `${day}T12:00:00`, won: gb > them, meScore: gb, oppScore: them, oppName: TEAM_NAMES[opp], seasonType: post ? 3 : 2, detail: ot ? 'Final/OT' : 'Final', note },
      }))))
    }).catch(() => setError(true))
  }, [armed])

  if (darkSeason || error) return null
  if (!items) {
    return <Section kicker="From the vault" title="This day in Packers history"><div ref={ref}><Loading lines={2} /></div></Section>
  }
  if (!items.length) return null // no games ever on this date (most of the offseason) — sit out

  const top = items[0]

  return (
    <Section kicker="From the vault" title="This day in Packers history">
      <div style={{ border: `1px solid ${theme.rule}`, borderTop: `3px solid ${theme.gold}`, borderRadius: 8, background: theme.wash, padding: '20px 22px' }}>
        <div style={{ fontFamily: theme.serif, fontSize: 21, color: theme.ink, lineHeight: 1.4, maxWidth: 660 }}>
          On this day in {top.year}, {top.text}.
        </div>
      </div>
    </Section>
  )
}
