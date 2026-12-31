// ESPN NFL API client. One job: fetch and return JSON. Fail fast (throw on non-200); the
// calling component renders its own error state. The API is keyless and CORS-open
// (access-control-allow-origin: *), so this runs in the browser — same architecture as the
// Brewers tracker's MLB client. Live feeds are NOT cached; the heavier season-wide reads
// memoize for a short TTL so flipping between tabs doesn't refetch them.
import { SEASON, TEAM_ID, DIVISION, DIVISION_NAME, CONFERENCE } from './config.js'
import { NOT_A_SNAP, snapWinProbability, swingPlays } from './games.js'

const SITE = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl'
const SITE_V2 = 'https://site.api.espn.com/apis/v2/sports/football/nfl'
const CORE = 'https://sports.core.api.espn.com/v2/sports/football/leagues/nfl'
const WEB = 'https://site.web.api.espn.com/apis/common/v3/sports/football/nfl'

// Fail fast: a bad response throws, the calling component shows its error state.
async function getJSON(url) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`ESPN API ${res.status} for ${url}`)
  return res.json()
}

// Session memo with a TTL — shares one in-flight promise across concurrent callers (several
// sections read the same schedule/standings at once) and avoids refetching the heavier reads
// when a reader returns to a tab. Failures aren't cached.
const _memo = new Map()
function cached(key, ttl, fn) {
  const hit = _memo.get(key)
  if (hit && Date.now() - hit.t < ttl) return hit.p
  const p = fn().catch((e) => { _memo.delete(key); throw e })
  _memo.set(key, { t: Date.now(), p })
  return p
}

// Run async `worker` over `items` with at most `size` in flight; failures resolve to null.
async function pooled(items, size, worker) {
  const out = new Array(items.length)
  let next = 0
  const run = async () => {
    while (next < items.length) {
      const i = next++
      try { out[i] = await worker(items[i], i) } catch { out[i] = null }
    }
  }
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, run))
  return out
}

// A W-L record in the house style: en dashes, not ESPN's hyphens ('1-2' → '1–2').
const dash = (s) => (s || '').replace(/-/g, '–')

