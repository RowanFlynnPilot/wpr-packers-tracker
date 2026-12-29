// Derivations over normalized games and summaries. Pure functions — no fetching.
import { TEAM_ID, DIVISION, GAMES_IN_SEASON } from './config.js'

// Period → display label: quarters read "Q1"–"Q4", the fifth period is overtime.
export const periodLabel = (n) => (n == null ? '' : n <= 4 ? `Q${n}` : n === 5 ? 'OT' : `${n - 4}OT`)

// NFL games-back convention: ties count half. effW/effL turn a W-L-T record into the pair the
// games-back formula expects.
const effW = (t) => t.w + t.t / 2
const effL = (t) => t.l + t.t / 2
export const gamesBack = (leader, team) =>
  ((effW(leader) - effW(team)) + (effL(team) - effL(leader))) / 2

// A team's completed regular-season results in date order, from its normalized schedule.
export function finals(games) {
  return (games || []).filter((g) => g.state === 'post' && g.meScore != null && g.oppScore != null)
}

// Is the Packers' season finished — nothing left to play? True once every real game on the
// schedule is final AND they aren't a playoff team waiting for the bracket to post: a last game
// in the postseason ended the run (or won it all); a last game in the regular season ends the
// year unless ESPN's clinch mark says they're in. `row` is their standings row. The page has a
// mode for this (App.jsx phase `done`): without one it sat frozen on the day after the finale —
// "this week", "the next kickoff" — until the next schedule came out in May.
export function seasonOver(games, row) {
  const real = (games || []).filter((g) => g.seasonType !== 1)
  if (!real.length || real.some((g) => g.state !== 'post')) return false
  if (real[real.length - 1].seasonType === 3) return true
  return !['x', 'y', 'z', '*'].includes(row?.clincher)
}

// The Packers' most recent completed game, for the pulse recap line.
export function lastFinalGame(schedules) {
  const mine = schedules?.find((s) => s.id === TEAM_ID)
  if (!mine) return null
  const fs = finals(mine.games)
  return fs.length ? fs[fs.length - 1] : null
}

// A team's last n results, oldest → newest — feeds the standings form strip.
// 'W' | 'L' | 'T' per game.
export function recentResults(schedules, teamId, n = 5) {
  const team = schedules?.find((s) => s.id === teamId)
  if (!team) return []
  return finals(team.games).slice(-n).map((g) => (g.tied ? 'T' : g.won ? 'W' : 'L'))
}

// The division race, week by week: for every week with at least one completed game, each
// team's games back of the division leader. Bye weeks carry the record forward.
export function raceByWeek(schedules) {
  const maxWeek = Math.max(0, ...schedules.flatMap((s) => finals(s.games).map((g) => g.week || 0)))
  if (!maxWeek) return []
  const recordThrough = (games, week) => {
    let w = 0, l = 0, t = 0
    finals(games).forEach((g) => {
      if ((g.week || 0) <= week) { if (g.tied) t++; else if (g.won) w++; else l++ }
    })
    return { w, l, t }
  }
  const rows = []
  for (let wk = 1; wk <= maxWeek; wk++) {
    const recs = schedules.map((s) => ({ id: s.id, ...recordThrough(s.games, wk) }))
    if (!recs.some((r) => r.w + r.l + r.t > 0)) continue
    const leader = recs.reduce((a, b) => {
      const pa = (effW(a)) / ((a.w + a.l + a.t) || 1)
      const pb = (effW(b)) / ((b.w + b.l + b.t) || 1)
      return pb > pa ? b : a
    })
    // `rec` = each team's record through the week; `res` = what it did THAT week ('W'|'L'|'T',
    // or null on a bye) — the chart marks the Packers' results on their line.
    const row = { week: `Wk ${wk}`, n: wk, rec: {}, res: {} }
    recs.forEach((r) => { row[r.id] = gamesBack(leader, r); row.rec[r.id] = { w: r.w, l: r.l, t: r.t } })
    schedules.forEach((sch) => {
      const g = finals(sch.games).find((x) => (x.week || 0) === wk)
      row.res[sch.id] = g ? (g.tied ? 'T' : g.won ? 'W' : 'L') : null
    })
    rows.push(row)
  }
  return rows
}

