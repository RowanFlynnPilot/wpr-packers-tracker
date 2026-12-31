// Single source of truth for the tweakable bits. Change a team or sponsor here, nowhere else.

export const SEASON = 2026            // the season the tracker follows (kicks off September 2026)
export const TEAM_ID = 9              // Green Bay Packers (ESPN team id)
export const TEAM_ABBR = 'GB'
export const CONFERENCE = 'NFC'
export const DIVISION_NAME = 'NFC North'
export const GAMES_IN_SEASON = 17

// The offseason's dates, for the "What's next" clock — SET BY HAND once a year from the NFL's
// published calendar (nfl.com "important dates", checked against a club's copy, Dec 2026).
// `date` (and `end` for a span) are calendar days; `when` marks an item the league has not
// dated yet, listed without a countdown. Times in notes are Central. Past dates drop off on
// their own, so a stale list hides itself.
export const KEY_DATES = [
  { date: '2027-01-16', end: '2027-01-18', label: 'Wild-card weekend' },
  { date: '2027-01-23', end: '2027-01-24', label: 'Divisional round' },
  { date: '2027-01-31', label: 'Conference championships' },
  { date: '2027-02-14', label: 'Super Bowl LXI', note: 'SoFi Stadium, Inglewood, Calif.' },
  { date: '2027-02-17', label: 'Franchise tag window opens', note: 'closes March 3' },
  { date: '2027-03-01', end: '2027-03-08', label: 'Scouting combine', note: 'Indianapolis' },
  { date: '2027-03-09', label: 'Teams may start talking to free agents', note: '11 a.m.' },
  { date: '2027-03-11', label: 'Free agency opens', note: 'the new league year, 3 p.m.' },
  { date: '2027-04-29', end: '2027-05-01', label: 'NFL draft', note: 'Washington, D.C.' },
  { when: 'May', label: 'Schedule release', note: 'date not announced' },
  { when: 'Late July', label: 'Training camp opens', note: 'date not announced' },
]

// NEXT season's opponents, from the NFL's scheduling rotation — SET BY HAND once a year, when
// SEASON is bumped (the section hides itself unless `season` is SEASON + 1). `home` / `away`
// are the fourteen fixed years ahead: the division home and away, one whole NFC division, one
// whole AFC division. `placed` are the three decided by the standings: the club that finishes
// in the Packers' place in each of those divisions (ESPN team ids, see TEAM_ABBRS).
// 2027: NFC West + AFC West in full; same-place games vs the NFC East (home), at the NFC South,
// and the 17th game at the AFC North (the NFC travels for it in odd years). Sites flip each
// cycle — checked against the 2015–2026 schedules, Dec 2026.
export const NEXT_OPPONENTS = {
  season: 2027,
  home: [3, 8, 16, 14, 26, 7, 13],  // Bears, Lions, Vikings, Rams, Seahawks, Broncos, Raiders
  away: [3, 8, 16, 22, 25, 12, 24], // Bears, Lions, Vikings, Cardinals, 49ers, Chiefs, Chargers
  placed: [
    { label: 'NFC East', ids: [6, 19, 21, 28], home: true },
    { label: 'NFC South', ids: [1, 18, 27, 29], home: false },
    { label: 'AFC North', ids: [4, 5, 23, 33], home: false },
  ],
}
export const REGULAR_SEASON_WEEKS = 18   // the pick'em's week rail runs 1..18

// NFC North, used by the standings + division-race modules.
export const DIVISION = { 9: 'Packers', 3: 'Bears', 8: 'Lions', 16: 'Vikings' }
export const DIVISION_ABBR = { 9: 'GB', 3: 'CHI', 8: 'DET', 16: 'MIN' }

// Line colors for the race chart. The home team is emphasized in the component, not here.
// Calmer, distinct hues for the rivals so the Packers-green line stays the focus.
// The Bears run in their orange, not their navy: a slate blue beside the Lions' blue made two
// of the three rival lines hard to tell apart (Nov 2026 critique).
export const TEAM_COLORS = { 9: '#203731', 3: '#c2562d', 8: '#4e88b8', 16: '#8a6fae' }

