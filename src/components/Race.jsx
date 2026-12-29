import { useEffect, useRef, useState } from 'react'
import { useIsNarrow } from '../useIsNarrow.js'
import { theme } from '../theme.js'
import { DIVISION, DIVISION_NAME, TEAM_COLORS, TEAM_ID, teamLogo, SEASON } from '../config.js'
import { raceByWeek } from '../games.js'
import { Loading, ErrorState } from './Status.jsx'

// The NFC North race, week by week — games back of the division lead, derived client-side from
// the four teams' schedules. Before Week 1 it replays last season's race, clearly labeled.
//
// Drawn in plain SVG. It used to be a recharts LineChart, and recharts is 105 KB gzipped — half
// the JavaScript the default Season tab shipped, for one four-line chart. The film room's
// win-probability chart still uses recharts; this tab no longer loads it at all.
//
// Nov 2026 redraw ("a bit bland"): every team's line at full color with a dot per week, tied
// teams fanned a few pixels apart instead of hiding under one another, a soft green band for
// the ground between the Packers and first place, their wins and losses marked on their own
// line, their low point called out, end labels that read as a standings table, and a sentence
// above the chart written from the data. Still only what the data says: weekly points, straight
// segments, a fixed zero at first place.

const H = 320
const IDS = Object.keys(DIVISION)
const ME = String(TEAM_ID)
const r1 = (v) => Math.round(v * 10) / 10
// 1.5 → "1½", 0.5 → "½" — how a standings page writes games back.
const half = (v) => (Number.isInteger(v) ? String(v) : `${Math.floor(v) || ''}½`)
const recText = (r) => (r ? `${r.w}–${r.l}${r.t ? `–${r.t}` : ''}` : '')

// Straight segments, week to week. The standings only change on game days, so a smooth curve
// (this used to be monotone-cubic, d3's curveMonotoneX) drew mid-week movement that never
// happened; a straight line between weekly points claims nothing in between.
function linePath(pts) {
  return pts.map((p, i) => `${i ? 'L' : 'M'}${r1(p.x)},${r1(p.y)}`).join('')
}

const gbText = (gb) => (gb === 0 ? 'leads' : `${half(gb)} back`)

// Week labels that fit the width: first and last always (the last is "where the race stands
// now"), the rest spaced so no two labels touch — nine across a phone overlapped.
function weekTicks(n, plotW) {
  if (n === 1) return [0]
  const step = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(plotW / 46))))
  const ticks = []
  for (let i = 0; i < n; i += step) ticks.push(i)
  const last = n - 1
  if (ticks[ticks.length - 1] !== last) {
    if (last - ticks[ticks.length - 1] < step * 0.6) ticks.pop()
    ticks.push(last)
  }
  return ticks
}