// Season head-to-head vs each division rival, from the Packers' own finals.
export function vsDivision(games) {
  const byOpp = {}
  finals(games).forEach((g) => {
    if (!DIVISION[g.oppId] || g.oppId === TEAM_ID) return
    const r = byOpp[g.oppId] || (byOpp[g.oppId] = { w: 0, l: 0, t: 0 })
    if (g.tied) r.t++; else if (g.won) r.w++; else r.l++
  })
  return byOpp
}

// Play types that aren't snaps — ESPN logs timeouts, quarter ends and the two-minute warning in
// the same lists as real plays, with junk spots (down -1, yard line 0).
export const NOT_A_SNAP = /timeout|end (of )?(period|quarter|half|game|regulation)|two-minute|coin toss/i

// A summary's win-probability entries for SNAPS only. ESPN gives those non-plays their own
// entries — usually a copy of the last value, but not always: in GB–CAR (Oct 29, 2026) an
// "Official Timeout" carried 56.6% between two 97% plays. That one point drew a spike in the
// film room, named a harmless 8-yard catch the game's "41-point swing" turning point, put the
// spike on the share card, and would drop the live bar for the length of a timeout. Entries
// match plays by playId; one with no matching play (the opening point) is kept.
export function snapWinProbability(summary) {
  const type = {}
  ;[...(summary.drives?.previous || []), ...(summary.drives?.current ? [summary.drives.current] : [])]
    .forEach((d) => (d.plays || []).forEach((p) => { type[String(p.id)] = p.type?.text || '' }))
  return (summary.winprobability || []).filter((w) => !NOT_A_SNAP.test(type[String(w.playId)] || ''))
}

// Win-probability flow for one game, from a summary. Converts each entry to the Packers' win %
// and flags scoring plays (matched through the drives' play list); finds the TURNING POINT —
// the single biggest swing toward the side that won — and describes it with that play's text.
// Toward the winner, not toward Green Bay: measured the Packers' way, a 35–14 loss to Atlanta
// (Sep 2026) "turned" on a harmless first-quarter catch worth +7%. `toward` says whose way it
// swung ('gb' | 'opp'); a game that ends level takes the biggest swing either way.
// Every play's text, game clock and type, by play id (the WP entries carry only the id).
function playIndex(summary) {
  const playText = {}
  ;[...(summary.drives?.previous || []), ...(summary.drives?.current ? [summary.drives.current] : [])]
    .forEach((d) => (d.plays || []).forEach((p) => {
      playText[String(p.id)] = {
        text: p.text || '', period: p.period?.number, clock: p.clock?.displayValue,
        type: p.type?.text || '', yards: p.statYardage ?? null, down: p.start?.down ?? null, scoring: !!p.scoringPlay,
      }
    }))
  return playText
}

// GSIS play-by-play names players "J.Love"; the box score has "Jordan Love". The lookup is keyed
// by first initial (and first two letters — GSIS writes some players "Ja.Williams") + surname,
// across both teams; a key two different players share is left out rather than guessed.
function boxNames(summary) {
  const map = {}
  const put = (key, name) => { map[key] = key in map && map[key] !== name ? null : name }
  ;(summary.boxscore?.players || []).forEach((side) => (side.statistics || []).forEach((cat) =>
    (cat.athletes || []).forEach(({ athlete: a }) => {
      if (!a?.firstName || !a?.lastName || !a.displayName) return
      // GSIS drops suffixes: the box score's "Penix Jr." is "M.Penix" in the play text.
      const last = a.lastName.replace(/\s+(Jr\.?|Sr\.?|II|III|IV|V)$/, '')
      put(`${a.firstName[0]}.${last}`, a.displayName)
      put(`${a.firstName.slice(0, 2)}.${last}`, a.displayName)
    })))
  return map
}

// A GSIS name: an initial or two, a dot, a surname whose further words start Capital-lowercase
// (so "M.Price MUFFS" stops at Price, "A.Van Ginkel" doesn't stop at Van), "St. Brown" allowed.
const NAME = String.raw`([A-Z][a-z]?\.(?:St\.\s)?[A-Z][A-Za-z'’-]*(?:\s[A-Z][a-z][A-Za-z'’-]*)*)`
const re = (s) => new RegExp(s.replaceAll('NAME', NAME))
const possessive = (name) => (name.endsWith('s') ? `${name}’` : `${name}’s`)

