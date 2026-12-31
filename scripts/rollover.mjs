// The once-a-year rollover, in one command: `npm run rollover -- 2026` after the season ends
// (the Super Bowl played), where 2026 is the season that just finished.
//   1. Regenerates the three baked history files — finished seasons only, never live data:
//      src/lambeauHistory.js (cold-kickoff ledger), src/gamesHistory.js (this day in history),
//      src/guessLegends.js (the guess game's greats).
//   2. Prints what is still set BY HAND in src/config.js and whether each is current:
//      SEASON, KEY_DATES (the offseason clock) and NEXT_OPPONENTS.
// `npm run rollover -- --check` prints the checklist only and changes nothing.
// Nothing here commits or deploys: read the diff, build, run the smoke test, then push.
import fs from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const arg = process.argv[2]
const checkOnly = arg === '--check'
const season = Number(arg)
if (!checkOnly && !(season >= 2025)) { console.error('usage: npm run rollover -- <season that just finished>   |   npm run rollover -- --check'); process.exit(1) }
const here = (p) => fileURLToPath(new URL(p, import.meta.url))
const read = (p) => fs.readFileSync(here(p), 'utf8')

if (!checkOnly) {
  for (const [script, args] of [['lambeau-history.mjs', [season]], ['games-history.mjs', [season]], ['guess-legends.mjs', []]]) {
    console.log(`\n── ${script} ${args.join(' ')}`)
    const r = spawnSync(process.execPath, [here(`./${script}`), ...args.map(String)], { stdio: 'inherit' })
    if (r.status !== 0) { console.error(`\n${script} failed — nothing after it was run. Fix it and run the rollover again.`); process.exit(1) }
  }
}

const config = read('../src/config.js')
const num = (text, re) => { const m = re.exec(text); return m ? Number(m[1]) : null }
const SEASON = num(config, /export const SEASON = (\d{4})/)
const lambeau = num(read('../src/lambeauHistory.js'), /HISTORY_THROUGH = (\d{4})/)
const games = num(read('../src/gamesHistory.js'), /GAMES_THROUGH = (\d{4})/)
const next = num(config.slice(config.indexOf('export const NEXT_OPPONENTS')), /season: (\d{4})/)
const dates = [...config.slice(config.indexOf('export const KEY_DATES')).split('\n]')[0].matchAll(/(?:date|end): '(\d{4}-\d{2}-\d{2})'/g)].map((m) => m[1]).sort()
const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Chicago' })
const ahead = dates.filter((d) => d >= today)
const done = checkOnly ? SEASON - 1 : season // the last season the baked files should cover

const rows = [
  [lambeau >= done, `Cold-kickoff ledger covers through ${lambeau}`, `run: npm run rollover -- ${done}`],
  [games >= done, `Game history covers through ${games}`, `run: npm run rollover -- ${done}`],
  [SEASON > done, `SEASON in src/config.js is ${SEASON}`, `set SEASON to ${done + 1} once the league publishes the ${done + 1} schedule (May)`],
  [next === SEASON + 1, `NEXT_OPPONENTS is the ${next} list`, `rewrite NEXT_OPPONENTS for ${SEASON + 1} from the league's rotation (it hides itself until then)`],
  [ahead.length >= 3, `KEY_DATES has ${ahead.length} dates still ahead${dates.length ? ` (last: ${dates[dates.length - 1]})` : ''}`, 'replace KEY_DATES with next year\'s league calendar (nfl.com important dates); past dates drop off on their own'],
]
console.log('\nThe yearly checklist')
for (const [ok, what, fix] of rows) console.log(`  ${ok ? '✓' : '✗'} ${what}${ok ? '' : `\n      → ${fix}`}`)
console.log(`\nBy hand, every year: a fan's read of the greats list in scripts/guess-legends.mjs (anyone newly retired who belongs?).`)
if (!checkOnly) console.log('\nNext: git diff, npm run build && npm run smoke, then push.')
process.exit(rows.every(([ok]) => ok) ? 0 : 2)
