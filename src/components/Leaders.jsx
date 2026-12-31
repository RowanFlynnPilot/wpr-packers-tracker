import { useEffect, useState } from 'react'
import { theme } from '../theme.js'
import { headshot, SEASON } from '../config.js'
import { fetchTeamLeaders, fetchLeagueLeaders, fetchAthleteSeasonStatsMany } from '../api.js'
import { Loading, ErrorState } from './Status.jsx'
import { openPlayerCard } from './PlayerCard.jsx'

// Team statistical leaders, offense and defense, with NFL top-5 rank chips. One leaders fetch
// (resolved through the roster) + one league-wide fetch for the chips. Before Week 1 these are
// last season's final leaders, labeled.

const ord = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]) }
const CAT_SHORT = {
  passingYards: 'passing', rushingYards: 'rushing', receivingYards: 'receiving',
  totalTackles: 'tackles', sacks: 'sacks', interceptions: 'INTs',
  passingTouchdowns: 'pass TD', rushingTouchdowns: 'rush TD', receivingTouchdowns: 'rec TD',
  receptions: 'catches', quarterbackRating: 'rating', totalPoints: 'scoring',
}
// A player's NFL top-5 rank chip. On a board (`only` = the board's category) it shows THAT
// category's rank or nothing: the player's best rank anywhere put "4th in the NFL · passing"
// under Jordan Love on the RUSHING board (Oct 2026). The spotlight, with no board, takes the best.
function rankNote(league, id, only) {
  if (!league) return null
  let best = null
  Object.entries(league).forEach(([cat, byId]) => {
    if (only && cat !== only) return
    const rank = byId[id]
    if (rank && rank <= 5 && CAT_SHORT[cat] && (!best || rank < best.rank)) best = { rank, cat }
  })
  if (!best) return null
  const label = CAT_SHORT[best.cat]
  return best.rank === 1 ? `Leads the NFL · ${label}` : `${ord(best.rank)} in the NFL · ${label}`
}

// The supporting line under each board row — the stats that give the headline number its shape
// (a back's yards mean more next to his per-carry average). Keyed by the board's leader
// category, and each pick names a season-stat key (`category.stat`); zeros stay only where zero
// IS the story (TD, INT).
const DETAILS = {
  passingYards: [['passing.passingTouchdowns', 'TD'], ['passing.interceptions', 'INT'], ['passing.completionPct', 'cmp%']],
  rushingYards: [['rushing.rushingTouchdowns', 'TD'], ['rushing.yardsPerRushAttempt', 'yds/carry'], ['rushing.rushingAttempts', 'carries']],
  receivingYards: [['receiving.receivingTouchdowns', 'TD'], ['receiving.receptions', 'catches'], ['receiving.yardsPerReception', 'yds/catch']],
  totalTackles: [['defensive.soloTackles', 'solo'], ['defensive.sacks', 'sacks'], ['defensive.passesDefended', 'passes def.']],
  sacks: [['defensive.totalTackles', 'tackles'], ['defensive.stuffs', 'TFL'], ['general.fumblesForced', 'FF']],
  interceptions: [['defensive.passesDefended', 'passes def.'], ['defensiveInterceptions.interceptionTouchdowns', 'pick-six'], ['defensive.totalTackles', 'tackles']],
}
const KEEP_ZERO = new Set(['TD', 'INT'])
// Units that read wrong at exactly one — "1 sacks" is a typo in print.
const SINGULAR = { carries: 'carry', catches: 'catch', sacks: 'sack', 'passes def.': 'pass def.', tackles: 'tackle' }
function detailLine(stats, picks) {
  if (!stats || !picks) return null
  const parts = []
  for (const [key, short] of picks) {
    const v = stats[key]
    if (v == null || v === '') continue
    // A non-numeric value is the feed's placeholder, never a stat — "- TD" is not a line.
    const n = parseFloat(String(v).replace(/,/g, ''))
    if (!Number.isFinite(n)) continue
    if (!n && !KEEP_ZERO.has(short)) continue
    parts.push(`${v} ${n === 1 ? SINGULAR[short] || short : short}`)
  }
  return parts.length ? parts.join(' · ') : null
}