// One play in a reader's words — "Jordan Love’s 53-yard touchdown pass to Christian Watson" —
// for the film room's turning point. Covers the plays that turn games (completions, runs,
// picks, sacks, fumbles, kicks, returns, fourth-down stops); anything else returns null and the
// caller shows ESPN's play-by-play as before. A replay reversal reads from the final ruling.
export function plainPlay(play, summary) {
  if (!play?.text) return null
  const names = boxNames(summary)
  const full = (n) => (n.includes('.') ? names[n] || n.replace('.', '. ') : n)
  // The final ruling after a reversal, minus a LEADING "(Shotgun)" / "X reported in as eligible."
  // (the eligibility note can also come after the play — that one must stay put, or the strip
  // eats the play itself).
  const formation = /^\s*\([^)]*\)\s*/
  const text = play.text.split(/REVERSED\./).pop()
    .replace(formation, '')
    .replace(/^(?:\d+-)?[A-Z][a-z]?\.[A-Za-z'’ .-]+? reported in as eligible\.\s*/, '')
    .replace(formation, '').trim()
  const type = (play.type || '').toLowerCase()
  const main = describePlay(play, text, type, full)
  // An accepted flag on top of a play rides along ("…, plus an unnecessary roughness penalty on
  // Jarvis Brownlee Jr."); a flag that IS the play stands alone. Declined flags read "Penalty
  // on" in mixed case and are ignored.
  const flag = re(String.raw`PENALTY on [A-Z]{2,3}-NAME, ([^,]+),`).exec(text)
  if (!flag) return main
  const foul = flag[2].toLowerCase()
  if (main && !/penalty/.test(type)) return `${main}, plus ${/^[aeiou]/.test(foul) ? 'an' : 'a'} ${foul} penalty on ${full(flag[1])}`
  return `the ${foul} penalty on ${full(flag[1])}`
}

function describePlay(play, text, type, full) {
  const y = Math.abs(Number(play.yards) || Number((/for (-?\d+) yards?/.exec(text) || [])[1]) || 0)
  const yd = y ? `${y}-yard ` : ''
  const recovered = re(String.raw`RECOVERED by [A-Z]{2,3}-NAME`).exec(text)
  let m
  // ESPN's scoring-summary shorthand ("George Pickens 28 Yd pass from Dak Prescott (… Kick)",
  // "Jayden Reed Pass From Jordan Love for 70 Yds", "Jaire Alexander 35 Yd Interception Return").
  if ((m = /^(.+?) (\d+) Yd pass from (.+?)(?: \(|$)/i.exec(text))) return `${possessive(m[3])} ${m[2]}-yard touchdown pass to ${m[1]}`
  if ((m = /^(.+?) Pass From (.+?) for (\d+) Yds?/i.exec(text))) return `${possessive(m[2])} ${m[3]}-yard touchdown pass to ${m[1]}`
  if ((m = /^(.+?) (\d+) Yd (Interception|Fumble|Punt|Kickoff) Return/i.exec(text))) return `${possessive(m[1])} ${m[2]}-yard ${m[3].toLowerCase()} return for a touchdown`
  if ((m = /^(.+?) (\d+) Yd (?:Run|Rush)/i.exec(text))) return `${possessive(m[1])} ${m[2]}-yard touchdown run`
  if ((m = /^(.+?) (\d+) Yd Field Goal/i.exec(text))) return `${possessive(m[1])} ${m[2]}-yard field goal`

  // By what happened, not ESPN's type label: a pick whose returner fumbles is typed
  // "Fumble Recovery (Own)", a muffed punt is sometimes just "Punt".
  if ((m = re('NAME pass .*?INTERCEPTED by NAME').exec(text))) {
    return `${possessive(full(m[2]))} interception of ${full(m[1])}${play.scoring ? ', returned for a touchdown' : ''}`
  }
  // A muff: "RECOVERED by" (capitals) is the other team's recovery; the receiving team falling on
  // its own muff is written in lower case — still the muff, not "a 3-yard punt return".
  if ((m = re('NAME MUFFS').exec(text))) {
    return `${possessive(full(m[1]))} muffed ${/kicks/.test(text) ? 'kickoff' : 'punt'}${recovered ? `, recovered by ${full(recovered[1])}` : ''}`
  }
  // A lost fumble, whatever ESPN typed the play: the ball carrier is the LAST player named before
  // "FUMBLES" outside the tacklers' parentheses — the receiver on a catch ("J.Love pass … to
  // C.Watson … FUMBLES" is Watson's), the returner on a kick, the runner on a run. Leading with
  // the first name credited Jordan Love with Watson's fumble and called a fumbled kickoff a
  // "19-yard kickoff return".
  if (/FUMBLES/.test(text) && recovered) {
    const before = text.split('FUMBLES')[0].replace(/\([^)]*\)/g, '')
    const who = [...before.matchAll(new RegExp(NAME, 'g'))].map((x) => x[1]).at(-1)
    if (who) {
      const rec = full(recovered[1])
      if ((m = re('^NAME sacked').exec(before))) return `the strip-sack of ${full(m[1])}, recovered by ${rec}`
      const on = /\bkicks\b/.test(before) ? ' on the kickoff return' : /\bpunts\b/.test(before) ? ' on the punt return'
        : / pass /.test(before) && !/Lateral/.test(before) ? ' after the catch' : ''
      return `${possessive(full(who))} fumble${on}, recovered by ${rec}`
    }
  }
  if (/kicks onside/.test(text) && (m = re('^NAME kicks').exec(text))) {
    return `${possessive(full(m[1]))} onside kick${recovered ? `, recovered by ${full(recovered[1])}` : ''}`
  }
  if ((m = re('^NAME sacked').exec(text))) {
    const by = re(String.raw`\((?:sack split by )?NAME`).exec(text)
    return by ? `${possessive(full(by[1]))} sack of ${full(m[1])}` : `the sack of ${full(m[1])}`
  }
  if (/field goal|blocked field goal/.test(type) && (m = re(String.raw`^NAME (\d+) yard field goal is (GOOD|No Good|BLOCKED)`).exec(text))) {
    const how = m[3] === 'GOOD' ? '' : m[3] === 'BLOCKED' ? 'blocked ' : 'missed '
    return `${possessive(full(m[1]))} ${how}${m[2]}-yard field goal`
  }
  // Returns: the returner is the name after the kick's own sentence. statYardage on a return is
  // the return, but read the "for N yards" of the return itself to be sure.
  if ((m = re(String.raw`(kicks|punts) .*?\.\s+NAME (?:to|for|pushed|ran)[^.]*?for (\d+) yards?`).exec(text))) {
    const kind = m[1] === 'kicks' ? 'kickoff' : 'punt'
    return /touchdown/.test(type) || play.scoring
      ? `${possessive(full(m[2]))} ${m[3]}-yard ${kind} return for a touchdown`
      : `${possessive(full(m[2]))} ${m[3]}-yard ${kind} return`
  }
  if (/^(passing touchdown|pass reception)$/.test(type) && (m = re('^NAME pass .*?to NAME').exec(text))) {
    return `${possessive(full(m[1]))} ${yd}${/touchdown/.test(type) ? 'touchdown pass' : 'completion'} to ${full(m[2])}`
  }
  if (/^(rushing touchdown|rush)$/.test(type) && y > 0 && (m = re('^NAME').exec(text))) {
    return `${possessive(full(m[1]))} ${yd}${/touchdown/.test(type) ? 'touchdown run' : 'run'}`
  }
  if (/incompletion/.test(type) && (m = re('^NAME pass incomplete').exec(text))) {
    return play.down === 4 ? `${possessive(full(m[1]))} incompletion on fourth down` : `${possessive(full(m[1]))} incomplete pass`
  }
  return null
}

// The game's biggest win-probability swings SO FAR, either way, biggest first — the live hero's
// "Swing plays" under its sparkline. `i` is the point's index in the snap series, so the
// sparkline can mark it. A move under 5 points isn't a swing.
export function swingPlays(summary, packersHome, n = 3) {
  const { points } = gameFlow(summary, packersHome)
  const playText = playIndex(summary)
  const out = []
  for (let i = 1; i < points.length; i++) {
    const delta = Math.round(points[i].wp - points[i - 1].wp)
    if (Math.abs(delta) >= 5 && playText[points[i].playId]) out.push({ i, delta, ...playText[points[i].playId] })
  }
  // In a reader's words where the play parses, like the film room's turning point.
  return out.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, n)
    .map((s) => ({ ...s, plain: plainPlay(s, summary) }))
}

