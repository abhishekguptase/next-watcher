import { Heart, LayoutGrid, List, Plus, Search, SlidersHorizontal } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { changeStatusWithToast, Chips, Empty, href, Loading, Mark, metaLine, Meter, nextUp, PageHead, Poster, Rating, StatusSelect, TitleCard } from '../components/ui'
import { FIND } from '../components/Finder'
import { useItems } from '../lib/hooks'
import { positionLabel, statusLabel, TYPE_PLURAL } from '../lib/labels'
import { MEDIA_TYPES, type Item, type MediaType, type Status } from '../lib/types'

const SORTS: Record<string, [string, (a: Item, b: Item) => number]> = {
  updated: ['Recently updated', (a, b) => b.updatedAt - a.updatedAt],
  added: ['Recently added', (a, b) => b.addedAt - a.addedAt],
  title: ['Title', (a, b) => a.title.localeCompare(b.title)],
  rating: ['My rating', (a, b) => (b.rating ?? 0) - (a.rating ?? 0)],
  year: ['Newest release', (a, b) => (b.year ?? 0) - (a.year ?? 0)],
}
const TABS: Status[] = ['active', 'want', 'completed', 'hold', 'dropped', 'again']
const EXTRA = ['type', 'genre', 'year', 'rating']

const VIEW = 'nexus.view'

/** One line per title, with everything you change most in fixed columns. */
function ListRow({ item }: { item: Item }) {
  const n = nextUp(item)
  return (
    <li>
      <Link to={href(item)}><Poster meta={item} /><strong>{item.title}</strong><span>{metaLine(item)}</span></Link>
      <div className="where"><span>{positionLabel(item)}</span>{n.part !== undefined && <Meter part={item.status === 'completed' ? 1 : n.part} />}</div>
      <div className="score"><Rating item={item} /></div>
      <StatusSelect label={`Status of ${item.title}`} value={item.status} type={item.mediaType} onChange={s => void changeStatusWithToast(item, s)} />
      <Mark item={item} />
    </li>
  )
}

export function Library() {
  const items = useItems()
  const [params, setParams] = useSearchParams()
  const [open, setOpen] = useState(() => EXTRA.some(k => params.get(k)))
  const [view, setView] = useState(() => localStorage.getItem(VIEW) === 'list' ? 'list' : 'grid')
  const look = (v: 'list' | 'grid') => { setView(v); localStorage.setItem(VIEW, v) }
  const get = (k: string) => params.get(k) ?? ''
  const set = (k: string, v: string) => setParams(p => { if (v) p.set(k, v); else p.delete(k); return p }, { replace: true })
  if (!items) return <Loading />
  if (!items.length) {
    return <><PageHead title="Library" /><Empty title="Nothing here yet"><p>Titles you add will appear here.</p>
      <Link className="button primary" to="/discover">Find a title</Link></Empty></>
  }

  const q = get('q').toLowerCase().trim()
  // Everything but status, so each status can show how many titles it would list.
  const matching = items.filter(i =>
    (!q || i.title.toLowerCase().includes(q) || i.altTitle?.toLowerCase().includes(q)) &&
    (!get('type') || i.mediaType === get('type')) &&
    (!get('genre') || i.genres.includes(get('genre'))) && (!get('year') || String(i.year) === get('year')) &&
    (!get('rating') || (i.rating ?? 0) >= Number(get('rating'))) && (!get('fav') || i.favourite))
  const shown = matching.filter(i => !get('status') || i.status === get('status'))
    .sort((SORTS[get('sort')] ?? SORTS.updated)[1])
  const genres = [...new Set(items.flatMap(i => i.genres))].sort()
  const years = [...new Set(items.flatMap(i => i.year ?? []))].sort((a, b) => b - a)
  const extras = EXTRA.filter(get).length
  const filtered = extras > 0 || ['q', 'status', 'fav'].some(get)
  const type = (get('type') || undefined) as MediaType | undefined
  const select = (k: string, label: string, options: [string, string][]) => (
    <label>{label}<select value={get(k)} onChange={e => set(k, e.target.value)} data-on={!!get(k) || undefined}>
      <option value="">Any</option>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select></label>
  )
  const clear = () => setParams({}, { replace: true })
  return (
    <>
      <PageHead title="Library"><button className="primary" onClick={() => dispatchEvent(new Event(FIND))}><Plus size={18} /> Add title</button></PageHead>
      <Chips look="tabs" label="Status" value={get('status')} onChange={v => set('status', v)} options={[
        { value: '', label: 'All', count: matching.length },
        ...TABS.map(s => ({ value: s, label: statusLabel(s, type), count: matching.filter(i => i.status === s).length })),
      ]} />
      <div className="toolbar">
        <label className="search"><Search size={18} /><input type="search" placeholder="Search your library" aria-label="Search your library"
          value={get('q')} onChange={e => set('q', e.target.value)} /></label>
        <select className="sort" aria-label="Sort by" value={get('sort') || 'updated'} onChange={e => set('sort', e.target.value)}>
          {Object.entries(SORTS).map(([k, [name]]) => <option key={k} value={k}>{name}</option>)}</select>
        <button className="filter-toggle" aria-label={extras ? `Filters, ${extras} on` : 'Filters'} aria-expanded={open} aria-controls="filters" onClick={() => setOpen(!open)}>
          <SlidersHorizontal size={18} /> <span>Filters</span>{!!extras && <span className="n">{extras}</span>}</button>
        <button className="icon heart" aria-pressed={!!get('fav')} aria-label="Favourites only" title="Favourites only" onClick={() => set('fav', get('fav') ? '' : '1')}>
          <Heart size={18} /></button>
        <div className="switch" role="group" aria-label="View">
          <button className="icon" aria-pressed={view === 'grid'} aria-label="Posters" title="Posters" onClick={() => look('grid')}><LayoutGrid size={18} /></button>
          <button className="icon" aria-pressed={view === 'list'} aria-label="List" title="List" onClick={() => look('list')}><List size={18} /></button>
        </div>
        <div className="filter-panel" id="filters" data-open={open || undefined}>
          {select('type', 'Type', MEDIA_TYPES.map(t => [t, TYPE_PLURAL[t]]))}
          {select('genre', 'Genre', genres.map(g => [g, g]))}
          {select('year', 'Year', years.map(y => [String(y), String(y)]))}
          {select('rating', 'My rating', [9, 8, 7, 6, 5].map(n => [String(n), `${n} or more`]))}
        </div>
      </div>
      <p className="muted count">{shown.length} {shown.length === 1 ? 'title' : 'titles'}
        {filtered && !!shown.length && <button className="link" onClick={clear}>Clear filters</button>}</p>
      {shown.length ? view === 'list' ? <ul className="agenda ledger">{shown.map(i => <ListRow key={i.id} item={i} />)}</ul>
        : <div className="grid">{shown.map(i => <TitleCard key={i.id} item={i} />)}</div>
        : <Empty title="No matches"><p>Nothing in your library fits this search and these filters.</p>
          <button onClick={clear}>Clear filters</button></Empty>}
    </>
  )
}
