# wpr-packers-tracker — Claude Code context

Read this first. Persistent context for working in this repo.

## What this is

A live Green Bay Packers stats widget for **Wausau Pilot & Review** (WPR). Tabbed,
chart-led editorial page: featured game → matchup → season pulse → NFC North standings →
division race → playoff odds → schedule → leaders → film room. Wrapped in WPR's masthead +
tagline; Packers green/gold banner. Embedded into the WPR WordPress site via iframe from
GitHub Pages.

The Packers sibling of `wpr-brewers-tracker` — same design system and architecture,
football-native modules. WPR covers all major Wisconsin sports despite being hyperlocal;
this is the "Wisconsin pride / traffic magnet" angle, sold as a standalone sponsorship
surface.

## CRITICAL: this repo intentionally breaks the standard WPR pattern

Other WPR widgets run: Python scraper → GitHub Actions cron → static JSON → React/Vite →
Pages. **Do NOT add that here.** ESPN's public NFL API is keyless and CORS-open
(`access-control-allow-origin: *`), so the browser fetches it directly. No scraper, no
cron, no committed JSON. The only workflow builds and deploys.

If a future task seems to call for "caching the data" or "adding a scraper for
reliability" — don't. That contradicts the design. The API serves short cache headers and
is built to be hit from browsers. Keeping it client-side is the whole point (simplest
path, one source of truth, nothing to keep in sync).

ONE sanctioned exception, and it is NOT a data cron: the deploy workflow runs on a
twice-daily `schedule` to regenerate the **email image** (`public`-served `digest.png`).
Email clients strip iframes and can't run JS, so the digest is snapshotted to a PNG
(headless screenshot of `mini-digest.html` via `scripts/render-digest.mjs`). This bakes an
*image* for email; it does NOT cache the widget's data or feed the widget — the tracker
still fetches the API live in the browser. Don't delete the schedule thinking it's drift,
and don't extend it to caching data.

A SECOND sanctioned exception: the pick'em **contest backend** in `worker/` — a Cloudflare
Worker + D1 holding contest entries, picks and the contest's own copy of the schedule and
results, deployed by `.github/workflows/deploy-worker.yml`. It exists because a PRIZE
contest needs identity, server-enforced kickoff locks and a shared leaderboard, none of
which a browser can provide. And it comes with the one scheduled data job in the repo:
`.github/workflows/sync-contest.yml` runs `scripts/sync-contest.mjs --watch` to copy each
week's kickoffs and finals from ESPN into the Worker's `games` table —
because ESPN's edge (Akamai) answers 403 to the Workers runtime whatever the headers
(verified Sep 2026), so the Worker can't read ESPN itself, and a contest's locks and
grading must not hang on a feed that refuses the server. Neither piece feeds the widget: the
tracker still reads ESPN live in the browser, and with `CONTEST.api` unset the tab runs as
bragging rights only. Don't extend the Worker or the sync into a general data layer.

The sync's crons are WAKE-UPS, not its rate: GitHub throttles scheduled runs, and the `*/15`
fired every 2–5 hours on game days (Sep 2026) — finals would have reached the leaderboard
hours late. So a wake-up that finds a game on, or one kicking off within 8 hours, becomes a
WATCHER: it syncs every 5 minutes through the game window and, just under GitHub's 6-hour job
limit, dispatches its own successor (`workflow_dispatch` isn't throttled, and a workflow may
dispatch itself with GITHUB_TOKEN). Outside game windows a run syncs once and exits. The
policy is the pure `nextStep()` in the script. Locks never depended on the cadence — the
Worker also locks on the server clock at the stored kickoff.

## Architecture

```
ESPN NFL API (site.api / sports.core.api / site.web.api .espn.com)
  → fetch() in browser → React/Vite → GitHub Pages → WP iframe
```

- `src/api.js` — the only place that talks to the API. Functions fail fast (throw on
  non-200); the calling component renders its own error state. No fallbacks.
  `normalizeEvent()` turns every schedule/scoreboard event into one plain game shape —
  nothing downstream touches raw ESPN payloads for games.
- `src/config.js` — single source of truth for season, team, division, all-32 team maps
  (abbrs/names/accents), sponsors, `USE_TEAM_LOGO`, and brand asset URLs. Change a team
  here and nowhere else. The SALES DEMO MODE block at the bottom fills open sponsor slots
  with "Your Brand Here" placeholders — and the game-day guide (`WATCH_VENUES`, sold per
  listing) with placeholder venues — when the URL carries `?demo`: a sales preview, never
  shown to ordinary readers and never overriding a sold slot. Don't remove it as dead code.
- `src/theme.js` — palette + Fraunces/Public Sans pairing (matches the Brewers tracker and
  the "Follow the Money" design system). TWO golds, one role each: `gold` (#ffb612,
  Packers-bright) for fills/badges/bars only; `goldText` (darkened) for kickers and small
  text accents — the bright gold fails contrast as text on white.
- `src/games.js` — pure derivations over normalized games/summaries (race rows, game flow,
  chunk plays, this-day ranking). No fetching.
- `src/analytics.js` — opt-in, cookieless Plausible loader + `track()` for sponsor ROI.
  Off by default until `ANALYTICS.domain` is set. Analytics only — NOT the forbidden cache.
- `src/contest.js` — the only file that talks to the contest API (`worker/`): the entry
  token in localStorage, enter/resume, mirroring picks, the leaderboard. Fails fast like
  the ESPN client. `CONTEST` in config.js (API URL, prizes, eligibility, contact, the
  rules-approved flag) is the switch — `api: null` and none of it renders.
- `rules.html` + `src/rules.jsx` → `RulesPage` — the contest's official rules, generated
  from `CONTEST` so the prize and eligibility live in one place; wears a draft ribbon until
  `rulesApproved` is flipped.