export function gameFlow(summary, packersHome) {
  const playText = playIndex(summary)
  const scoringIds = new Set((summary.scoringPlays || []).map((p) => String(p.id)))
  const points = snapWinProbability(summary).map((e, i) => {
    const home = e.homeWinPercentage * 100
    return {
      i,
      wp: Math.round((packersHome ? home : 100 - home) * 10) / 10,
      scoring: scoringIds.has(String(e.playId)),
      playId: String(e.playId),
    }
  })
  const endWp = points.length ? points[points.length - 1].wp : 50
  const dir = endWp > 50 ? 1 : endWp < 50 ? -1 : 0
  let biggest = null
  for (let i = 1; i < points.length; i++) {
    const delta = points[i].wp - points[i - 1].wp
    const swing = dir ? delta * dir : Math.abs(delta)
    if (!biggest || swing > biggest.swing) biggest = { delta, swing, from: points[i - 1].wp, toward: delta >= 0 ? 'gb' : 'opp', ...points[i], ...(playText[points[i].playId] || {}) }
  }
  if (biggest) biggest.plain = plainPlay(biggest, summary)
  return { points, biggest: biggest && biggest.swing >= 4 ? biggest : null }
}

// A game's offensive snaps of 20+ yards from the Packers, biggest first — the "chunk plays"
// list. Pass/rush snaps only: punts, kickoffs and field goals also carry big statYardage
// numbers, but a 55-yard missed field goal is nobody's explosive play — and turnover returns
// ("Pass Interception Return", fumble returns) carry the OPPONENT's return yardage on a
// Packers drive, which is nobody's Packers gain either.
// ESPN play types that are yards the offense actually gained: a run, a catch, or either for a
// touchdown. Everything else with statYardage (kick returns, interception returns, penalties,
// incompletions carrying flag yardage) is somebody else's yards or nobody's.
const SCRIMMAGE_GAIN = /^(rush|pass reception|rushing touchdown|passing touchdown)$/i

