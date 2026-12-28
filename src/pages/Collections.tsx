import { CheckCheck, Pencil, Play, Plus, Search, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Fan } from '../components/personal'
import { Back, Chips, Confirm, Dialog, Empty, Flood, href, Loading, metaLine, Meter, PageHead, Poster, TitleCard, toast, toastError } from '../components/ui'
import { useCollections, useItems } from '../lib/hooks'
import { duration, kinds } from '../lib/labels'
import { canAdvance, unitMinutes } from '../lib/progress'
import { type Collection, type Item } from '../lib/types'
import { createCollection, toggleInCollection, updateCollection } from '../lib/store'

const count = (n: number, one = 'title') => `${n} ${one}${n === 1 ? '' : 's'}`
const isDone = (i: Item) => i.timesCompleted > 0
/** Minutes to go, or 0 when something in it is still running and nobody can say. */
function minutesLeft(items: Item[]) {
  const open = items.filter(i => !isDone(i) && i.status !== 'dropped'), total = (i: Item) => i.total ?? (i.mediaType === 'movie' ? 1 : undefined)
  return open.every(total) ? open.reduce((s, i) => s + Math.max(0, total(i)! - i.progress) * unitMinutes(i), 0) : 0
}

/** Three posters fanned on their own colour, then what's inside and how far along you are. */
function CollectionTile({ c, inside }: { c: Collection; inside: Item[] }) {
  const done = inside.filter(isDone).length, front = inside.slice(0, 3)
  const fan = <span className="fan" aria-hidden="true">{front.map((i, n) => <span key={i.id} className="fan-card" data-place={n}><Poster meta={i} /></span>)}</span>
  return (
    <Link to={`/collections/${c.id}`} className="collection">
      {front.length ? <Flood meta={front[0]} className="cover">{fan}</Flood>
        : <div className="cover bare"><Plus size={28} /><span>Add your first title</span></div>}
      <div className="tile-text"><strong title={c.name}>{c.name}</strong>
        <span className="muted kinds-line">{kinds(inside) || 'Empty for now'}</span>
        <Meter part={inside.length ? done / inside.length : 0} />
        <span className="muted small">{inside.length ? `${done} of ${inside.length} finished` : 'Nothing to finish yet'}</span></div>
    </Link>
  )
}

/** Collections your library could already fill. */
function ideas(items: Item[], taken: Collection[]) {
  const names = new Set(taken.map(c => c.name.toLowerCase())), kept = items.filter(i => i.status !== 'dropped')
  const genres = new Map<string, Item[]>()
  for (const i of kept) for (const g of i.genres) genres.set(g, [...genres.get(g) ?? [], i])
  const byGenre = [...genres].sort((a, b) => b[1].length - a[1].length).slice(0, 3)
  return [
    { name: 'My best rated', items: kept.filter(i => (i.rating ?? 0) >= 8).sort((a, b) => b.rating! - a.rating!) },
    { name: 'Movie night', items: kept.filter(i => i.mediaType === 'movie' && !isDone(i)) },
    ...byGenre.map(([name, list]) => ({ name, items: list })),
  ].filter(x => x.items.length >= 3 && !names.has(x.name.toLowerCase())).slice(0, 3)
}

