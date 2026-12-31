// Generates src/guessLegends.js — the retired Packers who can be the answer in "Guess the
// Packer" beside today's notable players. Run by hand when the list changes
// (node scripts/guess-legends.mjs). A finished career never changes, so this is history baked
// once, like src/lambeauHistory.js — not a data cron.
//
// The list below is the editorial part: who counts as a Packer worth guessing, the number he
// wore IN GREEN BAY and his position in the roster's own abbreviations. The rest of each clue
// (rookie year, NFL seasons, height, college) comes from ESPN's athlete record where ESPN has
// one — its `id` also gives the game a headshot — and from the hand-entered values here where it
// doesn't (most pre-1990 players). A player ESPN still lists as active is skipped: his seasons
// count would go stale — unless his row ends in 'keep' (the ones every fan expects, whose seasons
// figure is then right as of the day the script ran; rerun it each offseason). The script prints every place ESPN and the hand values disagree.
import fs from 'node:fs'

const CORE = 'https://sports.core.api.espn.com/v2/sports/football/leagues/nfl'
const getJSON = async (url) => { const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' } }); if (!r.ok) throw new Error(`${r.status} ${url}`); return r.json() }

// name, pos, jersey, then the hand values: rookie year, NFL seasons, height (inches), college.
const LEGENDS = [
  // The Lombardi years and before
  ['Don Hutson', 'WR', 14, 1935, 11, 73, 'Alabama'],
  ['Bart Starr', 'QB', 15, 1956, 16, 73, 'Alabama'],
  ['Paul Hornung', 'RB', 5, 1957, 9, 74, 'Notre Dame'],
  ['Jim Taylor', 'FB', 31, 1958, 10, 72, 'LSU'],
  ['Ray Nitschke', 'LB', 66, 1958, 15, 75, 'Illinois'],
  ['Forrest Gregg', 'OT', 75, 1956, 15, 76, 'SMU'],
  ['Jerry Kramer', 'G', 64, 1958, 11, 75, 'Idaho'],
  ['Willie Davis', 'DE', 87, 1958, 12, 75, 'Grambling'],
  ['Henry Jordan', 'DT', 74, 1957, 13, 74, 'Virginia'],
  ['Willie Wood', 'S', 24, 1960, 12, 70, 'USC'],
  ['Herb Adderley', 'CB', 26, 1961, 12, 72, 'Michigan State'],
  ['Dave Robinson', 'LB', 89, 1963, 12, 75, 'Penn State'],
  ['Boyd Dowler', 'WR', 86, 1959, 12, 77, 'Colorado'],
  ['Max McGee', 'WR', 85, 1954, 12, 75, 'Tulane'],
  // The 1970s and 1980s
  ['James Lofton', 'WR', 80, 1978, 16, 75, 'Stanford'],
  ['Lynn Dickey', 'QB', 12, 1971, 13, 76, 'Kansas State'],
  ['Don Majkowski', 'QB', 7, 1987, 10, 74, 'Virginia'],
  ['Sterling Sharpe', 'WR', 84, 1988, 7, 72, 'South Carolina'],
  // The Favre years
  ['Brett Favre', 'QB', 4, 1991, 20, 74, 'Southern Miss'],
  ['Reggie White', 'DE', 92, 1985, 15, 77, 'Tennessee'],
  ['LeRoy Butler', 'S', 36, 1990, 12, 72, 'Florida State'],
  ['Robert Brooks', 'WR', 87, 1992, 8, 72, 'South Carolina'],
  ['Antonio Freeman', 'WR', 86, 1995, 9, 73, 'Virginia Tech'],
  ['Dorsey Levens', 'RB', 25, 1994, 11, 73, 'Georgia Tech'],
  ['Mark Chmura', 'TE', 89, 1993, 7, 77, 'Boston College'],
  ['Gilbert Brown', 'DT', 93, 1993, 10, 74, 'Kansas'],
  ['Desmond Howard', 'WR', 81, 1992, 11, 70, 'Michigan'],
  ['Ryan Longwell', 'PK', 8, 1997, 16, 72, 'California'],
  ['Ahman Green', 'RB', 30, 1998, 12, 72, 'Nebraska'],
  ['William Henderson', 'FB', 33, 1995, 12, 73, 'North Carolina'],
  ['Donald Driver', 'WR', 80, 1999, 14, 72, 'Alcorn State'],
  ['Kabeer Gbaja-Biamila', 'DE', 94, 2000, 9, 76, 'San Diego State'],
  ['Chad Clifton', 'OT', 76, 2000, 12, 77, 'Tennessee'],
  ['Mark Tauscher', 'OT', 65, 2000, 11, 75, 'Wisconsin'],
  ['Bubba Franks', 'TE', 88, 2000, 9, 78, 'Miami'],
  ['Al Harris', 'CB', 31, 1998, 14, 73, 'Texas A&M-Kingsville'],
  ['Aaron Kampman', 'DE', 74, 2002, 10, 76, 'Iowa'],
  ['Nick Barnett', 'LB', 56, 2003, 11, 74, 'Oregon State'],
  // The Rodgers years
  ['Aaron Rodgers', 'QB', 12, 2005, 20, 74, 'California', 'keep'],
  ['Charles Woodson', 'CB', 21, 1998, 18, 73, 'Michigan'],
  ['Nick Collins', 'S', 36, 2005, 7, 71, 'Bethune-Cookman'],
  ['Greg Jennings', 'WR', 85, 2006, 10, 71, 'Western Michigan'],
  ['A.J. Hawk', 'LB', 50, 2006, 11, 73, 'Ohio State'],
  ['Mason Crosby', 'PK', 2, 2007, 17, 73, 'Colorado', 'keep'],
  ['Ryan Grant', 'RB', 25, 2007, 7, 73, 'Notre Dame'],
  ['John Kuhn', 'FB', 30, 2006, 12, 72, 'Shippensburg'],
  ['Jordy Nelson', 'WR', 87, 2008, 11, 75, 'Kansas State'],
  ['Josh Sitton', 'G', 71, 2008, 11, 75, 'UCF'],
  ['Jermichael Finley', 'TE', 88, 2008, 6, 77, 'Texas'],
  ['Clay Matthews', 'LB', 52, 2009, 11, 75, 'USC'],
  ['B.J. Raji', 'DT', 90, 2009, 7, 74, 'Boston College'],
  ['Tramon Williams', 'CB', 38, 2007, 14, 71, 'Louisiana Tech'],
  ['Randall Cobb', 'WR', 18, 2011, 13, 70, 'Kentucky', 'keep'],
  ['Eddie Lacy', 'RB', 27, 2013, 5, 71, 'Alabama'],
  ['David Bakhtiari', 'OT', 69, 2013, 11, 76, 'Colorado', 'keep'],
]
const GROUP = { QB: 'offense', RB: 'offense', FB: 'offense', WR: 'offense', TE: 'offense', OT: 'offense', G: 'offense', C: 'offense', DE: 'defense', DT: 'defense', LB: 'defense', CB: 'defense', S: 'defense', PK: 'specialTeam', P: 'specialTeam' }

// ESPN's record for a name: the NFL player whose name matches exactly and whose college or
// rookie year agrees with the hand values (there is more than one Reggie White).
async function espn(name, debut, college) {
  const s = await getJSON(`https://site.web.api.espn.com/apis/search/v2?query=${encodeURIComponent(name)}&limit=8`)
  const hits = ((s.results || []).find((r) => r.type === 'player')?.contents || []).filter((p) => p.displayName === name && /nfl/i.test(p.description || ''))
  for (const h of hits) {
    const id = Number((h.uid || '').split('a:')[1])
    if (!id) continue
    const a = await getJSON(`${CORE}/athletes/${id}`)
    const col = a.college?.$ref ? (await getJSON(a.college.$ref.replace('http:', 'https:'))).name : null
    if (col === college || a.debutYear === debut) return { id, active: !!a.active, debut: a.debutYear || null, exp: a.experience?.years || null, heightIn: a.height || null, college: col, head: !!a.headshot?.href }
  }
  return null
}

const out = []
let n = 0
for (const [name, pos, jersey, debut, exp, heightIn, college, keep] of LEGENDS) {
  let e = null
  try { e = await espn(name, debut, college) } catch (err) { console.log(`  ${name}: ESPN lookup failed (${err.message}) — hand values`) }
  if (e?.active && keep !== 'keep') { console.log(`- ${name}: still active, skipped`); continue }
  if (e?.active) console.log(`  ${name}: ESPN lists him as active — kept by hand`)
  const row = { id: e?.id || -(++n), name, pos, group: GROUP[pos], jersey: String(jersey), debut: e?.debut || debut, exp: e?.exp || exp, heightIn: e?.heightIn || heightIn, college: e?.college || college, head: !!e?.head }
  const diff = ['debut', 'exp', 'heightIn', 'college'].filter((k) => e?.[k] && e[k] !== { debut, exp, heightIn, college }[k]).map((k) => `${k} ${{ debut, exp, heightIn, college }[k]} → ${e[k]}`)
  console.log(`${e ? '✓' : '·'} ${name}${e ? ` (${e.id})` : ' — hand values'}${diff.length ? `  ESPN differs: ${diff.join(', ')}` : ''}`)
  out.push(row)
}

const body = `// GENERATED by scripts/guess-legends.mjs — do not edit by hand; change the list there and rerun.
// Retired Packers for "Guess the Packer": the number worn in Green Bay, rookie year, NFL seasons,
// height in inches, college. \`head\` says ESPN has a headshot under that id (negative ids are
// players ESPN has no record for).
export const LEGENDS = ${JSON.stringify(out, null, 0).replace(/\},\{/g, '},\n  {').replace('[{', '[\n  {').replace('}]', '},\n]')}
`
fs.writeFileSync(new URL('../src/guessLegends.js', import.meta.url), body)
console.log(`\nwrote ${out.length} players`)