export function bigPlays(summary, packersId = TEAM_ID) {
  const plays = []
  ;(summary.drives?.previous || []).forEach((d) => {
    if (Number(d.team?.id) !== packersId) return
    ;(d.plays || []).forEach((p) => {
      // An ALLOW-list of gains from scrimmage, not a deny-list of kicking/turnover words. The
      // deny-list matched "Pass Incompletion" on /pass/, and an incompletion's statYardage is
      // the penalty yardage when a flag flew — two defensive-pass-interference calls at the
      // Jets (Sep 2026) ranked as the game's biggest "chunk plays" and were credited to the
      // intended receiver on the season board. DPI is field position, not a play the offense
      // made.
      if (!SCRIMMAGE_GAIN.test(p.type?.text || '')) return
      if ((p.statYardage || 0) >= 20) {
        plays.push({
          id: p.id,
          yards: p.statYardage,
          text: p.text || '',
          period: p.period?.number,
          clock: p.clock?.displayValue || '',
          scoring: !!p.scoringPlay,
        })
      }
    })
  })
  return plays.sort((a, b) => b.yards - a.yards)
}

// Season chunk-play leaderboard: every 20+ yard offensive gain across the season's summaries,
// credited to the runner or receiver parsed from the play text (GSIS play-by-play is regular:
// rushes lead with the ball-carrier, passes name the receiver after "to"; each word of a
// surname is capitalized, so the match stops before verbs). Plays that don't parse are
// skipped rather than mis-credited.
const CHUNK_NAME = /([A-Z])\.((?:[A-Z][A-Za-z'’-]*)(?:\s[A-Z][A-Za-z'’-]*)*)/
export function chunkLeaders(entries) {
  const byName = {}
  entries.forEach(({ summary }) => {
    bigPlays(summary).forEach((p) => {
      const isPass = /pass/i.test(p.text)
      const src = isPass ? (/\sto\s(.+)$/.exec(p.text) || [])[1] : p.text.replace(/^\([^)]*\)\s*/, '')
      const m = CHUNK_NAME.exec(src || '')
      if (!m) return
      const name = `${m[1]}.${m[2]}`
      const r = byName[name] || (byName[name] = { name, initial: m[1], last: m[2], plays: 0, yards: 0, longest: 0, tds: 0 })
      r.plays++
      r.yards += p.yards
      r.longest = Math.max(r.longest, p.yards)
      if (p.scoring) r.tds++
    })
  })
  return Object.values(byName).sort((a, b) => b.plays - a.plays || b.yards - a.yards)
}

