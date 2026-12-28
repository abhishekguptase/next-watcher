import { router, Stack, useLocalSearchParams } from 'expo-router'
import { Pencil, Play, Plus, Trash2 } from '@/ui/icons'
import { useState } from 'react'
import { useWindowDimensions, View } from 'react-native'
import { useCollections, useItems } from '@lib/hooks'
import { duration, kinds } from '@lib/labels'
import { canAdvance, unitMinutes } from '@lib/progress'
import { updateCollection } from '@lib/store'
import type { Item } from '@lib/types'
import { Btn, Chips, Empty, IconBtn, Loading, Meter, Page, T } from '@/ui/base'
import { confirm, toast } from '@/ui/host'
import { Fan, Flood, inPlay, openTitle, TitleCard } from '@/ui/titles'
import { isDone } from './index'

/** Minutes to go, or 0 when something in it is still running and nobody can say. */
function minutesLeft(items: Item[]) {
  const open = items.filter(i => !isDone(i) && i.status !== 'dropped'), total = (i: Item) => i.total ?? (i.mediaType === 'movie' ? 1 : undefined)
  return open.every(total) ? open.reduce((s, i) => s + Math.max(0, total(i)! - i.progress) * unitMinutes(i), 0) : 0
}

export default function CollectionPage() {
  const { id } = useLocalSearchParams<{ id: string }>(), lists = useCollections(), items = useItems(), [show, setShow] = useState(''), { width } = useWindowDimensions()
  if (!lists || !items) return <Loading />
  const c = lists.find(x => x.id === id)
  if (!c) return <Page><Empty title="This collection doesn't exist"><Btn primary label="All collections" onPress={() => router.replace('/collections')} /></Empty></Page>
  const byId = new Map(items.map(i => [i.id, i])), inside = c.itemIds.flatMap(x => byId.get(x) ?? []), done = inside.filter(isDone), todo = inside.filter(i => !isDone(i)), left = minutesLeft(inside)
  const next = inside.find(i => inPlay(i) && canAdvance(i)) ?? inside.find(i => i.status === 'want')
  // A filter with nothing behind it any more gives way to everything.
  const shown = show === 'todo' ? todo : show === 'done' ? done : inside, list = shown.length ? shown : inside, columns = Math.max(3, Math.floor((width - 28) / 130)), W = (width - 40 - (columns - 1) * 12) / columns
  const edit = () => router.push({ pathname: '/collections/edit', params: { id: c.id } })
  const drop = () => confirm(`Delete ${c.name}?`, 'The titles in it stay in your library.', 'Delete', async () => { await updateCollection(c.id, () => ({ deleted: true })); toast(`${c.name} deleted`); router.back() })
  return (
    <Page><Stack.Screen options={{ headerRight: () => <View style={{ flexDirection: 'row' }}><IconBtn icon={Pencil} label="Edit collection" onPress={edit} /><IconBtn icon={Trash2} label="Delete collection" tone="danger" onPress={drop} /></View> }} />
      {inside.length ? <><Flood meta={inside[0]} style={{ gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><View style={{ flex: 1, gap: 4 }}><T as="big" numberOfLines={3}>{c.name}</T><T as="small">{kinds(inside)}</T></View><Fan items={inside} width={62} /></View>
        <Meter part={done.length / inside.length} on="surface" /><T as="small">{done.length === inside.length ? 'All finished' : `${done.length} of ${inside.length} finished`}{left > 0 && `, about ${duration(left)} left`}</T>
        {next && <Btn primary icon={Play} label={`${inPlay(next) ? 'Continue' : 'Start'} ${next.title}`} onPress={() => openTitle(next.id)} />}</Flood>
        {!!done.length && !!todo.length && <Chips label="Show" value={list === inside ? '' : show} onChange={setShow} options={[{ value: '', label: 'All', count: inside.length }, { value: 'todo', label: 'To finish', count: todo.length }, { value: 'done', label: 'Finished', count: done.length }]} />}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 18 }}>{list.map(i => <TitleCard key={i.id} item={i} width={W} />)}</View></>
        : <><T as="title">{c.name}</T><Empty title="Nothing here yet" about="Fill it with titles from your library."><Btn primary icon={Plus} label="Add titles" onPress={edit} /></Empty></>}
    </Page>
  )
}