// ESPN team id → abbreviation + short club name, all 32 clubs. Abbreviations key the logo CDN;
// names label opponents where a feed only carries an id.
export const TEAM_ABBRS = {
  1: 'ATL', 2: 'BUF', 3: 'CHI', 4: 'CIN', 5: 'CLE', 6: 'DAL', 7: 'DEN', 8: 'DET',
  9: 'GB', 10: 'TEN', 11: 'IND', 12: 'KC', 13: 'LV', 14: 'LAR', 15: 'MIA', 16: 'MIN',
  17: 'NE', 18: 'NO', 19: 'NYG', 20: 'NYJ', 21: 'PHI', 22: 'ARI', 23: 'PIT', 24: 'LAC',
  25: 'SF', 26: 'SEA', 27: 'TB', 28: 'WSH', 29: 'CAR', 30: 'JAX', 33: 'BAL', 34: 'HOU',
}
export const TEAM_NAMES = {
  1: 'Falcons', 2: 'Bills', 3: 'Bears', 4: 'Bengals', 5: 'Browns', 6: 'Cowboys',
  7: 'Broncos', 8: 'Lions', 9: 'Packers', 10: 'Titans', 11: 'Colts', 12: 'Chiefs',
  13: 'Raiders', 14: 'Rams', 15: 'Dolphins', 16: 'Vikings', 17: 'Patriots', 18: 'Saints',
  19: 'Giants', 20: 'Jets', 21: 'Eagles', 22: 'Cardinals', 23: 'Steelers', 24: 'Chargers',
  25: '49ers', 26: 'Seahawks', 27: 'Buccaneers', 28: 'Commanders', 29: 'Panthers',
  30: 'Jaguars', 33: 'Ravens', 34: 'Texans',
}

// Accent hue per NFL club for the mini scoreboard's split top edge — each team's most
// recognizable color, tuned to read against Packers green. Decorative, not official marks.
export const TEAM_ACCENT = {
  1: '#a71930', 2: '#00338d', 3: '#0b162a', 4: '#fb4f14', 5: '#ff3c00', 6: '#041e42',
  7: '#fb4f14', 8: '#0076b6', 9: '#203731', 10: '#4b92db', 11: '#002c5f', 12: '#e31837',
  13: '#a5acaf', 14: '#003594', 15: '#008e97', 16: '#4f2683', 17: '#002244', 18: '#d3bc8d',
  19: '#0b2265', 20: '#125740', 21: '#004c54', 22: '#97233f', 23: '#ffb612', 24: '#0080c6',
  25: '#aa0000', 26: '#69be28', 27: '#d50a0a', 28: '#5a1414', 29: '#0085ca', 30: '#006778',
  33: '#241773', 34: '#03202f',
}

// Packers logo is referenced from ESPN's CDN, not redrawn.
// A team mark on a sponsored surface can imply endorsement — set false for a colors-only header
// if WPR/NFL sign-off isn't in hand.
export const USE_TEAM_LOGO = true
export const teamLogo = (teamId) =>
  `https://a.espncdn.com/i/teamlogos/nfl/500/${(TEAM_ABBRS[teamId] || 'gb').toLowerCase()}.png`
export const TEAM_LOGO = teamLogo(TEAM_ID)
// Headshots. ESPN's full file is ~270 KB (350×254) — far too heavy for the 22–76px circles the
// tracker draws, often dozens at once. Pass `size`, the CSS pixels the image renders at, and
// this returns a resized copy from ESPN's image combiner, picked from three fixed widths so the
// same face is one cached URL across surfaces. The rule: the returned HEIGHT covers the size at
// 2× (object-fit: cover on a landscape source fills by height), so circles stay sharp on
// high-density screens and in the 2× digest render. ~8 KB / ~26 KB / ~60 KB. No size → full file.
const HEADSHOT_WIDTHS = [96, 180, 280]
export const headshot = (athleteId, size) => {
  const full = `https://a.espncdn.com/i/headshots/nfl/players/full/${athleteId}.png`
  const width = size && HEADSHOT_WIDTHS.find((w) => Math.round((w * 254) / 350) >= size * 2)
  return width
    ? `https://a.espncdn.com/combiner/i?img=/i/headshots/nfl/players/full/${athleteId}.png&w=${width}&h=${Math.round((width * 254) / 350)}&cb=1`
    : full
}

