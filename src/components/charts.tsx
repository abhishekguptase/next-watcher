import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Bar, Slot } from '../lib/stats'

/** Hours for people: "0.4", "7.5", "42". */
export const hours = (n: number) => (n > 0 && n < 10 ? n.toFixed(1).replace(/\.0$/, '') : String(Math.round(n)))

function Frame({ title, note, className = '', head, body, children }: {
  title: string; note?: ReactNode; className?: string; head: string[]; body: (string | number)[][]; children: ReactNode
}) {
  return (
    <figure className={`chart ${className}`}>
      <figcaption><h2>{title}</h2>{note && <p className="muted">{note}</p>}</figcaption>
      {children}
      <details><summary aria-label={`${title} as a table`}>Table</summary>
        <div className="scroll-table"><table><thead><tr>{head.map(h => <th key={h} scope="col">{h}</th>)}</tr></thead>
          <tbody>{body.map(r => <tr key={r[0]}>{r.map((v, i) => i ? <td key={i}>{v}</td> : <th key={i} scope="row">{v}</th>)}</tr>)}</tbody></table></div>
      </details>
    </figure>
  )
}

interface Props { title: string; note?: ReactNode; bars: Bar[]; format?: (n: number) => string; unit: string }

/** Vertical bars for ordered categories. Only the tallest is labelled; the rest show on hover or focus. */
export function Columns({ title, note, bars, unit, format = String }: Props) {
  const max = Math.max(...bars.map(b => b.value)), peak = bars.findIndex(b => b.value === max)
  return (
    <Frame title={title} note={note} head={[title, unit]} body={bars.map(b => [b.label, format(b.value)])}>
      <div className="columns">
        {bars.map((b, i) => (
          <div key={b.label} className="column" tabIndex={0} role="img" aria-label={`${b.label}: ${format(b.value)} ${unit.toLowerCase()}`}>
            <div className="track"><span className="bar" style={{ height: max ? `${(b.value / max) * 100}%` : 0 }}>
              <span className={i === peak && max ? 'value' : 'value tip'}>{format(b.value)}</span></span></div>
            <span className="tick">{b.label}</span>
          </div>
        ))}
      </div>
    </Frame>
  )
}

/** Watching and reading hours over time, stacked. The line above the chart reads out the column you point at. */
export function Timeline({ title, slots }: { title: string; slots: Slot[] }) {
  const [on, setOn] = useState<number>()
  const max = Math.max(...slots.map(s => s.watch + s.read))
  const top = max > 0 ? niceTop(max) : 1
  const s = on === undefined ? undefined : slots[on]
  const total = (k: 'watch' | 'read') => slots.reduce((a, x) => a + x[k], 0)
  // Thirty day numbers don't fit, so name every fifth.
  const every = slots.length > 14 ? 5 : 1
  return (
    <Frame title={title} className="timeline" head={['When', 'Watching', 'Reading']} body={slots.map(x => [x.full, hours(x.watch), hours(x.read)])}>
      <div className="legend"><span className="key watch">Watching <b>{hours(s ? s.watch : total('watch'))} hr</b></span>
        <span className="key read">Reading <b>{hours(s ? s.read : total('read'))} hr</b></span><span className="muted">{s ? s.full : 'In total'}</span></div>
      <div className="plot" onPointerLeave={() => setOn(undefined)}>
        <div className="axis" aria-hidden="true">{[top, top / 2, 0].map(n => <span key={n}>{hours(n)}{n === top && ' hr'}</span>)}</div>
        <div className="stacks">{slots.map((x, i) => (
          <div key={i} className="stack-col" tabIndex={0} role="img" data-on={on === i || undefined} onPointerEnter={() => setOn(i)} onFocus={() => setOn(i)} onBlur={() => setOn(undefined)}
            aria-label={`${x.full}: ${hours(x.watch)} hours watching, ${hours(x.read)} hours reading`}>
            <div className="track">{x.read > 0 && <span className="read" style={{ height: `${x.read / top * 100}%` }} />}{x.watch > 0 && <span className="watch" style={{ height: `${x.watch / top * 100}%` }} />}</div>
            <span className="tick">{i % every ? '' : x.label}</span>
          </div>))}</div>
      </div>
    </Frame>
  )
}
/** A round number at or above the tallest column, so the axis labels are easy to read. */
function niceTop(max: number) {
  const step = 10 ** Math.floor(Math.log10(max))
  return [1, 2, 4, 6, 8, 10].map(n => n * step).find(n => n >= max)!
}

