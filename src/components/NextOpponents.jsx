import { useEffect, useState } from 'react'
import { theme } from '../theme.js'
import { TEAM_ID, SEASON, DIVISION, DIVISION_NAME, GAMES_IN_SEASON, NEXT_OPPONENTS, TEAM_NAMES } from '../config.js'
import { fetchSeasonGames } from '../api.js'
import { useIsNarrow } from '../useIsNarrow.js'
import Section from './Section.jsx'
import TeamLogo from './TeamLogo.jsx'

const ord = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]) }
// When this section starts showing: the last few weeks, when next year is already a question.
const WEEKS_OUT = 3

// "The 2027 opponents" — who the Packers play next season and where. Fourteen of the seventeen
// are fixed years ahead by the league's rotation (config NEXT_OPPONENTS, set by hand once a
// year); the other three are the clubs that finish in the same place as the Packers in three
// other divisions, read here from the standings: "as it stands" until every team involved has
// played its seventeen, final after. Dates come with the schedule release in May. Shown from the
// last three weeks of the season until config's SEASON moves on. Fail-soft, owns its Section.
export default function NextOpponents({ bundle }) {
  const narrow = useIsNarrow()
  const [left, setLeft] = useState(null) // regular-season games still to play

  useEffect(() => {
    let alive = true
    fetchSeasonGames()
      .then(({ games }) => { if (alive) setLeft(games.filter((g) => g.seasonType === 2 && g.state !== 'post').length) })
      .catch(() => {})
    return () => { alive = false }
  }, [])

  const next = NEXT_OPPONENTS
  if (!next || next.season !== SEASON + 1 || bundle?.season !== SEASON || left === null || left > WEEKS_OUT) return null
  const bySeed = (ids) => bundle.league.filter((t) => ids.includes(t.id)).sort((a, b) => (a.seed ?? 99) - (b.seed ?? 99))
  const north = bySeed(Object.keys(DIVISION).map(Number))
  const place = north.findIndex((t) => t.id === TEAM_ID) + 1
  if (!place) return null
  const played = (t) => t.wins + t.losses + t.ties >= GAMES_IN_SEASON
  const placed = next.placed.map((p) => {
    const div = bySeed(p.ids)
    return { ...p, team: div[place - 1], settled: north.every(played) && div.every(played) }
  })
  if (placed.some((p) => !p.team)) return null
  const settled = placed.every((p) => p.settled)

  const fixed = (id) => (
    <div key={id} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '6px 0', borderBottom: `1px solid ${theme.rule}` }}>
      <TeamLogo id={id} size={24} />
      <span style={{ fontFamily: theme.serif, fontSize: 16, color: theme.ink }}>{TEAM_NAMES[id]}</span>
      {DIVISION[id] && <span style={{ fontFamily: theme.sans, fontSize: 10.5, color: theme.muted, marginLeft: 'auto' }}>Division</span>}
    </div>
  )
  const byPlace = (p) => (
    <div key={p.label} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '6px 0', borderBottom: `1px solid ${theme.rule}` }}>
      <TeamLogo id={p.team.id} size={24} />
      <span style={{ minWidth: 0 }}>
        <span style={{ display: 'block', fontFamily: theme.serif, fontSize: 16, color: theme.ink }}>
          {p.team.name}{!p.settled && <span style={{ color: theme.goldText }}> *</span>}
        </span>
        <span style={{ display: 'block', fontFamily: theme.sans, fontSize: 10.5, color: theme.muted, lineHeight: 1.3 }}>
          {ord(place)} in the {p.label}{p.settled ? '' : ', as it stands'}
        </span>
      </span>
    </div>
  )
  const column = (title, home) => (
    <div>
      <div style={{ fontFamily: theme.sans, fontSize: 11, letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 700, color: theme.green, padding: '0 0 6px', borderBottom: `2px solid ${theme.green}` }}>
        {title} <span style={{ color: theme.muted, fontWeight: 400 }}>· {(home ? next.home : next.away).length + placed.filter((p) => p.home === home).length}</span>
      </div>
      {(home ? next.home : next.away).map(fixed)}
      {placed.filter((p) => p.home === home).map(byPlace)}
    </div>
  )

  return (
    <Section kicker="Looking ahead" title={`The ${next.season} opponents`}>
      <p style={{ fontFamily: theme.serif, fontSize: narrow ? 15.5 : 17, color: theme.ink, lineHeight: 1.45, margin: '-6px 0 14px', maxWidth: 640, textWrap: 'pretty' }}>
        {settled
          ? `All seventeen are set. The Packers finished ${ord(place)} in the ${DIVISION_NAME}, which decided the last three.`
          : `Fourteen are already set. The other three are the teams that finish ${ord(place)} in their divisions, where the Packers sit in the ${DIVISION_NAME} today.`}
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: narrow ? 14 : 28 }}>
        {column('At Lambeau', true)}
        {column('On the road', false)}
      </div>
      <div style={{ fontFamily: theme.sans, fontSize: 10.5, color: theme.muted, marginTop: 10, lineHeight: 1.45 }}>
        {!settled && <><span style={{ color: theme.goldText, fontWeight: 700 }}>*</span> Changes if the standings do. </>}
        Opponents follow the NFL’s scheduling rotation. Dates, times and any game moved abroad come with the schedule release in May.
      </div>
    </Section>
  )
}
