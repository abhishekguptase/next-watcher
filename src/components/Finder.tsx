import { Check, Play, Plus, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useDebounced, useItems } from '../lib/hooks'
import { positionLabel, statusLabel, TYPE_PLURAL } from '../lib/labels'
import { isReading } from '../lib/progress'
import { addWithDetails, searchAll, type SearchResult } from '../lib/providers'
import { itemId, removeItem } from '../lib/store'
import { MEDIA_TYPES, type Item, type Meta, type Status } from '../lib/types'
import { ManualDialog } from './ManualDialog'
import { Chips, Dialog, href, Mark, metaLine, Notices, Poster, toast, toastError } from './ui'

/** Pages send this to the frame to open quick find. */
export const FIND = 'next-watcher:find'

const inPlay = (i: Item) => i.status === 'active' || i.status === 'again'

/** Opens over any page: jump to a title you have, mark it, or add a new one without leaving where you are. */
export function Finder({ onClose }: { onClose: () => void }) {
  const items = useItems()
  const [term, setTerm] = useState('')
  const [type, setType] = useState('')
  const typed = term.trim(), wanted = useDebounced(typed, 300)
  const [found, setFound] = useState<SearchResult & { term: string }>()
  const [attempt, setAttempt] = useState(0)
  const [added, setAdded] = useState<ReadonlyMap<string, 'busy' | 'done'>>(new Map())
  const [manual, setManual] = useState(false)
  useEffect(() => {
    if (wanted.length < 2) return
    const ctl = new AbortController()
    searchAll(wanted, ctl.signal).then(r => setFound({ ...r, term: wanted })).catch(() => {})
    return () => ctl.abort()
  }, [wanted, attempt])
  if (manual) return <ManualDialog title={typed} onClose={onClose} />

  const note = (id: string, s?: 'busy' | 'done') => setAdded(m => { const n = new Map(m); if (s) n.set(id, s); else n.delete(id); return n })
  const add = async (meta: Meta, status: Status) => {
    const id = itemId(meta)
    note(id, 'busy')
    try { await addWithDetails(meta, status) } catch (e) { note(id); return toastError(e) }
    note(id, 'done')
    toast(`${meta.title} added to ${statusLabel(status, meta.mediaType)}`, () => { void removeItem(id); note(id) })
  }
  const low = typed.toLowerCase(), all = items ?? []
  // Titles added just now stay in the list below, where the button was pressed.
  const what = type ? TYPE_PLURAL[type as Item['mediaType']].replace(/^(?!TV)./, c => c.toLowerCase()) : ''
  const ofType = (m: Meta) => !type || m.mediaType === type
  const mine = all.filter(i => ofType(i) && (typed ? i.title.toLowerCase().includes(low) || i.altTitle?.toLowerCase().includes(low) : type || inPlay(i)) && !added.has(i.id))
    .sort((a, b) => Number(inPlay(b)) - Number(inPlay(a)) || b.updatedAt - a.updatedAt).slice(0, typed ? 5 : 8)
  const owned = new Set(all.map(i => i.id))
  const searching = typed.length >= 2, fresh = found?.term === typed
  const online = searching ? (found?.results ?? []).filter(m => ofType(m) && (!owned.has(itemId(m)) || added.has(itemId(m)))).slice(0, 10) : []
  return (
    <Dialog title="Find or add a title" className="finder" onClose={onClose}>
      <label className="search"><Search size={20} /><input type="search" data-autofocus autoFocus placeholder="Search your library and beyond" aria-label="Find a title"
        value={term} onChange={e => setTerm(e.target.value)} /></label>
      <Chips label="Category" value={type} onChange={setType} options={[{ value: '', label: 'All' }, ...MEDIA_TYPES.map(t => ({ value: t, label: TYPE_PLURAL[t] }))]} />
      <div className="found">
        {!!mine.length && <section><h3>{typed || type ? 'In your library' : 'In progress'}</h3>
          <ul className="agenda">{mine.map(i => <li key={i.id}><Link to={href(i)}><Poster meta={i} /><strong>{i.title}</strong><span>{positionLabel(i)}</span></Link>
            {inPlay(i) && <Mark item={i} />}</li>)}</ul></section>}
        {!typed && !mine.length && <p className="muted">{type ? `Type a name to find ${what}.` : 'Type a name to find movies, shows, anime, manga and manhwa.'}</p>}
        {searching && <section aria-busy={!fresh}><h3>Add to your library</h3>
          {fresh && <Notices errors={found!.errors} onRetry={() => { setFound(undefined); setAttempt(attempt + 1) }} />}
          <ul className="agenda">{online.map(m => {
            const id = itemId(m), state = added.get(id), begin: Status = m.mediaType === 'movie' ? 'completed' : 'active'
            return <li key={id}><div className="entry"><Poster meta={m} /><strong>{m.title}</strong><span>{metaLine(m)}</span></div>
              {state === 'done' ? <Link className="button" to={`/title/${encodeURIComponent(id)}`}>Open</Link> : <span className="pair">
                <button disabled={!!state} aria-label={`Add ${m.title} to ${statusLabel('want', m.mediaType)}`} onClick={() => void add(m, 'want')}><Plus size={16} /> Later</button>
                <button disabled={!!state} aria-label={`Add ${m.title} to ${statusLabel(begin, m.mediaType)}`} onClick={() => void add(m, begin)}>
                  {begin === 'completed' ? <Check size={16} /> : <Play size={16} />} {begin === 'completed' ? 'Seen it' : isReading(m.mediaType) ? 'Reading' : 'Watching'}</button></span>}</li>
          })}</ul>
          {!fresh && !online.length && <p className="muted" role="status">Searching</p>}
          {fresh && !online.length && !found!.errors.length && <p className="muted">Nothing new found for "{typed}"{type && ` in ${what}`}.</p>}</section>}
      </div>
      <footer>
        {searching && <Link className="button" onClick={onClose} to={`/discover?q=${encodeURIComponent(typed)}${type && `&type=${type}`}`}>See all results</Link>}
        <button onClick={() => setManual(true)}><Plus size={16} /> Add by hand</button>
      </footer>
    </Dialog>
  )
}
