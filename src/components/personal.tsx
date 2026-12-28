import { Camera, ChevronLeft, ChevronRight, Plus, Shuffle, UserRound, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useItems } from '../lib/hooks'
import { duration, statusLabel, TYPE_PLURAL } from '../lib/labels'
import { unitLabel, unitMinutes } from '../lib/progress'
import { hideSuggestion, saveProfile, useProfile, type Profile } from '../lib/profile'
import { addWithDetails } from '../lib/providers'
import { choose, type Recommendation } from '../lib/recommend'
import { itemId, removeItem } from '../lib/store'
import { MEDIA_TYPES, type Item, type Meta } from '../lib/types'
import { Chips, Dialog, Flood, metaLine, Meter, Poster, toast, toastError } from './ui'

/** The mark in the logo, made of real cards: one in front, two leaning out from behind it. Tapping one behind brings it forward. */
export function Fan({ items, front, onFront }: { items: Item[]; front: number; onFront: (n: number) => void }) {
  return (
    <div className="fan">{items.map((i, n) => {
      const place = (n - front + items.length) % items.length
      return place
        ? <button key={i.id} className="fan-card" data-place={place} aria-label={`Show ${i.title}`} title={i.title} onClick={() => onFront(n)}><Poster meta={i} big /></button>
        : <Link key={i.id} className="fan-card" data-place={0} to={`/title/${encodeURIComponent(i.id)}`} tabIndex={-1} aria-hidden="true"><Poster meta={i} big /></Link>
    })}</div>
  )
}

/** The same fan with a card for each kind of title, for when there are no posters yet. */
export const TypeFan = ({ links }: { links?: boolean }) => (
  <div className="fan type-fan" aria-hidden={!links || undefined}>{MEDIA_TYPES.map(t => {
    const face = <span className="poster" data-type={t}><span className="poster-blank">{TYPE_PLURAL[t]}</span></span>
    return links ? <Link key={t} className="fan-card" to={`/discover?type=${t}`}>{face}</Link> : <span key={t} className="fan-card">{face}</span>
  })}</div>
)

/** Ask the frame to start logging out. */
export const LEAVE = 'next-watcher:leave'

const framed = (at: number) => ({ objectPosition: `${at}% ${at}%` })

export function Avatar({ profile, src = profile?.avatar, at = profile?.avatarAt ?? 50 }: { profile?: Pick<Profile, 'name' | 'username' | 'avatar' | 'avatarAt'>; src?: string; at?: number }) {
  const letter = [...(profile?.name || profile?.username || '')][0]
  return <span className="avatar" aria-hidden="true">{src ? <img src={src} alt="" style={framed(at)} />
    : letter ? letter.toUpperCase() : <UserRound size="50%" />}</span>
}

/** Your own banner, or an empty frame that asks for one. */
export const Banner = ({ src, at = 50 }: { src?: string; at?: number }) => src
  ? <div className="banner" aria-hidden="true"><img src={src} alt="" style={framed(at)} /></div>
  : <div className="banner blank"><span><Camera size={26} /> Add an image</span></div>

