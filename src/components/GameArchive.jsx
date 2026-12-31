import { useEffect, useMemo, useState } from 'react'
import { theme } from '../theme.js'
import { SEASON, TEAM_NAMES } from '../config.js'
import { useIsNarrow } from '../useIsNarrow.js'
import Section from './Section.jsx'
import TeamLogo from './TeamLogo.jsx'
import BoxScore from './BoxScore.jsx'

// "Every game since 1999" — the Packers' results, searchable: pick an opponent, a season, wins
// or losses, playoffs only; the record for that slice is written above the list and every row
// opens its box score. It reads src/gamesHistory.js (GENERATED once a year by
// scripts/games-history.mjs — finished seasons only), loaded when the section nears the
// viewport: no request leaves the page until a reader opens a box score. Same guard as "This
// day": a file more than a season behind hides the section. The season in progress is not in
// it — that is the schedule above.
const PAGE = 15
const season = (day) => { const [y, m] = day.split('-').map(Number); return m <= 2 ? y - 1 : y } // January games belong to the season before
const fmt = (day) => new Date(`${day}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
const tally = (rows) => { const w = rows.filter((g) => g.gb > g.them).length, l = rows.filter((g) => g.gb < g.them).length, t = rows.length - w - l; return `${w}–${l}${t ? `–${t}` : ''}` }

export default function GameArchive() {
  const narrow = useIsNarrow()
  const [games, setGames] = useState(null)
  const [opp, setOpp] = useState('')
  const [year, setYear] = useState('')
  const [result, setResult] = useState('all')
  const [playoffs, setPlayoffs] = useState(false)
  const [shown, setShown] = useState(PAGE)
  const [open, setOpen] = useState(null)

  useEffect(() => {
    import('../gamesHistory.js').then(({ PACKERS_GAMES, GAMES_THROUGH }) => {
      if (SEASON - GAMES_THROUGH > 1) return
      setGames(PACKERS_GAMES.map(([day, oppId, gb, them, post, ot, note, home, id]) => ({ day, oppId, gb, them, post: !!post, ot: !!ot, note, home: !!home, id, season: season(day) })).reverse())
    }).catch(() => {})
  }, [])
  useEffect(() => { setShown(PAGE) }, [opp, year, result, playoffs])

  const opponents = useMemo(() => [...new Set((games || []).map((g) => g.oppId))].sort((a, b) => TEAM_NAMES[a].localeCompare(TEAM_NAMES[b])), [games])
  const years = useMemo(() => [...new Set((games || []).map((g) => g.season))], [games])
  if (!games?.length) return null

  // The record line counts the opponent / season / playoffs slice; wins-or-losses only narrows the list.
  const slice = games.filter((g) => (!opp || g.oppId === Number(opp)) && (!year || g.season === Number(year)) && (!playoffs || g.post))
  const rows = slice.filter((g) => result === 'all' || (result === 'w' ? g.gb > g.them : g.gb < g.them))
  const post = slice.filter((g) => g.post)
  const who = opp ? `against the ${TEAM_NAMES[opp]}` : ''
  const when = year ? `in ${year}` : `since ${games[games.length - 1].season}`
  const sentence = !slice.length ? `No ${playoffs ? 'playoff ' : ''}games ${who} ${when}.`.replace(/\s+/g, ' ')
    : `The Packers ${year ? 'went' : 'are'} ${tally(slice)} ${playoffs ? 'in the playoffs ' : ''}${who} ${when}${!playoffs && post.length ? `, including ${tally(post)} in the playoffs` : ''}.`.replace(/\s+/g, ' ').replace(' .', '.')

  const control = { fontFamily: theme.sans, fontSize: 14, minHeight: 36 }
  const chip = (id, label) => (
    <button key={id} type="button" aria-pressed={result === id} onClick={() => setResult(id)}
      style={{ fontFamily: theme.sans, fontSize: 13, fontWeight: result === id ? 700 : 400, padding: '7px 12px', minHeight: 36, cursor: 'pointer', borderRadius: 18, border: `1px solid ${result === id ? theme.green : theme.rule}`, background: result === id ? theme.green : '#fff', color: result === id ? '#fff' : theme.ink }}>{label}</button>
  )

  return (
    <Section kicker="The archive" title={`Every game since ${games[games.length - 1].season}`}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', margin: '-4px 0 14px' }}>
        <select className="field" aria-label="Opponent" value={opp} onChange={(e) => setOpp(e.target.value)} style={{ ...control, flex: narrow ? '1 1 150px' : '0 0 auto' }}>
          <option value="">Every opponent</option>
          {opponents.map((id) => <option key={id} value={id}>{TEAM_NAMES[id]}</option>)}
        </select>
        <select className="field" aria-label="Season" value={year} onChange={(e) => setYear(e.target.value)} style={{ ...control, flex: narrow ? '1 1 110px' : '0 0 auto' }}>
          <option value="">Every season</option>
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
        <span style={{ display: 'inline-flex', gap: 6 }}>{chip('all', 'All')}{chip('w', 'Wins')}{chip('l', 'Losses')}</span>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontFamily: theme.sans, fontSize: 13, color: theme.ink, minHeight: 36, cursor: 'pointer' }}>
          <input type="checkbox" checked={playoffs} onChange={(e) => setPlayoffs(e.target.checked)} style={{ width: 16, height: 16, accentColor: theme.green }} />
          Playoffs only
        </label>
      </div>

      <p aria-live="polite" style={{ fontFamily: theme.serif, fontSize: narrow ? 16 : 18, color: theme.ink, lineHeight: 1.4, margin: '0 0 10px', textWrap: 'pretty' }}>{sentence}</p>

      {rows.slice(0, shown).map((g) => {
        const won = g.gb > g.them, tied = g.gb === g.them
        return (
          <button key={g.id} type="button" className="hover-row" aria-haspopup="dialog"
            onClick={() => setOpen({ id: g.id, label: `${g.home ? 'vs' : '@'} ${TEAM_NAMES[g.oppId]} · ${fmt(g.day)}` })}
            style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', textAlign: 'left', padding: '8px 0', minHeight: 40, background: 'transparent', border: 'none', borderTop: `1px solid ${theme.rule}`, cursor: 'pointer' }}>
            <span style={{ fontFamily: theme.sans, fontSize: 12, color: theme.muted, width: narrow ? 86 : 104, flexShrink: 0 }}>{fmt(g.day)}</span>
            <TeamLogo id={g.oppId} size={22} />
            <span style={{ fontFamily: theme.serif, fontSize: 15, color: theme.ink, flex: 1, minWidth: 0 }}>
              {g.home ? 'vs' : '@'} {TEAM_NAMES[g.oppId]}
              {g.post && <span style={{ display: narrow ? 'block' : 'inline', marginLeft: narrow ? 0 : 8, fontFamily: theme.sans, fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: theme.goldText }}>{g.note || 'Playoffs'}</span>}
            </span>
            <span style={{ fontFamily: theme.serif, fontSize: 15, whiteSpace: 'nowrap', color: tied ? theme.muted : won ? theme.green : theme.red }}>
              <span style={{ fontWeight: 700 }}>{tied ? 'T' : won ? 'W' : 'L'}</span>{' '}
              <span style={{ color: won ? theme.green : theme.ink }}>{g.gb}–{g.them}</span>
              {g.ot && <span style={{ fontFamily: theme.sans, fontSize: 10, fontWeight: 700, color: theme.muted, marginLeft: 4 }}>OT</span>}
            </span>
          </button>
        )
      })}
      {rows.length > shown && (
        <button type="button" className="link-hover" onClick={() => setShown((n) => n + 30)}
          style={{ marginTop: 10, padding: '8px 0', minHeight: 32, background: 'none', border: 'none', cursor: 'pointer', fontFamily: theme.sans, fontSize: 13, fontWeight: 700, color: theme.green }}>
          Show {Math.min(30, rows.length - shown)} more of {rows.length} {'↓'}
        </button>
      )}
      <div style={{ fontFamily: theme.sans, fontSize: 10.5, color: theme.muted, marginTop: 10 }}>
        Regular season and playoffs through the {games[0].season} season. Tap a game for its box score.
      </div>
      {open && <BoxScore eventId={open.id} dateLabel={open.label} onClose={() => setOpen(null)} />}
    </Section>
  )
}
