import { Check, Shuffle } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { AddDialog } from '../components/AddDialog'
import { hours } from '../components/charts'
import { FIND } from '../components/Finder'
import { Fan, Goal, PickDialog, Shelf, SuggestionCard, turnDown, TypeFan, useAdder } from '../components/personal'
import { Empty, Flood, href, Loading, metaLine, Meter, nextUp, Poster, TitleCard, useParts } from '../components/ui'
import { useCloud } from '../lib/cloud'
import { useEvents, useItems, useReleases } from '../lib/hooks'
import { dayKey, duration, shortDay, soonLabel } from '../lib/labels'
import { saveProfile, useProfile } from '../lib/profile'
import { canAdvance } from '../lib/progress'
import { useRecommendations } from '../lib/recommend'
import { dashboard, finishedIn, memory, streaks } from '../lib/stats'
import { itemId } from '../lib/store'
import { type HistoryEvent, type Item, type Meta, type Release } from '../lib/types'

/** What you're in the middle of, as a fan of posters. The stage takes the colour of the one in front.
    Its size never changes, so nothing below it moves. */
function Stage({ items, soon }: { items: Item[]; soon: (i: Item) => string | undefined }) {
  const [front, setFront] = useState(0)
  const at = front < items.length ? front : 0, item = items[at], n = nextUp(item)
  return (
    <Flood meta={item} className="hero">
      <div className="hero-text">
        <h2><Link to={href(item)}>{item.title}</Link></h2>
        <p className="next">{n.more ? n.next : 'Caught up'}</p>
        <div className="amount">{n.part !== undefined && <Meter part={n.part} />}<span>{n.more ? n.left : soon(item)}</span></div>
        {item.description && <p className="blurb">{item.description}</p>}
        <div className="controls">
          {n.more && <button className="primary large" onClick={n.mark} aria-label={n.label}><Check size={20} strokeWidth={2.5} /> Mark {n.verb}</button>}
          <Link className="button large" to={href(item)}>Details</Link>
        </div>
      </div>
      <Fan items={items} front={at} onFront={setFront} />
    </Flood>
  )
}

