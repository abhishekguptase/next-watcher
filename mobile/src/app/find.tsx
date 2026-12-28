import { router, useLocalSearchParams } from 'expo-router'
import { Check, Play, Plus } from '@/ui/icons'
import { useEffect, useState } from 'react'
import { ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useDebounced, useItems } from '@lib/hooks'
import { positionLabel, statusLabel, TYPE_PLURAL } from '@lib/labels'
import { isReading } from '@lib/progress'
import { addWithDetails, searchAll, type SearchResult } from '@lib/providers'
import { tmdbKey } from '@lib/settings'
import { itemId, removeItem } from '@lib/store'
import { MEDIA_TYPES, type Item, type Meta, type Status } from '@lib/types'
import { useColors } from '@/theme'
import { Btn, Chips, IconBtn, Notice, SearchBox, T } from '@/ui/base'
import { toast, toastError } from '@/ui/host'
import { inPlay, Mark, metaLine, TitleRow } from '@/ui/titles'

/** Jump to a title you have, mark it, or add a new one. */
export default function Find() {
  const c = useColors(), { bottom } = useSafeAreaInsets(), items = useItems(), params = useLocalSearchParams<{ type?: string }>()
  const [term, setTerm] = useState(''), [type, setType] = useState(params.type ?? ''), typed = term.trim(), wanted = useDebounced(typed, 300)
  const [found, setFound] = useState<SearchResult & { term: string }>(), [attempt, setAttempt] = useState(0), [added, setAdded] = useState<ReadonlyMap<string, 'busy' | 'done'>>(new Map())
  useEffect(() => {
    if (wanted.length < 2) return
    const ctl = new AbortController()
    searchAll(wanted, ctl.signal).then(r => setFound({ ...r, term: wanted })).catch(() => {})
    return () => ctl.abort()
  }, [wanted, attempt])
  const note = (id: string, s?: 'busy' | 'done') => setAdded(m => { const n = new Map(m); if (s) n.set(id, s); else n.delete(id); return n })
  const add = async (meta: Meta, status: Status) => {
    const id = itemId(meta)
    note(id, 'busy')
    try { await addWithDetails(meta, status) } catch (e) { note(id); return toastError(e) }
    note(id, 'done')
    toast(`${meta.title} added to ${statusLabel(status, meta.mediaType)}`, () => { void removeItem(id); note(id) })
  }
  const open = (id: string) => { router.back(); router.push({ pathname: '/title/[id]', params: { id } }) }
  const low = typed.toLowerCase(), all = items ?? [], ofType = (m: Meta) => !type || m.mediaType === type, what = type ? TYPE_PLURAL[type as Item['mediaType']].replace(/^(?!TV)./, x => x.toLowerCase()) : ''
  // Titles added just now stay in the list below, where the button was pressed.
  const mine = all.filter(i => ofType(i) && (typed ? i.title.toLowerCase().includes(low) || i.altTitle?.toLowerCase().includes(low) : type || inPlay(i)) && !added.has(i.id))
    .sort((a, b) => Number(inPlay(b)) - Number(inPlay(a)) || b.updatedAt - a.updatedAt).slice(0, typed ? 5 : 8)
  const owned = new Set(all.map(i => i.id)), searching = typed.length >= 2, fresh = found?.term === typed
  const online = searching ? (found?.results ?? []).filter(m => ofType(m) && (!owned.has(itemId(m)) || added.has(itemId(m)))).slice(0, 30) : []
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 12, gap: 12 }}><SearchBox autoFocus value={term} onChangeText={setTerm} placeholder="Search your library and beyond" />
        <Chips label="Category" value={type} onChange={setType} options={[{ value: '', label: 'All' }, ...MEDIA_TYPES.map(t => ({ value: t, label: TYPE_PLURAL[t] }))]} /></View>
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: bottom + 24, gap: 6 }}>
        {!!mine.length && <><T as="head">{typed || type ? 'In your library' : 'In progress'}</T>{mine.map(i => <TitleRow key={i.id} meta={i} line={positionLabel(i)} onPress={() => open(i.id)} right={inPlay(i) && <Mark item={i} size={40} />} />)}</>}
        {!typed && !mine.length && <T tone="muted">{type ? `Type a name to find ${what}.` : 'Type a name to find movies, shows, anime, manga and manhwa.'}</T>}
        {searching && <><T as="head" style={{ marginTop: 10 }}>Add to your library</T>
          {fresh && !!found!.errors.length && <Notice failed text={found!.errors.join('\n')} action="Try again" onAction={() => { setFound(undefined); setAttempt(attempt + 1) }} />}
          {!tmdbKey() && (!type || type === 'movie') && <Notice text="Movie search needs a free TMDB key." action="Add one in Settings" onAction={() => { router.back(); router.push('/settings') }} />}
          {online.map(m => {
            const id = itemId(m), state = added.get(id), begin: Status = m.mediaType === 'movie' ? 'completed' : 'active', does = begin === 'completed' ? 'Seen it' : isReading(m.mediaType) ? 'Reading' : 'Watching'
            return <TitleRow key={id} meta={m} line={metaLine(m)} right={state === 'done' ? <Btn small label="Open" onPress={() => open(id)} /> : <>
              <Btn small icon={begin === 'completed' ? Check : Play} label={does} hint={`Add ${m.title} to ${statusLabel(begin, m.mediaType)}`} disabled={!!state} onPress={() => void add(m, begin)} />
              <IconBtn icon={Plus} filled="mark" tone="onMark" size={40} label={`Add ${m.title} to ${statusLabel('want', m.mediaType)}`} busy={state === 'busy'} onPress={() => void add(m, 'want')} /></>} />
          })}
          {!fresh && !online.length && <T tone="muted" accessibilityLiveRegion="polite">Searching</T>}
          {fresh && !online.length && !found!.errors.length && <T tone="muted">Nothing new found for "{typed}"{type && ` in ${what}`}.</T>}</>}
        <Btn icon={Plus} label="Add by hand" style={{ marginTop: 14 }} onPress={() => { router.back(); router.push({ pathname: '/manual', params: { title: typed } }) }} />
      </ScrollView>
    </View>
  )
}