// WPR brand assets (the publication's own logo). The typewriter badge is the press seal used
// across WPR's tools (wpr-water etc.) — served from OUR public/ copy, never hot-linked from a
// sibling repo's hashed assets.
// WPR brand assets — SELF-HOSTED from public/ (like the typewriter badge). WPR migrated its
// media library to cdn.wausaupilotandreview.com in Sept 2026 and old wp-content URLs began
// 404ing (the Ho-Chunk logo and favicon broke live on the Brewers tracker; same URLs here).
// Never hot-link brand/sponsor art from WordPress uploads; copy into public/ instead.
// Wordmark source: wausaupilotandreview.com/wp-content/uploads/2024/04/WausauPilotandReviewLogo.png
export const WPR_LOGO = `${import.meta.env.BASE_URL}wpr-wordmark.png`
export const WPR_BADGE = `${import.meta.env.BASE_URL}wpr-typewriter-badge.png`
export const WPR_TAGLINE = 'Where Locals Look First For News'
export const WPR_URL = 'https://wausaupilotandreview.com/'

// Franchise-best regular-season win total — the Pulse pace bar measures the current pace against
// it. Packers: 15–1 in 2011. Update if the club sets a new mark.
export const FRANCHISE_BEST = { wins: 15, year: 2011 }

// First training-camp practice — the one camp fact no feed carries, one line a year from the
// club's announcement (2026: veterans reported July 28, first practice July 29). Powers the
// storylines' "Day N of training camp" beat; null skips the count (the lede still reads
// "Training camp rolls on"), and a stale year self-mutes rather than miscounting.
export const CAMP_OPEN = '2026-07-29'

// Canonical URL of the standalone tracker — the social-card tags in index.html describe this
// page, and it's the last-resort fallback for reader-facing links.
export const SITE_URL = 'https://rowanflynnpilot.github.io/wpr-packers-tracker/'

// The tool's public home on the news site (live since Aug 2026) — where reader-facing links
// land: bookmark copy-link, the hero share button when embedded, and mini taps without a
// ?to= override. Keeping readers on wausaupilotandreview.com is the point of the embed.
export const WPR_EMBED_URL = 'https://wausaupilotandreview.com/green-bay-packers/'

// WPR's own Packers coverage, pulled live from the WordPress REST API (keyless + CORS-open,
// same rules as the ESPN/weather clients). `categoryId` is the "Green Bay Packers" category
// (slug green-bay-packers); `archive` is its public page. Set WPR_NEWS to null to hide the
// "From the newsroom" section.
export const WPR_NEWS = {
  base: 'https://wausaupilotandreview.com/wp-json/wp/v2',
  categoryId: 567084995,
  archive: 'https://wausaupilotandreview.com/category/sports/green-bay-packers/',
}

// Sellable sponsor surfaces. One title slot (the green banner) plus two inline section slots.
// A slot is either a sponsor object or null (renders as an "available" upsell card).
// Sponsor shape: { name, logo, url, tagline?, address? } — logo optional (falls back to the
// name in serif); address powers the banner's "Directions" button.
export const SPONSORS = {
  // Title sponsor — Ho-Chunk Gaming Wittenberg, the same partner presenting WPR's Brewers
  // tracker (same treatment: logo from WPR's own WordPress uploads, UTM-tagged destination).
  header: {
    name: 'Ho-Chunk Gaming Wittenberg',
    // Self-hosted (see the WPR brand assets note above — the WordPress upload URL 404'd
    // after the Sept 2026 media migration).
    // Source: cdn.wausaupilotandreview.com/wp-content/uploads/2025/07/HCG-W-Logo-1-336x115.jpg
    logo: `${import.meta.env.BASE_URL}hcg-wittenberg-logo.jpg`,
    url: 'https://www.ho-chunkgaming.com/wittenberg/?utm_source=wausaupilotandreview&utm_medium=widget&utm_campaign=packers_tracker',
    tagline: '800+ slots · Hotel · Dining — Wittenberg, WI',
    // Street address powers the banner's "Directions" button (Apple Maps on Apple devices,
    // Google Maps elsewhere). Omit on a sponsor with no physical destination.
    address: 'N7198 US-45, Wittenberg, WI 54499',
  },
  // Open inventory. Set to a sponsor object (same shape as above) to fill the slot.
  race: null,
  leaders: null,
  // Kickoff-forecast credit (a compact "Presented by" line in the hero — no upsell card
  // when empty; the forecast simply renders unsponsored until this is sold).
  forecast: null,
  // The weekly pick'em tab (WPR-approved Aug 2026) — a habit-forming surface, sold like the
  // section slots.
  pickem: null,
  // The daily "Guess the Packer" game — a reason to come back every day, bye week included.
  guess: null,
}