// Every athlete who appears in one team's box scores across the season's summaries, deduped —
// { id, name } per player. The chunk-play board resolves parsed play-by-play names through the
// roster first, then through this: a player who left the club is gone from the roster but still
// in the box scores of the games he made plays in.
export function summaryAthletes(entries, teamId = TEAM_ID) {
  const byId = {}
  entries.forEach(({ summary }) => {
    ;(summary.boxscore?.players || []).forEach((side) => {
      if (Number(side.team?.id) !== teamId) return
      ;(side.statistics || []).forEach((cat) => {
        ;(cat.athletes || []).forEach((a) => {
          const id = Number(a.athlete?.id)
          if (id && !byId[id]) byId[id] = { id, name: a.athlete.displayName || '' }
        })
      })
    })
  })
  return Object.values(byId)
}

// Season drive profile from the cached summaries — how possessions start, how efficiently
// they move, and how they end — for the offense AND the defense (opponents' drives against
// Green Bay). Clock-kill possessions (END OF HALF/GAME) sit out entirely. A drive's points
// come from the scoring plays it contains, credited only when the DRIVING team scored — a
// pick-six thrown by the offense is that drive ending in a turnover, not points. ESPN's
// start.yardLine is a FIXED home-goal coordinate (verified: home "GB 17" → 17, away
// "DET 24" → 76), so own-side field position = yardLine for the home team and
// 100 - yardLine for the visitor.
export function driveDNA(entries, packersId = TEAM_ID) {
  const mk = () => ({ drives: 0, points: 0, threeOuts: 0, startSum: 0, startN: 0, ends: { TD: 0, FG: 0, Punt: 0, Turnover: 0, Other: 0 } })
  const sides = { offense: mk(), defense: mk() }
  entries.forEach(({ summary }) => {
    const homeId = Number(summary.header?.competitions?.[0]?.competitors?.find((c) => c.homeAway === 'home')?.team?.id)
    const pts = {} // scoring play id → { points, teamId }, from the running score
    let h = 0, a = 0
    ;(summary.scoringPlays || []).forEach((p) => {
      pts[String(p.id)] = { points: (p.homeScore - h) + (p.awayScore - a), teamId: Number(p.team?.id) }
      h = p.homeScore
      a = p.awayScore
    })
    ;(summary.drives?.previous || []).forEach((d) => {
      const teamId = Number(d.team?.id)
      const s = teamId === packersId ? sides.offense : sides.defense
      const result = (d.result || '').toUpperCase()
      if (!result || /END OF (HALF|GAME)/.test(result)) return
      s.drives++
      ;(d.plays || []).forEach((p) => {
        const sc = pts[String(p.id)]
        if (sc && sc.teamId === teamId) s.points += sc.points
      })
      if (result === 'PUNT' && (d.offensivePlays ?? 99) <= 3) s.threeOuts++
      if (d.start?.yardLine != null && homeId) {
        s.startSum += teamId === homeId ? d.start.yardLine : 100 - d.start.yardLine
        s.startN++
      }
      if (/INT|FUMBLE|DOWNS/.test(result)) s.ends.Turnover++
      else if (/TD|TOUCHDOWN/.test(result)) s.ends.TD++
      else if (result === 'FG') s.ends.FG++
      else if (result === 'PUNT') s.ends.Punt++
      else s.ends.Other++
    })
  })
  const rates = (s) => (s.drives ? {
    drives: s.drives,
    pointsPerDrive: s.points / s.drives,
    threeOutPct: (s.threeOuts / s.drives) * 100,
    avgStart: s.startN ? Math.round(s.startSum / s.startN) : null,
    ends: s.ends,
  } : null)
  return { offense: rates(sides.offense), defense: rates(sides.defense) }
}

