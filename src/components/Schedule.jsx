import { useEffect, useState } from 'react'
import { theme } from '../theme.js'
import { DIVISION, TEAM_ID, TICKETS_OVERRIDE_URL } from '../config.js'
import { fetchSeasonGames } from '../api.js'
import { scheduleNotes } from '../games.js'
import { track } from '../analytics.js'
import { downloadCalendar } from '../calendar.js'
import { Loading, ErrorState } from './Status.jsx'
import TeamLogo from './TeamLogo.jsx'
import BoxScore from './BoxScore.jsx'
import GamePreview from './GamePreview.jsx'

const fmtDay = (iso) => new Date(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
const fmtTime = (iso) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

// The full season, one row per week — an NFL schedule is 17 games and reads best as a list.
// Completed games open the box score; upcoming games show kickoff + TV and expand into a
// preview (both teams' season leaders + the last five meetings — GamePreview); the bye week
// sits in its own quiet row. Postseason gets its own group when it exists; preseason does
// until the regular season kicks off, then the exhibitions drop off the list.
export default function Schedule() {
  const [data, setData] = useState(null)
  const [error, setError] = useState(false)
  const [openGame, setOpenGame] = useState(null) // { id, label } for the box-score modal
  const [preview, setPreview] = useState(null)   // id of the upcoming game opened into a preview
  const [calSaved, setCalSaved] = useState(false)
  // Mid-season the list is mostly results a reader has already seen: they fold away behind a
  // button, the latest one staying in view (the whole list ran to almost three phone screens).
  const [showPlayed, setShowPlayed] = useState(false)

  // Initial fetch + a gentle refresh so a live score on the row stays current (the hero polls
  // faster on its own). Refresh failures keep the prior data rather than blanking the list.
  useEffect(() => {
    fetchSeasonGames().then(setData).catch(() => setError(true))
    const id = setInterval(() => {
      if (!document.hidden) fetchSeasonGames().then(setData).catch(() => {})
    }, 120000)
    return () => clearInterval(id)
  }, [])

  if (error) return <ErrorState />
  if (!data) return <Loading />

  const seasonStarted = data.games.some((g) => g.seasonType === 2 && g.state !== 'pre')
  const groups = [
    { key: 1, label: 'Preseason', games: seasonStarted ? [] : data.games.filter((g) => g.seasonType === 1) },
    { key: 2, label: 'Regular season', games: data.games.filter((g) => g.seasonType === 2) },
    { key: 3, label: 'Playoffs', games: data.games.filter((g) => g.seasonType === 3) },
  ].filter((grp) => grp.games.length)

  const notes = scheduleNotes(data.games.filter((g) => g.seasonType === 2))
  // Upcoming games with a real kickoff time — what the calendar file can honestly hold.
  const calendarGames = data.games.filter((g) => g.state === 'pre' && g.timeValid && g.seasonType !== 1)
  // Which regular-season results fold: every final but the latest, and only while games remain
  // (once the season is over the full list IS the record) and there are at least three to hide.
  const regular = data.games.filter((g) => g.seasonType === 2)
  const played = regular.filter((g) => g.state === 'post')
  const earlier = regular.some((g) => g.state === 'pre') ? played.slice(0, -1) : []
  const folded = earlier.length >= 3 ? earlier : []
  const fw = folded.filter((g) => g.won).length, ft = folded.filter((g) => g.tied).length
  const foldedRecord = `${fw}–${folded.length - fw - ft}${ft ? `–${ft}` : ''}`
  // The next kickoff on the calendar gets a NEXT pill so a reader scanning the list can find
  // their place without reading dates.
  const nextId = data.games.find((g) => g.state === 'pre')?.id ?? null

  // A render FUNCTION, called as renderRow(g) — not a <Row/> component. Declared in render as a
  // component, every re-render (opening a box score, the 2-minute refresh) minted a new type
  // and React rebuilt every row: the row that opened the box score was destroyed, keyboard
  // focus fell to <body>, and closing the box score had nowhere to hand it back to.
  const renderRow = (g) => {
    const final = g.state === 'post'
    const live = g.state === 'in'
    const openable = final || live
    // Upcoming regular/postseason games expand into a preview (exhibitions have no leaders
    // worth comparing). The row is a mouse target; the "Preview" button inside it is the real,
    // keyboard-reachable control — the row can't be a button too, it holds the ticket link.
    const previewable = g.state === 'pre' && g.seasonType !== 1
    const expanded = previewable && preview === g.id
    const toggle = () => setPreview(expanded ? null : g.id)
    const label = `${g.seasonType === 1 ? 'Pre ' : g.seasonType === 3 ? '' : 'Wk '}${g.seasonType === 3 ? (g.note || 'Playoff') : g.week ?? ''}`
    const open = () => openable && setOpenGame({ id: g.id, label: `${g.home ? 'vs' : '@'} ${g.oppName} · ${fmtDay(g.date)}` })
    const rival = g.seasonType !== 1 && g.oppId !== TEAM_ID && DIVISION[g.oppId]
    const ticketHref = g.state === 'pre' && g.home && (TICKETS_OVERRIDE_URL || g.tickets?.href)
    // Home dates carry a green left edge — the Lambeau rhythm of the season at a glance (and an
    // open preview carries it down with the row it belongs to).
    const homeEdge = g.home ? `3px solid ${theme.green}` : undefined
    const row = (
      <div
        className={`game-card${live ? ' is-live' : ''}${openable || previewable ? ' is-open' : ''}`}
        onClick={openable ? open : previewable ? toggle : undefined}
        onKeyDown={(e) => { if (openable && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open() } }}
        role={openable ? 'button' : undefined}
        tabIndex={openable ? 0 : undefined}
        style={{
          display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', borderLeft: homeEdge,
          ...(expanded && { borderColor: theme.gold, borderLeft: homeEdge || `1px solid ${theme.gold}`, borderBottomLeftRadius: 0, borderBottomRightRadius: 0, transform: 'none' }),
        }}
      >
        <span style={{ fontFamily: theme.sans, fontSize: 10, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: live ? theme.goldText : theme.muted, width: 74, flexShrink: 0 }}>
          {label}
          {/* A game the league hasn't timed (Week 18) hasn't been dated either — ESPN's note
              says "1/9 or 1/10" while the feed carries one placeholder day. */}
          <span style={{ display: 'block', fontWeight: 400, marginTop: 2 }}>{g.timeValid || g.state !== 'pre' ? fmtDay(g.date) : 'Date TBD'}</span>
          {g.id === nextId && (
            <span style={{ display: 'inline-block', background: theme.gold, color: theme.green, borderRadius: 8, padding: '1px 7px', fontSize: 10, letterSpacing: '0.1em', marginTop: 3 }}>Next</span>
          )}
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flex: '1 1 150px', minWidth: 0 }}>
          <TeamLogo id={g.oppId} size={22} />
          <span style={{ fontFamily: theme.serif, fontSize: 17, color: theme.ink, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {g.home ? 'vs' : '@'} {g.oppName}
          </span>
          {rival && (
            <span style={{ fontFamily: theme.sans, fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: theme.green, border: `1px solid ${theme.green}`, borderRadius: 3, padding: '1px 5px', whiteSpace: 'nowrap', flexShrink: 0 }}>
              NFC North
            </span>
          )}
        </span>
        {final || live ? (
          <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: 10, marginLeft: 'auto' }}>
            {live && <span style={{ fontFamily: theme.sans, fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', color: theme.goldText }}>LIVE · {g.detail}</span>}
            <span style={{ fontFamily: theme.serif, fontSize: 19, color: g.tied ? theme.muted : g.won ? theme.green : final ? theme.red : theme.ink }}>
              {final && <span style={{ fontWeight: 700 }}>{g.tied ? 'T' : g.won ? 'W' : 'L'} </span>}
              <span style={{ color: g.won ? theme.green : theme.ink }}>{g.meScore}–{g.oppScore}</span>
              {g.ot && <span style={{ fontFamily: theme.sans, fontSize: 10, fontWeight: 700, letterSpacing: '0.06em', color: theme.muted, marginLeft: 5 }}>OT</span>}
            </span>
            {final && <span style={{ fontFamily: theme.sans, fontSize: 11, fontWeight: 700, color: theme.goldText }}>Box score →</span>}
          </span>
        ) : (
          <span style={{ fontFamily: theme.sans, fontSize: 12, color: theme.muted, marginLeft: 'auto', textAlign: 'right' }}>
            {g.timeValid ? fmtTime(g.date) : 'Time TBD'}{g.tv ? ` · ${g.tv}` : ''}
            <span style={{ display: 'block', fontSize: 11, marginTop: 1 }}>{g.home ? 'Lambeau Field' : g.venue}</span>
            {ticketHref && (
              <a href={ticketHref} target="_blank" rel="sponsored noopener noreferrer" className="link-hover"
                onClick={(e) => { e.stopPropagation(); track('Tickets Click', { week: g.week ?? 0 }) }}
                style={{ display: 'inline-block', marginTop: 0, padding: '6px 0 3px', fontFamily: theme.sans, fontSize: 11.5, fontWeight: 700, color: theme.green, textDecoration: 'none' }}>
                Tickets{g.tickets?.price ? ` from $${Math.round(g.tickets.price)}` : ''} →
              </a>
            )}
            {previewable && (
              <button type="button" aria-expanded={expanded} aria-controls={`preview-${g.id}`}
                onClick={(e) => { e.stopPropagation(); toggle() }}
                style={{ display: 'flex', alignItems: 'center', gap: 4, marginLeft: 'auto', marginTop: 0, background: 'transparent', border: 'none', padding: '7px 0 3px', cursor: 'pointer', fontFamily: theme.sans, fontSize: 11.5, fontWeight: 700, color: theme.goldText }}>
                {expanded ? 'Close preview' : 'Preview'}
                <svg width="9" height="9" viewBox="0 0 10 10" aria-hidden="true" style={{ transform: expanded ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s ease' }}>
                  <path d="M1.5 3.5 5 7l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            )}
          </span>
        )}
      </div>
    )
    if (!previewable) return <div key={g.id}>{row}</div>
    return (
      <div key={g.id}>
        {row}
        {expanded && (
          <div id={`preview-${g.id}`} style={{ border: `1px solid ${theme.gold}`, borderTop: 'none', borderLeft: homeEdge || `1px solid ${theme.gold}`, borderRadius: '0 0 6px 6px', background: '#fff', padding: '14px 14px 12px' }}>
            <GamePreview game={g} onBoxScore={(id, label) => setOpenGame({ id, label })} />
          </div>
        )}
      </div>
    )
  }

  const renderBye = (week) => (
    <div key="bye" className="game-card" style={{ display: 'flex', alignItems: 'center', gap: 12, background: theme.wash }}>
      <span style={{ fontFamily: theme.sans, fontSize: 10, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: theme.muted, width: 74 }}>Wk {week}</span>
      <span style={{ fontFamily: theme.serif, fontStyle: 'italic', fontSize: 15, color: theme.muted }}>Bye week — feet up.</span>
    </div>
  )

  return (
    <>
      {notes.length > 0 && (
        <div style={{ fontFamily: theme.serif, fontStyle: 'italic', fontSize: 14.5, color: theme.muted, marginBottom: 12 }}>
          {notes.join(' · ')}
        </div>
      )}
      {/* The rest of the schedule into the reader's own calendar (calendar.js). A one-time file,
          and it says so: a flexed kickoff won't move an entry that's already on a phone. */}
      {calendarGames.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px 12px', marginBottom: 14 }}>
          <button type="button" className="link-hover"
            onClick={() => { if (downloadCalendar(calendarGames, 'schedule')) { setCalSaved(true); setTimeout(() => setCalSaved(false), 2500) } }}
            style={{ cursor: 'pointer', background: theme.green, color: '#fff', border: 'none', borderRadius: 18, padding: '8px 15px', fontFamily: theme.sans, fontSize: 12.5, fontWeight: 700 }}>
            {calSaved ? 'Calendar file saved' : `Add ${calendarGames.length === 1 ? 'the next game' : `the next ${calendarGames.length} games`} to your calendar`}
          </button>
          <span style={{ fontFamily: theme.sans, fontSize: 11, color: theme.muted }}>
            Kickoff, channel and stadium for each. A one-time file — a later time change won’t update it.
          </span>
        </div>
      )}
      {/* The green left edge is the one data-encoding border on the page — say what it means. */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontFamily: theme.sans, fontSize: 11, color: theme.muted, marginBottom: 10 }}>
        <span aria-hidden="true" style={{ width: 3, height: 14, borderRadius: 1, background: theme.green, flexShrink: 0 }} />
        Green edge = home game at Lambeau Field
      </div>
      {groups.map((grp) => (
        <div key={grp.key} style={{ marginBottom: 18 }}>
          {grp.label && (
            <div style={{ fontFamily: theme.sans, fontSize: 11, letterSpacing: '0.14em', textTransform: 'uppercase', color: theme.goldText, fontWeight: 700, margin: '6px 0 10px' }}>
              {grp.label}
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {grp.key === 2 && folded.length > 0 && (
              <button type="button" onClick={() => setShowPlayed((v) => !v)} aria-expanded={showPlayed} className="link-hover"
                style={{ alignSelf: 'flex-start', cursor: 'pointer', background: 'transparent', border: `1px solid ${theme.rule}`, borderRadius: 18, padding: '8px 14px', fontFamily: theme.sans, fontSize: 12.5, fontWeight: 700, color: theme.green }}>
                {showPlayed ? 'Hide earlier results' : `Show the ${folded.length} earlier results (${foldedRecord})`}
              </button>
            )}
            {grp.games.flatMap((g) => {
              if (grp.key === 2 && !showPlayed && folded.includes(g)) return []
              const rows = []
              if (grp.key === 2 && data.byeWeek && g.week === data.byeWeek + 1) rows.push(renderBye(data.byeWeek))
              rows.push(renderRow(g))
              return rows
            })}
          </div>
        </div>
      ))}
      {openGame && <BoxScore eventId={openGame.id} dateLabel={openGame.label} onClose={() => setOpenGame(null)} />}
    </>
  )
}