// Where to send sponsorship inquiries (shown on empty slots — the upsell).
export const SPONSOR_INQUIRY = 'weber.chris@wausaupilotandreview.com'

// THE CONTEST — the pick'em's prize layer, and the one server in this repo (worker/: a
// Cloudflare Worker + D1). The tracker stays client-side; the Worker holds entries, picks and
// the leaderboard, because a prize needs identity and kickoff locks a browser can't enforce.
// `api: null` runs the pick'em as bragging-rights only (no entry card, no leaderboard) — the
// mode the tab shipped in. Dev: VITE_CONTEST_API in .env.local points at `npm run dev` inside
// worker/ (http://localhost:8787). Production: paste the Worker's URL here after the first
// deploy (worker/README.md) — and set the prizes, eligibility and contact for real first.
// The Pick'em tab is hidden from readers until the contest is live (WPR's call, Sep 2026,
// while the backend is stood up). Flip to true to show it. The tab itself works either way
// (bragging rights with CONTEST.api unset, the contest with it set), and sales demo mode
// (?demo) still shows it so the media kit can preview the placement. Hidden also means the
// ?tab=pickem deep link lands on the Season tab.
export const PICKEM_TAB = false

export const CONTEST = {
  api: import.meta.env.VITE_CONTEST_API || null,
  // What's on the line, in the words the entry card and the rules use. PLACEHOLDERS — WPR
  // sets these with the sponsor before the contest goes live.
  prizes: { weekly: 'a $100 gift card', season: 'the $1,000 grand prize' },
  eligibility: 'Open to Wisconsin residents 18 and older.',
  contact: 'contests@wausaupilotandreview.com',
  rules: 'rules.html',
  // The rules page wears a "draft" ribbon until WPR (and counsel) sign off — flip to true then.
  rulesApproved: false,
}

// Home-game ticket links. The ESPN schedule feed carries a per-game resale deep link (Vivid
// Seats — ESPN's ticketing partner) with a live "from $X" price; that's the one source used.
// The Packers don't run their own affiliate program, so if WPR joins a marketplace program
// (Vivid Seats / SeatGeek / StubHub via Impact/CJ), set TICKETS_OVERRIDE_URL to the affiliate
// destination and every ticket link points there instead. Clicks fire a `Tickets Click` event
// either way, so the click-through volume is provable before any deal is signed.
export const TICKETS_OVERRIDE_URL = null

// Broadcasters that are streaming services, as ESPN's schedule names them. A game on one of
// these has no national TV channel (2026: Thanksgiving Eve at the Rams and Christmas Day at
// Chicago on Netflix, two Thursday nights on Prime Video) — the hero and the calendar entry say
// "Streaming only on Netflix" instead of leaving a reader hunting the cable guide. Whether a
// local over-the-air station also carries it varies by market, so nothing here claims either way.
export const STREAMING_ONLY = ['Netflix', 'Prime Video', 'Peacock', 'ESPN+', 'YouTube']