// ESPN's scoring-play shorthand in the house's words: "Christian Watson 34 Yd pass from Jordan
// Love (Brandon McManus Kick)" → "…34-yard pass from Jordan Love (Brandon McManus kick)", and
// "Brandon McManus 41 Yd Field Goal" → "…41-yard field goal". Names keep their capitals.
export const scoringText = (t) => (t || '')
  .replace(/\b(\d+) Yds?\b/g, '$1-yard')
  .replace(/-yard ([A-Z][a-z]+(?: [A-Z][a-z]+)*)/g, (_, what) => `-yard ${what.toLowerCase()}`)
  .replace(/ Kick\)/g, ' kick)')

// One team's top performer lines from a summary's per-team leaders — e.g.
// [{ cat: 'Passing', name: 'Jordan Love', line: '22/30, 268 YDS, 3 TD' }]. A final's summary
// carries GAME leaders; an upcoming game's carries both teams' SEASON leaders (the schedule's
// game preview reads those).
const CAT_LABELS = { passingYards: 'Passing', rushingYards: 'Rushing', receivingYards: 'Receiving', sacks: 'Sacks', totalTackles: 'Tackles' }
export function teamGameLeaders(summary, teamId = TEAM_ID, cats = ['passingYards', 'rushingYards', 'receivingYards']) {
  const side = (summary.leaders || []).find((t) => Number(t.team?.id) === teamId)
  if (!side) return []
  const out = []
  cats.forEach((cat) => {
    const c = (side.leaders || []).find((x) => x.name === cat)
    const l = c?.leaders?.[0]
    if (l?.athlete) {
      out.push({
        key: cat,
        cat: CAT_LABELS[cat] || cat,
        id: Number(l.athlete.id),
        name: l.athlete.displayName,
        pos: l.athlete.position?.abbreviation || '',
        line: l.displayValue || '',
        // The headline number and the rest of the line, split: { value: '844', unit: 'YDS' } and
        // '65/124, 6 TD, 2 INT' — so a card can set the number large and the detail small.
        value: l.mainStat?.value ?? '',
        unit: l.mainStat?.label ?? '',
        detail: l.summary || '',
      })
    }
  })
  return out
}

// Current + season-to-date framing over the Packers' schedule: e.g. "Won 3 of the last 4" plus
// the next stretch's flavor ("Two straight at Lambeau coming up"). Small editorial garnish.
export function scheduleNotes(games) {
  const done = finals(games)
  const notes = []
  if (done.length >= 3) {
    const last4 = done.slice(-4)
    const w = last4.filter((g) => g.won).length
    if (w >= 3) notes.push(`Won ${w} of the last ${last4.length}`)
    else if (w <= 1) notes.push(`Dropped ${last4.length - w} of the last ${last4.length}`)
  }
  const upcoming = (games || []).filter((g) => g.state === 'pre').slice(0, 3)
  const homeRun = upcoming.length && upcoming.every((g) => g.home) ? upcoming.length : 0
  if (homeRun >= 2) notes.push(`${homeRun} straight at Lambeau coming up`)
  const roadRun = upcoming.length && upcoming.every((g) => !g.home) ? upcoming.length : 0
  if (roadRun >= 2) notes.push(`${roadRun} straight on the road coming up`)
  return notes
}