// The schedule feed's score is { value, displayValue }; the scoreboard's is a bare string.
const scoreOf = (s) => {
  if (s == null) return null
  if (typeof s === 'object') return s.value ?? null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

// One schedule/scoreboard event, seen from `teamId`'s perspective. The shape every component
// consumes — nothing downstream touches raw ESPN payloads for games.
export function normalizeEvent(e, teamId = TEAM_ID) {
  const comp = e.competitions?.[0]
  if (!comp) return null
  const homeC = comp.competitors.find((c) => c.homeAway === 'home')
  const awayC = comp.competitors.find((c) => c.homeAway === 'away')
  if (!homeC || !awayC) return null
  const home = Number(homeC.team.id) === teamId
  const meC = home ? homeC : awayC
  const oppC = home ? awayC : homeC
  const st = comp.status?.type || {}
  const meScore = scoreOf(meC.score)
  const oppScore = scoreOf(oppC.score)
  const tk = comp.tickets?.[0]
  return {
    id: e.id,
    date: e.date,
    week: e.week?.number ?? null,
    seasonType: e.seasonType?.type ?? null, // 1 preseason, 2 regular, 3 postseason
    home,
    oppId: Number(oppC.team.id),
    oppAbbr: oppC.team.abbreviation,
    oppName: oppC.team.shortDisplayName || oppC.team.displayName,
    state: st.state || 'pre',       // 'pre' | 'in' | 'post'
    detail: st.shortDetail || '',   // e.g. "10:27 - 1st", "Final/OT", "9/13 - 3:25 PM EDT"
    timeValid: e.timeValid !== false, // false = the league hasn't set kickoff yet (e.g. Week 18)
    completed: !!st.completed,
    meScore,
    oppScore,
    won: st.completed && meScore != null && oppScore != null ? meScore > oppScore : null,
    tied: st.completed && meScore != null && meScore === oppScore,
    ot: !!st.completed && /OT/.test(st.shortDetail || ''), // "Final/OT" (and "Final/2OT" in the playoffs)
    venue: comp.venue?.fullName || '',
    city: comp.venue?.address?.city || '',
    tv: comp.broadcasts?.[0]?.media?.shortName || '',
    note: comp.notes?.[0]?.headline || '', // e.g. "NFC Divisional Round"
    // Per-game resale link + live floor price (Vivid Seats via ESPN) — the schedule's
    // home-game "Tickets from $X" affordance. Absent once a game kicks off.
    tickets: tk?.links?.[0]?.href ? { href: tk.links[0].href, price: tk.startingPrice ?? null } : null,
  }
}

// One team's schedule for a season/type, normalized + date-sorted. Cached: every consumer of a
// season's games (hero, schedule, race, film room, this-day) shares the fetch.
export function fetchTeamSchedule(teamId, season, type = 2) {
  return cached(`sched:${teamId}:${season}:${type}`, 60000, async () => {
    const data = await getJSON(`${SITE}/teams/${teamId}/schedule?season=${season}&seasontype=${type}`)
    return {
      byeWeek: data.byeWeek ?? null,
      games: (data.events || [])
        .map((e) => normalizeEvent(e, teamId))
        .filter(Boolean)
        .sort((a, b) => new Date(a.date) - new Date(b.date)),
    }
  })
}

// Every Packers game this season — preseason + regular + postseason, one sorted list. The
// regular season is the source of truth and fails fast; pre/postseason legitimately don't
// exist for parts of the year (the playoff bracket isn't published in September), so an error
// there means "no such games yet", not a failure.
export function fetchSeasonGames() {
  return cached(`allGames:${SEASON}`, 60000, async () => {
    const [reg, pre, post] = await Promise.all([
      fetchTeamSchedule(TEAM_ID, SEASON, 2),
      fetchTeamSchedule(TEAM_ID, SEASON, 1).catch(() => ({ games: [] })),
      fetchTeamSchedule(TEAM_ID, SEASON, 3).catch(() => ({ games: [] })),
    ])
    const games = [...pre.games, ...reg.games, ...post.games].sort((a, b) => new Date(a.date) - new Date(b.date))
    return { byeWeek: reg.byeWeek, games: await withLiveScore(games) }
  })
}

// The schedule feed carries NO score for a game in progress (the competitors come back with no
// `score` field at all — verified live, Sep 2026) and its clock runs ~45s behind, so the
// schedule's LIVE row read "LIVE · 12:33 – 1st  –" all game. While a game is on, its live
// fields come from the scoreboard instead — one extra read, only during a game. Enrichment:
// if the scoreboard misses, the schedule's own copy stands.
const LIVE_FIELDS = ['state', 'detail', 'completed', 'meScore', 'oppScore', 'won', 'tied', 'ot']
async function withLiveScore(games) {
  const i = games.findIndex((g) => g.state === 'in')
  if (i === -1) return games
  try {
    const board = await cached('liveBoard', 15000, () => getJSON(`${SITE}/scoreboard`))
    const ev = (board.events || []).find((e) => e.id === games[i].id)
    const fresh = ev && normalizeEvent(ev)
    if (!fresh) return games
    const out = [...games]
    out[i] = { ...games[i], ...Object.fromEntries(LIVE_FIELDS.map((k) => [k, fresh[k]])) }
    return out
  } catch {
    return games
  }
}

// One scoreboard event normalized NEUTRALLY — both sides, no team perspective — for surfaces
// that render league-wide games (the pick'em). Scores here are bare strings (scoreOf handles
// both shapes); records ride along for the pregame rows.
export function normalizeLeagueGame(e) {
  const comp = e.competitions?.[0]
  if (!comp) return null
  const homeC = comp.competitors.find((c) => c.homeAway === 'home')
  const awayC = comp.competitors.find((c) => c.homeAway === 'away')
  if (!homeC || !awayC) return null
  const st = comp.status?.type || {}
  const state = st.state || 'pre'
  const side = (c) => ({
    id: Number(c.team.id),
    abbr: c.team.abbreviation,
    name: c.team.shortDisplayName || c.team.displayName,
    // A scheduled game has no score — the feed's "0" placeholder would render as a real 0.
    score: state === 'pre' ? null : scoreOf(c.score),
    record: dash((c.records || [])[0]?.summary),
  })
  // While a game is on, the scoreboard's situation carries the live win probability (home,
  // 0–1) — the pick rows show it in place of the pregame projection.
  const liveProb = state === 'in' ? comp.situation?.lastPlay?.probability?.homeWinPercentage : null
  return {
    id: e.id,
    date: e.date,
    timeValid: e.timeValid !== false,
    state,
    completed: !!st.completed,
    detail: st.shortDetail || '',
    neutral: !!comp.neutralSite,
    home: side(homeC),
    away: side(awayC),
    homeWinPct: Number.isFinite(liveProb) ? Math.round(liveProb * 100) : null,
    tv: comp.broadcasts?.[0]?.names?.[0] || comp.broadcasts?.[0]?.media?.shortName || '',
  }
}

// Where the league clock stands, for the pick'em: ESPN's bare scoreboard reports the current
// week. Preseason clamps forward to regular-season Week 1 (picks open before kickoff); the
// postseason and any other season's clock return null (the card shows a final tally or sits
// out). Deliberately regular-season only.
export function fetchPickemWeek() {
  return cached('pickemWeek', 300000, async () => {
    const data = await getJSON(`${SITE}/scoreboard`)
    if (data.season?.year !== SEASON) return null
    const type = data.season?.type
    if (type === 1) return 1
    if (type === 3) return null
    return data.week?.number || 1
  })
}

// One regular-season week of the league scoreboard, normalized + kickoff-sorted. Cached on the
// same short TTL as the other live reads; grading and the pick rows share the fetch.
export function fetchScoreboardWeek(week) {
  return cached(`scoreboard:${week}`, 60000, async () => {
    const data = await getJSON(`${SITE}/scoreboard?seasontype=2&week=${week}&dates=${SEASON}`)
    return (data.events || [])
      .map(normalizeLeagueGame)
      .filter(Boolean)
      .sort((a, b) => new Date(a.date) - new Date(b.date))
  })
}

// The club's transaction wire → [{ date, moves: [sentence, …] }], newest first. One entry per
// day; ESPN writes the day's moves as one run of sentences ("Signed … . Released … ."), split
// here so each move is its own line. ~2.5 KB, CORS-open (verified Dec 2026). Throws when empty.
export function fetchTransactions() {
  return cached('transactions', 600000, async () => {
    const data = await getJSON(`${SITE}/transactions?team=${TEAM_ID}&limit=12`)
    const days = (data.transactions || [])
      .filter((t) => t.date && t.description)
      .map((t) => ({ date: t.date, moves: t.description.trim().split(/(?<=\.)\s+(?=[A-Z])/) }))
    if (!days.length) throw new Error('no transactions published')
    return days
  })
}

// Wisconsin ties on a set of teams' rosters → [{ id, players: [{ id, name, pos, college,
// wisCollege, city }] }]: anyone from a Wisconsin college (the Badgers, the UW system schools)
// or born in the state. One roster read per team (~27 KB gzipped), pooled; a team whose read
// fails is left out rather than failing the lot.
export function fetchWisconsinTies(teamIds) {
  const key = [...teamIds].sort((a, b) => a - b).join(',')
  return cached(`wisconsin:${key}`, 3600000, async () => {
    const rows = await pooled(teamIds, 4, async (id) => {
      const data = await getJSON(`${SITE}/teams/${id}/roster`)
      const players = []
      ;(data.athletes || []).forEach((group) => (group.items || []).forEach((a) => {
        const college = a.college?.name || ''
        const wisCollege = /^Wisconsin\b/.test(college)
        const born = a.birthPlace?.state === 'WI'
        if (wisCollege || born) players.push({ id: Number(a.id), name: a.displayName, pos: a.position?.abbreviation || '', college, wisCollege, city: born ? a.birthPlace.city || 'Wisconsin' : '' })
      }))
      return { id, players }
    })
    return rows.filter(Boolean)
  })
}

// The postseason, a round at a time → [{ key, label, short, games }] or null until the league
// has put real teams in the wild-card games (before that the feed holds "TBD v TBD" placeholders
// with made-up midnight kickoffs — verified Dec 2026). Week 4 is the Pro Bowl; the Super Bowl is
// week 5 and is absent until late January. Each game is normalizeLeagueGame's shape plus the
// conference from the feed's note ("NFC Wild Card Playoffs") and the winner's id. Seeds are NOT
// in this feed (curatedRank is 99) — the bracket joins the standings' playoffSeed.
const PLAYOFF_ROUNDS = [[1, 'Wild card', 'Wild card'], [2, 'Divisional', 'Divisional'], [3, 'Conference championships', 'Conf.'], [5, 'Super Bowl', 'Super Bowl']]
// One playoff round's games, uncached (`week` is a PLAYOFF_ROUNDS key: 1, 2, 3 or 5). The TV
// board calls it directly every 20 seconds for the round with a game on.
export async function fetchPlayoffRound(week) {
  const data = await getJSON(`${SITE}/scoreboard?seasontype=3&week=${week}&dates=${SEASON}`)
  return (data.events || []).map((e) => {
    const g = normalizeLeagueGame(e)
    if (!g) return null
    const comp = e.competitions[0]
    const won = comp.competitors.find((c) => c.winner === true)
    return { ...g, conf: /^(AFC|NFC)/.exec(comp.notes?.[0]?.headline || '')?.[1] || '', winnerId: won ? Number(won.team.id) : null }
  }).filter(Boolean).sort((a, b) => new Date(a.date) - new Date(b.date))
}

export function fetchPlayoffs() {
  return cached('playoffs', 60000, async () => {
    const round = fetchPlayoffRound
    const first = await round(1)
    if (!first.some((g) => g.home.id > 0 && g.away.id > 0)) return null
    const rest = await Promise.all(PLAYOFF_ROUNDS.slice(1).map(([week]) => round(week)))
    return PLAYOFF_ROUNDS.map(([week, label, short], i) => ({ key: week, label, short, games: i ? rest[i - 1] : first }))
  })
}

// The season the numbers should describe: SEASON once it has kicked off (any completed
// regular-season game), else the one before it — in the offseason the standings, leaders and
// film room show last season's final figures, clearly labeled, and flip over automatically
// after Week 1. This is phase-awareness, not a fallback: each phase has one correct source.
export function fetchStatsSeason() {
  return cached('statsSeason', 300000, async () => {
    const { games } = await fetchTeamSchedule(TEAM_ID, SEASON, 2)
    return games.some((g) => g.state === 'post') ? SEASON : SEASON - 1
  })
}

// League standings for a season at division level, flattened into plain rows. Throws if the
// season's table isn't published yet (ESPN omits `standings` until the season exists) — callers
// asking for the current season before kickoff treat that as "not yet".
// `seasontype=2` is pinned on purpose: the bare call follows the league clock, and in August
// it served PRESEASON records under `season=2026` (GB 2–1, CAR 3–1 — verified Sep 2026).
// Pinned, the table is the regular-season one in every phase, identical for finished seasons.
export function fetchStandings(season) {
  return cached(`standings:${season}`, 60000, async () => {
    const data = await getJSON(`${SITE_V2}/standings?season=${season}&level=3&seasontype=2`)
    const rows = []
    ;(data.children || []).forEach((conf) => {
      ;(conf.children || []).forEach((div) => {
        ;(div.standings?.entries || []).forEach((e) => {
          const s = {}
          ;(e.stats || []).forEach((x) => { s[x.name || x.displayName] = x })
          rows.push({
            id: Number(e.team.id),
            name: e.team.shortDisplayName || e.team.displayName,
            abbr: e.team.abbreviation,
            conf: conf.abbreviation,
            divName: div.name,
            wins: s.wins?.value ?? 0,
            losses: s.losses?.value ?? 0,
            ties: s.ties?.value ?? 0,
            winPercent: s.winPercent?.value ?? 0,
            pct: s.winPercent?.displayValue ?? '—',
            gamesBehind: s.gamesBehind?.value ?? 0,
            streak: s.streak?.displayValue ?? '',
            pointsFor: s.pointsFor?.value ?? 0,
            pointsAgainst: s.pointsAgainst?.value ?? 0,
            pointDiff: s.pointDifferential?.value ?? 0,
            seed: s.playoffSeed?.value ?? null,
            // ESPN writes records '1-2'; the house style (and every other record on the page) is
            // the en dash, so the Pulse no longer prints 4–3 beside 1-2.
            divRecord: dash(s.divisionRecord?.displayValue),
            homeRecord: dash(s.Home?.displayValue),
            roadRecord: dash(s.Road?.displayValue),
            // ESPN's clinch mark once the math settles it: z division, y wild card, * the #1
            // seed, e eliminated — '' until then (verified on the 2025 finals, Nov 2026).
            clincher: s.clincher?.displayValue || '',
          })
        })
      })
    })
    if (!rows.length) throw new Error(`standings for ${season} not published`)
    return rows
  })
}

// One standings call feeds the division table, the pulse, and the Packers' league-wide
// points-for / points-against ranks — plus which season the figures describe.
export async function fetchStandingsBundle() {
  const season = await fetchStatsSeason()
  const rows = await fetchStandings(season)
  const division = rows
    .filter((r) => DIVISION[r.id])
    .sort((a, b) => b.winPercent - a.winPercent || (a.seed ?? 99) - (b.seed ?? 99))
  if (!division.length) throw new Error('Division not found in standings response')
  const rankBy = (cmp) => {
    const sorted = [...rows].sort(cmp)
    return { rank: sorted.findIndex((t) => t.id === TEAM_ID) + 1, of: rows.length }
  }
  // Ranked PER GAME, not on totals: mid-season the byes are uneven, and on totals a team that
  // has played six games ranks below the same scoring over seven — the Pulse said "25th in NFL
  // scoring" a few inches above the Matchup's "#23 points per game" (Oct 2026). Per game is
  // also how ESPN ranks it, so the two now agree.
  const perGame = (r, v) => v / Math.max(1, r.wins + r.losses + r.ties)
  return {
    season,
    standings: division,
    league: rows,
    ranks: {
      pointsFor: rankBy((a, b) => perGame(b, b.pointsFor) - perGame(a, a.pointsFor)),
      pointsAgainst: rankBy((a, b) => perGame(a, a.pointsAgainst) - perGame(b, b.pointsAgainst)),
    },
  }
}

// Season schedules for every division team — the race chart derives games-back week by week
// client-side, and the standings form strips read recent results. Four small fetches.
export function fetchDivisionSchedules(season) {
  return cached(`divSched:${season}`, 120000, async () => {
    const ids = Object.keys(DIVISION).map(Number)
    return Promise.all(ids.map(async (id) => {
      const { games } = await fetchTeamSchedule(id, season, 2)
      return { id, games }
    }))
  })
}

// The last n completed meetings (regular + postseason) with one opponent, newest first — the
// hero's division-rivalry ledger and the schedule's game previews. Sweeps back from the stats
// season four seasons at a time and stops once it has n: a division rival fills the first
// batch, but a club the Packers meet every few years takes several (the Buccaneers' last five
// reach back to 2017 — about 20 schedule reads, once per opponent per session). A missing
// season just contributes nothing; the sweep ends at 1999, where ESPN's archive turns thin.
const MEETINGS_FROM = 1999
export function fetchRecentMeetings(oppId, n = 5) {
  return cached(`meetings:${oppId}:${n}`, 3600000, async () => {
    const season = await fetchStatsSeason()
    const found = []
    for (let top = season; top >= MEETINGS_FROM && found.length < n; top -= 4) {
      const years = [top, top - 1, top - 2, top - 3].filter((y) => y >= MEETINGS_FROM)
      const per = await pooled(years, 4, async (y) => {
        const [reg, post] = await Promise.all([
          fetchTeamSchedule(TEAM_ID, y, 2),
          fetchTeamSchedule(TEAM_ID, y, 3).catch(() => ({ games: [] })),
        ])
        return [...reg.games, ...post.games]
          .filter((g) => g.state === 'post' && g.oppId === oppId)
          .map((g) => ({ ...g, season: y }))
      })
      per.forEach((list) => { if (list) found.push(...list) })
    }
    return found
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, n)
  })
}

