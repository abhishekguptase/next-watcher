import { Plus, RefreshCw, Search, Shuffle, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { AddDialog } from '../components/AddDialog'
import { ManualDialog } from '../components/ManualDialog'
import { PickDialog, Shelf, SuggestionCard, turnDown, useAdder } from '../components/personal'
import { Chips, Empty, Flood, Loading, metaLine, Notice, Notices, PageHead, Poster, SkeletonGrid, useParts } from '../components/ui'
import { useDebounced, useItems } from '../lib/hooks'
import { statusLabel, TYPE_PLURAL } from '../lib/labels'
import { useProfile } from '../lib/profile'
import { searchAll, type SearchResult } from '../lib/providers'
import { tasteProfile, useRecommendations, type Recommendation } from '../lib/recommend'
import { tmdbKey } from '../lib/settings'
import { itemId } from '../lib/store'
import { MEDIA_TYPES, type MediaType, type Meta } from '../lib/types'

/** The strongest suggestion, given the room to make its case. */
function Lead({ meta, reason, owned, busy, onAdd, onOpen, onHide }: {
  meta: Meta; reason?: string; owned: boolean; busy: boolean; onAdd: () => void; onOpen: () => void; onHide: () => void
}) {
  return (
    <Flood meta={meta} className="lead">
      <Poster meta={meta} big />
      <div>
        {reason && <p className="muted">{reason}</p>}
        <h2>{meta.title}</h2>
        <p>{metaLine(meta)}{meta.score ? `. Public score ${meta.score.toFixed(1)}` : ''}</p>
        {meta.description && <p className="description">{meta.description}</p>}
        <div className="controls">
          {owned ? <Link className="button primary" to={`/title/${encodeURIComponent(itemId(meta))}`}>In your library</Link>
            : <button className="primary" disabled={busy} onClick={onAdd}><Plus size={20} /> {statusLabel('want', meta.mediaType)}</button>}
          {!owned && <><button onClick={onOpen}>Details</button><button onClick={onHide}><X size={18} /> Not for me</button></>}
        </div>
      </div>
    </Flood>
  )
}

/** Splits suggestions into rows that say why they are there: titles you liked first, then by type. */
function rows(list: Recommendation[]) {
  const because = new Map<string, Recommendation[]>()
  for (const r of list) if (r.because) because.set(r.because, [...(because.get(r.because) ?? []), r])
  const liked = [...because].filter(([, l]) => l.length >= 5).slice(0, 4)
  const used = new Set(liked.flatMap(([, l]) => l))
  // Web series and TV shows share a row; few services tell them apart.
  const kinds: [string, MediaType[]][] = [['Movies', ['movie']], ['Shows', ['series', 'tv']], ['Anime', ['anime']], ['Manga', ['manga']], ['Manhwa', ['manhwa']]]
  const rest = kinds.map(([name, types]) => [`${name} for you`, list.filter(r => !used.has(r) && types.includes(r.meta.mediaType))] as const).filter(([, l]) => l.length)
  const [a, ...others] = liked.map(([t, l]): readonly [string, Recommendation[]] => [`Because you liked ${t}`, l])
  // One row from a title you liked, then one by type, and so on, so the page doesn't read as one long list.
  const out = a ? [a] : []
  for (let i = 0; i < Math.max(rest.length, others.length); i++) { if (rest[i]) out.push(rest[i]); if (others[i]) out.push(others[i]) }
  return out
}

export function Discover() {
  const items = useItems()
  const profile = useProfile()
  const [params, setParams] = useSearchParams()
  const term = params.get('q') ?? '', type = params.get('type') ?? '', genre = params.get('genre') ?? ''
  const wanted = useDebounced(term.trim(), 350)
  const [found, setFound] = useState<SearchResult & { term: string }>()
  const recs = useRecommendations(items, profile?.hidden)
  const [open, setOpen] = useState<Meta>()
  const [attempt, setAttempt] = useState(0)
  const [dialog, setDialog] = useState<'manual' | 'pick'>()
  const { added, add } = useAdder()
  const parts = useParts()
  const set = (k: string, v: string) => setParams(p => { if (v) p.set(k, v); else p.delete(k); return p }, { replace: true })

  useEffect(() => {
    if (wanted.length < 2) return
    const ctl = new AbortController()
    searchAll(wanted, ctl.signal).then(r => setFound({ ...r, term: wanted })).catch(() => {})
    return () => ctl.abort()
  }, [wanted, attempt])
  if (!items || !profile) return <Loading />

  const owned = new Set(items.map(i => i.id))
  const searching = term.trim().length >= 2
  const fresh = found?.term === term.trim()
  const ofType = (m: Meta) => !type || m.mediaType === type
  const hits = searching ? (found?.results ?? []).filter(ofType) : []
  // Titles added from here stay put, marked as added, rather than shifting the row.
  const picks = recs.all.filter(r => (!owned.has(itemId(r.meta)) || added.has(itemId(r.meta))) && !profile.hidden.includes(itemId(r.meta)))
    .filter(r => ofType(r.meta) && (!genre || r.meta.genres.includes(genre)))
  const [lead, ...others] = searching ? [] : picks
  const card = (meta: Meta, reason?: string, hide = false) => {
    const id = itemId(meta)
    return <SuggestionCard key={id} meta={meta} reason={reason} owned={owned.has(id)} busy={added.has(id)}
      onAdd={() => void add(meta)} onOpen={() => setOpen(meta)} onHide={hide ? () => turnDown(meta) : undefined} />
  }
  const liked = [...tasteProfile(items)].filter(([, w]) => w > 0).map(([g]) => g).slice(0, 8)
  if (genre && !liked.includes(genre)) liked.unshift(genre)
  const groups = searching || type || genre ? [] : rows(others), { at, bar } = parts('Suggestions', groups.map(([title]) => title))
  return (
    <>
      <PageHead title="For you"><button className="primary" onClick={() => setDialog('pick')}><Shuffle size={18} /> <span>Pick<span className="roomy"> something for me</span></span></button>
        <button title="Add by hand" onClick={() => setDialog('manual')}><Plus size={18} /> <span className="roomy">Add by hand</span></button></PageHead>
      <div className="toolbar">
        <label className="search"><Search size={20} /><input type="search" placeholder="Search for anything to add"
          aria-label="Search for titles to add" value={term} onChange={e => set('q', e.target.value)} /></label>
      <Chips label="Type" value={type} onChange={v => set('type', v)}
        options={[{ value: '', label: 'All' }, ...MEDIA_TYPES.map(t => ({ value: t, label: TYPE_PLURAL[t] }))]} />
      </div>
      {!tmdbKey() && (searching || type === 'movie') &&
        <Notice>Movie search needs a free TMDB key. <Link to="/settings">Add one in Settings</Link>, or add the movie by hand.</Notice>}
      {searching ? <>
        <Notices errors={fresh ? found!.errors : []} onRetry={() => { setFound(undefined); setAttempt(attempt + 1) }} />
        {!fresh && !hits.length && <SkeletonGrid />}
        {fresh && !hits.length && !found!.errors.length &&
          <Empty title={`No match for "${term.trim()}"`}><p>Check the spelling{type && ', try another type'}, or fill in the details yourself.</p>
            <button className="primary" onClick={() => setDialog('manual')}><Plus size={18} /> Add by hand</button></Empty>}
        <div className="grid" aria-busy={!fresh}>{hits.map(m => card(m))}</div>
      </> : <>
        <div className="heading"><h2>{liked.length ? 'Tonight, try this' : 'Popular and highly rated'}</h2>
          <button onClick={() => void recs.refresh()} disabled={recs.busy} aria-busy={recs.busy}><RefreshCw size={16} /> Refresh</button></div>
        <Notices errors={recs.errors} />
        {!lead && (recs.busy || !recs.all.length && !recs.errors.length ? <SkeletonGrid /> : <Empty title="No suggestions here"><p>Try another type or genre, or refresh for a new batch.</p>
          <button onClick={() => setParams({}, { replace: true })}>Show everything</button></Empty>)}
        {lead && <Lead meta={lead.meta} reason={lead.reason} owned={owned.has(itemId(lead.meta))} busy={added.has(itemId(lead.meta))}
          onAdd={() => void add(lead.meta)} onOpen={() => setOpen(lead.meta)} onHide={() => turnDown(lead.meta)} />}
        {!!liked.length && <div className="genre-pick"><h3 id="genres">Genres you love</h3>
          <Chips label="Genres you love" value={genre} onChange={v => set('genre', v === genre ? '' : v)} options={liked.map(g => ({ value: g, label: g }))} /></div>}
        {type || genre ? <div className="grid">{others.map(r => card(r.meta, r.reason, true))}</div>
          : <>{bar}<div className="duo" data-at={at}>{groups.map(([title, list], n) => <Shelf key={title} part={n} title={title}>{list.map(r => card(r.meta, !title.startsWith('Because') && r.because ? r.reason : undefined, true))}</Shelf>)}</div></>}
      </>}
      {open && <AddDialog meta={open} onClose={() => setOpen(undefined)} />}
      {dialog === 'manual' && <ManualDialog title={term.trim()} onClose={() => setDialog(undefined)} />}
      {dialog === 'pick' && <PickDialog recs={recs.results} onClose={() => setDialog(undefined)} />}
    </>
  )
}