// Score + describe each "this day in history" game, best first. Surfaces the fun angle:
// playoff win > overtime > shutout > comeback-ish blowout > win > loss.
export function rankThisDay(items) {
  const scored = items.map(({ game }) => {
    const year = new Date(game.date).getFullYear() // calendar year (a Jan playoff game belongs to the prior season)
    const won = !!game.won
    const margin = Math.abs((game.meScore ?? 0) - (game.oppScore ?? 0))
    const ot = /OT/i.test(game.detail || '')
    const playoff = game.seasonType === 3
    const shutout = won && game.oppScore === 0
    const roundName = game.note || (playoff ? 'the playoffs' : '')
    let rank, text
    const score = won ? `${game.meScore}–${game.oppScore}` : `${game.oppScore}–${game.meScore}`
    if (playoff && won) { rank = 7; text = `the Packers beat the ${game.oppName} ${score}${roundName ? ` in ${roundName}` : ' in the playoffs'}` }
    else if (won && ot) { rank = 5; text = `the Packers outlasted the ${game.oppName} in overtime, ${score}` }
    else if (shutout) { rank = 4; text = `the Packers shut out the ${game.oppName}, ${score}` }
    else if (won && margin >= 17) { rank = 3; text = `the Packers routed the ${game.oppName}, ${score}` }
    else if (won) { rank = 1; text = `the Packers beat the ${game.oppName}, ${score}` }
    else if (playoff) { rank = 0.5; text = `the Packers' playoff run ended against the ${game.oppName}, ${score}${roundName ? ` in ${roundName}` : ''}` }
    else { rank = 0; text = `the Packers fell to the ${game.oppName}, ${score}` }
    return { year, id: game.id, won, rank, margin, text }
  })
  scored.sort((a, b) => b.rank - a.rank || b.margin - a.margin || b.year - a.year)
  return scored
}

// The winner of a completed game (null while it's on, or on a tie).
export const winnerOf = (g) =>
  !g.completed ? null : g.home.score > g.away.score ? g.home.id : g.away.score > g.home.score ? g.away.id : null

// Grade one week of pick'em picks against that week's scoreboard (normalizeLeagueGame shape).
// A tie grades as a miss — pick'em convention is win-or-nothing. Picks on games still to play
// count as pending, so a week only settles when every picked game is final.
export function gradePicks(games, picks) {
  let correct = 0, wrong = 0, pending = 0
  games.forEach((g) => {
    const pick = picks[g.id]
    if (!pick) return
    if (!g.completed) { pending++; return }
    if (winnerOf(g) === pick) correct++
    else wrong++
  })
  return { correct, wrong, pending, decided: correct + wrong }
}

// ESPN FPI's side of every game it projects (`proj` from fetchWeekProjections) — the home
// team on a dead-even 50.
export function modelPicks(games, proj) {
  const picks = {}
  games.forEach((g) => {
    const p = proj[g.id]
    if (p) picks[g.id] = p.home >= p.away ? g.home.id : g.away.id
  })
  return picks
}

// The model graded on the reader's games only — a head-to-head is on the same calls, so a
// reader who skipped the Thursday game isn't racing a model that didn't. `mine` is the
// reader's correct count on that same set (a game with no projection drops out of both).
export function gradeModel(games, picks, proj) {
  const model = modelPicks(games, proj)
  const shared = games.filter((g) => picks[g.id] && model[g.id])
  return { ...gradePicks(shared, model), mine: gradePicks(shared, picks).correct }
}

// The reader's boldest correct call of the week: the winner they took that the model liked
// least. Null until one of their calls has actually won.
export function bestCall(games, picks, proj) {
  let best = null
  games.forEach((g) => {
    const pick = picks[g.id]
    const p = proj[g.id]
    if (!pick || !p || winnerOf(g) !== pick) return
    const home = pick === g.home.id
    const pct = home ? p.home : p.away
    if (!best || pct < best.pct) best = { game: g, team: home ? g.home : g.away, over: home ? g.away : g.home, pct: Math.round(pct) }
  })
  return best
}

// The tiebreaker game — total points in the Packers' game, or the week's last kickoff on a bye.
export function tiebreakGame(games) {
  return games.find((g) => g.home.id === TEAM_ID || g.away.id === TEAM_ID) || games[games.length - 1] || null
}

// A win-percentage record projected across a full season, for the pace bar.
export function paceWins(row) {
  const played = row.wins + row.losses + row.ties
  if (!played) return null
  return Math.round(((row.wins + row.ties / 2) / played) * GAMES_IN_SEASON)
}