- `mini*.html` + `src/mini*.jsx` — extra Vite entries: compact sidebar/in-article embeds,
  each its own page so they stay lightweight. `MiniGame.jsx` (featured-game scoreboard w/
  kickoff countdown — hours + minutes inside 48 hours, days beyond, the same rule as the hero;
  "1 day" for a game 20 hours off misled both ways — live situation + win probability, player
  of the game),
  `MiniStandings.jsx` (NFC North table), `MiniDigest.jsx` (newsletter combo: last final w/
  top performers, next kickoff w/ TV, standings; in `?image` mode — the email PNG only — a
  "The playoff race" block under "Next up" (odds + seed, what the next game is worth, the top
  rooting pick still to be played: the tracker's own numbers via playoffSim.js + `src/rooting.js`,
  labeled as the house model; the card sets `data-race="done"` when it has them and
  render-digest.mjs waits on that, best-effort), and a
  "Game-day partner" strip for each sold WATCH_VENUES venue, evergreen fields only, never the
  dated specials. The IMAGE is also set 20% larger than the web card (`f()`/`sz()` in
  MiniDigest — it is shown ~350px wide on a phone, where 10px labels landed near 8px), leads
  with the TITLE sponsor's "Presented by" strip right under the band (at the foot it was the
  smallest thing on the card, smaller than the venue strip), tags the last game Win/Loss, draws
  the next game's stakes as a bar, and ends with a drawn "Open the live tracker" button + an
  "As of …" stamp — the newsletter wraps the whole image in one link, so the button is a cue,
  not a dead target. Fonts render wider on the CI runner than on Windows: check the PUBLISHED
  digest.png after any change to this card, not just a local render). Each card is one link to the full
  tracker; the embed's `?to=` param overrides the destination (http/https only — shared
  `src/embed.js` `destination()`). Clicks fire a `Mini Click` event tagged with `widget`.
  Keep them tiny — no service worker, no recharts.