// "Where to watch" — the game-day guide: bar/restaurant listings sold PER LISTING (each card
// is its own sponsorship). Hidden until at least one venue is sold: an empty list renders no
// section. Every field is venue-provided; each entry looks like:
//   {
//     name: 'The Tap House',                          // venue name
//     tagline: "Wausau's home for Packers football",  // short pitch line
//     images: ['https://…/bar.jpg', 'https://…/patio.jpg'],  // first is the hero shot, up to
//                                                     // three more show as thumbnails ([''] or
//                                                     // [] shows a placeholder block)
//     url: 'https://…',                               // venue website / menu
//     address: '312 Third St, Wausau',
//     phone: '715-555-0140',
//     features: ['20 HDTVs', '10+ Wisconsin taps', 'Heated patio'],      // amenity chips
//     specials: ['$3 game-day taps', 'Half-price wings while the Packers play'],
//     logo: 'https://…/logo.jpg',                     // optional square logo — the newsletter
//                                                     // digest image's "Game-day partner" strip
//   }
// (`let`, not `const`: sales demo mode below fills it with placeholder listings.)
// The address also powers the card's "Directions" chip, and the phone taps to call.
// Self-host venue art in public/ (see the WPR brand assets note above); never hot-link it.
export let WATCH_VENUES = [
  // SOLD Oct 2026, EXTENDED Nov 2026. The hero is the venue's own game-day ad (their flyer,
  // cropped out of the screenshot it arrived in and padded to 16:9 so the card's crop can't cut
  // its text). The November creative is evergreen — "Join us for the game", specials every
  // Saturday and Sunday, no dates — so nothing here expires. A new flyer gets a NEW file name
  // (no cache serves the old one). Address, phone and hours from sunrisebar52.com.
  {
    name: 'Sunrise Bar & Grill',
    tagline: 'Game-day specials every Saturday and Sunday — breakfast menu served until noon, lunch and dinner menu after noon',
    images: [`${import.meta.env.BASE_URL}sunrise-flyer-2026-11.webp`],
    // The square logo (cropped from their flyer) — the newsletter digest image's partner strip.
    logo: `${import.meta.env.BASE_URL}sunrise-logo.jpg`,
    url: 'https://sunrisebar52.com/?utm_source=wausaupilotandreview&utm_medium=widget&utm_campaign=packers_tracker',
    address: '167310 Highway 52, Wausau, WI 54403',
    phone: '715-571-6733',
    features: ['Est. 1903', 'Breakfast, lunch & dinner', 'Kitchen open until 10 p.m.'],
    specials: [
      'Breakfast specials — Saturdays 6 a.m. to noon, Sundays 7 a.m. to noon',
      'Lunch and dinner specials starting at noon',
    ],
  },
]

// Shown in the footer when a gaming brand is the title sponsor. Editable; set to '' to hide.
export const SPONSOR_DISCLAIMER =
  'Must be 21+. If you or someone you know has a gambling problem, call 1-800-GAMBLER.'

// Privacy-light analytics (Plausible — cookieless, no consent banner). For sponsor ROI:
// page views = impressions, plus a 'Sponsor Click' event per slot = click-throughs.
// Set `domain` to '' to disable entirely (no script loads). Data only flows once this domain
// is also added as a site in the WPR Plausible account — until then events are sent and dropped.
export const ANALYTICS = {
  domain: 'rowanflynnpilot.github.io',
  src: 'https://plausible.io/js/script.js',
}

// ---------------------------------------------------------------------------
// SALES DEMO MODE — append ?demo to any page URL (the tracker or a mini) and every OPEN slot
// fills with a "Your brand here" placeholder, so WPR sales can show a prospect exactly what
// their sponsorship looks like on the live page: real scores, their name on the marquee.
// Sold slots are never overridden, ordinary readers never see it (no ?demo, no placeholders),
// and nothing here runs outside the browser.
if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('demo')) {
  const demo = {
    name: 'Your Brand Here',
    logo: null,
    url: null,
    tagline: `This placement is open for the ${SEASON} season — ${SPONSOR_INQUIRY}`,
  }
  SPONSORS.header = SPONSORS.header || demo
  SPONSORS.race = SPONSORS.race || demo
  SPONSORS.leaders = SPONSORS.leaders || demo
  SPONSORS.forecast = SPONSORS.forecast || { name: 'Your Brand Here' }
  SPONSORS.pickem = SPONSORS.pickem || demo
  SPONSORS.guess = SPONSORS.guess || demo
  if (!WATCH_VENUES.length) {
    WATCH_VENUES = [
      {
        name: 'Your Bar Here',
        tagline: "Wausau's home for Packers football — this listing is available",
        images: [],
        url: null,
        address: '', // no Directions chip to nowhere; the demo ribbon carries the inquiry
        phone: '',
        features: ['20 HDTVs', '10+ Wisconsin taps', 'Sound on for every snap'],
        specials: ['$3 game-day taps', 'Half-price wings while the Packers play'],
      },
      {
        name: 'Your Restaurant Here',
        tagline: 'The family game-day headquarters — kitchen open through the 4th quarter',
        images: [],
        url: null,
        address: '',
        phone: '',
        features: ['Big-screen wall', 'Kids eat free Sundays', 'Tailgate takeout packs'],
        specials: ['Tailgate platter for four, $29', 'Bloody Mary bar until kickoff'],
      },
    ]
  }
}
