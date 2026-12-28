import { useState } from 'react'
import { Link } from 'react-router'
import { Columns, Heatmap, hours, Rows, Timeline } from '../components/charts'
import { Goal } from '../components/personal'
import { Empty, href, Loading, PageHead, Poster, useParts } from '../components/ui'
import { useEvents, useItems } from '../lib/hooks'
import { duration, statusLabel, TYPE_PLURAL } from '../lib/labels'
import { dashboard, finishedIn, heatmap, streaks, type Range } from '../lib/stats'
import type { Status } from '../lib/types'

const SHORT: Partial<Record<Status, string>> = { want: 'On the list', again: 'Second time' }

export function Dashboard() {
  const items = useItems()
  const events = useEvents()
  const now = Date.now(), thisYear = new Date().getFullYear()
  const [range, setRange] = useState<Range>(`${thisYear}`)
  const parts = useParts()
  if (!items || !events) return <Loading />
  if (!items.length) return <><PageHead title="Dashboard" /><Empty title="Nothing to count yet"><p>Add a few titles, and your hours, streaks and favourites will build up here.</p>
    <Link className="button primary" to="/discover">Find a title</Link></Empty></>
  const s = dashboard(items, events, range, now), run = streaks(events, now)
  const years = [...new Set([thisYear, ...events.map(e => new Date(e.at).getFullYear())])].sort((a, b) => b - a)
  const versus = range === '7' ? 'the week before' : range === '30' ? 'the 30 days before'
    : Number(range) === thisYear ? 'this time last year' : `${Number(range) - 1}`
  /** Says how a number compares. With nothing to compare with, each tile falls back to another fact. */
  const compare = (now: number, was: number | undefined, say: (n: number) => string) =>
    !was ? undefined : now === was ? `Same as ${versus}` : `${say(Math.abs(now - was))} ${now > was ? 'more' : 'less'} than ${versus}`
  const b = s.before, spent = s.totals.watch + s.totals.read
  const share = (n: number) => (spent ? `${Math.round(n / spent * 100)}% of your time` : undefined)
  const busiest = s.weekdays.reduce((a, d) => (d.value > a.value ? d : a))
  const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`
  const span = { '7': 'the last 7 days', '30': 'the last 30 days', all: 'all time' }[range as string] ?? range
  const { at, bar } = parts('Charts', ['Time', 'Goal', 'Past year', 'Taste', 'Library'])
  return (
    <>
      <PageHead title="Dashboard"><select aria-label="Period" value={range} onChange={e => setRange(e.target.value as Range)}>
        <option value="7">Last 7 days</option><option value="30">Last 30 days</option>
        {years.map(y => <option key={y} value={y}>{y === thisYear ? `This year, ${y}` : y}</option>)}<option value="all">All time</option></select></PageHead>
      <dl className="facts">
        <div className="watching"><dt>Time watching</dt><dd>{duration(s.totals.watch)}</dd><dd className="versus">{compare(s.totals.watch, b?.watch, duration) ?? share(s.totals.watch)}</dd></div>
        <div className="reading"><dt>Time reading</dt><dd>{duration(s.totals.read)}</dd><dd className="versus">{compare(s.totals.read, b?.read, duration) ?? share(s.totals.read)}</dd></div>
        <div className="finished"><dt>Finished</dt><dd>{s.totals.finished}</dd><dd className="versus">{compare(s.totals.finished, b?.finished, String) ?? `${items.length} in your library`}</dd></div>
        <div><dt>Active days</dt><dd>{s.totals.days}</dd><dd className="versus">{compare(s.totals.days, b?.days, String) ?? (busiest.value > 0 && `Busiest day: ${busiest.label}`)}</dd></div>
        <div><dt>Current streak</dt><dd>{days(run.current)}</dd><dd className="versus">Longest: {days(run.best)}</dd></div>
      </dl>
      {range === 'all' && <p className="muted small">All-time totals include titles you'd finished before adding them. The charts by date only know what was logged here.</p>}
      {bar}
      <div className="board" data-at={at}>
        <Timeline title={`Hours in ${span}`} slots={s.slots} />
        <section className="panel"><h2>Goal for {thisYear}</h2><Goal finished={finishedIn(events, thisYear)} year={thisYear} />
          <h2>Most of your time</h2>
          {s.top.length ? <ol className="agenda">{s.top.slice(0, 3).map(t => <li key={t.item.id}><Link to={href(t.item)}><Poster meta={t.item} /><strong>{t.item.title}</strong><span>{duration(t.minutes)}</span></Link></li>)}</ol>
            : <p className="muted">Nothing logged in this period.</p>}</section>
        <Heatmap weeks={heatmap(events, now)} />
        <Columns title="Your ratings" unit="Titles" bars={s.ratings} note={s.average === undefined ? 'Rate a title to start this off'
          : <>Average {s.average.toFixed(1)}{s.versus !== undefined && Math.abs(s.versus) >= 0.1 && `, ${Math.abs(s.versus).toFixed(1)} ${s.versus > 0 ? 'kinder' : 'tougher'} than the public score`}</>} />
        <Rows title="By type" unit="Hours" format={hours} bars={s.types.map(t => ({ label: TYPE_PLURAL[t.type], value: t.value }))} />
        <Rows title="By genre" unit="Hours" format={hours} bars={s.genres} />
        <Columns title="By weekday" unit="Hours" format={hours} bars={s.weekdays} />
        <Rows title="Your whole library" unit="Titles" note={`${items.length} ${items.length === 1 ? 'title' : 'titles'}`} bars={s.statuses.map(x => ({ label: SHORT[x.status] ?? statusLabel(x.status), value: x.value }))} />
      </div>
      <p className="muted small">Times use each title's runtime. Where that's unknown, a chapter counts as 8 minutes and an episode as 24 (anime) or 45.</p>
    </>
  )
}
