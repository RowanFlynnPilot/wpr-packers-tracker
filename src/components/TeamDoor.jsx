import { useEffect, useState } from 'react'
import { theme } from '../theme.js'
import { fetchTransactions } from '../api.js'
import { moveDay } from './Transactions.jsx'

// The Season tab's door to the Team tab, for the months with no games: one slim row carrying
// the newest roster move (so the default tab changes when the roster does) and a button
// through. Fail-soft: no moves, no row.
export default function TeamDoor({ onOpen }) {
  const [latest, setLatest] = useState(null)
  useEffect(() => {
    let alive = true
    fetchTransactions().then((d) => { if (alive) setLatest(d[0]) }).catch(() => {})
    return () => { alive = false }
  }, [])
  if (!latest) return null
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px 14px', borderTop: `1px solid ${theme.rule}`, padding: '16px 0' }}>
      <div style={{ minWidth: 0, flex: '1 1 260px' }}>
        <div style={{ fontFamily: theme.sans, fontSize: 11, letterSpacing: '0.18em', textTransform: 'uppercase', color: theme.goldText, fontWeight: 700 }}>Latest roster move · {moveDay(latest.date)}</div>
        <div style={{ fontFamily: theme.serif, fontSize: 18, color: theme.ink, marginTop: 2, textWrap: 'pretty' }}>{latest.moves[0]}</div>
        <div style={{ fontFamily: theme.sans, fontSize: 12.5, color: theme.muted, marginTop: 2 }}>
          {latest.moves.length > 1 ? `And ${latest.moves.length - 1} more that day. ` : ''}Every move, the injury report and next season’s opponents.
        </div>
      </div>
      <button type="button" onClick={onOpen} className="link-hover"
        style={{ cursor: 'pointer', background: theme.green, color: '#fff', border: 'none', borderRadius: 18, padding: '9px 16px', fontFamily: theme.sans, fontSize: 13, fontWeight: 700 }}>
        Open the team page
      </button>
    </div>
  )
}
