import { Check, ExternalLink, Heart, Minus, RefreshCw, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { advance, Back, changeStatusWithToast, Chips, Confirm, Empty, Flood, Loading, metaLine, Meter, PageHead, Poster, StatusSelect, toast, toastError, useParts } from '../components/ui'
import { useCollections, useItem } from '../lib/hooks'
import { leftLabel } from '../lib/labels'
import { absolute, canAdvance, fraction, isReading, locate, unitLabel } from '../lib/progress'
import { fullDetails } from '../lib/providers'
import { applyMeta } from '../lib/releases'
import { createCollection, removeItem, setProgress, toggleInCollection, updateItem } from '../lib/store'
import { useTint } from '../lib/tint'
import type { Item } from '../lib/types'

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** Number box that saves on Enter, the Save button or leaving the field, so typing 143 doesn't log chapters 1 and 14. */
function NumberField({ label, value, onSave }: { label: string; value: number; onSave: (n: number) => void }) {
  const [text, setText] = useState(String(value))
  useEffect(() => setText(String(value)), [value])
  const save = () => {
    const n = Math.floor(Number(text))
    if (text.trim() && Number.isFinite(n) && n >= 0) { if (n !== value) onSave(n) } else setText(String(value))
  }
  return <form className="number" onSubmit={e => { e.preventDefault(); save() }}>
    <label>{label}<input type="number" min={0} inputMode="numeric" placeholder="0" value={text} onChange={e => setText(e.target.value)} onBlur={save} /></label>
    {text !== String(value) && <button>Save</button>}</form>
}

/** Beyond this many, tapping through a grid is slower than typing the number. */
const GRID_LIMIT = 60

function Progress({ item }: { item: Item }) {
  const reading = isReading(item.mediaType)
  const at = locate(item.seasons, Math.min(item.progress + 1, item.total ?? Infinity)).season ?? 1
  const [viewing, setViewing] = useState(at)
  useEffect(() => setViewing(at), [at])
  const save = (n: number) => void setProgress(item.id, n)
  const count = item.seasons ? item.seasons[viewing - 1] : item.total
  const start = item.seasons ? absolute(item.seasons, viewing, 0) : 0
  const grid = !reading && count != null && count <= GRID_LIMIT
  return (
    <section className="panel progress" data-part={0}>
      <div className="heading"><h2>{item.progress ? `Last ${reading ? 'read' : 'watched'}: ${unitLabel(item, item.progress)}` : 'Not started'}</h2>
        <span className="muted">{leftLabel(item)}</span></div>
      {!!item.total && <Meter part={fraction(item) ?? 0} />}
      {item.timesCompleted > (item.status === 'again' ? 0 : 1) &&
        <p className="muted">Finished {item.timesCompleted} {item.timesCompleted === 1 ? 'time' : 'times'}</p>}
      <div className="controls">
        {canAdvance(item) && <button className="primary" onClick={() => void advance(item)}>
          <Check size={20} /> Mark {unitLabel(item, item.progress + 1)} {reading ? 'read' : 'watched'}</button>}
        <button disabled={!item.progress} onClick={() => save(item.progress - 1)}><Minus size={18} /> <span className="roomy">Go back one</span></button>
      </div>
      {item.seasons && item.seasons.length > 1 && <Chips label="Season" value={String(viewing)} onChange={v => setViewing(Number(v))}
        options={item.seasons.map((_, i) => ({ value: String(i + 1), label: `Season ${i + 1}` }))} />}
      {grid ? <>
        <div className="episodes" role="group" aria-label="Episodes">{Array.from({ length: count }, (_, i) => {
          const n = start + i + 1
          return <button key={n} aria-pressed={n <= item.progress} aria-label={`Episode ${i + 1}`}
            onClick={() => save(n === item.progress ? n - 1 : n)}>{i + 1}</button>
        })}</div>
        <p className="muted">Tap the last episode you watched. Earlier ones are filled in for you.</p>
      </> : <NumberField label={reading ? 'Last chapter read' : 'Last episode watched'}
        value={Math.max(0, Math.min(item.progress - start, item.seasons ? count! : Infinity))}
        onSave={n => save(start + Math.min(n, item.seasons ? count! : n))} />}
    </section>
  )
}

function About({ item }: { item: Item }) {
  const [open, setOpen] = useState(false)
  const long = (item.description?.length ?? 0) > 200
  if (!item.description) return null
  return (
    <div className="about">
      <p className="description" data-clamp={(long && !open) || undefined}>{item.description}</p>
      {long && <button className="link" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Show less' : 'Read more'}</button>}
    </div>
  )
}

/** Saves itself shortly after typing stops, on leaving the field, and on leaving the page. */
function AutoText({ label, value, rows, placeholder, onSave }: {
  label: string; value: string; rows: number; placeholder: string; onSave: (v: string) => Promise<unknown>
}) {
  const [draft, setDraft] = useState<string>()
  const [state, setState] = useState<'saved' | 'failed'>()
  const latest = useRef({ draft, value, onSave })
  latest.current = { draft, value, onSave }
  const save = async () => {
    const now = latest.current
    if (now.draft === undefined || now.draft === now.value) return
    try { await now.onSave(now.draft); setState('saved') } catch { setState('failed') }
  }
  useEffect(() => { const t = setTimeout(save, 900); return () => clearTimeout(t) }, [draft])
  useEffect(() => () => { void save() }, [])
  return <label>{label}
    <span className="save-state" role="status">{state === 'saved' && (draft ?? value) === value ? 'Saved' : state === 'failed' ? "Couldn't save" : ''}</span>
    {/* Until you type, show whatever is stored, so an edit synced from another device appears. */}
    <textarea aria-label={label} rows={rows} value={draft ?? value} placeholder={placeholder}
      onChange={e => { setDraft(e.target.value); setState(undefined) }} onBlur={() => void save().then(() => setDraft(d => d === latest.current.value ? undefined : d))} /></label>
}

function Journal({ item }: { item: Item }) {
  return (
    <section className="panel" data-part={1}>
      <h2>Your rating and review</h2>
      <div className="rating" role="group" aria-label="Rating out of 10">
        {Array.from({ length: 10 }, (_, i) => i + 1).map(n => (
          <button key={n} aria-pressed={item.rating === n} aria-label={`${n} out of 10`} data-under={n <= (item.rating ?? 0) || undefined}
            onClick={() => void updateItem(item.id, { rating: item.rating === n ? undefined : n })}>{n}</button>
        ))}
      </div>
      <div className="stack">
        <AutoText label="Review" value={item.review ?? ''} rows={2} placeholder="What stayed with you?"
          onSave={review => updateItem(item.id, { review })} />
        <AutoText label="Notes" value={item.notes ?? ''} rows={2} placeholder="Where you're watching it, who recommended it"
          onSave={notes => updateItem(item.id, { notes })} />
      </div>
    </section>
  )
}

function Lists({ item }: { item: Item }) {
  const collections = useCollections() ?? []
  const [name, setName] = useState('')
  return (
    <section className="panel" data-part={2}>
      <h2>Collections</h2>
      {collections.map(c => <label key={c.id} className="check"><input type="checkbox" checked={c.itemIds.includes(item.id)}
        onChange={() => void toggleInCollection(c.id, item.id)} /> {c.name}</label>)}
      <form className="inline" onSubmit={e => {
        e.preventDefault()
        if (name.trim()) { void createCollection(name.trim(), [item.id]); setName('') }
      }}>
        <input aria-label="New collection name" placeholder="New collection" value={name} maxLength={100} onChange={e => setName(e.target.value)} />
        <button disabled={!name.trim()}>Create</button>
      </form>
    </section>
  )
}

export function Title() {
  const id = useParams().id!
  const item = useItem(id)
  const nav = useNavigate()
  const tint = useTint(item ?? { mediaType: 'manga' })
  const [confirming, setConfirming] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const parts = useParts()
  if (item === undefined) return <Loading />
  if (!item) return <><PageHead title="Title not found" /><Empty title="This title isn't in your library"><Link className="button primary" to="/library">Open library</Link></Empty></>
  const refresh = async () => {
    setRefreshing(true)
    try {
      const m = await fullDetails(item)
      if (m) await applyMeta(item, m)
      toast('Details updated')
    } catch (e) { toastError(e) } finally { setRefreshing(false) }
  }
  const { at, bar } = parts('Sections', [item.mediaType !== 'movie' && 'Progress', 'Review', item.mediaType === 'movie' ? 'Collections' : 'Details'])
  return (
    <article className="title-page" data-tint style={tint}>
      <Flood meta={item} className="title-band">
        <div className="band-bar"><Back to="/library" />
          {item.source !== 'manual' && <button className="icon" aria-label="Update details" title="Update details" onClick={refresh} disabled={refreshing}><RefreshCw size={18} /></button>}
          {item.url && <a className="button icon" aria-label="View source" title="View source" href={item.url} target="_blank" rel="noreferrer"><ExternalLink size={18} /></a>}
          <button className="icon danger" aria-label="Remove from library" title="Remove from library" onClick={() => setConfirming(true)}><Trash2 size={18} /></button></div>
        <Poster meta={item} big />
        <div className="title-head">
          <h1>{item.title}</h1>
          {item.altTitle && item.altTitle !== item.title && <p className="muted">{item.altTitle}</p>}
          <p>{metaLine(item)}{item.score ? `. Public score ${item.score.toFixed(1)}` : ''}</p>
          {!!item.genres.length && <p className="genres">{item.genres.map(g =>
            <Link key={g} to={`/library?genre=${encodeURIComponent(g)}`}>{g}</Link>)}</p>}
          <About item={item} />
        </div>
        <div className="controls">
          {item.mediaType === 'movie' && <button className="primary" disabled={item.status === 'completed'}
            onClick={() => void changeStatusWithToast(item, 'completed')}><Check size={20} /> {item.status === 'completed' ? 'Watched' : 'Mark watched'}</button>}
          <StatusSelect value={item.status} type={item.mediaType} onChange={s => void changeStatusWithToast(item, s)} />
          <button className="heart" aria-pressed={item.favourite} onClick={() => void updateItem(item.id, { favourite: !item.favourite })}>
            <Heart size={18} /> Favourite</button>
        </div>
      </Flood>
      {bar}
      <div className="even" data-at={at}>
        {item.mediaType !== 'movie' && <Progress item={item} />}
        <Journal item={item} />
        {item.mediaType !== 'movie' && <section className="panel" data-part={2}>
          <h2>Release day</h2>
          <select aria-label="Release day" value={item.releaseDay ?? ''} onChange={e =>
            void updateItem(item.id, { releaseDay: e.target.value === '' ? undefined : Number(e.target.value) })}>
            <option value="">No fixed day</option>{WEEKDAYS.map((d, i) => <option key={d} value={i}>Every {d}</option>)}</select>
          <p className="muted small">{isReading(item.mediaType)
            ? 'No service publishes chapter schedules. Pick the day new chapters come out to see them in your calendar.'
            : 'Episode dates are filled in automatically when known. Set a day yourself only if they are missing.'}</p>
        </section>}
        <Lists item={item} />
      </div>
      {confirming && <Confirm title={`Remove ${item.title}?`} action="Remove from library" onClose={() => setConfirming(false)}
        onConfirm={async () => { await removeItem(item.id); toast(`${item.title} removed`); nav('/library', { replace: true }) }}>
        Your progress, rating, review and history for this title will be deleted on all your devices.</Confirm>}
    </article>
  )
}