export function Collections() {
  const lists = useCollections()
  const items = useItems()
  const [creating, setCreating] = useState(false)
  if (!lists || !items) return <Loading />
  const byId = new Map(items.map(i => [i.id, i]))
  const could = ideas(items, lists)
  const start = async (name: string, inside: Item[]) => {
    try {
      const id = await createCollection(name, inside.map(i => i.id))
      toast(`${name} created`, () => void updateCollection(id, () => ({ deleted: true })))
    } catch (e) { toastError(e) }
  }
  return (
    <>
      <PageHead title="Collections">{!!lists.length && <button className="primary" onClick={() => setCreating(true)}><Plus size={18} /> New collection</button>}</PageHead>
      {lists.length ? <div className="collections">{lists.map(c =>
        <CollectionTile key={c.id} c={c} inside={c.itemIds.flatMap(id => byId.get(id) ?? [])} />)}</div>
        : <Empty title="No collections yet"><p>Group titles any way you like: a marathon, a mood, a list for a friend.</p>
          <button className="primary" onClick={() => setCreating(true)}><Plus size={18} /> New collection</button></Empty>}
      {!!could.length && <section className="stack"><div className="heading"><div><h2>Ready to make</h2><p className="muted small">Groups already sitting in your library.</p></div></div>
        <ul className="ideas">{could.map(x => <li key={x.name}>
          <span className="pile" aria-hidden="true">{x.items.slice(0, 3).map(i => <Poster key={i.id} meta={i} />)}</span>
          <span><strong>{x.name}</strong><small className="muted">{count(x.items.length)}</small></span>
          <button aria-label={`Create ${x.name}`} onClick={() => void start(x.name, x.items)}>Create</button></li>)}</ul></section>}
      {creating && <NewDialog items={items} onClose={() => setCreating(false)} />}
    </>
  )
}

export function CollectionPage() {
  const { id } = useParams()
  const lists = useCollections()
  const items = useItems()
  const nav = useNavigate()
  const [dialog, setDialog] = useState<'edit' | 'delete'>()
  const [front, setFront] = useState(0)
  const [show, setShow] = useState('')
  if (!lists || !items) return <Loading />
  const c = lists.find(x => x.id === id)
  if (!c) return <Empty title="This collection doesn't exist"><Link className="button primary" to="/collections">All collections</Link></Empty>
  const byId = new Map(items.map(i => [i.id, i]))
  const inside = c.itemIds.flatMap(x => byId.get(x) ?? [])
  const done = inside.filter(isDone), todo = inside.filter(i => !isDone(i)), left = minutesLeft(inside)
  const going = (i: Item) => i.status === 'active' || i.status === 'again'
  const next = inside.find(i => going(i) && canAdvance(i)) ?? inside.find(i => i.status === 'want')
  const fan = inside.slice(0, 3)
  // A filter with nothing behind it any more gives way to everything.
  const shown = (show === 'todo' ? todo : show === 'done' ? done : inside), list = shown.length ? shown : inside
  const tools = <><button title="Edit collection" onClick={() => setDialog('edit')}><Pencil size={16} /> <span className="roomy">Edit</span></button>
    <button className="icon danger" aria-label="Delete collection" title="Delete collection" onClick={() => setDialog('delete')}><Trash2 size={18} /></button></>
  return (
    <>
      {inside.length ? <>
        <Flood meta={inside[0]} className="collection-band">
          <div className="band-bar"><Back to="/collections" /></div>
          <div className="collection-head"><h1 title={c.name}>{c.name}</h1><p>{kinds(inside)}</p></div>
          <div className="amount"><Meter part={done.length / inside.length} />
            <span>{done.length === inside.length ? 'All finished' : `${done.length} of ${inside.length} finished`}{left > 0 && `, about ${duration(left)} left`}</span></div>
          <div className="controls">
            {next && <Link className="button primary" to={href(next)}><Play size={18} /> <span>{going(next) ? 'Continue' : 'Start'} {next.title}</span></Link>}
            {tools}</div>
          <Fan items={fan} front={front < fan.length ? front : 0} onFront={setFront} />
        </Flood>
        {!!done.length && !!todo.length && <Chips label="Show" value={list === inside ? '' : show} onChange={setShow} options={[
          { value: '', label: 'All', count: inside.length }, { value: 'todo', label: 'To finish', count: todo.length }, { value: 'done', label: 'Finished', count: done.length }]} />}
        <div className="grid">{list.map(i => <TitleCard key={i.id} item={i} />)}</div>
      </> : <>
        <PageHead title={c.name} back="/collections">{tools}</PageHead>
        <Empty title="Nothing here yet"><p>Fill it with titles from your library.</p>
          <button className="primary" onClick={() => setDialog('edit')}><Plus size={18} /> Add titles</button></Empty></>}
      {dialog === 'edit' && <EditDialog c={c} items={items} onClose={() => setDialog(undefined)} />}
      {dialog === 'delete' && <Confirm title={`Delete ${c.name}?`} action="Delete collection" onClose={() => setDialog(undefined)}
        onConfirm={async () => {
          await updateCollection(c.id, () => ({ deleted: true })); toast(`${c.name} deleted`); nav('/collections', { replace: true })
        }}>The titles in it stay in your library.</Confirm>}
    </>
  )
}