// The single "featured" game for the hero: live now; else a just-finished final (held for 36
// hours so a Monday reader still sees Sunday's result); else the next kickoff; else the last
// final. Considers preseason + regular + postseason.
export async function fetchFeaturedGame() {
  const { games } = await fetchSeasonGames()
  if (!games.length) return null
  const live = games.find((g) => g.state === 'in')
  if (live) return live
  const finals = games.filter((g) => g.state === 'post')
  const lastFinal = finals[finals.length - 1]
  if (lastFinal && Date.now() - new Date(lastFinal.date) < 36 * 3600 * 1000) return lastFinal
  const next = games.find((g) => g.state === 'pre')
  return next || lastFinal || games[games.length - 1]
}

// Full game summary — box score, drives, win probability, scoring plays, leaders, linescores.
// Cached: a completed game's summary is static, and the film room + box score + minis all read
// the same events. Live callers use fetchLiveSummary (no cache) instead.
export function fetchGameSummary(eventId) {
  return cached(`summary:${eventId}`, 600000, () => getJSON(`${SITE}/summary?event=${eventId}`))
}
export function fetchLiveSummary(eventId) {
  return getJSON(`${SITE}/summary?event=${eventId}`)
}

// Every completed game's summary for the stats season (regular + postseason), pooled — the
// season-wide film reads (the chunk-play leaderboard). Individual misses drop out rather
// than failing the set; each summary rides the same cache the film room uses.
export function fetchSeasonSummaries() {
  return cached('seasonSummaries', 600000, async () => {
    const season = await fetchStatsSeason()
    const [reg, post] = await Promise.all([
      fetchTeamSchedule(TEAM_ID, season, 2),
      fetchTeamSchedule(TEAM_ID, season, 3).catch(() => ({ games: [] })),
    ])
    const done = [...reg.games, ...post.games].filter((g) => g.state === 'post')
    const sums = await pooled(done, 6, (g) => fetchGameSummary(g.id))
    return { season, entries: done.map((g, i) => ({ game: g, summary: sums[i] })).filter((e) => e.summary) }
  })
}