/** What to say under the greeting: the most useful true thing right now. */
function headline(releases: Release[], byId: Map<string, Item>, streak: number, waiting: number) {
  const due = releases.filter(r => byId.has(r.itemId)), today = due.filter(r => dayKey(r.at) === dayKey(Date.now()))
  if (today.length === 1) return `${byId.get(today[0].itemId)!.title} is out today.`
  if (today.length > 1) return `${byId.get(today[0].itemId)!.title} and ${today.length - 1} more are out today.`
  if (streak >= 3) return `That's ${streak} days in a row. Keep it going.`
  const next = due[0] && byId.get(due[0].itemId)!
  if (next) return `${next.title} ${next.mediaType === 'movie' ? 'comes out' : 'is back'} ${soonLabel(due[0].at)}.`
  return waiting ? `${waiting} ${waiting === 1 ? 'title is' : 'titles are'} waiting where you left ${waiting === 1 ? 'it' : 'them'}.` : 'Nothing on the go. A good night to start something.'
}
const greeting = () => { const h = new Date().getHours(); return h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening' }

/** The past seven days at a glance; the rest is on the dashboard. */
function Week({ items, events }: { items: Item[]; events: HistoryEvent[] }) {
  const now = Date.now(), s = dashboard(items, events, '7', now), year = new Date().getFullYear()
  const max = Math.max(...s.slots.map(x => x.watch + x.read)), total = s.totals.watch + s.totals.read
  return (
    <section className="panel" aria-label="Your week">
      <div className="heading"><h2>Your week</h2><Link to="/dashboard">Dashboard</Link></div>
      <p className="big">{total ? duration(total) : 'Quiet so far'}</p>
      <div className="mini" role="img" aria-label={s.slots.map(x => `${x.label} ${hours(x.watch + x.read)} hours`).join(', ')}>
        {s.slots.map(x => <div key={x.full} title={`${x.full}: ${hours(x.watch + x.read)} hr`}><span><i style={{ height: max ? `${(x.watch + x.read) / max * 100}%` : 0 }} /></span>{x.label}</div>)}</div>
      <Goal finished={finishedIn(events, year)} year={year} />
    </section>
  )
}

function ComingUp({ releases, byId, want }: { releases: Release[]; byId: Map<string, Item>; want: Item[] }) {
  const known = releases.filter((r, n) => byId.has(r.itemId) && releases.findIndex(x => x.itemId === r.itemId) === n), shown = known.slice(0, 3), week = dayKey(Date.now() + 7 * 86400_000)
  return (
    <section className="panel">
      <div className="heading"><h2>Coming up</h2><Link to="/calendar">{known.length > 3 ? `${known.length - 3} more` : 'Calendar'}</Link></div>
      {shown.length ? <ul className="agenda">{shown.map(r => {
        const i = byId.get(r.itemId)!
        return <li key={r.id}><Link to={href(i)}><Poster meta={i} /><strong>{i.title}</strong><span>{r.label} {dayKey(r.at) < week ? soonLabel(r.at) : `on ${shortDay(r.at)}`}</span></Link></li>
      })}</ul> : <><p className="muted">Nothing scheduled for the next 30 days.{!!want.length && ' You could start one of these.'}</p>
        {!!want.length && <ul className="agenda">{want.slice(0, 3).map(i => <li key={i.id}><Link to={href(i)}><Poster meta={i} /><strong>{i.title}</strong><span>{metaLine(i)}</span></Link></li>)}</ul>}</>}
    </section>
  )
}

/** The first visit: a name, then a first title. */
function Welcome({ name }: { name: string }) {
  return <>
    <header className="hello"><div><h1>{name ? `Welcome, ${name}` : 'Welcome'}</h1><p>This place is empty, and it's all yours.</p></div></header>
    <div className="welcome"><Empty title={name ? 'Put something on the shelf' : 'What should this place call you?'}>
      {name ? <><p>Search for something you're watching or reading. The poster, episodes and details fill themselves in.</p>
        <button className="primary large" onClick={() => dispatchEvent(new Event(FIND))}>Find a title</button></>
        : <form className="inline" onSubmit={e => { e.preventDefault(); void saveProfile({ name: String(new FormData(e.currentTarget).get('name')).trim() }) }}>
          <input name="name" aria-label="Your name" placeholder="Your first name" required maxLength={60} autoComplete="given-name" /><button className="primary">Save name</button></form>}
    </Empty><TypeFan links /></div></>
}

export function Home() {
  const items = useItems(), events = useEvents(), me = useProfile()
  const cloud = useCloud()
  const order = useRef<string[]>(null)
  const now = Date.now()
  const month = useReleases(dayKey(now), dayKey(now + 30 * 86400_000)), releases = month?.filter(r => dayKey(r.at) < dayKey(now + 7 * 86400_000))
  const recs = useRecommendations(items, me?.hidden)
  const { added, add } = useAdder()
  const [open, setOpen] = useState<Meta>()
  const [picking, setPicking] = useState(false)
  const parts = useParts()
  if (!items || !events || !month || !releases || !me) return <Loading />
  if (!items.length) return cloud.session && !cloud.lastSync && !cloud.error ? <p className="late muted" role="status">Fetching your library</p> : <Welcome name={me.name} />
  const last = new Map<string, number>()
  for (const e of events) if (!last.has(e.itemId)) last.set(e.itemId, e.at)
  const recency = (i: Item) => last.get(i.id) ?? i.addedAt
  const current = items.filter(i => i.status === 'active' || i.status === 'again')
    .sort((a, b) => Number(canAdvance(b)) - Number(canAdvance(a)) || recency(b) - recency(a))
  // Hold the order for this visit, so marking an episode doesn't move the title away from your finger.
  order.current ??= current.map(i => i.id)
  const rank = (i: Item) => { const n = order.current!.indexOf(i.id); return n < 0 ? Infinity : n }
  current.sort((a, b) => (rank(a) === rank(b) ? 0 : rank(a) - rank(b)))
  const want = items.filter(i => i.status === 'want').sort((a, b) => b.addedAt - a.addedAt).slice(0, 16)
  const byId = new Map(items.map(i => [i.id, i]))
  const soon = (i: Item) => { const r = releases.find(x => x.itemId === i.id); return r && `Next ${soonLabel(r.at)}` }
  const rest = current.slice(1)
  const then = memory(items, events, now)
  const ideas = recs.all.filter(r => (!byId.has(itemId(r.meta)) || added.has(itemId(r.meta))) && !me.hidden.includes(itemId(r.meta))).slice(0, 14)
  const { at, bar } = parts('Shelves', [!!rest.length && 'Keep going', !!want.length && 'Your list', !!ideas.length && 'For you'],
    n => <Link to={['/library?status=active', '/library?status=want', '/discover'][n]}>See all</Link>)
  return (
    <div className="whole" data-at={at}>
      <header className="hello">
        <div><h1>{greeting()}{me.name && `, ${me.name.split(' ')[0]}`}</h1>
          <p>{headline(releases, byId, streaks(events, now).current, current.filter(canAdvance).length)}</p></div>
        <button onClick={() => setPicking(true)}><Shuffle size={18} /> <span>Pick<span className="roomy"> something for me</span></span></button>
      </header>
      <div className="home">
        {current.length ? <Stage items={current.slice(0, 3)} soon={soon} /> : <Empty title="Nothing on the go">
          <p>Set a title to Watching or Reading and it will wait for you here.</p>
          <Link className="button primary" to="/library?status=want">Choose from your list</Link></Empty>}
        {bar}
        {(!!rest.length || !!want.length) && <div className="duo">
          {!!rest.length && <Shelf part={0} title="Keep going" link={<Link to="/library?status=active">See all</Link>}>{rest.map(i => <TitleCard key={i.id} item={i} next />)}</Shelf>}
          {!!want.length && <Shelf part={1} title="Waiting on your list" link={<Link to="/library?status=want">See all</Link>}>{want.map(i => <TitleCard key={i.id} item={i} />)}</Shelf>}
        </div>}
        <div className="even">
          <Week items={items} events={events} />
          <ComingUp releases={month} byId={byId} want={want} />
        </div>
      </div>
      {!!ideas.length && <Shelf part={2} title="You might love" link={<Link to="/discover">For you</Link>}>{ideas.map(r => { const id = itemId(r.meta)
        return <SuggestionCard key={id} meta={r.meta} reason={r.reason} owned={byId.has(id)} busy={added.has(id)} onAdd={() => void add(r.meta)} onOpen={() => setOpen(r.meta)} onHide={() => turnDown(r.meta)} /> })}</Shelf>}
      {then && <section className="memory" aria-label="From your history"><Link to={href(then.item)} tabIndex={-1} aria-hidden="true"><Poster meta={then.item} /></Link>
        <div><h2>{then.when}, you finished <Link to={href(then.item)}>{then.item.title}</Link></h2>
          <p>{then.item.review ? `"${then.item.review}"` : then.item.rating ? `You gave it ${then.item.rating} out of 10.` : 'Still thinking about it?'}</p></div></section>}
      {open && <AddDialog meta={open} onClose={() => setOpen(undefined)} />}
      {picking && <PickDialog recs={recs.results} onClose={() => setPicking(false)} />}
    </div>
  )
}
