import { router, useLocalSearchParams } from 'expo-router'
import { Ellipsis, Pencil, Play, Plus, Trash2 } from '@/ui/icons'
import { useState } from 'react'
import { View } from 'react-native'
import { useCollections, useItems } from '@lib/hooks'
import { duration } from '@lib/labels'
import { canAdvance, unitMinutes } from '@lib/progress'
import { updateCollection } from '@lib/store'
import type { Item } from '@lib/types'
import { Btn, Chips, Empty, IconBtn, Loading, Meter, Page, T } from '@/ui/base'
import { useGrid } from '@/ui/grid'
import { Rise } from '@/ui/motion'
import { confirm, openActions, toast } from '@/ui/host'
import { Fan, Flood, inPlay, openTitle, TitleCard } from '@/ui/titles'
import { isDone } from './index'

/** Minutes to go, or 0 when something in it is still running and nobody can say. */
function minutesLeft(items: Item[]) {
  const open = items.filter(i => !isDone(i) && i.status !== 'dropped'), total = (i: Item) => i.total ?? (i.mediaType === 'movie' ? 1 : undefined)
  return open.every(total) ? open.reduce((s, i) => s + Math.max(0, total(i)! - i.progress) * unitMinutes(i), 0) : 0
}

export default function CollectionPage() {
  const { id } = useLocalSearchParams<{ id: string }>(), lists = useCollections(), items = useItems(), [show, setShow] = useState(''), { W, gap } = useGrid()
  if (!lists || !items) return <Loading />
  const c = lists.find(x => x.id === id)
  if (!c) return <Page><Empty title="This collection doesn't exist"><Btn primary label="All collections" onPress={() => router.replace('/collections')} /></Empty></Page>
  const byId = new Map(items.map(i => [i.id, i])), inside = c.itemIds.flatMap(x => byId.get(x) ?? []), done = inside.filter(isDone), todo = inside.filter(i => !isDone(i)), left = minutesLeft(inside)
  const next = inside.find(i => inPlay(i) && canAdvance(i)) ?? inside.find(i => i.status === 'want')
  // A filter with nothing behind it any more gives way to everything.
  const shown = show === 'todo' ? todo : show === 'done' ? done : inside, list = shown.length ? shown : inside
  const edit = () => router.push({ pathname: '/collections/edit', params: { id: c.id } })
  const drop = () => confirm(`Delete ${c.name}?`, 'The titles in it stay in your library.', 'Delete', async () => { await updateCollection(c.id, () => ({ deleted: true })); toast(`${c.name} deleted`); router.back() })
  return (
    <Page late={!!inside.length} title={c.name} gap={22} actions={<IconBtn icon={Ellipsis} label="More" onPress={() => openActions(c.name, [{ label: 'Edit', icon: Pencil, onPress: edit }, { label: 'Delete', icon: Trash2, danger: true, onPress: drop }])} />}>
      {inside.length ? <><Rise><Flood meta={inside[0]} style={{ gap: 18 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><T as="big" numberOfLines={4} style={{ flex: 1 }}>{c.name}</T><Fan items={inside} width={72} /></View>
        <View style={{ gap: 8 }}><Meter height={6} part={done.length / inside.length} on="surface" /><T as="label">{done.length === inside.length ? 'All finished' : `${done.length} of ${inside.length} finished`}{left > 0 && `, ${duration(left)} left`}</T></View>
        {next && <Btn primary icon={Play} label={`${inPlay(next) ? 'Continue' : 'Start'} ${next.title}`} onPress={() => openTitle(next.id)} />}</Flood></Rise>
        {!!done.length && !!todo.length && <Chips label="Show" value={list === inside ? '' : show} onChange={setShow} options={[{ value: '', label: 'All', count: inside.length }, { value: 'todo', label: 'To finish', count: todo.length }, { value: 'done', label: 'Finished', count: done.length }]} />}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: gap, rowGap: 24 }}>{list.map((i, n) => <TitleCard key={i.id} n={n < 12 ? n : 0} item={i} width={W} />)}</View></>
        : <Empty title="Nothing here yet"><Btn primary icon={Plus} label="Add titles" onPress={edit} /></Empty>}
    </Page>
  )
}