// ESPN's FPI pregame projection for one game — both sides' win % (they don't sum to 100; the
// remainder is the tie chance). Labeled as ESPN's model wherever it's shown. Cached per game;
// the pregame figure stays published after the final, so a finished week grades against the
// model with no stored copy.
export function fetchProjection(eventId) {
  return cached(`predictor:${eventId}`, 600000, async () => {
    const data = await getJSON(`${CORE}/events/${eventId}/competitions/${eventId}/predictor`)
    const pct = (team) => {
      const stat = (team?.statistics || []).find((s) => s.name === 'gameProjection')
      const v = Number(stat?.value ?? parseFloat(stat?.displayValue))
      return Number.isFinite(v) ? v : null
    }
    return { home: pct(data.homeTeam), away: pct(data.awayTeam) }
  })
}

// The Packers' side of it, rounded — the figure the hero prints. Regular/postseason only
// (callers skip preseason games).
export function fetchPredictor(eventId, packersHome) {
  return fetchProjection(eventId).then((p) => {
    const v = packersHome ? p.home : p.away
    return v == null ? null : Math.round(v)
  })
}

// Projections for a whole slate, keyed by game id — the pick sheet's per-row lean and the
// "beat the model" grading. Pooled fan-out; a game whose projection fails is simply absent.
export async function fetchWeekProjections(games) {
  const out = await pooled(games, 6, (g) => fetchProjection(g.id))
  const map = {}
  games.forEach((g, i) => { if (out[i]?.home != null && out[i]?.away != null) map[g.id] = out[i] })
  return map
}


