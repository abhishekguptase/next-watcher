import { Heart, Shuffle } from '@/ui/icons'
import { useState } from 'react'
import { useWindowDimensions, View } from 'react-native'
import { useItems } from '@lib/hooks'
import { duration, kinds, TYPE_PLURAL } from '@lib/labels'
import { unitMinutes, unitsConsumed } from '@lib/progress'
import { MEDIA_TYPES, type Item } from '@lib/types'
import { openLibrary } from '@/browse'
import { router } from 'expo-router'
import { Btn, Chips, Empty, IconBtn, Loading, Page, T } from '@/ui/base'
import { Fan, Flood, love, openTitle, Shelf, TitleCard } from '@/ui/titles'

export default function Favourites() {
  const items = useItems(), [type, setType] = useState(''), { width } = useWindowDimensions()
  if (!items) return <Loading />
  const all = items.filter(i => i.favourite).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || a.title.localeCompare(b.title)), maybe = items.filter(i => !i.favourite && (i.rating ?? 0) >= 8).sort((a, b) => b.rating! - a.rating!).slice(0, 12)
  const types = MEDIA_TYPES.filter(t => all.some(i => i.mediaType === t)), shown = all.filter(i => i.mediaType === type), list = shown.length ? shown : all, rated = all.filter(i => i.rating), minutes = all.reduce((s, i) => s + unitsConsumed(i) * unitMinutes(i), 0)
  const columns = Math.max(3, Math.floor((width - 28) / 130)), W = (width - 40 - (columns - 1) * 12) / columns
  const heart = (i: Item) => <IconBtn icon={Heart} size={40} filled="mark" tone="onMark" fill={i.favourite} selected={i.favourite} label={`Favourite: ${i.title}`} onPress={() => love(i, !i.favourite)} />
  const facts = [[String(all.length), all.length === 1 ? 'Title' : 'Titles'], ...(rated.length ? [[(rated.reduce((s, i) => s + i.rating!, 0) / rated.length).toFixed(1), 'Average rating']] : []), ...(minutes ? [[duration(minutes), 'Spent with them']] : [])]
  return (
    <Page>
      {all.length ? <><Flood meta={all[0]} style={{ gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><View style={{ flex: 1, gap: 10 }}><T as="label">{kinds(all)}</T><View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 6 }}>{facts.map(([n, l]) => <View key={l}><T as="head">{n}</T><T as="small" tone="muted">{l}</T></View>)}</View></View><Fan items={all} width={62} /></View>
        <Btn primary icon={Shuffle} label="Open one at random" onPress={() => openTitle(all[Math.floor(Math.random() * all.length)].id)} /></Flood>
        {types.length > 1 && <Chips label="Type" value={shown.length ? type : ''} onChange={setType} options={[{ value: '', label: 'All', count: all.length }, ...types.map(t => ({ value: t, label: TYPE_PLURAL[t], count: all.filter(i => i.mediaType === t).length }))]} />}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 18 }}>{list.map(i => <TitleCard key={i.id} item={i} width={W} corner={heart(i)} />)}</View></>
        : <Empty title="No favourites yet" about="Open any title and press the heart. The ones you'd watch or read again and again gather here."><Btn primary label="Open library" onPress={() => { router.dismissAll(); openLibrary() }} /></Empty>}
      {!!maybe.length && <View style={{ gap: 12 }}><T as="head">You rated these highly</T><Shelf>{maybe.map(i => <TitleCard key={i.id} item={i} width={112} corner={heart(i)} />)}</Shelf></View>}
    </Page>
  )
}
