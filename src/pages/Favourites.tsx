import { Heart, Shuffle } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Fan, Shelf } from '../components/personal'
import { Chips, Empty, Flood, href, Loading, PageHead, Poster, Rating, TitleCard, toast } from '../components/ui'
import { useItems } from '../lib/hooks'
import { duration, kinds, TYPE_PLURAL } from '../lib/labels'
import { unitMinutes, unitsConsumed } from '../lib/progress'
import { updateItem } from '../lib/store'
import { MEDIA_TYPES, type Item } from '../lib/types'

const love = (i: Item, favourite: boolean) => {
  void updateItem(i.id, { favourite })
  toast(`${i.title} ${favourite ? 'added to' : 'removed from'} favourites`, () => void updateItem(i.id, { favourite: !favourite }))
}

/** A card with a heart on it, to add or take away on the spot. */
const Loved = ({ item }: { item: Item }) => (
  <div className="loved"><TitleCard item={item} />
    <button className="icon heart" aria-pressed={item.favourite} aria-label={`Favourite: ${item.title}`} title={item.favourite ? 'Remove from favourites' : 'Add to favourites'}
      onClick={() => love(item, !item.favourite)}><Heart size={18} /></button></div>
)

export function Favourites() {
  const items = useItems(), nav = useNavigate()
  const [front, setFront] = useState(0)
  const [type, setType] = useState('')
  if (!items) return <Loading />
  const all = items.filter(i => i.favourite).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || a.title.localeCompare(b.title))
  const maybe = items.filter(i => !i.favourite && (i.rating ?? 0) >= 8).sort((a, b) => b.rating! - a.rating!).slice(0, 12)
  const types = MEDIA_TYPES.filter(t => all.some(i => i.mediaType === t))
  const shown = all.filter(i => i.mediaType === type), list = shown.length ? shown : all
  const rated = all.filter(i => i.rating), minutes = all.reduce((s, i) => s + unitsConsumed(i) * unitMinutes(i), 0), top = all.slice(0, 3)
  return (
    <>
      {all.length ? <>
        <Flood meta={all[0]} className="collection-band favourites">
          <div className="collection-head"><h1>Favourites</h1><p>{kinds(all)}</p></div>
          <dl className="band-facts"><div><dd>{all.length}</dd><dt>{all.length === 1 ? 'Title' : 'Titles'}</dt></div>
            {!!rated.length && <div><dd>{(rated.reduce((s, i) => s + i.rating!, 0) / rated.length).toFixed(1)}</dd><dt>Average rating</dt></div>}
            {minutes > 0 && <div><dd>{duration(minutes)}</dd><dt>Spent with them</dt></div>}</dl>
          <div className="controls"><button className="primary" onClick={() => nav(href(all[Math.floor(Math.random() * all.length)]))}><Shuffle size={18} /> <span>Open one at random</span></button></div>
          <Fan items={top} front={front < top.length ? front : 0} onFront={setFront} />
        </Flood>
        {types.length > 1 && <Chips label="Type" value={shown.length ? type : ''} onChange={setType} options={[{ value: '', label: 'All', count: all.length },
          ...types.map(t => ({ value: t, label: TYPE_PLURAL[t], count: all.filter(i => i.mediaType === t).length }))]} />}
        <div className="grid">{list.map(i => <Loved key={i.id} item={i} />)}</div>
      </> : <><PageHead title="Favourites" /><Empty title="No favourites yet"><p>Open any title and press the heart. The ones you'd watch or read again and again gather here.</p>
        <Link className="button primary" to="/library">Open library</Link></Empty></>}
      {!!maybe.length && <Shelf title="You rated these highly">{maybe.map(i => <div key={i.id} className="addable">
        <Link className="card" to={href(i)} title={i.title}><Poster meta={i} /><strong>{i.title}</strong><span className="card-meta muted"><span>{TYPE_PLURAL[i.mediaType]}</span><Rating item={i} /></span></Link>
        <button className="icon quick heart" aria-pressed={false} aria-label={`Favourite: ${i.title}`} title="Add to favourites" onClick={() => love(i, true)}><Heart size={18} /></button></div>)}</Shelf>}
    </>
  )
}