// The pieces of a summary the LIVE hero/mini need, distilled: the score, the Packers' win
// probability, the current situation (down & distance), and the last few plays. The score
// comes from here too so the live surfaces tick on the summary's fast cadence — the schedule
// feed behind fetchFeaturedGame sits in a 60s memo and would lag the win-prob bar beside it.
export function liveExtras(summary, packersHome) {
  const comps = summary.header?.competitions?.[0]?.competitors || []
  const homeC = comps.find((c) => c.homeAway === 'home')
  const awayC = comps.find((c) => c.homeAway === 'away')
  // Snaps only — a timeout's entry once read 56.6% between two 97% plays (games.js).
  const wp = snapWinProbability(summary)
  const lastWp = wp[wp.length - 1]
  const homePct = lastWp ? lastWp.homeWinPercentage * 100 : null
  const drives = summary.drives || {}
  // Mid-game, ESPN lists the drive in progress in BOTH `previous` and `current` (same drive id —
  // verified live, Sep 2026), so concatenating them printed the latest play twice in the hero.
  // Take `current` only when `previous` doesn't already carry it, and dedupe plays by id.
  const prev = drives.previous || []
  const cur = drives.current && !prev.some((d) => d.id === drives.current.id) ? [drives.current] : []
  const seen = new Set()
  const allPlays = [...prev, ...cur]
    .flatMap((d) => d.plays || [])
    .filter((p) => !seen.has(p.id) && seen.add(p.id))
  // Only real snaps describe the game. Timeouts, quarter ends and the two-minute warning carry
  // junk spots (down -1, yard line 0 — seen live, GB–DET Oct 2026) and led the "latest plays".
  const snaps = allPlays.filter((p) => !NOT_A_SNAP.test(p.type?.text || ''))
  const last = snaps[snaps.length - 1]
  const drive = drives.current || prev[prev.length - 1]
  const lastScore = (summary.scoringPlays || []).at(-1)
  return {
    meScore: scoreOf((packersHome ? homeC : awayC)?.score),
    oppScore: scoreOf((packersHome ? awayC : homeC)?.score),
    mePct: homePct == null ? null : Math.round(packersHome ? homePct : 100 - homePct),
    situation: last?.end?.downDistanceText || last?.end?.possessionText || null,
    field: fieldState(last, drive),
    // The Packers' win probability play by play, for the hero's sparkline.
    wpSeries: wp.map((w) => Math.round(packersHome ? w.homeWinPercentage * 100 : 100 - w.homeWinPercentage * 100)),
    // The three plays that have moved it most so far (indices into wpSeries, for the marks).
    swings: swingPlays(summary, packersHome),
    // The latest score — the hero celebrates a NEW one (by id) when it's Green Bay's.
    lastScore: lastScore ? {
      id: lastScore.id,
      teamId: Number(lastScore.team?.id),
      kind: lastScore.scoringType?.displayName || lastScore.type?.text || 'Score',
      text: lastScore.text || '',
    } : null,
    plays: snaps.slice(-3).reverse().map((p) => ({
      period: p.period?.number,
      clock: p.clock?.displayValue,
      scoring: !!p.scoringPlay,
      text: p.text || '',
    })),
  }
}

