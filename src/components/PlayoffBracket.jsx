import { useEffect, useState } from 'react'
import { theme } from '../theme.js'
import { TEAM_ID, SEASON } from '../config.js'
import { fetchPlayoffs } from '../api.js'
import { useIsNarrow } from '../useIsNarrow.js'
import Section from './Section.jsx'
import TeamLogo from './TeamLogo.jsx'

const fmtDay = (iso) => new Date(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
const fmtTime = (iso) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

// "The NFL playoffs" — every postseason game, a round at a time: wild card, divisional, the
// conference championships, the Super Bowl. It appears once the league has put real teams in
// the wild-card games (the night Week 18 ends) and stays through the Super Bowl, whether or not
// the Packers are in it — the race tab's other sections all go quiet in January without it.
// A round rail rather than a drawn tree: thirteen games in a tree don't fit a phone. Seeds are
// the standings' own (`playoffSeed`); the postseason feed doesn't carry them. Fail-soft and
// owns its Section: nothing renders until there is a bracket.
export default function PlayoffBracket({ bundle }) {
  const narrow = useIsNarrow()
  const [rounds, setRounds] = useState(null)
  const [picked, setPicked] = useState(null)

  useEffect(() => {
    let alive = true, timer
    const run = async () => {
      let next = 300000
      try {
        const r = await fetchPlayoffs()
        if (!alive) return
        setRounds(r)
        if (r?.some((x) => x.games.some((g) => g.state === 'in'))) next = 60000
      } catch { /* stays as it was; tries again on the next tick */ }
      timer = setTimeout(() => { if (alive) run() }, next)
    }
    run()
    return () => { alive = false; clearTimeout(timer) }
  }, [])

  if (!rounds) return null
  // The round to open on: the first one still being played, else the last one with teams in it.
  const set = (r) => r.games.some((g) => g.home.id > 0 || g.away.id > 0)
  const current = rounds.find((r) => set(r) && r.games.some((g) => g.state !== 'post')) || [...rounds].reverse().find(set) || rounds[0]
  const round = rounds.find((r) => r.key === picked) || current
  const seeds = {}
  if (bundle?.season === SEASON) bundle.league.forEach((t) => { if (t.seed && t.seed <= 7) seeds[t.id] = t.seed })
  const champ = (() => {
    const sb = rounds[rounds.length - 1].games[0]
    return sb?.state === 'post' && sb.winnerId ? (sb.home.id === sb.winnerId ? sb.home : sb.away) : null
  })()
  const packersIn = rounds.some((r) => r.games.some((g) => g.home.id === TEAM_ID || g.away.id === TEAM_ID))

  const side = (g, t) => {
    const tbd = !(t.id > 0)
    const lost = g.state === 'post' && g.winnerId && g.winnerId !== t.id
    const mine = t.id === TEAM_ID
    return (
      <div style={{ display: 'grid', gridTemplateColumns: '14px 22px minmax(0, 1fr) auto', alignItems: 'center', columnGap: 8, padding: '5px 0', opacity: lost ? 0.55 : 1 }}>
        <span style={{ fontFamily: theme.sans, fontSize: 11, fontWeight: 700, color: theme.muted, textAlign: 'right' }}>{seeds[t.id] || ''}</span>
        {tbd ? <span /> : <TeamLogo id={t.id} size={22} />}
        <span style={{ fontFamily: theme.serif, fontSize: 15.5, color: tbd ? theme.muted : mine ? theme.green : theme.ink, fontWeight: mine || (g.state === 'post' && !lost) ? 700 : 400, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {tbd ? 'To be decided' : t.name}
        </span>
        <span style={{ fontFamily: theme.serif, fontSize: 17, color: theme.ink, fontWeight: g.state === 'post' && !lost ? 700 : 400 }}>{t.score ?? ''}</span>
      </div>
    )
  }
  const when = (g) => {
    if (g.state === 'in') return <span style={{ color: theme.red, fontWeight: 700 }}>Live · {g.detail}</span>
    if (g.state === 'post') return 'Final'
    // A game with no teams yet has no real kickoff either — the feed's time is a placeholder.
    if (!(g.home.id > 0 && g.away.id > 0)) return fmtDay(g.date)
    return `${fmtDay(g.date)} · ${fmtTime(g.date)}${g.tv ? ` · ${g.tv}` : ''}`
  }
  const card = (g) => {
    const ours = g.home.id === TEAM_ID || g.away.id === TEAM_ID
    return (
      <div key={g.id} style={{ background: '#fff', border: `1px solid ${theme.rule}`, borderTop: ours ? `3px solid ${theme.gold}` : `1px solid ${theme.rule}`, borderRadius: 6, padding: '8px 12px 6px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontFamily: theme.sans, fontSize: 10.5, letterSpacing: '0.08em', textTransform: 'uppercase', color: theme.muted, fontWeight: 700, marginBottom: 2 }}>
          <span style={{ color: ours ? theme.goldText : theme.muted }}>{g.conf || 'Super Bowl'}</span>
          <span style={{ letterSpacing: '0.02em', textTransform: 'none', fontWeight: 400, fontSize: 11.5, textAlign: 'right' }}>{when(g)}</span>
        </div>
        {side(g, g.away)}
        <div style={{ borderTop: `1px solid ${theme.rule}` }}>{side(g, g.home)}</div>
      </div>
    )
  }

  return (
    <Section kicker={`The ${SEASON} postseason`} title="The NFL playoffs">
      <p style={{ fontFamily: theme.serif, fontSize: narrow ? 15.5 : 17, color: theme.ink, lineHeight: 1.45, margin: '-6px 0 14px', maxWidth: 640, textWrap: 'pretty' }}>
        {champ ? `The ${champ.name} are Super Bowl champions.`
          : packersIn ? 'The Packers are in. Their games wear the gold bar.'
            : 'Fourteen teams, four rounds. The home team is listed second.'}
      </p>
      <div role="tablist" aria-label="Playoff round" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
        {rounds.map((r) => {
          const on = r.key === round.key
          return (
            <button key={r.key} type="button" role="tab" aria-selected={on} onClick={() => setPicked(r.key)}
              style={{ cursor: 'pointer', fontFamily: theme.sans, fontSize: 12.5, fontWeight: 700, padding: '7px 13px', borderRadius: 16, border: `1px solid ${on ? theme.green : theme.rule}`, background: on ? theme.green : '#fff', color: on ? '#fff' : theme.ink }}>
              {narrow ? r.short : r.label}
            </button>
          )
        })}
      </div>
      {round.games.length
        ? <div style={{ display: 'grid', gridTemplateColumns: narrow ? '1fr' : '1fr 1fr', gap: 10 }}>{round.games.map(card)}</div>
        : <div style={{ fontFamily: theme.sans, fontSize: 13, color: theme.muted }}>Not on the schedule yet.</div>}
      <div style={{ fontFamily: theme.sans, fontSize: 10.5, color: theme.muted, marginTop: 10 }}>
        Schedule and scores from ESPN; seeds from the final standings. Kickoffs in your local time.
      </div>
    </Section>
  )
}
