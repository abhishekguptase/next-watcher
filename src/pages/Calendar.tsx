import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Loading, Notices, PageHead, Poster, toast } from '../components/ui'
import { PHONE, useItems, useReleases } from '../lib/hooks'
import { dayKey, dayLabel } from '../lib/labels'
import { dayStart, refreshReleases } from '../lib/releases'

export function Calendar() {
  const today = new Date()
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1))
  const [day, setDay] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState<string[]>([])
  const y = month.getFullYear(), m = month.getMonth()
  const items = useItems()
  const releases = useReleases(dayKey(+month), dayKey(+new Date(y, m + 1, 1)))
  if (!items || !releases) return <Loading />

  const byId = new Map(items.map(i => [i.id, i]))
  const byDay = new Map<string, typeof releases>()
  for (const r of releases) byDay.set(dayKey(r.at), [...(byDay.get(dayKey(r.at)) ?? []), r])
  const todayKey = dayKey(+today)
  const days = Array.from({ length: new Date(y, m + 1, 0).getDate() }, (_, i) => dayKey(+new Date(y, m, i + 1)))
  const listed = [...byDay].filter(([k]) => (day ? k === day : k >= todayKey || month < new Date(today.getFullYear(), today.getMonth(), 1)))
  const move = (n: number) => { setMonth(new Date(y, m + n, 1)); setDay(undefined) }
  const refresh = async () => {
    setBusy(true)
    const failed = await refreshReleases(true)
    setErrors(failed)
    setBusy(false)
    if (!failed.length) toast('Release dates are up to date')
  }
  return (
    <>
      <PageHead title={month.toLocaleDateString(undefined, { month: matchMedia(PHONE).matches ? 'short' : 'long', year: 'numeric' })}>
          <button className="dates" title="Check for dates" onClick={refresh} disabled={busy}><RefreshCw size={16} /> <span className="roomy">Check for dates</span></button>
          <button className="today" disabled={m === today.getMonth() && y === today.getFullYear()} onClick={() => { setMonth(new Date(today.getFullYear(), today.getMonth(), 1)); setDay(undefined) }}>Today</button>
          <button className="icon" aria-label="Previous month" onClick={() => move(-1)}><ChevronLeft size={20} /></button>
          <button className="icon" aria-label="Next month" onClick={() => move(1)}><ChevronRight size={20} /></button>
      </PageHead>
      <Notices errors={errors} />
      <div className="with-aside calendar">
      <div className="panel"><div className="month">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => <span key={d} className="weekday">{d}</span>)}
        {Array.from({ length: month.getDay() }, (_, i) => <span key={i} className="day blank" />)}
        {days.map((k, i) => {
          const list = byDay.get(k) ?? []
          return <button key={k} className="day"
            aria-pressed={day === k} aria-current={k === todayKey ? 'date' : undefined} disabled={!list.length}
            aria-label={`${dayLabel(dayStart(k))}, ${list.length} releases`} onClick={() => setDay(day === k ? undefined : k)}>
            <span className="num">{i + 1}</span>
            {!!list.length && <span className="arts">{list.slice(0, 2).map(r => { const i = byId.get(r.itemId); return i && <Poster key={r.id} meta={i} /> })}</span>}
            {list.length > 2 && <b>+{list.length - 2}</b>}
          </button>
        })}
        {Array.from({ length: 42 - month.getDay() - days.length }, (_, i) => <span key={i} className="day blank" />)}
      </div></div>
      <aside aria-label="Releases" className="panel">
      <h2>{day ? 'That day' : 'This month'}</h2>
      {!listed.length && <p className="muted">Nothing scheduled{day ? '' : ' for the rest of this month'}. Dates appear for airing shows and anime,
        unreleased movies, and anything with a release day set on its page.</p>}
      {listed.map(([k, list]) => <section key={k} className="group"><h3>{dayLabel(dayStart(k))}</h3>
        <ul className="agenda stacked">{list.map(r => {
          const i = byId.get(r.itemId)
          return i && <li key={r.id}><Link to={`/title/${encodeURIComponent(i.id)}`}><Poster meta={i} /><strong>{i.title}</strong>
            <span>{r.label}{r.timed && `, ${new Date(r.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`}</span></Link></li>
        })}</ul></section>)}
      </aside></div>
    </>
  )
}
