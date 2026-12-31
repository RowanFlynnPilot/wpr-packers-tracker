import { useEffect, useState } from 'react'
import { theme } from '../theme.js'
import { SEASON, TEAM_NAMES } from '../config.js'
import { fetchPlayoffs, fetchWisconsinTies } from '../api.js'
import { useIsNarrow } from '../useIsNarrow.js'
import Section from './Section.jsx'
import TeamLogo from './TeamLogo.jsx'
import { openPlayerCard } from './PlayerCard.jsx'

// "Wisconsin in the playoffs" — the players with a Wisconsin tie on every team in the field: a
// Badger (or another Wisconsin college), or born in the state. With the Packers out it is the
// reader's reason to care who wins; with them in, it is still a good list. Teams still playing
// lead, the eliminated ones dim. One roster read per playoff team (fourteen, ~27 KB each on the
// wire), which is why it waits for the bracket to exist and sits under it on the Race tab.
// Fail-soft, owns its Section: no bracket, or nobody found, renders nothing.
export default function WisconsinPlayoffs() {
  const narrow = useIsNarrow()
  const [teams, setTeams] = useState(null)

  useEffect(() => {
    let alive = true
    fetchPlayoffs().then(async (rounds) => {
      if (!rounds) return
      const ids = new Set(), out = new Set()
      rounds.forEach((r) => r.games.forEach((g) => [g.home, g.away].forEach((t) => {
        if (!(t.id > 0)) return
        ids.add(t.id)
        if (g.state === 'post' && g.winnerId && g.winnerId !== t.id) out.add(t.id)
      })))
      const ties = await fetchWisconsinTies([...ids])
      if (alive) setTeams(ties.map((t) => ({ ...t, out: out.has(t.id) })).filter((t) => t.players.length).sort((a, b) => a.out - b.out || b.players.length - a.players.length))
    }).catch(() => {})
    return () => { alive = false }
  }, [])

  if (!teams?.length) return null
  const count = teams.reduce((n, t) => n + t.players.length, 0)
  const alive = teams.filter((t) => !t.out)
  const most = [...(alive.length ? alive : teams)].sort((a, b) => b.players.length - a.players.length)[0]
  const tie = (p) => [p.college === 'Wisconsin' ? 'Badger' : p.wisCollege ? p.college : null, p.city ? `from ${p.city}` : null].filter(Boolean).join(' · ')

  return (
    <Section kicker={`The ${SEASON} postseason`} title="Wisconsin in the playoffs">
      <p style={{ fontFamily: theme.serif, fontSize: narrow ? 15.5 : 17, color: theme.ink, lineHeight: 1.45, margin: '-6px 0 14px', maxWidth: 640, textWrap: 'pretty' }}>
        {count} {count === 1 ? 'player' : 'players'} with Wisconsin ties {count === 1 ? 'is' : 'are'} on playoff rosters{alive.length && alive.length < teams.length ? `, ${alive.reduce((n, t) => n + t.players.length, 0)} of them on teams still playing` : ''}.
        {most.players.length > 1 ? ` The ${TEAM_NAMES[most.id]} have the most${alive.length && alive.length < teams.length ? ' left' : ''}, ${most.players.length}.` : ''}
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? '1fr' : '1fr 1fr', columnGap: 28 }}>
        {teams.map((t) => (
          <div key={t.id} style={{ padding: '10px 0', borderTop: `1px solid ${theme.rule}`, opacity: t.out ? 0.6 : 1, breakInside: 'avoid' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <TeamLogo id={t.id} size={24} />
              <span style={{ fontFamily: theme.serif, fontSize: 17, color: theme.ink, fontWeight: 700 }}>{TEAM_NAMES[t.id]}</span>
              {t.out && <span style={{ fontFamily: theme.sans, fontSize: 10.5, letterSpacing: '0.08em', textTransform: 'uppercase', color: theme.muted, fontWeight: 700, marginLeft: 'auto' }}>Eliminated</span>}
            </div>
            {t.players.map((p) => (
              <button key={p.id} type="button" onClick={() => openPlayerCard(p.id)} className="link-hover"
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, width: '100%', textAlign: 'left', cursor: 'pointer', background: 'none', border: 'none', padding: '5px 0', minHeight: 24 }}>
                <span style={{ fontFamily: theme.sans, fontSize: 14, color: theme.ink }}>{p.name} <span style={{ color: theme.muted, fontSize: 12 }}>{p.pos}</span></span>
                <span style={{ fontFamily: theme.sans, fontSize: 12, color: p.college === 'Wisconsin' ? theme.red : theme.muted, fontWeight: p.college === 'Wisconsin' ? 700 : 400, textAlign: 'right', flexShrink: 0 }}>{tie(p)}</span>
              </button>
            ))}
          </div>
        ))}
      </div>
      <div style={{ fontFamily: theme.sans, fontSize: 10.5, color: theme.muted, marginTop: 10 }}>
        From each team’s current ESPN roster, practice squad included: a Wisconsin college, or a Wisconsin birthplace.
      </div>
    </Section>
  )
}