/** Your whole library as a list to tick from. */
function Picker({ items, chosen, focus, onToggle }: { items: Item[]; chosen: string[]; focus?: boolean; onToggle: (id: string) => void }) {
  const [find, setFind] = useState('')
  const wanted = find.trim().toLowerCase()
  const shown = items.filter(i => i.title.toLowerCase().includes(wanted) || i.altTitle?.toLowerCase().includes(wanted))
    .sort((a, b) => a.title.localeCompare(b.title))
  return (
    <div className="picker" role="group" aria-label="Titles"><div className="picker-head"><strong>Titles</strong><span className="n">{items.filter(i => chosen.includes(i.id)).length} chosen</span></div>
      <label className="search"><Search size={18} /><input type="search" data-autofocus={focus || undefined} placeholder="Search your library" aria-label="Search your library"
        value={find} onChange={e => setFind(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.preventDefault() }} /></label>
      <div className="picks">
        {shown.map(i => <label key={i.id} className="check"><input type="checkbox" checked={chosen.includes(i.id)}
          onChange={() => onToggle(i.id)} /><Poster meta={i} /><span><span>{i.title}</span><small className="muted">{metaLine(i)}</small></span></label>)}
        {!shown.length && <p className="muted">{items.length ? 'No titles match.' : 'Your library is empty. You can add titles later.'}</p>}
      </div>
    </div>
  )
}

function NewDialog({ items, onClose }: { items: Item[]; onClose: () => void }) {
  const [name, setName] = useState('')
  const [chosen, setChosen] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const nav = useNavigate()
  return (
    <Dialog title="New collection" className="picker-dialog" onClose={onClose}>
      <form className="stack" onSubmit={async e => {
        e.preventDefault()
        if (!name.trim() || busy) return
        setBusy(true)
        try { nav(`/collections/${await createCollection(name.trim(), chosen)}`) } catch (err) { toastError(err); setBusy(false) }
      }}>
        <label>Name<input data-autofocus required maxLength={100} placeholder="Rainy day films" value={name} onChange={e => setName(e.target.value)} /></label>
        <Picker items={items} chosen={chosen} onToggle={id => setChosen(l => l.includes(id) ? l.filter(x => x !== id) : [...l, id])} />
        <footer><button type="button" onClick={onClose}>Cancel</button><button className="primary" disabled={!name.trim() || busy}><CheckCheck size={18} /> Create collection</button></footer>
      </form>
    </Dialog>
  )
}

function EditDialog({ c, items, onClose }: { c: Collection; items: Item[]; onClose: () => void }) {
  return (
    <Dialog title="Edit collection" className="picker-dialog" onClose={onClose}>
      <label>Name<input placeholder="Rainy day films" defaultValue={c.name} maxLength={100} onBlur={e => {
        const name = e.target.value.trim()
        if (name && name !== c.name) void updateCollection(c.id, () => ({ name }))
      }} /></label>
      <Picker focus items={items} chosen={c.itemIds} onToggle={id => void toggleInCollection(c.id, id)} />
      <footer><button className="primary" onClick={onClose}>Done</button></footer>
    </Dialog>
  )
}
