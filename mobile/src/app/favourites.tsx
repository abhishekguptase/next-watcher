import { Heart, Shuffle } from '@/ui/icons'
import { useState } from 'react'
import { View } from 'react-native'
import { useItems } from '@lib/hooks'
import { TYPE_PLURAL } from '@lib/labels'
import { MEDIA_TYPES, type Item } from '@lib/types'
import { openLibrary } from '@/browse'
import { router } from 'expo-router'
import { Btn, Chips, Empty, IconBtn, Loading, Page, T } from '@/ui/base'
import { useGrid } from '@/ui/grid'
import { love, openTitle, Shelf, TitleCard } from '@/ui/titles'

export default function Favourites() {
  const items = useItems(), [type, setType] = useState(''), { W, gap } = useGrid()
  if (!items) return <Loading />
  const all = items.filter(i => i.favourite).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || a.title.localeCompare(b.title)), maybe = items.filter(i => !i.favourite && (i.rating ?? 0) >= 8).sort((a, b) => b.rating! - a.rating!).slice(0, 12)
  const types = MEDIA_TYPES.filter(t => all.some(i => i.mediaType === t)), shown = all.filter(i => i.mediaType === type), list = shown.length ? shown : all
  const heart = (i: Item) => <IconBtn icon={Heart} size={40} filled="mark" tone="onMark" fill={i.favourite} selected={i.favourite} label={`Favourite: ${i.title}`} onPress={() => love(i, !i.favourite)} />
  return (
    <Page title="Favourites" gap={22} actions={all.length > 1 && <IconBtn icon={Shuffle} label="Open one at random" onPress={() => openTitle(all[Math.floor(Math.random() * all.length)].id)} />}>
      {all.length ? <>{types.length > 1 && <Chips label="Type" value={shown.length ? type : ''} onChange={setType} options={[{ value: '', label: 'All', count: all.length }, ...types.map(t => ({ value: t, label: TYPE_PLURAL[t], count: all.filter(i => i.mediaType === t).length }))]} />}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: gap, rowGap: 24 }}>{list.map((i, n) => <TitleCard key={i.id} n={n < 12 ? n : 0} item={i} width={W} corner={heart(i)} />)}</View></>
        : <Empty title="No favourites yet" about="Press the heart on any title."><Btn primary label="Open library" onPress={() => { router.dismissAll(); openLibrary() }} /></Empty>}
      {!!maybe.length && <View style={{ gap: 14 }}><T as="head">You rated these highly</T><Shelf>{maybe.map(i => <TitleCard key={i.id} item={i} width={128} corner={heart(i)} />)}</Shelf></View>}
    </Page>
  )
}