// Field position for the live hero's field strip, in PACKERS terms: x is yards from Green Bay's
// own goal line (0–100), so the picture never flips with possession — the Packers always attack
// to the right. Read from the latest snap's END spot; ESPN's yardsToEndzone counts toward the
// goal of whichever team has the ball. Dead-ball moments (a kickoff's spot, down < 1) carry no
// line to gain. The drive band runs from the drive's first scrimmage snap to the ball, and only
// while the same team still has it.
function fieldState(last, drive) {
  const end = last?.end
  if (!end?.team?.id || end.yardsToEndzone == null) return null
  const ballTeam = Number(end.team.id)
  const gbBall = ballTeam === TEAM_ID
  const toX = (ytE) => (gbBall ? 100 - ytE : ytE)
  const down = end.down >= 1 ? end.down : null
  const goal = down != null && end.distance >= end.yardsToEndzone
  const driveSnaps = Number(drive?.team?.id) === ballTeam
    ? (drive.plays || []).filter((p) => !NOT_A_SNAP.test(p.type?.text || '') && !/kickoff|punt/i.test(p.type?.text || '') && Number(p.start?.team?.id) === ballTeam && p.start?.yardsToEndzone != null)
    : []
  return {
    ballTeam,
    gbBall,
    x: toX(end.yardsToEndzone),
    down,
    goal,
    lineToGain: down != null && !goal ? toX(end.yardsToEndzone - end.distance) : null,
    redZone: down != null && end.yardsToEndzone <= 20,
    downText: end.downDistanceText || end.possessionText || null,
    driveStart: driveSnaps.length ? toX(driveSnaps[0].start.yardsToEndzone) : null,
    // "4 plays, 17 yards, 1:51" → the strip's drive line.
    driveText: driveSnaps.length ? (drive.description || '').replace(/, /g, ' · ') || null : null,
  }
}

// Active roster, flattened, with a byId map — bios, headshots and (in season) injury tags all
// ride along, so one fetch feeds the leader tables, the injury report and the player cards.
export function fetchRoster() {
  return cached('roster', 600000, async () => {
    const data = await getJSON(`${SITE}/teams/${TEAM_ID}/roster`)
    const list = []
    ;(data.athletes || []).forEach((group) => {
      ;(group.items || []).forEach((a) => {
        list.push({
          id: Number(a.id),
          name: a.displayName,
          jersey: a.jersey || '',
          pos: a.position?.abbreviation || '',
          group: group.position,
          age: a.age || null,
          exp: a.experience?.years ?? null,
          college: a.college?.name || '',
          height: a.displayHeight || '',
          weight: a.displayWeight || '',
          heightIn: a.height || null, // inches — the guessing game compares it
          status: a.status?.name || '', // 'Active' | 'Day-To-Day' | 'Practice Squad' …
          injuries: a.injuries || [],
        })
      })
    })
    const byId = {}
    list.forEach((p) => { byId[p.id] = p })
    return { list, byId }
  })
}

const athleteIdFromRef = (ref) => {
  const m = /athletes\/(\d+)/.exec(ref || '')
  return m ? Number(m[1]) : null
}

