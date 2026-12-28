import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Chips, Empty, Loading, PageHead, Poster, toast } from '../components/ui'
import { PHONE, useEvents, useItems } from '../lib/hooks'
import { dayKey, dayLabel, duration, eventLabel } from '../lib/labels'
import { isReading } from '../lib/progress'
import { setEventDeleted } from '../lib/store'
import type { HistoryEvent } from '../lib/types'

/** The words beside the day's number: "Today, December" or "Tuesday, December". */
const dayName = (t: number) => {
  const d = new Date(t), near = dayLabel(t)
  const day = near === 'Today' || near === 'Yesterday' ? near : d.toLocaleDateString(undefined, { weekday: 'long' })
  return `${day}, ${d.toLocaleDateString(undefined, { month: 'long', ...(d.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) })}`
}

export function History() {
  const events = useEvents()
  const items = useItems()
  const [limit, setLimit] = useState(() => matchMedia(PHONE).matches ? 12 : 100)
  const [show, setShow] = useState('')
  if (!events || !items) return <Loading />
  const byId = new Map(items.map(i => [i.id, i]))
  const every = events.filter(e => byId.has(e.itemId)), read = every.filter(e => isReading(byId.get(e.itemId)!.mediaType)), mixed = !!read.length && read.length < every.length
  const known = !mixed || !show ? every : show === 'read' ? read : every.filter(e => !read.includes(e))
  if (!known.length) return <><PageHead title="History" /><Empty title="No activity yet"><p>Each episode, chapter and movie you finish is logged here with its date.</p>
    <Link className="button primary" to="/library">Open library</Link></Empty></>
  const days = new Map<string, HistoryEvent[]>()
  for (const e of known.slice(0, limit)) days.set(dayKey(e.at), [...(days.get(dayKey(e.at)) ?? []), e])
  return (
    <>
      <PageHead title="History" />
      {mixed && <Chips label="Show" value={show} onChange={setShow} options={[{ value: '', label: 'All', count: every.length },
        { value: 'watch', label: 'Watched', count: every.length - read.length }, { value: 'read', label: 'Read', count: read.length }]} />}
      {[...days].map(([k, list]) => <section key={k} className="panel split diary"><h2 className="date"><span>{new Date(list[0].at).getDate()}</span> <span>{dayName(list[0].at)}<small className="muted">{list.length} {list.length === 1 ? 'entry' : 'entries'}, {duration(list.reduce((s, e) => s + e.minutes, 0))}</small></span><span className="month-short" aria-hidden="true">{new Date(list[0].at).toLocaleDateString(undefined, { month: 'short' })}</span></h2>
        <ul className="agenda">{list.map(e => {
          const i = byId.get(e.itemId)!
          return <li key={e.id}><Link to={`/title/${encodeURIComponent(i.id)}`}><Poster meta={i} /><strong>{i.title}</strong>
            <span>{eventLabel(e, i)}</span></Link>
            <time className="muted small">{new Date(e.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</time>
            <button className="icon" aria-label={`Delete entry: ${i.title}, ${eventLabel(e, i)}`} onClick={async () => {
              await setEventDeleted(e.id, true)
              toast('Entry deleted', () => void setEventDeleted(e.id, false))
            }}><Trash2 size={16} /></button></li>
        })}</ul></section>)}
      {known.length > limit && <button onClick={() => setLimit(limit + (matchMedia(PHONE).matches ? 24 : 100))}>Show older</button>}
    </>
  )
}