/** A row that scrolls sideways, with buttons for people without a touchpad. */
export function Shelf({ title, link, part, children }: { title: string; link?: ReactNode; part?: number; children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null)
  const [edge, setEdge] = useState({ start: true, end: true })
  useEffect(() => {
    const r = row.current!
    const look = () => setEdge({ start: r.scrollLeft < 8, end: r.scrollLeft + r.clientWidth > r.scrollWidth - 8 })
    const size = new ResizeObserver(look)
    size.observe(r)
    const kids = new MutationObserver(look)
    kids.observe(r, { childList: true })
    r.addEventListener('scroll', look, { passive: true })
    return () => { size.disconnect(); kids.disconnect(); r.removeEventListener('scroll', look) }
  }, [])
  const move = (n: number) => row.current!.scrollBy({ left: n * row.current!.clientWidth * 0.8, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  return (
    <section className="shelf-section" data-part={part}>
      <div className="heading"><h2>{title}</h2>{link}
        <span className="arrows">
          <button className="icon" disabled={edge.start} aria-label={`${title}: back`} onClick={() => move(-1)}><ChevronLeft size={18} /></button>
          <button className="icon" disabled={edge.end} aria-label={`${title}: more`} onClick={() => move(1)}><ChevronRight size={18} /></button></span></div>
      <div className="shelf" ref={row}>{children}</div>
    </section>
  )
}

/** Adds a suggestion to your list, remembering it so its card can stay where it was. */
export function useAdder() {
  const [added, setAdded] = useState<ReadonlySet<string>>(new Set())
  const add = async (meta: Meta) => {
    const id = itemId(meta)
    setAdded(s => new Set(s).add(id))
    const release = () => setAdded(s => { const n = new Set(s); n.delete(id); return n })
    try { await addWithDetails(meta, 'want') } catch (e) { release(); return toastError(e) }
    toast(`${meta.title} added to ${statusLabel('want', meta.mediaType)}`, () => { void removeItem(id); release() })
  }
  return { added, add }
}

export const turnDown = (meta: Meta) => {
  const id = itemId(meta)
  void hideSuggestion(id, true)
  toast(`${meta.title} won't be suggested again`, () => void hideSuggestion(id, false))
}

export function SuggestionCard({ meta, reason, owned, busy, onAdd, onOpen, onHide }: {
  meta: Meta; reason?: string; owned?: boolean; busy?: boolean; onAdd: () => void; onOpen: () => void; onHide?: () => void
}) {
  const body = <><Poster meta={meta} /><strong>{meta.title}</strong>
    <span className="muted card-meta"><span>{owned ? 'In your library' : metaLine(meta)}</span></span>
    {reason && <span className="muted reason">{reason}</span>}</>
  if (owned) return <Link className="card" title={meta.title} to={`/title/${encodeURIComponent(itemId(meta))}`}>{body}</Link>
  return (
    <div className="addable">
      <button className="card" title={meta.title} onClick={onOpen}>{body}</button>
      {onHide && <button className="icon hide" aria-label={`Not for me: ${meta.title}`} title="Not for me" onClick={onHide}><X size={16} /></button>}
      <button className="icon quick" aria-label={`Add ${meta.title} to ${statusLabel('want', meta.mediaType)}`} disabled={busy} onClick={onAdd}><Plus size={20} /></button>
    </div>
  )
}

const TIMES = [{ value: '30', label: 'Half an hour' }, { value: '60', label: 'An hour' }, { value: '9999', label: 'All evening' }]

/** For the evenings when choosing takes longer than watching. */
export function PickDialog({ recs, onClose }: { recs: Recommendation[]; onClose: () => void }) {
  const items = useItems()
  const [minutes, setMinutes] = useState('60')
  const [type, setType] = useState('')
  const [from, setFrom] = useState<'mine' | 'new'>('mine')
  const [turn, setTurn] = useState(0)
  const { add, added } = useAdder()
  if (!items) return null
  // Something added from here stays on screen rather than jumping to the next idea.
  const picks = choose(items, recs, { minutes: Number(minutes), type, from })
  const pick = picks.length ? picks[turn % picks.length] : undefined
  const id = pick && itemId(pick.meta)
  const set = (fn: (v: string) => void) => (v: string) => { fn(v); setTurn(0) }
  return (
    <Dialog title="Pick something for me" className="pick-dialog" onClose={onClose}>
      <div className="stack">
        <Chips label="Where from" value={from} onChange={set(v => setFrom(v as 'mine' | 'new'))} options={[{ value: 'mine', label: 'From my list' }, { value: 'new', label: 'Something new' }]} />
        <div className="fields">
          <label>I have<select value={minutes} onChange={e => set(setMinutes)(e.target.value)}>{TIMES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}</select></label>
          <label>I'm in the mood for<select value={type} onChange={e => set(setType)(e.target.value)}><option value="">Anything</option>
            {MEDIA_TYPES.map(t => <option key={t} value={t}>{TYPE_PLURAL[t]}</option>)}</select></label>
        </div>
      </div>
      <div className="picked" aria-live="polite">{pick ? <Flood meta={pick.meta} className="pick">
        <Poster meta={pick.meta} />
        <div><p>{pick.why}</p><h3>{pick.meta.title}</h3>
          <p>{pick.item && pick.meta.mediaType !== 'movie' ? unitLabel(pick.item, pick.item.progress + 1) : metaLine(pick.meta)}, {duration(unitMinutes(pick.meta))}</p>
          {pick.item ? <Link className="button primary" to={`/title/${encodeURIComponent(pick.item.id)}`}>Open</Link>
            : <button className="primary" disabled={added.has(id!)} onClick={() => void add(pick.meta)}><Plus size={18} /> Add to my list</button>}</div>
      </Flood> : <p className="muted">Nothing fits. Give it more time, or choose Anything.</p>}</div>
      <footer><button disabled={picks.length < 2} onClick={() => setTurn(turn + 1)}><Shuffle size={18} /> Another one</button></footer>
    </Dialog>
  )
}

/** How many titles you want to finish this year. */
export function Goal({ finished, year }: { finished: number; year: number }) {
  const profile = useProfile()
  const [editing, setEditing] = useState(false)
  if (!profile) return null
  const start = +new Date(year, 0, 1), part = (Date.now() - start) / (+new Date(year + 1, 0, 1) - start)
  const pace = Math.round(finished / Math.max(part, 1 / 52))
  const { goal } = profile
  if (editing || !goal) return (
    <form className="goal-form" onSubmit={e => {
      e.preventDefault()
      const n = Math.floor(Number(new FormData(e.currentTarget).get('goal')))
      void saveProfile({ goal: Math.max(0, Math.min(9999, n || 0)) }); setEditing(false)
    }}>
      <label>Titles to finish in {year}<input name="goal" type="number" inputMode="numeric" min={0} max={9999} placeholder="24" defaultValue={goal || 24} /></label>
      <button className="primary">Set goal</button>
    </form>
  )
  return (
    <div className="goal">
      <p><strong>{finished}</strong> of {goal} finished in {year}</p>
      <Meter part={Math.min(1, finished / goal)} />
      <div className="heading"><span className="muted small">{finished >= goal ? 'Goal reached' : part > 0.9 ? `${goal - finished} to go before New Year` : pace >= goal ? 'On track to get there' : `At this pace, ${pace} by December`}</span>
        <button className="link" onClick={() => setEditing(true)}>Change goal</button></div>
    </div>
  )
}