function RaceChart({ data }) {
  const ref = useRef(null)
  const [width, setWidth] = useState(0)
  const [hover, setHover] = useState(null)
  const narrow = useIsNarrow()

  // Draw at the container's real pixel width (text stays 10–11px on a phone; a scaled viewBox
  // would shrink it).
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => setWidth(el.clientWidth)
    measure()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure)
      return () => window.removeEventListener('resize', measure)
    }
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // The right margin holds the end labels: logo + record on a phone, the club's name too (and
  // the Packers' games back) where there's room.
  const PAD = { top: 14, right: narrow ? 66 : 168, bottom: 26, left: 28 }
  const n = data.length
  const last = data[n - 1]
  const maxGB = Math.max(1, ...data.flatMap((r) => IDS.map((id) => r[id] ?? 0)))
  const yTop = Math.max(2, Math.ceil(maxGB)) // one game back shouldn't draw a 0–4 axis
  const plotW = Math.max(0, width - PAD.left - PAD.right)
  const plotH = H - PAD.top - PAD.bottom
  const x = (i) => (n === 1 ? PAD.left + plotW / 2 : PAD.left + (i / (n - 1)) * plotW)
  const y = (gb) => PAD.top + (gb / yTop) * plotH
  const yStep = yTop > 8 ? 2 : 1
  const yTicks = []
  for (let v = 0; v <= yTop; v += yStep) yTicks.push(v)

  // Teams level with each other fan out a few pixels around their true spot, so a three-way tie
  // shows three lines instead of one. The Packers keep the true spot whenever they're in the tie.
  const FAN = 3.2
  const spot = (row, id) => {
    const gb = row[id] ?? 0
    const tied = IDS.filter((o) => (row[o] ?? 0) === gb)
    if (tied.length < 2) return y(gb)
    const others = tied.filter((o) => o !== ME)
    if (id === ME) return y(gb)
    const k = others.indexOf(id)
    const slots = tied.includes(ME) ? others.map((_, j) => (j % 2 ? 1 : -1) * Math.ceil((j + 1) / 2)) : others.map((_, j) => j - (others.length - 1) / 2)
    return y(gb) + slots[k] * FAN
  }

  // Direct labels at each line's right edge instead of a legend — nudged apart so teams bunched
  // together don't overlap: greedy top-down pass.
  const labelY = {}
  let prevY = -Infinity
  IDS.map((id) => ({ id, gb: last[id] ?? 0 }))
    .sort((a, b) => a.gb - b.gb || (last.rec?.[b.id]?.w ?? 0) - (last.rec?.[a.id]?.w ?? 0))
    .forEach(({ id, gb }) => {
      const ly = Math.max(y(gb), prevY + 18)
      labelY[id] = ly
      prevY = ly
    })

  // Rivals first, then the Packers on top.
  const order = [...IDS].sort((a, b) => (a === ME ? 1 : 0) - (b === ME ? 1 : 0))

  // The Packers' low point — the week they were furthest back — gets a note, unless it's now
  // (the end label already says it) or they've never trailed.
  const lowAt = data.reduce((best, row, i) => ((row[ME] ?? 0) > (data[best][ME] ?? 0) ? i : best), 0)
  const low = data[lowAt][ME] ?? 0
  // Not when they sit at that depth right now: the end label and the sentence above already say it.
  const showLow = low > 0 && lowAt !== n - 1 && n > 2 && (data[n - 1][ME] ?? 0) !== low

  // Screen readers get the standings the picture shows, in words.
  const summary = `Games back of the ${DIVISION_NAME} lead, week by week, through ${last.week}. Now: ` +
    IDS.map((id) => ({ id, gb: last[id] ?? 0 })).sort((a, b) => a.gb - b.gb)
      .map(({ id, gb }) => `${DIVISION[id]} ${gb === 0 ? 'lead' : `${half(gb)} back`}`).join(', ') + '.'

  const onMove = (e) => {
    const box = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - box.left
    let best = 0
    for (let i = 1; i < n; i++) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i
    setHover(best)
  }
  const hv = hover != null && hover < n ? hover : null
  const flip = hv != null && x(hv) > width - (narrow ? 190 : 330)

  const mine = data.map((row, i) => ({ x: x(i), y: y(row[ME] ?? 0) }))

  return (
    <div ref={ref} style={{ position: 'relative', width: '100%', height: H }}>
      {width > 0 && (
        <svg width={width} height={H} role="img" aria-label={summary}
          onPointerMove={onMove} onPointerLeave={() => setHover(null)}
          style={{ display: 'block', touchAction: 'pan-y', overflow: 'visible' }}>
          {/* hit area, so the empty plot answers the pointer too */}
          <rect x={PAD.left} y={PAD.top} width={plotW} height={plotH} fill="transparent" />

          {yTicks.map((v) => (
            <g key={v}>
              {v > 0 && <line x1={PAD.left} x2={PAD.left + plotW} y1={y(v)} y2={y(v)} stroke={theme.rule} strokeDasharray="2 4" />}
              <text x={PAD.left - 8} y={y(v) + 3.5} textAnchor="end" fontFamily={theme.sans} fontSize={10} fill={theme.muted}>{v}</text>
            </g>
          ))}
          <line x1={PAD.left} x2={PAD.left + plotW} y1={PAD.top + plotH} y2={PAD.top + plotH} stroke={theme.rule} />

          {/* The ground between the Packers and first place, week by week. */}
          {n > 1 && (
            <path d={`M${r1(mine[0].x)},${r1(y(0))}${mine.map((p) => `L${r1(p.x)},${r1(p.y)}`).join('')}L${r1(mine[n - 1].x)},${r1(y(0))}Z`} fill={theme.green} fillOpacity={0.07} />
          )}
          {/* first place */}
          <line x1={PAD.left} x2={PAD.left + plotW} y1={y(0)} y2={y(0)} stroke={theme.ink} strokeWidth={1} strokeOpacity={0.35} />
          <text x={PAD.left + 4} y={y(0) - 5} fontFamily={theme.sans} fontSize={10} fontWeight={700} letterSpacing="0.08em" fill={theme.muted}>FIRST PLACE</text>

          {weekTicks(n, plotW).map((i) => (
            <text key={i} x={x(i)} y={PAD.top + plotH + 16} textAnchor="middle" fontFamily={theme.sans} fontSize={10} fill={theme.muted}>{data[i].week}</text>
          ))}

          {hv != null && <line x1={x(hv)} x2={x(hv)} y1={PAD.top} y2={PAD.top + plotH} stroke="#c9c1af" />}

          {order.map((id) => {
            const isMe = id === ME
            const pts = data.map((row, i) => ({ x: x(i), y: spot(row, id) }))
            return (
              <g key={id}>
                {n > 1 && <path d={linePath(pts)} fill="none" stroke={TEAM_COLORS[id]} strokeWidth={isMe ? 3.5 : 2} strokeLinejoin="round" strokeLinecap="round" />}
                {pts.map((p, i) => {
                  if (!isMe) return <circle key={i} cx={p.x} cy={p.y} r={n > 1 ? 2.4 : 4} fill={TEAM_COLORS[id]} />
                  // The Packers' own week: a win filled green, a loss red, a tie gold, a bye open.
                  const res = data[i].res?.[id]
                  const fill = res === 'W' ? theme.green : res === 'L' ? theme.red : res === 'T' ? theme.gold : '#fff'
                  return <circle key={i} cx={p.x} cy={p.y} r={5} fill={fill} stroke={res ? '#fff' : theme.green} strokeWidth={res ? 1.5 : 2} />
                })}
              </g>
            )
          })}

          {showLow && (() => {
            const px = x(lowAt), py = y(low)
            const below = py + 30 < PAD.top + plotH
            const anchor = px < PAD.left + 70 ? 'start' : px > PAD.left + plotW - 70 ? 'end' : 'middle'
            return (
              <text x={px} y={below ? py + 19 : py - 12} textAnchor={anchor} fontFamily={theme.sans} fontSize={11} fontWeight={700} fill={theme.green}
                stroke="#fff" strokeWidth={3} paintOrder="stroke">
                Low point: {half(low)} back
              </text>
            )
          })()}

          {hv != null && order.map((id) => (
            <circle key={`hv-${id}`} cx={x(hv)} cy={spot(data[hv], id)} r={id === ME ? 6.5 : 4} fill="none" stroke={TEAM_COLORS[id]} strokeWidth={2} />
          ))}

          {order.map((id) => {
            const isMe = id === ME
            const gb = last[id] ?? 0
            const cx = x(n - 1)
            const rec = recText(last.rec?.[id])
            return (
              <g key={`end-${id}`}>
                <image href={teamLogo(Number(id))} x={cx + 11} y={labelY[id] - 8} width={16} height={16} />
                <text x={cx + 32} y={labelY[id] + 4} fontFamily={theme.sans} fontSize={11.5} fontWeight={isMe ? 700 : 400} fill={isMe ? theme.green : theme.ink}>
                  {narrow ? rec : `${DIVISION[id]} ${rec}`}
                  {!narrow && isMe && gb > 0 && <tspan fill={theme.muted} fontWeight={400}> · {half(gb)} back</tspan>}
                </text>
              </g>
            )
          })}
        </svg>
      )}

      {hv != null && (
        <div aria-hidden="true" style={{
          position: 'absolute', top: 6, left: x(hv), transform: flip ? 'translateX(calc(-100% - 12px))' : 'translateX(12px)',
          pointerEvents: 'none', background: theme.paper, border: `1px solid ${theme.rule}`, borderRadius: 6,
          padding: '7px 10px', boxShadow: '0 4px 12px rgba(32, 55, 49, 0.10)', fontFamily: theme.sans, fontSize: 12, whiteSpace: 'nowrap',
        }}>
          <div style={{ fontWeight: 700, color: theme.ink, marginBottom: 4 }}>After {data[hv].week.replace('Wk', 'Week')}</div>
          {IDS.map((id) => ({ id, gb: data[hv][id] ?? 0 })).sort((a, b) => a.gb - b.gb).map(({ id, gb }) => (
            <div key={id} style={{ display: 'flex', alignItems: 'center', gap: 7, lineHeight: 1.6, color: id === ME ? theme.green : theme.ink, fontWeight: id === ME ? 700 : 400 }}>
              <span style={{ width: 8, height: 8, borderRadius: 2, background: TEAM_COLORS[id], flexShrink: 0 }} />
              <span style={{ flex: 1 }}>{DIVISION[id]} <span style={{ color: theme.muted, fontWeight: 400 }}>{recText(data[hv].rec?.[id])}</span></span>
              <span style={{ color: theme.muted, fontWeight: 400, marginLeft: 10 }}>{gbText(gb)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// The race in a sentence, written from the rows: where the Packers stand, which way they moved
// this week, and how far back they have been.
function headline(data) {
  const last = data[data.length - 1]
  const cur = last[ME] ?? 0
  const prev = data.length > 1 ? data[data.length - 2][ME] ?? 0 : null
  const leaders = IDS.filter((id) => (last[id] ?? 0) === 0)
  const names = leaders.filter((id) => id !== ME).map((id) => DIVISION[id])
  const list = names.length < 2 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
  if (cur === 0) {
    return leaders.length === 1 ? `The Packers lead the ${DIVISION_NAME}.` : `The Packers share the ${DIVISION_NAME} lead with the ${list}.`
  }
  const move = prev == null || prev === cur ? '' : cur < prev ? `, up from ${half(prev)} back a week ago` : prev === 0 ? ', a week after holding first place' : `, after sitting ${half(prev)} back a week ago`
  const low = Math.max(...data.map((r) => r[ME] ?? 0))
  const lowRow = data.find((r) => (r[ME] ?? 0) === low)
  const tail = low > cur ? ` Their low point was ${half(low)} back after Week ${lowRow.n}.` : ''
  return `The Packers are ${half(cur)} ${cur === 1 ? 'game' : 'games'} back of the ${list}${move}.${tail}`
}

export default function Race({ schedules, season, error }) {
  if (!schedules) return error ? <ErrorState /> : <Loading block />
  const data = raceByWeek(schedules)
  if (!data.length) return <div style={{ fontFamily: theme.sans, fontSize: 14, color: theme.muted }}>The race begins with Week 1.</div>
  const replay = season < SEASON

  return (
    <>
      <p style={{ fontFamily: theme.serif, fontSize: 17, color: theme.ink, margin: '0 0 6px', maxWidth: 640, lineHeight: 1.45, textWrap: 'pretty' }}>
        {replay ? `How the ${season} race unfolded, week by week.` : headline(data)}
      </p>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 14px', fontFamily: theme.sans, fontSize: 11.5, color: theme.muted, margin: '0 0 14px' }}>
        <span>Games back of first place after each week.</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>Packers:
          <span style={{ width: 9, height: 9, borderRadius: '50%', background: theme.green }} /> win
          <span style={{ width: 9, height: 9, borderRadius: '50%', background: theme.red, marginLeft: 5 }} /> loss
          <span style={{ width: 9, height: 9, borderRadius: '50%', border: `2px solid ${theme.green}`, boxSizing: 'border-box', marginLeft: 5 }} /> bye
        </span>
      </div>
      <RaceChart data={data} />
    </>
  )
}
