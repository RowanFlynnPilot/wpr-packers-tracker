// "Guess the Packer" — the daily game's rules, pure and storage-light. One mystery Packer a day,
// past or present; each guess is answered clue by clue (position, number, rookie year, seasons,
// height, college). No backend: the day's player is derived from the date and the pool, so
// every reader gets the same one, and a reader's own game lives in localStorage.
import { SEASON } from './config.js'

export const MAX_GUESSES = 8
const TZ = 'America/Chicago' // the day turns over at midnight in Green Bay
const SPACING = 21 // days before a player can come up again

// 'YYYY-MM-DD' in Green Bay, and that day's number since the season's epoch (Sept 1).
export const dayKey = (d = new Date()) => d.toLocaleDateString('sv-SE', { timeZone: TZ })
const dayNumber = (key) => Math.round((Date.UTC(...key.split('-').map((n, i) => (i === 1 ? n - 1 : Number(n)))) - Date.UTC(SEASON, 8, 1)) / 86400000)
// Milliseconds until the next player (midnight Central), for the "next one in 5h 12m" line.
export function msToNextDay(now = new Date()) {
  const [h, m, s] = now.toLocaleTimeString('en-GB', { timeZone: TZ, hour12: false }).split(':').map(Number)
  return ((23 - h) * 3600 + (59 - m) * 60 + (60 - s)) * 1000
}

const hash = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0 }

// Everyone a reader can GUESS: the whole current roster plus the retired greats (guessLegends.js,
// baked by scripts/guess-legends.mjs). A current player's rookie year is worked out from his
// seasons of experience, so both kinds carry the same six clues.
// `legends` is passed in, not imported here: the Season tab's promo row imports this file, and
// the list must stay in the game's own chunk.
export function players(roster, legends) {
  const current = roster
    .filter((p) => p.jersey && p.pos && p.heightIn && p.college && p.exp != null)
    .map((p) => ({ ...p, debut: SEASON - Math.max(p.exp, 1) + 1 }))
  const taken = new Set(current.map((p) => p.id))
  const list = [...current, ...legends.filter((p) => !taken.has(p.id)).map((p) => ({ ...p, legend: true }))]
  const byId = {}
  list.forEach((p) => { byId[p.id] = p })
  return { list, byId }
}

// Who can be the ANSWER: a player a fan knows. Today's side of it is the first string and the
// stat leaders (`notable`, a Set of ids from the depth chart and the leader boards) — it used to
// be anyone on the 53, and served up a reserve with a handful of snaps. The other side is the
// retired greats. Two pools, because the day picks between them (answerFor).
export const answerPools = (list, notable) => ({
  current: list.filter((p) => !p.legend && notable.has(p.id) && p.status !== 'Practice Squad').sort((a, b) => a.id - b.id),
  legends: list.filter((p) => p.legend).sort((a, b) => a.id - b.id),
})

// The day's player. The day's own hash says which side it comes from — a current player or a
// great, about half each — and the day takes that pool's member with the lowest hash of
// (day, player) that hasn't come up in the previous SPACING days. Walked forward from 120 days
// back, so the sequence is the same for everyone. A roster move can reshuffle it (the walk
// re-runs on the new pool); a reader's game in progress is pinned to its player (the store).
export function answerFor(pools, key) {
  if (!pools.current.length || !pools.legends.length) return null
  const today = dayNumber(key)
  const recent = []
  let pick = null
  for (let n = today - 120; n <= today; n++) {
    const pool = hash(`${SEASON}:${n}`) % 2 ? pools.legends : pools.current
    const spacing = Math.min(SPACING, Math.floor(pool.length / 2))
    const barred = recent.slice(-spacing)
    let best = Infinity
    for (const p of pool) {
      if (barred.includes(p.id)) continue
      const h = hash(`${SEASON}:${n}:${p.id}`)
      if (h < best) { best = h; pick = p }
    }
    recent.push(pick.id)
  }
  return pick
}

// One guess against the answer: six clues, each 'hit' | 'near' | 'miss', numbers with the
// direction the answer lies in ('up' = the answer is higher).
const num = (label, g, a, near, show = String) => ({
  label, value: show(g),
  state: g === a ? 'hit' : Math.abs(g - a) <= near ? 'near' : 'miss',
  dir: g === a ? null : a > g ? 'up' : 'down',
})
const feet = (inches) => `${Math.floor(inches / 12)}′${inches % 12}″`
export function clues(guess, answer) {
  return [
    { label: 'Pos', value: guess.pos, state: guess.pos === answer.pos ? 'hit' : guess.group === answer.group ? 'near' : 'miss', dir: null },
    num('No.', Number(guess.jersey), Number(answer.jersey), 5),
    num('Rookie', guess.debut, answer.debut, 3),
    num('Yrs', Math.max(guess.exp, 1), Math.max(answer.exp, 1), 2),
    num('Ht', guess.heightIn, answer.heightIn, 2, feet),
    { label: 'College', value: guess.college, state: guess.college === answer.college ? 'hit' : 'miss', dir: null },
  ]
}

// The reader's game and record, in localStorage (per device, by design — no accounts). Every
// access is guarded: with storage blocked the game still plays, it just doesn't remember.
const KEY = `packersGuess:${SEASON}`
// `prevDay` / `prevId`: the day before's player, kept at the rollover for "Yesterday's Packer".
const blank = { day: null, answerId: null, prevDay: null, prevId: null, guesses: [], done: null, played: 0, wins: 0, streak: 0, best: 0, lastWin: null }
export function loadStore() {
  try { return { ...blank, ...JSON.parse(localStorage.getItem(KEY) || '{}') } } catch { return { ...blank } }
}
export function saveStore(s) { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* plays on, unremembered */ } }

// Today's game for this reader: yesterday's board cleared, the streak broken if a day was missed.
export function todayGame(store, key, answerId) {
  if (store.day === key && store.answerId) return store
  const yesterday = dayKey(new Date(Date.now() - 86400000))
  return { ...store, day: key, answerId, prevDay: store.day, prevId: store.answerId, guesses: [], done: null, streak: store.lastWin === yesterday ? store.streak : 0 }
}

export function applyGuess(game, guessId, key) {
  const guesses = [...game.guesses, guessId]
  const won = guessId === game.answerId
  const lost = !won && guesses.length >= MAX_GUESSES
  if (!won && !lost) return { ...game, guesses }
  const streak = won ? game.streak + 1 : 0
  return { ...game, guesses, done: won ? 'won' : 'lost', played: game.played + 1, wins: game.wins + (won ? 1 : 0), streak, best: Math.max(game.best, streak), lastWin: won ? key : game.lastWin }
}

// The result as a grid a reader can post — the genre's convention — with no names in it.
const SQUARE = { hit: '🟩', near: '🟨', miss: '⬛' }
export function shareText(game, byId, key) {
  const answer = byId[game.answerId]
  const rows = game.guesses.map((id) => clues(byId[id], answer).map((c) => SQUARE[c.state]).join(''))
  const date = new Date(`${key}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  return `Guess the Packer · ${date} · ${game.done === 'won' ? game.guesses.length : 'X'}/${MAX_GUESSES}\n${rows.join('\n')}`
}