const STEPS = [30, 60, 120, 240]
/** A square per day for the past year; darker means longer. */
export function Heatmap({ weeks, note }: { weeks: { at: number; minutes: number }[][]; note?: ReactNode }) {
  const [on, setOn] = useState<{ at: number; minutes: number }>()
  const box = useRef<HTMLDivElement>(null)
  // Start at today. On phones this waits behind a tab, so scroll once it has a size.
  useEffect(() => {
    const b = box.current
    if (!b) return
    const size = new ResizeObserver(() => { if (b.clientWidth) { b.scrollLeft = b.scrollWidth; size.disconnect() } })
    size.observe(b)
    return () => size.disconnect()
  }, [])
  const level = (m: number) => (m <= 0 ? 0 : 1 + STEPS.slice(0, 3).filter(s => m > s).length)
  const full = (t: number) => new Date(t).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })
  const active = weeks.flat().filter(d => d.minutes > 0)
  const best = active.reduce<{ at: number; minutes: number } | undefined>((a, d) => !a || d.minutes > a.minutes ? d : a, undefined)
  const total = active.reduce((s, d) => s + d.minutes, 0)
  const name = (w: (typeof weeks)[number], i: number) => {
    const m = new Date(w[0].at).getMonth()
    return i > 0 && new Date(weeks[i - 1][0].at).getMonth() !== m && i < weeks.length - 1 ? new Date(w[0].at).toLocaleDateString(undefined, { month: 'short' }) : ''
  }
  return (
    <Frame title="Your past year" className="heat" note={note} head={['Day', 'Hours']} body={active.map(d => [new Date(d.at).toLocaleDateString(), hours(d.minutes / 60)]).reverse()}>
      <div className="weeks" ref={box} tabIndex={0} role="img" aria-label={`Activity on ${active.length} days in the past year. The table below lists them.`} onPointerLeave={() => setOn(undefined)}>
        {weeks.map((w, i) => <div key={i} className="week"><span className="tick">{name(w, i)}</span>
          {w.map(d => <i key={d.at} data-level={level(d.minutes)} onPointerEnter={() => setOn(d)} />)}</div>)}
      </div>
      <div className="legend"><span className="muted">{on ? `${full(on.at)}: ${on.minutes ? `${hours(on.minutes / 60)} hr` : 'nothing logged'}` : `Active on ${active.length} ${active.length === 1 ? 'day' : 'days'}`}</span>
        <span className="scale">Less {[0, 1, 2, 3, 4].map(n => <i key={n} data-level={n} />)} More</span></div>
      <dl className="year-facts"><div><dd>{hours(total / 60)} hr</dd><dt>In 12 months</dt></div><div><dd>{hours(total / 60 / Math.max(1, active.length))} hr</dd><dt>On an active day</dt></div>
        <div><dd>{best ? `${hours(best.minutes / 60)} hr` : 'None yet'}</dd><dt>{best ? `Biggest day, ${new Date(best.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` : 'Biggest day'}</dt></div></dl>
    </Frame>
  )
}

export function Rows({ title, note, bars, unit, format = String }: Props) {
  const max = Math.max(1e-6, ...bars.map(b => b.value))
  return (
    <Frame title={title} note={note} head={[title, unit]} body={bars.map(b => [b.label, format(b.value)])}>
      {bars.some(b => b.value > 0) ? <div className="rows">
        {bars.map(b => (
          <div key={b.label} className="row" title={`${b.label}: ${format(b.value)} ${unit.toLowerCase()}`}>
            <span>{b.label}</span>
            <span className="track"><span className="bar" style={{ width: `${(b.value / max) * 100}%` }} /></span>
            <span className="num">{format(b.value)}</span>
          </div>
        ))}
      </div> : <p className="muted">Nothing in this period.</p>}
    </Frame>
  )
}