- Sections are grouped into tabs in `App.jsx` (`TABS` + `TabBar.jsx`): Season (hero +
  storylines + SOLD game-day venues — `<WhereToWatch compact />`, side-by-side rows, its own
  click slot `where-to-watch-season`, no upsell — + "Where things stand" (Pulse figures +
  division table + vs-North, ONE section) + matchup; game day adds this week's injuries), with
  two slim door rows: `GuessPromo` to the daily game and `RaceDoor` to the playoff tab (it
  prints the dials' own odds + the seed). The Season tab REORDERS BY PHASE (`SEASON_ORDER` +
  `seasonPhase` in App.jsx, keyed blocks so nothing remounts): `offseason`, `week`, `gameday`
  (kickoff < 48h: matchup + `InjuryReport weekOnly` move up), `live` (the race door right
  under the venues), and `done` — the season is OVER (`seasonOver()` in games.js: every real
  game final and the Packers not a playoff team waiting on the bracket): `SeasonReview` stands
  where the hero was (final record, finish, a win/loss square per game, biggest win and heaviest
  loss, doors to the leaders, film room and schedule, the title sponsor's credit), the lede is
  headed "How the season ended" in the past tense, the venue heading drops "the next game" for
  "Where Wausau watches", and the Pulse bar says "Finished with N wins". Without it the page sat
  frozen on the day after the finale until May (found Dec 2026 by simulating January).
  Hero (or the review), lede and the sold venues keep the top three spots in EVERY phase —
  a sponsor's placement doesn't slide around. Don't flatten this back into one fixed order.
  Playoff race (id `race`, split out of Season in Nov 2026 — one tab had grown to ~10 phone
  screens; now ~5 and ~6): playoff picture + playoff odds + rooting guide + pick your path +
  division race chart + road ahead (`RACE_ORDER`; while a Packers game is live the rooting
  guide leads). A `?path=` link with no `?tab=` opens here. Don't move these back to Season.
  Schedule (game-day guide — sold venues only, NO open-listing upsell beside a paying bar;
  inventory sells from sponsors.html — + full season list w/ box scores (while games remain,
  every regular-season final but the latest folds behind "Show the N earlier results (W–L)" —
  three or more to hide, otherwise nothing folds); upcoming games expand
  into `GamePreview`: both teams' season leaders from the game's own pregame summary + the last
  five meetings via `fetchRecentMeetings`, which sweeps back in 4-season batches until it has
  five; preseason rows drop off once the regular season kicks off + next-at-Lambeau + injuries
  + WPR coverage + sponsor band + this-day), Season stats (id `leaders`: milestone watch +
  offense/defense boards + team profile), Film room (per-game win probability + scoring
  plays + chunk plays + season chunk board + drive DNA), Pick'em (the week's full NFL
  slate — picks in localStorage only, NO backend/accounts by design; graded from the
  scoreboard feed; the reader's opponent is ESPN's FPI model, scored head-to-head on the
  same calls; a week rail opens any regular-season week (past to review, next to call
  early); a tiebreaker on the Packers game; two canvas share cards; past weeks settle
  into stored results so the season tally never re-fans-out — store + season math in
  `src/pickem.js`; sponsorable slot `pickem`; the whole tab is HIDDEN from readers while
  `PICKEM_TAB` in config.js is false — WPR's call until the contest is live — except in
  `?demo` mode for the media kit). Tab labels carry `short` variants for
  phones. `sponsors.html` is the hosted
  media-kit page
  (config-driven inventory status + live mini embeds). Only the active tab renders, and
  `api.js`
  memoizes the heavier reads (`cached()`, short TTL) so flipping back is instant.
  CODE-SPLIT BY TAB (Nov 2026): the Season tab is the main bundle; every other tab is its own
  chunk, loaded on first open — `src/tabs/{Race,Schedule,Leaders,Film}Tab.jsx`, plus
  `GuessGame` and `Pickem`, all through `lazyTab()` (src/lazyTab.js) under one `<Suspense>`.
  That halved the main bundle (230 → 108 KB; 67 → 32 KB gzipped). Keep it that way: a component
  only another tab uses must not be imported by App.jsx or by anything the Season tab renders
  (`GuessPromo` lives in its own file for exactly that reason; the hero `import()`s
  `coldLedger.js` only when it has a Lambeau forecast to rank). `lazyTab` also handles the one
  hazard of splitting: a page left open across a deploy asks for a chunk that no longer exists,
  so a failed chunk load reloads the page once (at most once a minute) instead of landing on
  the error boundary.
  Masthead, banner + title sponsor, the updated stamp, and the footer stay pinned across
  tabs — the masthead only STANDALONE: embedded (window.self !== window.top), WPR's own site
  header sits right above the iframe, and a second masthead cost phones ~180px before the game.
  Tab switches fire a Plausible `Tab` event.
- `src/autosize.js` — when embedded, posts document height to the host on every change
  (ResizeObserver) so the iframe fits the active tab. The host embed listens for
  `{ type: 'wpr-packers-height' }`; tab switches also post `{ type: 'wpr-packers-scroll' }`
  so the host scrolls the widget's top back into view (snippet in README). No-op standalone.
- `src/components/` — one file per concern (separation of concerns):
  - `Masthead`, `PackersBanner`, `Section`, `TabBar` — chrome. On phones the tab bar drops to
    13px (six tabs), 12px (seven) or 11px (eight, demo only) with 1px side padding, uses each
    tab's `short` label. At EVERY width the tabs share the row by label length (`flex: 1 1 auto`
    — in equal shares a bold "Season" clipped at 320px and "Guess the Packer" ran out of the
    right edge on a desktop), and each label reserves its bold width with a hidden twin so
    selecting a tab never shifts the others. The bar is PILLS on a soft track (Rowan's pick over
    the underline bar, Jan 2027): the open tab a solid green pill with a gold foot — the one
    place gold sits at the bottom. Colors and hover are `.tab` in styles.css (inline color
    would beat :hover).
  - `PillSwitch` — the same pills at a smaller size for a switch INSIDE a tab (the bracket's
    round rail, the archive's All/Wins/Losses, the contest leaderboard's week/season). One
    component and one CSS rule with the tab bar, so they can't drift. Use it for any new
    choose-one-view control; action buttons (Show more, Add to calendar) are not switches. Every label must fit whole at 320px; a new tab needs a
    `short` of six characters or fewer.
  - `Figures` — the house treatment for a set of headline numbers: a rule-framed strip
    (2px green above, hairline below), values in the serif, labels beneath. Used by `Pulse` and
    `DriveDNA`. It replaced rows of identically bordered tiles — the dashboard default, which
    also left an orphan in the last row on a phone. On phones it is a BALANCED grid (5 → 3+2,
    4 → 2+2, 3 → 3). Reach for this before inventing stat boxes.
  - `BookmarkButton` — stickiness nudge pinned in the top bar (⌘/Ctrl+D + copy-link).
  - `Pulse`, `Standings` — consume the shared standings bundle fetched once in `App`.
  - `Race` — games back of the division lead, week by week, from the four division teams'
    schedules (`raceByWeek` rows also carry each team's record through the week, `rec`, and its
    result that week, `res`). Redrawn Nov 2026 ("a bit bland"): every line at full color with a
    dot per week; teams level with each other FAN a few pixels apart so a three-way tie shows
    three lines (the Packers keep the true spot); a soft green band fills the ground between
    the Packers and first place; their own dots are filled green/red/gold for win/loss/tie and
    open on a bye; their low point is labeled; end labels read as a standings table (logo +
    club + record, plus games back for the Packers; record only on a phone); and the sentence
    above the chart is written from the rows (`headline()`). A hover readout and an aria-label
    state the standings in words. PLAIN SVG, bundled with the page: it was
    a recharts LineChart, and recharts (105 KB gz) was half the JavaScript the default Season
    tab shipped for one four-line chart. Recharts now loads only in the Film room (`GameFlow`,
    lazy). Don't add a recharts import anywhere the Season tab renders. Line colors are
    `TEAM_COLORS` in config.js — the Bears run in their orange, not navy (a slate blue beside
    the Lions' blue was hard to tell apart).
  - `Matchup`, `NextAtLambeau`, `InjuryReport`, `VsNorth`, `PlayoffOdds`, `RoadAhead`,
    `Coverage`, `ThisDay`, `TeamProfile`, `Storylines`, `MilestoneWatch`, `ChunkLeaders`,
    `DriveDNA` —
    fail-soft sections that OWN their `Section` chrome: on error/empty the heading
    disappears with the content (never render an orphaned title over blank space — follow
    this pattern for any new fail-soft section). `Storylines` is the data-written editorial
    lede (deterministic template sentences, phase-aware, re-written every 2 min so it tracks a
    live game; while a game is on, its "Next:" line sits out — the hero is the story); 
    `MilestoneWatch` waits for a live season (paces need games remaining) and prints PACES only
    from 4 games played (`MIN_GAMES_FOR_PACE` — two games in, one INT is "on pace for 9");
    reached milestones show from Week 1; `ChunkLeaders` aggregates the season's summaries
    (parses runner/receiver from GSIS play text — games.js `chunkLeaders`). Chunk plays are an
    ALLOW-list of scrimmage gains (`SCRIMMAGE_GAIN` in games.js: Rush / Pass Reception /
    Rushing TD / Passing TD). Never widen it back to a /pass/ match: ESPN types a DPI on an
    incompletion as "Pass Incompletion" with the flag yardage in `statYardage`.
  - `PlayerCard` — tap-any-player modal. One `<PlayerCardHost/>` mounts in App; any
    surface calls the exported `openPlayerCard(id)` (module-level hook, no prop
    threading). Card = roster bio + last-5 game log. Works for ANY NFL player: box-score names
    for both teams open it, and non-roster players resolve through `fetchAthlete`, whose
    `teamId` puts the club's name on an opponent's card. It opens ON TOP of the box score, so
    `useModalFocus` keeps a stack of open dialogs and only the top one answers Tab and Escape
    (pass `onClose` to the hook; don't add per-dialog Escape listeners).
  - `Pickem` (the tab: week resolution, store writes, the sheet, share cards) +
    `PickemLedger` (week rail + season figures + the FPI head-to-head sentence) +
    `PickRow` (one game: two sides w/ record + win %, kickoff/live/final column, the
    tiebreaker input on the Packers game). Store, settling and season math: `src/pickem.js`.
    `ContestEntry` (the contest's front door: four fields + a PIN, or resume) and
    `Leaderboard` (week/season standings, top 25 + the reader's own row, the winner once a
    week is final; fail-soft, owns its Section) render only when `CONTEST.api` is set.
  - `FilmRoom` — game picker; hands one cached summary to `GameFlow` (win-probability
    chart), `ScoringPlays`, `BigPlays`. The chart's container is `role="img"` with a one-sentence
    aria-label (where the Packers' chances started, their low and high, where they ended). The turning point reads in plain English — "Ty'Ron
    Hopper's interception of Bryce Young lifted the Packers' chances from 67% to 76%." — with
    ESPN's play-by-play under it. `plainPlay()` in games.js rewrites GSIS text ("J.Love pass deep
    middle to C.Watson…") through the game's box-score names (first initial or two + surname,
    suffixes dropped; a key two players share is left out, not guessed), describing what HAPPENED
    rather than ESPN's type label: a pick returned and fumbled is an interception, a lost fumble
    belongs to the LAST player named before "FUMBLES" (the receiver, the returner — never the
    passer), a muff is a muff whoever recovers, a replay reversal reads from the final ruling, an
    accepted flag rides along ("…, plus an unnecessary roughness penalty on …"). ~95% of 5+-point
    swing plays across 2024–26 parse; the rest show the raw text as before. The live hero's
    "Biggest swings" list uses the same rewrite.
  - `PlayoffOdds` shows a 4,000-sim rest-of-season Monte Carlo run IN THE BROWSER — the pure
    model lives in `src/playoffSim.js` (win% regressed toward .500 by `BALLAST` = 12 games — the
    NFL's regression constant; normal-approx binomial; 4 division winners + 3 wild cards) — a
    deliberate house model, labeled as such; not a data cron. It waits for Week 1 (a coin-flip
    preseason sim would be noise). The RNG is SEEDED from the standings, so the same table always
    prints the same odds — don't swap Math.random back in (unseeded, a refresh turned 32% into
    31% with nothing having happened). `gameStakes()` runs it three times — as is, the next game
    a win, a loss — on ONE shared seed (common random numbers: on separate seeds, noise could make
    a win look worse than a loss). `GameStakes` puts that on the pregame hero ("This game is
    worth 33 points of playoff odds", Win → 71% / Loss → 38%). Regular season only; hidden when
    the swing < 2. PlayoffOdds no longer repeats it (its "This week" line was a Season-tab echo);
    the rooting guide's Packers row carries it, same seed, same numbers. The stakes come from
    `useGameStakes(game, active)` (GameStakes.jsx — re-read every 2 min, memoized by table +
    opponent), which the LIVE hero reuses for "Playoff odds right now 71% · 79% if they hold on ·
    48% if not": the win/loss odds weighted by the live win probability. AFTER a final the hero
    closes the loop with "Playoff odds 50% → 66%" (+ a 0–100 track, "a loss would have left them
    at 32%") from `resultMove()` in playoffSim.js: before/after/other on the seed of the table
    WITH the result, so `after` is exactly the dials' number. Whether the standings already count
    the game is read from GB's record vs the schedule's (after-game record = counted, before-game
    = not yet, anything else = skip). The final-score share card prints the same line.
  - `src/rooting.js` holds the rooting guide's arithmetic (`buildWeek`, `swing`, `rootingRows`)
    so the section, the bar TV board and the newsletter card list the same rows in the same order.
  - `RootingGuide` ("Who to root for in Week N") — every game of the week that touches the NFC
    table, run both ways through `gameOutcomes()` on the table's ONE seed (`seedFrom`), biggest
    swing first, the Packers' own game pinned on top as the yardstick; AFC-only games are
    skipped (they can't move an NFC-only model). Live rows show the score colored by whether
    it's going Green Bay's way; finals say ✓/✗. A final the standings ALREADY count (board
    records == table records — a final's scoreboard records are post-game) is taken back out
    before both outcomes are run; one the table hasn't caught up with is run as pending; a
    mismatch either way is skipped. Results memoize by seed + game and the first pass yields
    between games (~10 ms a sim on a laptop, ~25 sims a week). Polls 1 min while a slate game
    is live, 5 min otherwise. Week from `fetchPickemWeek`, so it sits out the postseason.
  - CLINCH: ESPN's standings `clincher` (z division, y/x playoff spot, * No. 1 seed, e out)
    rides the standings rows. `openRace()` in playoffSim.js says which odds are still a
    question — the playoff spot, then the division once the spot is clinched, then nothing — and
    GameStakes + RootingGuide measure THAT race; PlayoffOdds' dials print In/Out instead of a
    simulated 97% once ESPN has settled it. The hero wears a gold "✓ Clinched…" chip and, once
    per device per clinch level (localStorage `packersClinch:SEASON`), the touchdown-style gold
    takeover. No storage → no takeover (it would replay on every visit).
  - `PickYourPath` ("Call the rest of the season") — W/L buttons on each remaining Packers game;
    `simulatePath()` re-runs the house sim with those results in the table, on the seed of the
    table AS IT STANDS, so an empty path is exactly the dials' number and a lone pick on the next
    game equals the hero's stakes figure. Under it "What record gets them in": `simulate()`'s
    `byWins` tally (how often each final record made the field; records seen in < 1% of sims are
    left out). Follows `openRace` like the stakes (division odds once the spot is clinched, hidden
    once both are settled). A path travels as `?path=12w13l14w` (week + result), read once on
    load; embedded, the share link points at the WPR page, which only delivers the picks if the
    host page forwards `?path=` (README snippet — same lines that forward `?tab=`). No
    persistence by design: a stale scenario greeting a returning reader would read as the odds.
  - The rooting guide sorts by the swing it PRINTS (unrounded gap only as the tiebreak) — sorted
    on the unrounded gap alone, "3 pts" sat above "4 pts". `WhereToWatch`'s heading names the
    game ("Catch Wednesday's game" inside a week, "today's" on the day, "the next game" beyond):
    it said "this week" through the bye.
  - `src/calendar.js` — "Add to calendar": an .ics built in the browser (hero: the next game;
    Schedule tab: every upcoming game with a real kickoff time). Each event carries how to watch,
    the sold game-day venues by name + address (no claim about their TVs) and the title sponsor.
    A one-time file, and the Schedule button says so. `STREAMING_ONLY` in config.js marks
    streaming broadcasters (Netflix, Prime Video…): the pregame hero prints "Streaming on Netflix
    — no national TV channel", which is all the feed supports — local over-the-air simulcasts
    vary by market, so nothing claims "only".
  - GUESS POOL (Dec 2026, after a reader drew a reserve with a handful of snaps): the answer is
    a NOTABLE Packer, past or present — never just anyone on the 53. Today's side: the depth
    chart's first string (`fetchStarters`, core `…/seasons/YYYY/teams/9/depthcharts`, ~21 KB;
    rank 1 everywhere, top three WRs, kicker + punter) plus the top three on each team leader
    board (an injured starter drops off the depth chart but stays on the boards; a QB counts only
    from the top of one). The other side: ~50 retired greats in `src/guessLegends.js`, GENERATED
    by `scripts/guess-legends.mjs` (the name / Packers number / position list is hand-kept there;
    rookie year, seasons, height, college and the headshot id come from ESPN's athlete record,
    hand values for the pre-1990 players ESPN lacks; players ESPN still lists as active are
    skipped). Finished careers, baked once — the lambeauHistory precedent, not a data cron. The
    day's hash picks the side (~half each). Everyone on the roster and every great is GUESSABLE.
    Clues are position, number, ROOKIE year, NFL seasons, height, college — age was dropped, it
    means nothing for a retired player. No silhouette hint for greats without an ESPN photo.
  - `GuessGame` (tab `guess`, "Guess the Packer"; rules in `src/guess.js`) — the daily game: one
    mystery player from the pool above, eight guesses, six clues a guess (position, number,
    rookie year, seasons, height, college: green right, gold close, an arrow toward the answer), a
    silhouette hint after four misses, a streak, and a no-names emoji grid to share. NO backend:
    the day's player is derived from the Green Bay date and the pool (`answerFor` — lowest
    hash of day + player, walked forward from Sept 1 so nobody repeats inside 21 days). A roster move can reshuffle the sequence; a game
    under way stays pinned to its player in localStorage (`packersGuess:SEASON`, which also
    holds the streak — per device, by design). The suggestion list shows names ONLY (position or
    number there would give the clues away). `GuessPromo` is the Season tab's door to it (4th
    on quiet days, last on game day). Slot `SPONSORS.guess`: the lockup shows once sold or in
    ?demo — unsold there is NO "available" card above the game (230px before the first guess).
    The silhouette is the transparent headshot under `filter: brightness(0)`; any background on
    the <img> itself gets blackened too, so the tint sits on a wrapper.
  - `ColdLedger` (Schedule tab, "Lambeau by the thermometer") — where the next home game's
    forecast would rank among every Lambeau kickoff since 2000, the home record by temperature
    band, the ten coldest kickoffs; the hero's forecast line adds "would be the Nth-coldest
    Lambeau kickoff since 2000" for a top-25 forecast. Data in `src/coldLedger.js`: FINISHED
    seasons come from `src/lambeauHistory.js`, GENERATED once a year by
    `scripts/lambeau-history.mjs <last completed season>` (ESPN schedules + Open-Meteo's archive).
    This is deliberate and is NOT the forbidden committed-data pattern: finished seasons never
    change (nothing to keep in sync), and building the same list in the browser would cost every
    reader 27 schedule reads of ~300 KB each plus 27 weather reads. The season in progress is
    still live (the schedule already loaded + ONE archive read, `fetchKickoffTemps`). Don't
    extend the baked file to anything that can change. Guard: if the file is more than one
    season behind, `loadLedger()` throws and the section hides. Starts at 2000 because ESPN's
    1999 kickoff times are midnight placeholders. Temperatures are reanalysis ESTIMATES
    interpolated to the kickoff minute (2008 title game −2°F vs the official −1°F; 2014 wild
    card 5°F, matching) and every surface says so; air temperature, never wind chill.
  - `TvBoard` (`tv.html`, own Vite entry) — the bar TV board for a sold game-day venue's own
    screens: the Packers' game at TV size, a rail rotating every 15 s through the rooting rows
    (`buildWeek`, exported from RootingGuide.jsx), the NFC picture and the division, the venue's
    specials pinned under the rail, and a footer with the venue, the title sponsor and
    `public/qr-tracker.svg` (static QR to the WPR page, made with Python `segno`). No
    interaction: polls (20 s live / 60 s idle), takes the gold touchdown sweep on a new Packers
    score, holds a screen wake lock, reloads itself between 4 and 5 a.m. Sized in `--u`
    (1% of screen height, capped to 16:9). `?venue=N` picks the Nth `WATCH_VENUES` entry.
    No service worker on this page, on purpose.
  - `PlayoffBracket` (Race tab, leads it once it exists) — "The NFL playoffs": every postseason
    game on a round rail (wild card / divisional / conference / Super Bowl), opening on the round
    being played; the Packers' games wear the gold top rule. `fetchPlayoffs()` reads
    `site.api…/scoreboard?seasontype=3&week=1|2|3|5&dates=SEASON` (week 4 is the Pro Bowl) and
    returns null until the wild-card games carry REAL teams: all season the feed holds
    "TBD v TBD" placeholders (team ids -1/-2, midnight kickoffs — verified Dec 2026). The feed has
    no seeds (`curatedRank` 99), so the cards join the standings' `playoffSeed`. It shows whether
    or not the Packers are in: without it the Race tab has nothing new from Week 18 to February.
  - `SeasonReview`'s "Share the season as a card" uses the stat card with `dense` chips: a W or L
    per game in ONE row (the plain chips cap at 16 — a 17-game season lost its finale).
  - `Transactions` ("Latest roster moves") — the club's transaction wire, `site.api…/transactions?team=9`
    (~2.5 KB, CORS-open; one entry per day, the day's moves as a run of sentences that
    `fetchTransactions` splits). `NextOpponents` ("The 2027 opponents") — fourteen from
    `NEXT_OPPONENTS` in config.js (the league's rotation, SET BY HAND each year when SEASON is
    bumped; it hides unless its `season` is SEASON + 1) plus the three same-place finishers read
    from the standings (division order = `playoffSeed` order), starred "as it stands" until every
    team involved has played 17; shown from the last three weeks of the season. Both live on the
    TEAM tab (id `team`, `src/tabs/TeamTab.jsx`: injury report + roster moves + next opponents,
    split out of Schedule in Dec 2026 when it reached seven phone screens — the offseason's
    roster material belongs there, not on Schedule). Once the season is over, and through the
    offseason, the Season tab carries `TeamDoor` (a slim row with the newest move and a button
    through) and `OffseasonClock` ("What's next": a countdown to the next date on the league
    calendar and the dates after it, each addable to a calendar as an all-day event —
    `KEY_DATES` in config.js, SET BY HAND once a year; past dates drop off, so a stale list
    hides itself). `clock` and `team` in SEASON_ORDER, 4th and 5th, under the sold venues.
  - `Deferred` — holds a section back until the reader scrolls near it. Use it for anything
    below a tab's first screens that costs real reads: the Film room's two season boards (every
    game's summary — the tab opened with ~10 MB), the defensive leaders, the team profile, the
    cold ledger. Measured Dec 2026, reads on first open: Film 23 → 5, Season stats 58 → 20,
    Schedule 12 → 5. Two more rules from the same pass: a leader board reads supporting stats
    only for the players IT lists (`BOARD_CATS`), and App fetches the three rivals' schedules
    only on the tabs that draw them (`DRAWS_SCHEDULES`: season, race).
  - The newsletter image has a season-over version (`over` in MiniDigest — same `seasonOver()`
    as the page): the final record + finish + a W/L square per game replace last game / next up,
    then (image only) the playoff round being played and the three latest roster moves. Without
    it the image sat on the Week 18 final until September. `data-race` waits for those reads.
  - `WisconsinPlayoffs` (Race tab, under the bracket) — "Wisconsin in the playoffs": on every
    team in the field, the players from a Wisconsin college (Badgers in red) or born in the
    state; teams still playing lead, eliminated ones dim. `fetchWisconsinTies` = one roster read
    per playoff team (14 × ~27 KB gzipped), so it exists only while the bracket does. The TV
    board gets the same bracket as a rail panel (the round being played, ONE line a game — six
    wild-card games on two lines ran into the venue's specials). And once the Packers' season is
    over (`seasonOver()`), the TV board's BIG panel stops being their last final: it shows the
    playoff game being played or the next one up, their final record on a strip beneath; with
    no bracket, or after the Super Bowl, the final record at full size. A live playoff game's
    round is re-read every 20 s (`fetchPlayoffRound`), the pace of a Packers game. `GamePreview`
    lists the same Wisconsin ties for the opponent of any upcoming game (one roster read, on open).
  - `ThisDay` reads `src/gamesHistory.js` — every Packers game 1999 → last completed season,
    GENERATED once a year by `scripts/games-history.mjs <season>` and loaded (17 KB, its own
    chunk) when the section nears the viewport. It used to sweep 27 seasons' schedules in the
    browser: ~30 requests, 9 MB, for one sentence. Same precedent and same guard as
    lambeauHistory (more than a season behind → the section hides). ONE COMMAND runs the yearly
    rollover: `npm run rollover -- <season just finished>` regenerates the three baked files,
    then prints a checklist of what is set by hand in config.js (SEASON, KEY_DATES,
    NEXT_OPPONENTS) and whether each is current; `npm run rollover -- --check` prints the
    checklist alone. It commits nothing. That covers both history scripts
    plus `scripts/guess-legends.mjs` (rows ending in 'keep' are greats ESPN still
    lists as active — Rodgers, Crosby, Cobb, Bakhtiari — whose seasons count needs the rerun).
    The guess game also prints "Yesterday's Packer" (the stored one if the reader played).
  - `GameArchive` (Schedule tab, last, `Deferred`) — "Every game since 1999": the same baked file,
    searchable by opponent, season, wins/losses and playoffs; the record for the slice is written
    above the list and each row opens its box score (rows carry home/away + the ESPN event id).
    No request until a box score is opened.
  - ESPN HAS NO SCORE for seven Monday-night games of 1999–2001 (final, 0–0, in every feed —
    found Dec 2026 when the archive printed ten ties). Both generators carry the real scores by
    hand (`MISSING` in games-history.mjs, sourced) and STOP on any other 0–0 final. The cold
    ledger had counted two of them as 0–0 home games until then.
  - `PlayoffPicture` — "If the season ended today": seeds 1–7 as wild-card weekend pairs them
    (2v7, 3v6, 4v5, 1 rests), the hunt behind them, one sentence on the Packers vs the cut line.
    Seeds are ESPN's `playoffSeed` (tiebreakers applied — don't re-derive them). Reads App's
    bundle; flips to "The NFC playoff field" when every team has played 17.
  - `RoadAhead` rates each remaining opponent by its current record BLENDED with last season's,
    the latter counting as `PRIOR_GAMES` = 6 games (a win% correlates ~⅓ year to year, which is
    the reliability of six current games under the same 12-game constant). One formula for every
    phase — with no games played it is exactly the classic preseason SOS. Don't go back to raw
    current records: after Week 2 they rated a 2–0 Raiders team (3–14 the year before) as a
    1.000 opponent and ranked the division's roads by who happened to win in September.
  - `LiveField` — the live hero's field strip (ball spot, blue line of scrimmage, yellow line to
    gain, drive band, red zone) + the "Packers ball · 3rd & 9 at DET 14" caption. Drawn in
    PACKERS terms by `fieldState` in api.js: GB's end zone is always on the left, so the picture
    never flips with possession. The hero around it adds a win-probability sparkline, gold
    scoring plays, and the TOUCHDOWN moment — a 5-second gold sweep on a NEW Packers scoring play
    (by id; the first summary after page load only sets the baseline, so nothing replays). Under
    the sparkline: "Biggest win-probability swings so far" (`swingPlays` in games.js — snap WP
    only, moves of 5+ points, 3 on desktop / 2 on a phone), each marked on the sparkline as a
    green/red dot (HTML dots over the stretched SVG, so they stay round). The gold moments speak
    through ONE always-mounted `role=status` region; the overlays themselves are aria-hidden.
  - `Status` — `Loading` + `ErrorState`.

## Phase-awareness (the offseason is a first-class state)

`fetchStatsSeason()` in api.js: the numbers describe `SEASON` once it has a completed
regular-season game, else `SEASON - 1`. Standings/leaders/race/film room show last
season's finals (each labels itself "Final 2025 …"), the hero counts down to kickoff, and
everything flips automatically after Week 1. `PlayoffOdds` and `VsNorth`'s current-season
mode simply wait. This is one deterministic source per phase — NOT a fallback chain. Don't
"simplify" it away and don't special-case dates.

## Data notes (verified July 2026)

- Packers `TEAM_ID = 9`, abbr `gb`. NFC North ids: GB 9, CHI 3, DET 8, MIN 16.
- Schedule: `site.api…/teams/gb/schedule?season=YYYY&seasontype=1|2|3` (pre/reg/post).
  Postseason/preseason 404 or come back empty until published — `fetchSeasonGames()`
  tolerates that for types 1/3 only; the regular season fails fast.
- Standings: `site.api…/apis/v2/…/standings?season=YYYY&level=3&seasontype=2` —
  division-grouped, every stat (incl. playoffSeed, division/home/road records) inline. NOT
  published for a season until it exists; `fetchStandings` throws then (callers on the
  current season treat that as "not yet"). KEEP `seasontype=2` pinned: the bare call
  follows the league clock and serves PRESEASON records in August (GB 2–1 under
  `season=2026`, verified Sep 2026) — it would poison the Pulse the evening the tracker
  flips to the new season. Each entry also carries `playoffSeed` 1–16 per conference (ESPN's
  tiebreakers applied) and, once the math settles it, a `clincher` stat whose displayValue is
  z / y / x / * / e (verified on the 2025 finals, Nov 2026; absent mid-season until earned).
- Summary: `site.api…/summary?event=ID` carries box score, drives (w/ per-play
  `statYardage` + `type`), `winprobability` (per play, home %), `scoringPlays`, per-team
  `leaders`, and header linescores — one cached read powers the hero final state, box
  score modal, film room and digest.
- Team leaders: `sports.core.api…/seasons/YYYY/types/2/teams/9/leaders` — values inline,
  athletes as `$ref`s; ids parse out of the URL and resolve through the roster (leaders
  who left the club get one pooled athlete read each).
- League leaders (rank chips): `sports.core.api…/seasons/YYYY/types/2/leaders?limit=5`.
- Team statistics (+NFL ranks!): `sports.core.api…/seasons/YYYY/types/2/teams/ID/statistics`.
  The ranks follow the RAW VALUE, not good/bad: `totalGiveaways` ranks most-first (seven
  giveaways = #1, zero = #31 — verified Sep 2026). Anywhere a rank chip is shown, use a
  higher-is-better stat (`turnOverDifferential`, `totalTakeaways`) so "#1" always means best.
- Athlete statistics, SEASON-PINNED: `sports.core.api…/seasons/YYYY/types/2/athletes/ID/statistics`
  — the source for the leader boards' supporting lines and the player card's season tiles
  (`fetchAthleteSeasonStats`, keyed `category.stat` because names collide: a QB's
  `passing.sacks` is sacks TAKEN, `defensive.sacks` is sacks made). Use THIS, not the overview
  feed's "Regular Season" split: that split follows the LEAGUE clock rather than the season the
  page is describing, so all offseason it returns a row of `-` for most of the roster (it
  rendered "- TD · - INT" under the boards and emptied the player card until Sept 2026). The
  overview feed is still correct for the CAREER split, which is what the card's career line uses.
- FPI pregame projection: `sports.core.api…/events/ID/competitions/ID/predictor` —
  `homeTeam/awayTeam.statistics` carry `gameProjection` (win %). Regular/postseason only;
  labeled as ESPN's model wherever shown, never blended with the house Monte Carlo.
  `fetchProjection` caches BOTH sides per game (the hero's `fetchPredictor` derives the
  Packers side from it); `fetchWeekProjections` pools a whole slate for the pick'em. The
  pregame figure STAYS published after the final (verified Sep 2026), so a finished week
  grades against the model with no stored copy.
  (The sibling `…/odds` endpoint works too — spread/O-U from DraftKings — but is UNUSED
  pending WPR's editorial call on betting content.)
- FPI power index, PER TEAM: `sports.core.api…/seasons/YYYY/powerindex/9` (~2 KB gz, CORS-open;
  the league list `…/powerindex?limit=40` is 310 KB). `predictives` carry the road to the Super
  Bowl in PERCENT (`probmakeplayoffs` 40.8 → `probmakedivplayoffs` → `probmakeconfchamp` →
  `probmaketitlegame` → `probwintitle`), plus `fpirank` and `projectedw`; refreshed daily
  (~06:00Z). `fetchPowerIndex` → `SuperBowlRoad`, the funnel under the house dials in
  PlayoffOdds — labeled as ESPN's model, compared with ours in one sentence, never blended.
- League scoreboard: `site.api…/scoreboard` — bare call reports where the league clock
  stands (`season.type` 1/2/3 + `week.number`); `?seasontype=2&week=N&dates=YYYY` pins one
  regular-season week (16ish events, both competitors inline). Feeds the pick'em via
  `normalizeLeagueGame` (neutral, both sides — NOT normalizeEvent's one-team perspective).
  Scheduled games carry placeholder "0" scores — normalize them to null. While a game is
  on, `competitions[0].situation.lastPlay.probability.homeWinPercentage` is the live win
  probability (`homeWinPct` on the normalized game — the pick rows show it in place of
  FPI). Future weeks' slates (and their FPI projections) are published all season, which
  is what lets the pick'em open the next week early.
- Roster: `site.api…/teams/9/roster` — bios + in-season injury tags ride along (that's the
  injury report's source; the dedicated injuries endpoints are ref-soup or 404).
- Game logs: `site.web.api…/athletes/ID/gamelog?season=YYYY` — parallel `names`/`labels`
  arrays; columns are primary-category-first per player.
- Logos: `https://a.espncdn.com/i/teamlogos/nfl/500/{abbr}.png` (abbr map in config).
  Headshots: `https://a.espncdn.com/i/headshots/nfl/players/full/{id}.png` — ~270 KB each, so
  never render it small. `headshot(id, size)` in config.js takes the CSS size the image draws
  at and returns ESPN's image-combiner copy (`/combiner/i?img=…&w=96|180|280&h=…`, ~8/26/60 KB)
  whose height covers that size at 2×. Every call site passes its size (verified Sep 2026).
- `timeValid: false` on an event = kickoff not set yet (late-season flex) → render "TBD",
  never a fake midnight time. The DATE is a placeholder too (Week 18 carries one day while ESPN's
  note says "Flex Game: 1/9 or 1/10"), so untimed games print "Date TBD", not a weekday. That
  note is also why the hero takes `game.note` as its label only in the postseason.
- LIVE-GAME quirks (verified during GB–ATL, Sep 24 2026 — invisible outside a game window):
  the SCHEDULE feed carries no `score` field at all for a game in progress and its clock runs
  ~45s behind, so `fetchSeasonGames` overlays the in-progress game's live fields from the
  scoreboard (`withLiveScore`). And the live SUMMARY lists the drive in progress in BOTH
  `drives.previous` and `drives.current` (same drive id) — `liveExtras` dedupes, or the hero
  prints the latest play twice. Finals are unaffected by either. Timeouts, quarter ends and the
  two-minute warning sit in the same play list with JUNK spots (down -1, yard line 0 — GB–DET,
  Oct 2026): `NOT_A_SNAP` (games.js) filters them before anything reads a field position or lists
  plays — and `snapWinProbability()` drops their WIN-PROBABILITY entries too: one "Official
  Timeout" carried 56.6% between two 97% plays (GB–CAR, Oct 2026), which named a harmless catch
  the game's "41-point swing" turning point. Every WP consumer (gameFlow, liveExtras) reads
  through it.
- Do NOT read `/teams/9/transactions` (returns `{}`) or the core injuries list (70 refs =
  fan-out soup). The roster injuries field is the one correct source.
- ESPN's schedule archive is solid back to 1999 — that's `ThisDay`'s range. Jan/Feb dates
  also sweep seasontype=3 (playoff games land in the season's following calendar year).

## Design principles in force

Surgical changes; one correct path, no fallbacks; fail fast; clarity over compatibility;
each component one responsibility; don't overengineer. Match these when editing.

House conventions, so a new surface doesn't invent a fourth grammar:

- **Gold accents sit on TOP.** Every card, callout and modal marks itself with
  `borderTop: 3–4px solid gold` (hero, sponsor lockups, storylines, this-day, next-at-Lambeau,
  the turning point, player/box-score modals, the minis). There is no gold side border. A
  colored LEFT border is reserved for encoding data, not for decoration — `Schedule` uses a
  green left edge to mark home games, and that is the only one.
- **Records take en dashes** (4–3, 1–2): ESPN hands records over as '1-2'; `dash()` in api.js
  normalizes them at the source (compare against '0–0', not '0-0'). ESPN's scoring-play
  shorthand ("34 Yd pass … Kick)") goes through `scoringText()` in games.js before display.
- **Numbers are tabular.** `body { font-variant-numeric: tabular-nums }` in styles.css; don't
  fight it, and don't re-declare it per component.
- **Nothing under 10px, nothing tappable under 24px tall.** The Oct 2026 critique found 8–9.5px
  pills/badges/labels and 12–16px-tall text links (Preview, Share, Tickets) — readers are on
  phones in a ~350px embed. Text links get vertical padding, not a bigger font.
- **Charts say only what the data says.** Bars on a fixed scale from a meaningful zero (Road
  ahead draws from a .500 schedule, never min-to-max), straight segments for weekly data (the
  race chart), and colors that mean good/bad FOR GREEN BAY on both sides of the ball (Drive DNA).
  The film room's turning point is the biggest swing toward the WINNER, not toward the Packers.
- **The browser's own surfaces are themed** in styles.css — selection, scrollbar, focus ring,
  underline offset, and `.field` for the one native `<select>`. A new native control gets
  `.field`, not a fresh inline border.

## Dev / deploy

```bash
npm install
npm run dev        # http://localhost:5173/wpr-packers-tracker/
npm run build
```
```bash
npm run build && npm run smoke   # the pre-deploy check, locally
```
`scripts/smoke.mjs` loads every page of the built site in headless Chromium — each tab, the
minis, the TV board, sponsors/rules — in the season's real state and in mocked live / fresh-final
/ clinched / eliminated states, and fails on an uncaught error, the error boundary, an empty
page, or a page wider than its screen (351px for tabs). deploy.yml runs it before publishing a
push (not on the twice-daily image refresh); a failure leaves the previous release live. It
asserts NOTHING about data, on purpose: an ESPN outage must not block a deploy. Add a line to
its `visits()` for any new page, tab or rare state. One visit clicks through every tab in
turn, which is what exercises the lazily loaded chunks the way a reader does. Escape hatch for a false alarm: run the
workflow by hand with `skip_smoke`.

Push to `main` → auto-deploys via `.github/workflows/deploy.yml`. Set Pages source to
"GitHub Actions" once in repo Settings.

Contest backend (only when working on the contest):
```bash
cd worker && npm install && npm run migrate:local && npm run dev   # http://localhost:8787
```
`VITE_CONTEST_API=http://localhost:8787` in `.env.local` points the tracker at it. Pushes
touching `worker/` deploy via `.github/workflows/deploy-worker.yml` (needs the two Cloudflare
repo secrets — setup in `worker/README.md`).

## Windows (rpfly machine) reminders

- PowerShell 5.1 chains with `;` not `&&`.
- If `.github/` or `.gitignore` vanished on unzip, restore from `docs/deploy.yml.txt`
  and the README.
- Project path: `C:\Users\rpfly\Projects\wpr-packers-tracker`.

## Second external API (deliberate, not drift)

`src/weather.js` talks to Open-Meteo (free, keyless, CORS-open) for the kickoff forecast
on upcoming HOME games — Lambeau weather is half the story of December football. Same
rules as the ESPN client: browser fetch, fail fast, no caching, and the hero/mini render
nothing on failure. Don't add more external APIs without the same justification (keyless +
CORS-open + fail-soft + small).

`public/og-card.png` (social share card) is generated by `scripts/og-card.py`
(Python/Pillow, downloads brand fonts at run time) — rerun it only when branding changes.

`docs/sponsor-deck.pptx` (the sales deck) is generated by `scripts/sponsor-deck.cjs`
(pptxgenjs + react-icons from the GLOBAL npm root — see the script header) and pulls its
screenshots from `docs/media/`, which `scripts/media-shots.mjs` regenerates (Playwright
shots of the built site in demo mode — run `npm run build` first). Rerun both after
inventory or branding changes.

`digest.png` (the email-newsletter image) is generated in CI by
`scripts/render-digest.mjs` (Playwright headless screenshot of `mini-digest.html`) and
published to the Pages root. It is NOT committed — it's built fresh on every deploy and on
the twice-daily `schedule` in `deploy.yml`. The newsletter embeds it as
`<img src=".../digest.png">` (snippet in README); the live data still comes from the
browser, this is just the email-safe rendering of the same card.

## Third external API (deliberate, not drift)

`src/wpr.js` reads WPR's own recent Packers coverage from the WordPress REST API
(`/wp-json/wp/v2/posts?categories=<Green Bay Packers>`), rendered by `Coverage.jsx`. Same
rules as the other clients: browser fetch, keyless, CORS-open (WP echoes the Origin —
note Cloudflare 403s server-side/datacenter requests but allows genuine browsers),
fail-soft (the section renders nothing on error), deferred until near the viewport, and
`_fields`-trimmed so the payload stays small. This is a live read of WPR's CMS, NOT the
forbidden scraper/committed-JSON pattern. Category id + endpoints live in `config.js`
(`WPR_NEWS`; set null to hide the section). Article links use `target=_top` to drive
readers into WPR's coverage.

## Possible next features

(Shipped at v1: featured-game hero w/ countdown + live situation + win probability +
linescore + top performers, matchup comparison, phase-aware pulse w/ kickoff countdown +
pace bar, standings w/ form strips + vs-North, week-by-week race chart, playoff-odds sim,
strength of schedule, full-season schedule w/ box scores + home-game ticket links (feed's
Vivid Seats deep links; `TICKETS_OVERRIDE_URL` swaps in a WPR affiliate destination),
next-at-Lambeau w/ forecast, injury report, WPR newsroom feed, this-day-in-history,
offense/defense leaders w/ NFL rank chips + supporting stat lines, team profile as a
league-ladder dot plot, film room (win probability + scoring plays + chunk plays) +
season chunk-play leaderboard + drive-DNA panel, player cards w/ season tiles +
game-by-game spark bars + full-season game logs, shareable canvas stat cards
(src/share-card.js — Pulse + MilestoneWatch; carries the title sponsor into feeds; plus the
FINAL-SCORE card, portrait 1080×1350, from the hero's "Share the final score" button: score,
result line, win-probability line, top performers — type + shapes only, no logos, so the canvas
never taints),
hero rivalry ledger on division games (fetchRecentMeetings),
data-written storylines lede, milestone watch (paces from Week 4), FPI line on the hero,
deep-linkable tabs (`?tab=`), three minis + the email digest PNG.)

- Betting line on the hero/matchup (the odds endpoint is probed and works — DraftKings via
  ESPN) — needs WPR's editorial sign-off on gambling content first.
  (The pick'em shipped Aug 2026 as its own tab — full weekly NFL slate, WPR-approved;
  Sep 2026 added the FPI head-to-head, week rail, tiebreaker and share cards.)
- Pick'em extensions, each small: confidence points (rank the calls 1–16); an
  against-the-spread mode (the scoreboard's `odds` carries the DraftKings line — same
  editorial sign-off as above); a `?week=` deep link into the rail.
- Plausible public dashboard links per sponsor once the account is live.

Keep each as a small, self-contained addition.
