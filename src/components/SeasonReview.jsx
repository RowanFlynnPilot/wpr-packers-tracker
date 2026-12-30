import { useState } from 'react'
import { theme } from '../theme.js'
import { shareStatCard } from '../share-card.js'
import { TEAM_ID, SEASON, DIVISION_NAME, CONFERENCE, SPONSORS, TEAM_NAMES } from '../config.js'
import { useIsNarrow } from '../useIsNarrow.js'
import Sponsor from './Sponsor.jsx'
import TeamLogo from './TeamLogo.jsx'

// The top of the Season tab once the season is over (App.jsx phase `done`): the year in one
// card instead of the last game's final sitting there until May. The record, where it left
// them, every game as a win/loss square in order, the best win and the worst loss, and two
// doors to what's still worth opening. Everything comes from the schedule and standings the
// page already holds. It keeps the title sponsor's credit, like the game hero it stands in for.
const ord = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]) }

export default function SeasonReview({ bundle, games, onOpen }) {
  const narrow = useIsNarrow()
  const [shared, setShared] = useState(false)
  const me = bundle?.league.find((r) => r.id === TEAM_ID)
  const played = (games || []).filter((g) => g.seasonType !== 1 && g.state === 'post')
  if (!me || !played.length) return null

  const regular = played.filter((g) => g.seasonType === 2)
  const playoffs = played.filter((g) => g.seasonType === 3)
  const last = played[played.length - 1]
  const rank = bundle.standings.findIndex((t) => t.id === TEAM_ID) + 1
  const record = `${me.wins}–${me.losses}${me.ties ? `–${me.ties}` : ''}`
  // How it ended, from the last game: a playoff run names its round; otherwise the regular
  // season was the whole story.
  const champs = playoffs.length && last.won && /super bowl/i.test(last.note || '')
  const ending = champs ? 'Super Bowl champions'
    : playoffs.length ? `Season ended in the ${last.note || 'playoffs'}`
      : 'Missed the playoffs'
  const place = rank === 1 ? `${DIVISION_NAME} champions` : `${ord(rank)} in the ${DIVISION_NAME}`

  const margin = (g) => g.meScore - g.oppScore
  const wins = regular.filter((g) => g.won), losses = regular.filter((g) => g.won === false && !g.tied)
  const best = wins.length ? wins.reduce((a, b) => (margin(b) > margin(a) ? b : a)) : null
  const worst = losses.length ? losses.reduce((a, b) => (margin(b) < margin(a) ? b : a)) : null
  const describe = (g) => g.won
    ? `${g.meScore}–${g.oppScore} ${g.home ? 'over' : 'at'} the ${TEAM_NAMES[g.oppId] || g.oppName}, Week ${g.week}`
    : `${g.oppScore}–${g.meScore} ${g.home ? 'to' : 'at'} the ${TEAM_NAMES[g.oppId] || g.oppName}, Week ${g.week}`

  const figures = [
    ['At Lambeau', me.homeRecord],
    ['On the road', me.roadRecord],
    ['In the division', me.divRecord],
    ['Point difference', `${me.pointDiff > 0 ? '+' : ''}${me.pointDiff}`],
    [`${CONFERENCE} finish`, me.seed ? ord(me.seed) : '—'],
    ['NFL scoring rank', bundle.ranks?.pointsFor ? ord(bundle.ranks.pointsFor.rank) : '—'],
  ].filter(([, v]) => v && v !== '0–0')

  // The season as one image to post: the record, a W or L per game in order (wins outlined in
  // gold), four figures and the best win — the stat card the Pulse uses, title sponsor included.
  const share = async () => {
    const ok = await shareStatCard({
      card: 'season',
      kicker: `The ${SEASON} season · ${champs ? 'Super Bowl champions' : place}`,
      headline: `The Packers finish ${record}`,
      dense: true,
      chips: [...regular, ...playoffs].map((g) => ({ text: g.tied ? 'T' : g.won ? 'W' : 'L', accent: !!g.won })),
      stats: figures.slice(0, 4).map(([label, value]) => ({ value, label })),
      footnote: best ? `Biggest win: ${describe(best)}` : ending,
    })
    if (ok) { setShared(true); setTimeout(() => setShared(false), 2500) }
  }

  const square = (g) => {
    const color = g.tied ? theme.gold : g.won ? theme.green : theme.red
    return (
      <span key={g.id} title={`Week ${g.week}: ${g.won ? 'W' : g.tied ? 'T' : 'L'} ${g.meScore}–${g.oppScore} ${g.home ? 'vs' : 'at'} ${TEAM_NAMES[g.oppId] || g.oppName}`}
        style={{ width: narrow ? 15 : 20, height: narrow ? 15 : 20, borderRadius: 3, background: color, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontFamily: theme.sans, fontSize: 10, fontWeight: 700, color: g.tied ? theme.green : '#fff' }}>
        {narrow ? '' : g.tied ? 'T' : g.won ? 'W' : 'L'}
      </span>
    )
  }
  const btn = (label, tab) => (
    <button type="button" onClick={() => onOpen(tab)} className="link-hover"
      style={{ cursor: 'pointer', background: 'transparent', border: `1px solid ${theme.green}`, color: theme.green, borderRadius: 18, padding: '8px 15px', fontFamily: theme.sans, fontSize: 12.5, fontWeight: 700 }}>
      {label}
    </button>
  )

  return (
    <div style={{ marginTop: 22, border: `1px solid ${theme.rule}`, borderTop: `4px solid ${theme.gold}`, borderRadius: 10, background: theme.wash, padding: narrow ? '24px 14px 22px' : '30px 24px 26px', textAlign: 'center' }}>
      <div style={{ fontFamily: theme.sans, fontSize: 12, letterSpacing: '0.2em', textTransform: 'uppercase', color: theme.muted, fontWeight: 700 }}>The {SEASON} season · final</div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: narrow ? 14 : 20, margin: '16px 0 6px' }}>
        <TeamLogo id={TEAM_ID} size={narrow ? 54 : 72} loading="eager" />
        <div style={{ fontFamily: theme.serif, fontSize: narrow ? 52 : 68, lineHeight: 1, color: theme.ink }}>{record}</div>
      </div>
      <div style={{ fontFamily: theme.serif, fontSize: narrow ? 18 : 21, color: champs ? theme.green : theme.ink, textWrap: 'balance' }}>
        {place}{narrow ? <br /> : ' · '}{ending}
      </div>

      {/* The year, game by game: one square a game, in order. */}
      <div style={{ margin: '18px auto 4px', maxWidth: 460 }}>
        <div aria-label={`Results in order: ${regular.map((g) => (g.tied ? 'tie' : g.won ? 'win' : 'loss')).join(', ')}`} role="img"
          style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: narrow ? 3 : 4 }}>
          {regular.map(square)}
          {playoffs.length > 0 && <span aria-hidden="true" style={{ width: 1, background: theme.muted, margin: '0 4px' }} />}
          {playoffs.map(square)}
        </div>
        <div style={{ fontFamily: theme.sans, fontSize: 11, color: theme.muted, marginTop: 6 }}>
          Week 1 to Week {regular[regular.length - 1]?.week}{playoffs.length ? ', then the playoffs' : ''} · green a win, red a loss
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${narrow ? 3 : figures.length}, minmax(0, 1fr))`, gap: '12px 8px', maxWidth: 620, margin: '16px auto 0', borderTop: `2px solid ${theme.green}`, borderBottom: `1px solid ${theme.rule}`, padding: '12px 0' }}>
        {figures.map(([label, value]) => (
          <div key={label}>
            <div style={{ fontFamily: theme.serif, fontSize: narrow ? 20 : 23, color: theme.ink, lineHeight: 1.1 }}>{value}</div>
            <div style={{ fontFamily: theme.sans, fontSize: 10.5, letterSpacing: '0.06em', textTransform: 'uppercase', color: theme.muted, marginTop: 3 }}>{label}</div>
          </div>
        ))}
      </div>

      {(best || worst) && (
        <div style={{ fontFamily: theme.sans, fontSize: 13, color: theme.ink, lineHeight: 1.6, margin: '14px auto 0', maxWidth: 520 }}>
          {best && <div><strong style={{ color: theme.green }}>Biggest win:</strong> {describe(best)}</div>}
          {worst && <div><strong style={{ color: theme.red }}>Heaviest loss:</strong> {describe(worst)}</div>}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 10, margin: '18px 0 12px' }}>
        {btn('The season’s leaders', 'leaders')}
        {btn('Relive any game', 'film')}
        {btn('Every result', 'schedule')}
      </div>
      <button type="button" onClick={share} className="link-hover"
        style={{ cursor: 'pointer', background: theme.green, color: '#fff', border: 'none', borderRadius: 18, padding: '9px 18px', fontFamily: theme.sans, fontSize: 13, fontWeight: 700, marginBottom: 14 }}>
        {shared ? 'Card saved' : 'Share the season as a card'}
      </button>
      <div style={{ fontFamily: theme.sans, fontSize: 12, color: theme.muted, marginBottom: 14 }}>
        The tracker goes live again when next season’s schedule is out.
      </div>
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <Sponsor sponsor={SPONSORS.header} variant="light" compact slot="hero" />
      </div>
    </div>
  )
}