// One athlete's bio from the core feed — the player-card fallback for players no longer on
// the roster (the offseason leader boards are full of them). Same shape as a roster entry;
// fields the core feed doesn't carry stay blank and the card omits them.
export function fetchAthlete(athleteId) {
  return cached(`athlete:${athleteId}`, 600000, async () => {
    const season = await fetchStatsSeason()
    const a = await getJSON(`${CORE}/seasons/${season}/athletes/${athleteId}`)
    return {
      id: athleteId,
      // The club, parsed from the team $ref — lets the player card name an opponent's team.
      teamId: Number(/\/teams\/(\d+)/.exec(a.team?.$ref || '')?.[1]) || null,
      name: a.displayName,
      jersey: a.jersey || '',
      pos: a.position?.abbreviation || '',
      age: a.age || null,
      exp: a.experience?.years ?? null,
      college: '',
      height: a.displayHeight || '',
      weight: a.displayWeight || '',
      injuries: [],
    }
  })
}

// The depth chart's first string → a Set of athlete ids: rank 1 at every offensive and defensive
// spot (the top three receivers — ESPN lists them as one position), plus the kicker and punter.
// The guessing game's measure of "a player a fan knows", with the stat leaders. ~21 KB.
export function fetchStarters() {
  return cached('starters', 600000, async () => {
    const data = await getJSON(`${CORE}/seasons/${SEASON}/teams/${TEAM_ID}/depthcharts`)
    const ids = new Set()
    ;(data.items || []).forEach((chart) => {
      const special = /special/i.test(chart.name || '')
      Object.entries(chart.positions || {}).forEach(([key, spot]) => {
        if (special && key !== 'pk' && key !== 'p') return
        ;(spot.athletes || []).forEach((a) => {
          const id = athleteIdFromRef(a.athlete?.$ref)
          if (id && a.rank <= (key === 'wr' ? 3 : 1)) ids.add(id)
        })
      })
    })
    if (!ids.size) throw new Error('depth chart: no starters')
    return ids
  })
}

// Team statistical leaders for the stats season → { category: [{ id, value, display }] }.
// Names/headshots resolve through the roster; leaders who've since left the club resolve
// through one small athlete read each (pooled, tolerated).
export function fetchTeamLeaders() {
  return cached('teamLeaders', 300000, async () => {
    const season = await fetchStatsSeason()
    const [data, roster] = await Promise.all([
      getJSON(`${CORE}/seasons/${season}/types/2/teams/${TEAM_ID}/leaders`),
      fetchRoster(),
    ])
    const cats = {}
    const missing = new Set()
    ;(data.categories || []).forEach((c) => {
      cats[c.name] = (c.leaders || []).map((l) => {
        const id = athleteIdFromRef(l.athlete?.$ref)
        if (id && !roster.byId[id]) missing.add(id)
        return { id, value: l.value, display: l.displayValue }
      }).filter((l) => l.id)
    })
    const names = {}
    if (missing.size) {
      const fetched = await pooled([...missing], 6, (id) =>
        getJSON(`${CORE}/seasons/${season}/athletes/${id}`).then((a) => ({ id, name: a.displayName, pos: a.position?.abbreviation || '', jersey: a.jersey || '' }))
      )
      fetched.forEach((a) => { if (a) names[a.id] = a })
    }
    const resolve = (id) => roster.byId[id] || names[id] || null
    Object.values(cats).forEach((list) => list.forEach((l) => {
      const p = resolve(l.id)
      l.name = p?.name || null
      l.pos = p?.pos || ''
      l.jersey = p?.jersey || ''
    }))
    return { season, categories: cats }
  })
}

// League-wide leaders (top 5 per category) → { category: { athleteId: rank } }. Lets the
// leader tables chip NFL top-5 ranks under names — same trick as the Brewers' MLB chips.
export function fetchLeagueLeaders() {
  return cached('leagueLeaders', 300000, async () => {
    const season = await fetchStatsSeason()
    const data = await getJSON(`${CORE}/seasons/${season}/types/2/leaders?limit=5`)
    const map = {}
    ;(data.categories || []).forEach((c) => {
      const byId = {}
      ;(c.leaders || []).forEach((l, i) => {
        const id = athleteIdFromRef(l.athlete?.$ref)
        if (id && byId[id] == null) byId[id] = i + 1
      })
      map[c.name] = byId
    })
    return map
  })
}

// ESPN's Football Power Index for one team: the road to the Super Bowl as odds per round — make
// the playoffs → divisional round → conference title game → Super Bowl → win it — plus the FPI
// rank and projected record. The PER-TEAM doc (~2 KB gzipped, CORS-open, ESPN caches 15 min);
// the league list is 310 KB for the same fields ×32. Values arrive in PERCENT (40.8), not
// fractions. ESPN's model: label it as such wherever shown, never blend it with the house sim.
const FPI_ROUNDS = ['probmakeplayoffs', 'probmakedivplayoffs', 'probmakeconfchamp', 'probmaketitlegame', 'probwintitle']
export function fetchPowerIndex(teamId = TEAM_ID) {
  return cached(`fpi:${teamId}`, 900000, async () => {
    const d = await getJSON(`${CORE}/seasons/${SEASON}/powerindex/${teamId}`)
    const v = Object.fromEntries((d.predictives || []).map((p) => [p.name, p.value]))
    if (FPI_ROUNDS.some((k) => typeof v[k] !== 'number')) throw new Error('power index incomplete')
    return {
      rank: v.fpirank || null,
      projectedWins: v.projectedw ?? null,
      playoffs: v.probmakeplayoffs,
      divisionalRound: v.probmakedivplayoffs,
      conferenceGame: v.probmakeconfchamp,
      superBowl: v.probmaketitlegame,
      title: v.probwintitle,
    }
  })
}

