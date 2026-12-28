import { router } from 'expo-router'
import { Heart, LayoutGrid, List, Plus, SlidersHorizontal } from '@/ui/icons'
import { useMemo, useState } from 'react'
import { FlatList, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useItems } from '@lib/hooks'
import { positionLabel, statusLabel, TYPE_PLURAL } from '@lib/labels'
import { saveSettings, useSettings } from '@lib/settings'
import { MEDIA_TYPES, type Item, type MediaType, type Status } from '@lib/types'
import { ALL, setBrowse, useBrowse, type Browse } from '@/browse'
import { useColors } from '@/theme'
import { Btn, Chips, Empty, IconBtn, Link, Loading, Page, PageHead, SearchBox, Sheet, T } from '@/ui/base'
import { Mark, metaLine, openTitle, Rating, TitleCard, titleActions, TitleRow } from '@/ui/titles'

const SORTS: Record<string, [string, (a: Item, b: Item) => number]> = {
  updated: ['Recently updated', (a, b) => b.updatedAt - a.updatedAt],
  added: ['Recently added', (a, b) => b.addedAt - a.addedAt],
  title: ['Title', (a, b) => a.title.localeCompare(b.title)],
  rating: ['My rating', (a, b) => (b.rating ?? 0) - (a.rating ?? 0)],
  year: ['Newest release', (a, b) => (b.year ?? 0) - (a.year ?? 0)],
}
const TABS: Status[] = ['active', 'want', 'completed', 'hold', 'dropped', 'again']
const EXTRA = ['type', 'genre', 'year', 'rating'] as const

function Filters({ items, onClose }: { items: Item[]; onClose: () => void }) {
  const b = useBrowse(), genres = [...new Set(items.flatMap(i => i.genres))].sort(), years = [...new Set(items.flatMap(i => i.year ?? []))].sort((x, y) => y - x)
  const row = (k: keyof Browse, label: string, options: [string, string][]) => <View style={{ gap: 8 }}><T as="label" weight={600}>{label}</T>
    <Chips label={label} value={b[k]} onChange={v => setBrowse({ [k]: v })} options={[...(k === 'sort' ? [] : [{ value: '', label: 'Any' }]), ...options.map(([value, l]) => ({ value, label: l }))]} /></View>
  return <Sheet title="Sort and filter" onClose={onClose} footer={EXTRA.some(k => b[k]) ? <Btn wide label="Clear filters" onPress={() => setBrowse({ type: '', genre: '', year: '', rating: '' })} /> : undefined}>
    {row('sort', 'Sort by', Object.entries(SORTS).map(([k, [name]]) => [k, name]))}
    {row('type', 'Type', MEDIA_TYPES.map(t => [t, TYPE_PLURAL[t]]))}
    {!!genres.length && row('genre', 'Genre', genres.map(g => [g, g]))}
    {!!years.length && row('year', 'Year', years.map(y => [String(y), String(y)]))}
    {row('rating', 'My rating', [9, 8, 7, 6, 5].map(n => [String(n), `${n} or more`]))}</Sheet>
}

export default function Library() {
  const items = useItems(), b = useBrowse(), c = useColors(), { list } = useSettings(), { top } = useSafeAreaInsets(), { width } = useWindowDimensions(), [open, setOpen] = useState(false)
  const { matching, shown } = useMemo(() => {
    const q = b.q.toLowerCase().trim()
    // Everything but status, so each status can show how many titles it would list.
    const matching = (items ?? []).filter(i => (!q || i.title.toLowerCase().includes(q) || i.altTitle?.toLowerCase().includes(q)) && (!b.type || i.mediaType === b.type) &&
      (!b.genre || i.genres.includes(b.genre)) && (!b.year || String(i.year) === b.year) && (!b.rating || (i.rating ?? 0) >= Number(b.rating)) && (!b.fav || i.favourite))
    return { matching, shown: matching.filter(i => !b.status || i.status === b.status).sort((SORTS[b.sort] ?? SORTS.updated)[1]) }
  }, [items, b])
  if (!items) return <Loading />
  const add = <IconBtn icon={Plus} label="Add a title" filled="accent" tone="onAccent" onPress={() => router.push('/find')} />
  if (!items.length) return <Page title="Library" actions={add}><Empty title="Nothing here yet" about="Titles you add will appear here."><Btn primary label="Find a title" onPress={() => router.push('/find')} /></Empty></Page>
  const extras = EXTRA.filter(k => b[k]).length, columns = Math.max(3, Math.floor((width - 28) / 130)), W = (width - 40 - (columns - 1) * 12) / columns
  const clear = () => setBrowse({ ...ALL, sort: b.sort })
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <PageHead title="Library" top={top} actions={<><IconBtn icon={list ? LayoutGrid : List} label={list ? 'Show posters' : 'Show a list'} onPress={() => saveSettings({ list: !list })} />{add}</>} />
      <View style={{ paddingHorizontal: 20, gap: 4 }}>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><View style={{ flex: 1 }}><SearchBox value={b.q} onChangeText={q => setBrowse({ q })} placeholder="Search your library" /></View>
          <IconBtn icon={Heart} label="Favourites only" selected={!!b.fav} fill={!!b.fav} filled={b.fav ? 'mark' : 'btn'} tone={b.fav ? 'onMark' : 'ink'} onPress={() => setBrowse({ fav: b.fav ? '' : '1' })} />
          <IconBtn icon={SlidersHorizontal} label={extras ? `Sort and filter, ${extras} on` : 'Sort and filter'} filled={extras ? 'mark' : 'btn'} tone={extras ? 'onMark' : 'ink'} onPress={() => setOpen(true)} /></View>
        <Chips tabs label="Status" value={b.status} onChange={status => setBrowse({ status })} options={[{ value: '', label: 'All', count: matching.length },
          ...TABS.map(s => ({ value: s, label: statusLabel(s, (b.type || undefined) as MediaType | undefined), count: matching.filter(i => i.status === s).length }))]} />
      </View>
      <FlatList key={list ? 'list' : columns} data={shown} keyExtractor={i => i.id} numColumns={list ? 1 : columns} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" initialNumToRender={15}
        columnWrapperStyle={list ? undefined : { gap: 12 }} contentContainerStyle={{ padding: 20, paddingTop: 14, gap: list ? 4 : 18 }}
        ListHeaderComponent={extras ? <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T as="small" tone="muted">{shown.length} {shown.length === 1 ? 'title' : 'titles'}</T><Link label="Clear filters" onPress={clear} /></View> : undefined}
        ListEmptyComponent={<Empty title="No matches" about="Nothing in your library fits this search and these filters."><Btn label="Clear filters" onPress={clear} /></Empty>}
        renderItem={({ item: i }) => list ? <TitleRow meta={i} line={[metaLine(i), positionLabel(i)].join('. ')} onPress={() => openTitle(i.id)} onLongPress={() => titleActions(i)} right={<><Rating item={i} /><Mark item={i} size={40} /></>} /> : <TitleCard item={i} width={W} />} />
      {open && <Filters items={items} onClose={() => setOpen(false)} />}
    </View>
  )
}