// "Player to watch" spotlight above the tables: the passing leader and the tackles leader.
function Spotlight({ qb, def, league }) {
  // A render function (focusable rows must not be components declared in render — each
  // re-render would remount them and drop keyboard focus).
  const item = (p, role) => {
    if (!p?.name) return null
    const note = rankNote(league, p.id)
    return (
      <div key={role} role="button" tabIndex={0} onClick={() => openPlayerCard(p.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPlayerCard(p.id) } }}
        style={{ display: 'flex', alignItems: 'center', gap: 14, flex: '1 1 240px', cursor: 'pointer' }}>
        <img src={headshot(p.id, 64)} alt="" width={64} height={64} loading="lazy" decoding="async" style={{ borderRadius: '50%', background: '#fff', objectFit: 'cover', flexShrink: 0, boxShadow: `0 0 0 2px ${theme.gold}` }} onError={(e) => { e.currentTarget.style.visibility = 'hidden' }} />
        <div style={{ minWidth: 0 }}>
          <div style={{ fontFamily: theme.sans, fontSize: 10, letterSpacing: '0.12em', textTransform: 'uppercase', color: theme.goldText, fontWeight: 700 }}>{role}</div>
          <div style={{ fontFamily: theme.serif, fontSize: 19, color: theme.ink }}>{p.name}</div>
          <div style={{ fontFamily: theme.sans, fontSize: 12, color: theme.muted, marginTop: 1 }}>
            {[p.pos && `${p.pos}${p.jersey ? ` #${p.jersey}` : ''}`, p.display].filter(Boolean).join(' · ')}
          </div>
          {note && <div style={{ fontFamily: theme.sans, fontSize: 10, fontWeight: 700, letterSpacing: '0.04em', color: theme.goldText, marginTop: 2 }}>{note}</div>}
        </div>
      </div>
    )
  }
  if (!qb?.name && !def?.name) return null
  return (
    <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', border: `1px solid ${theme.rule}`, borderTop: `3px solid ${theme.gold}`, borderRadius: 8, padding: '16px 18px', marginBottom: 26, background: theme.wash }}>
      {item(qb, 'Running the offense')}
      {item(def, 'Anchoring the defense')}
    </div>
  )
}

// One leader board. The top player reads as the headline — bigger headshot, gold ring, bold
// value — and every row carries a proportional bar so the gaps are visible at a glance, not
// just legible in the numbers.
function LeaderTable({ title, rows, league, seasonStats, picks, cat }) {
  if (!rows?.length) return null
  const max = Math.max(...rows.map((r) => r.value || 0)) || 1
  return (
    // The boards flow down newspaper columns (see .stat-boards), so a board must never be split
    // across the break — a headline in one column and its rows in the next is unreadable.
    <div style={{ breakInside: 'avoid', marginBottom: 30 }}>
      <div style={{ fontFamily: theme.sans, fontSize: 11, letterSpacing: '0.12em', textTransform: 'uppercase', color: theme.goldText, marginBottom: 10, fontWeight: 700 }}>{title}</div>
      {rows.map((r, i) => {
        const note = rankNote(league, r.id, cat)
        const detail = detailLine(seasonStats?.[r.id], picks)
        const lead = i === 0
        return (
          <div key={r.id} className="hover-row" onClick={() => openPlayerCard(r.id)} role="button" tabIndex={0}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPlayerCard(r.id) } }}
            style={{ display: 'flex', alignItems: 'center', gap: 10, padding: lead ? '9px 6px' : '7px 6px', borderTop: i ? `1px solid ${theme.rule}` : 'none', cursor: 'pointer' }}>
            <img src={headshot(r.id, lead ? 40 : 30)} alt="" width={lead ? 40 : 30} height={lead ? 40 : 30} loading="lazy" decoding="async"
              style={{ borderRadius: '50%', background: theme.wash, objectFit: 'cover', flexShrink: 0, boxShadow: lead ? `0 0 0 2px ${theme.gold}` : undefined }}
              onError={(e) => { e.currentTarget.style.visibility = 'hidden' }} />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
                <span style={{ minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  <span style={{ fontFamily: theme.serif, fontSize: lead ? 16 : 15, fontWeight: lead ? 700 : 400, color: theme.ink }}>{r.name || 'Unknown'}</span>
                  {r.pos && <span style={{ fontFamily: theme.sans, fontSize: 11, color: theme.muted }}> · {r.pos}</span>}
                </span>
                <span style={{ fontFamily: theme.sans, fontSize: lead ? 14 : 12.5, fontWeight: lead ? 700 : 400, color: theme.ink, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{r.display}</span>
              </div>
              <div style={{ height: 3, borderRadius: 2, background: theme.wash, marginTop: 5, overflow: 'hidden' }}>
                <div style={{ width: `${Math.max(2, (r.value / max) * 100)}%`, height: '100%', borderRadius: 2, background: theme.green }} />
              </div>
              {detail && <div style={{ fontFamily: theme.sans, fontSize: 11, color: theme.muted, marginTop: 3 }}>{detail}</div>}
              {note && <div style={{ fontFamily: theme.sans, fontSize: 10, fontWeight: 700, letterSpacing: '0.04em', color: theme.goldText, marginTop: 2, whiteSpace: 'nowrap' }}>{note}</div>}
            </div>
          </div>
        )
      })}
    </div>
  )
}

// `side` selects which unit to show: 'offense' or 'defense'.
const BOARD_CATS = {
  offense: ['passingLeader', 'passingYards', 'rushingYards', 'receivingYards'],
  defense: ['totalTackles', 'sacks', 'interceptions'],
}

export default function Leaders({ side }) {
  const [data, setData] = useState(null)
  const [league, setLeague] = useState(null)
  const [seasonStats, setSeasonStats] = useState(null) // id → season stats, for the per-row detail lines
  const [error, setError] = useState(false)

  useEffect(() => {
    fetchTeamLeaders().then(setData).catch(() => setError(true))
    fetchLeagueLeaders().then(setLeague).catch(() => {})
  }, [])

  // One small stats read per boarded player (pooled in the API layer, cached + shared with the
  // player cards), pinned to the SAME season the board describes, so each row can carry its
  // supporting stats. Fail-soft per player — a miss just means no line.
  useEffect(() => {
    if (!data) return
    let alive = true
    // Only the players THIS board lists: it used to read every category's five on both sides
    // of the ball (45 reads to open the tab, most for rows nobody was shown).
    const ids = [...new Set(BOARD_CATS[side].flatMap((cat) => (data.categories[cat] || []).filter((l) => l.value > 0).slice(0, 5)).map((l) => l.id).filter(Boolean))]
    fetchAthleteSeasonStatsMany(ids, data.season).then((map) => { if (alive) setSeasonStats(map) }).catch(() => {})
    return () => { alive = false }
  }, [data, side])

  if (error) return <ErrorState />
  if (!data) return <Loading />

  const c = data.categories
  // A leader board lists people who DID the thing: ESPN's top-five pads thin early-season
  // categories with zeros (Jordan Love, 0 rushing yards on one kneel-down, as the #4 rusher).
  const top = (cat, n) => (c[cat] || []).filter((l) => l.name && l.value > 0).slice(0, n)
  const offense = side === 'offense'

  const tables = offense
    ? [
        // Quarterbacks only: one trick-play throw put a receiver on the board under the starter.
        ['Passing yards', top('passingYards', 5).filter((l) => l.pos === 'QB').slice(0, 3), 'passingYards'],
        ['Rushing yards', top('rushingYards', 5), 'rushingYards'],
        ['Receiving yards', top('receivingYards', 5), 'receivingYards'],
      ]
    : [
        ['Tackles', top('totalTackles', 5), 'totalTackles'],
        ['Sacks', top('sacks', 5), 'sacks'],
        ['Interceptions', top('interceptions', 4), 'interceptions'],
      ]

  if (!tables.some(([, rows]) => rows.length)) {
    return <div style={{ fontFamily: theme.sans, fontSize: 14, color: theme.muted }}>Leaders appear once the season has stats.</div>
  }

  return (
    <div>
      <Spotlight
        league={league}
        qb={offense
          ? top('passingLeader', 1)[0]
            // The passingYards fallback's display is a bare number — give it its unit, same
            // treatment as the tackles line below.
            || (() => { const t = top('passingYards', 1)[0]; return t && { ...t, display: `${t.display} pass yds` } })()
          : null}
        def={offense ? null : (() => { const t = top('totalTackles', 1)[0]; return t && { ...t, display: `${t.display} tackles` } })()}
      />
      {/* Newspaper columns, not a grid: the boards are uneven (three passers, five receivers),
          and a grid row sizes to its tallest cell — which left a hole under the short board and
          an empty half-page beside the third. Columns balance the flow instead. */}
      <div className="stat-boards">
        {tables.map(([title, rows, cat]) => <LeaderTable key={title} title={title} rows={rows} league={league} seasonStats={seasonStats} picks={DETAILS[cat]} cat={cat} />)}
      </div>
      {data.season < SEASON && (
        <div style={{ fontFamily: theme.sans, fontSize: 11, color: theme.muted, marginTop: 16 }}>
          Final {data.season} leaders — the new season's numbers take over after Week 1.
        </div>
      )}
    </div>
  )
}