// One team's season statistics — every category, each stat with its value, display and NFL
// rank. Feeds the team profile tiles and the matchup comparison.
export function fetchTeamStats(teamId) {
  return cached(`teamStats:${teamId}`, 300000, async () => {
    const season = await fetchStatsSeason()
    const data = await getJSON(`${CORE}/seasons/${season}/types/2/teams/${teamId}/statistics`)
    const out = { season, cats: {} }
    ;(data.splits?.categories || []).forEach((c) => {
      const stats = {}
      ;(c.stats || []).forEach((s) => {
        stats[s.name] = { value: s.value, display: s.displayValue, rank: s.rank ?? null }
      })
      out.cats[c.name] = stats
    })
    return out
  })
}

// One player's game-by-game log for the stats season, newest first. The feed keys stat columns
// by parallel `names`/`labels` arrays; rows zip them back together. Preseason lines are
// excluded — exhibition snaps pollute a stats card — and playoff rows carry a flag so the
// card can tag them.
export function fetchGamelog(athleteId) {
  return cached(`gamelog:${athleteId}`, 300000, async () => {
    const season = await fetchStatsSeason()
    const data = await getJSON(`${WEB}/athletes/${athleteId}/gamelog?season=${season}`)
    const labels = data.labels || []
    const eventsMeta = data.events || {}
    const rows = []
    ;(data.seasonTypes || []).forEach((st) => {
      if (/preseason/i.test(st.displayName || '')) return
      const playoff = /postseason/i.test(st.displayName || '')
      ;(st.categories || []).forEach((cat) => {
        if (cat.type !== 'event') return
        ;(cat.events || []).forEach((ev) => {
          const meta = eventsMeta[ev.eventId]
          if (!meta) return
          rows.push({
            eventId: ev.eventId,
            date: meta.gameDate,
            week: meta.week,
            playoff,
            oppAbbr: meta.opponent?.abbreviation || '',
            atVs: meta.atVs || 'vs',
            result: meta.gameResult || '',
            score: meta.score || '',
            stats: (ev.stats || []).map((v, i) => ({ label: labels[i] || '', value: v })),
          })
        })
      })
    })
    rows.sort((a, b) => new Date(b.date) - new Date(a.date))
    return { season, rows }
  })
}

// One athlete's stats for a SPECIFIC season, keyed `category.stat` ("passing.passingTouchdowns",
// "defensive.sacks") — qualified because names collide across categories (a quarterback's
// passing.sacks is sacks TAKEN). Values are ESPN's display strings, so "3,381" stays formatted.
//
// Why not the overview feed: its "Regular Season" split follows the LEAGUE clock, not the
// season a board is describing. In the offseason it is a row of dashes for most of the roster,
// which rendered as "- TD · - INT" under the leader boards and emptied the player card. This
// endpoint is pinned to the season the caller asks for, so the numbers always match the label.
// `season` defaults to the season the tracker is describing (phase-aware).
export function fetchAthleteSeasonStats(athleteId, season) {
  return cached(`athStats:${season ?? 'auto'}:${athleteId}`, 600000, async () => {
    const yr = season ?? await fetchStatsSeason()
    const data = await getJSON(`${CORE}/seasons/${yr}/types/2/athletes/${athleteId}/statistics`)
    const cats = data.splits?.categories
    if (!cats?.length) return null
    const stats = {}
    cats.forEach((c) => c.stats?.forEach((s) => { stats[`${c.name}.${s.name}`] = s.displayValue }))
    return stats
  })
}

// The same read for a set of athletes (the leader boards' detail lines), pooled so opening a
// tab doesn't fire twenty parallel requests. Misses resolve to null entries in the map.
export async function fetchAthleteSeasonStatsMany(athleteIds, season) {
  const results = await pooled(athleteIds, 6, (id) => fetchAthleteSeasonStats(id, season))
  const map = {}
  athleteIds.forEach((id, i) => { map[id] = results[i] })
  return map
}

// One athlete's stat summary from the overview feed: Regular Season / Postseason / Career
// splits as formatted display strings, keyed by the parallel displayNames. The CAREER split is
// what this feed is trusted for (see fetchAthleteSeasonStats for the season numbers).
// Fail-soft: null when the feed has none.
export function fetchAthleteOverview(athleteId) {
  return cached(`overview:${athleteId}`, 600000, async () => {
    const data = await getJSON(`${WEB}/athletes/${athleteId}/overview`)
    const s = data.statistics
    if (!s?.displayNames?.length || !s?.splits?.length) return null
    const splits = {}
    s.splits.forEach((sp) => { splits[sp.displayName] = sp.stats || [] })
    return { displayNames: s.displayNames, splits }
  })
}

