import { router, Stack, useLocalSearchParams } from 'expo-router'
import * as Linking from 'expo-linking'
import { Check, Ellipsis, ExternalLink, Heart, Minus, Plus, RefreshCw, Share2, Trash2 } from '@/ui/icons'
import { useEffect, useRef, useState } from 'react'
import { Pressable, View } from 'react-native'
import { useCollections, useItem } from '@lib/hooks'
import { leftLabel } from '@lib/labels'
import { absolute, canAdvance, fraction, isReading, locate, unitLabel } from '@lib/progress'
import { fullDetails } from '@lib/providers'
import { applyMeta } from '@lib/releases'
import { createCollection, setProgress, toggleInCollection, updateItem } from '@lib/store'
import type { Item, Status } from '@lib/types'
import { openLibrary } from '@/browse'
import { useColors } from '@/theme'
import { Btn, CheckRow, Chips, Empty, Field, IconBtn, Link, Loading, Meter, Page, Panel, Select, T, useParts } from '@/ui/base'
import { openActions, toast, toastError } from '@/ui/host'
import { changeStatus, Flood, love, metaLine, nextUp, Poster, removeTitle, shareTitle, statusOptions } from '@/ui/titles'

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
/** Beyond this many, tapping through a grid is slower than typing the number. */
const GRID_LIMIT = 60

/** Saves when you're done typing, so 143 doesn't log chapters 1 and 14. */
function NumberField({ label, value, onSave }: { label: string; value: number; onSave: (n: number) => void }) {
  const [text, setText] = useState(String(value))
  useEffect(() => setText(String(value)), [value])
  const save = () => { const n = Math.floor(Number(text)); if (text.trim() && Number.isFinite(n) && n >= 0) { if (n !== value) onSave(n) } else setText(String(value)) }
  return <Field label={label} value={text} onChangeText={setText} keyboardType="number-pad" returnKeyType="done" selectTextOnFocus onBlur={save} onSubmitEditing={save} right={text !== String(value) ? <Btn small label="Save" onPress={save} style={{ marginRight: 8 }} /> : undefined} />
}

function Progress({ item }: { item: Item }) {
  const c = useColors(), reading = isReading(item.mediaType), at = locate(item.seasons, Math.min(item.progress + 1, item.total ?? Infinity)).season ?? 1, [viewing, setViewing] = useState(at)
  useEffect(() => setViewing(at), [at])
  const save = (n: number) => void setProgress(item.id, n), count = item.seasons ? item.seasons[viewing - 1] : item.total, start = item.seasons ? absolute(item.seasons, viewing, 0) : 0
  const grid = !reading && count != null && count <= GRID_LIMIT
  return (
    <Panel title={item.progress ? `Last ${reading ? 'read' : 'watched'}: ${unitLabel(item, item.progress)}` : 'Not started'} about={leftLabel(item)}
      right={<IconBtn icon={Minus} label="Go back one" filled="btn" disabled={!item.progress} onPress={() => save(item.progress - 1)} />}>
      {!!item.total && <Meter part={fraction(item) ?? 0} />}
      {item.timesCompleted > (item.status === 'again' ? 0 : 1) && <T as="small" tone="muted">Finished {item.timesCompleted} {item.timesCompleted === 1 ? 'time' : 'times'}</T>}
      {item.seasons && item.seasons.length > 1 && <Chips pad={18} label="Season" value={String(viewing)} onChange={v => setViewing(Number(v))} options={item.seasons.map((_, i) => ({ value: String(i + 1), label: `Season ${i + 1}` }))} />}
      {grid ? <><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{Array.from({ length: count }, (_, i) => {
        const n = start + i + 1, on = n <= item.progress
        return <Pressable key={n} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`Episode ${i + 1}`} onPress={() => save(n === item.progress ? n - 1 : n)}
          style={{ width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.accent : c.btn }}><T as="label" weight={600} tone={on ? 'onAccent' : 'ink'}>{i + 1}</T></Pressable>
      })}</View><T as="small" tone="muted">Tap the last episode you watched. Earlier ones are filled in for you.</T></>
        : <NumberField label={reading ? 'Last chapter read' : 'Last episode watched'} value={Math.max(0, Math.min(item.progress - start, item.seasons ? count! : Infinity))} onSave={n => save(start + Math.min(n, item.seasons ? count! : n))} />}
    </Panel>
  )
}

/** Saves itself shortly after typing stops, on leaving the field, and on leaving the page. */
function AutoText({ label, value, placeholder, onSave }: { label: string; value: string; placeholder: string; onSave: (v: string) => Promise<unknown> }) {
  const [draft, setDraft] = useState<string>(), [state, setState] = useState<'saved' | 'failed'>(), latest = useRef({ draft, value, onSave })
  latest.current = { draft, value, onSave }
  const save = async () => { const now = latest.current; if (now.draft === undefined || now.draft === now.value) return; try { await now.onSave(now.draft); setState('saved') } catch { setState('failed') } }
  useEffect(() => { const t = setTimeout(save, 900); return () => clearTimeout(t) }, [draft])
  useEffect(() => () => { void save() }, [])
  // Until you type, show whatever is stored, so an edit synced from another device appears.
  return <Field area label={label} value={draft ?? value} placeholder={placeholder} hint={state === 'saved' && (draft ?? value) === value ? 'Saved' : undefined} error={state === 'failed' ? "Couldn't save" : undefined}
    onChangeText={v => { setDraft(v); setState(undefined) }} onBlur={() => void save().then(() => setDraft(d => d === latest.current.value ? undefined : d))} />
}

function Journal({ item }: { item: Item }) {
  const c = useColors()
  return <Panel title="Your rating and review">
    <View accessibilityRole="radiogroup" accessibilityLabel="Rating out of 10" style={{ flexDirection: 'row', gap: 4 }}>{Array.from({ length: 10 }, (_, i) => i + 1).map(n => { const under = n <= (item.rating ?? 0)
      return <Pressable key={n} accessibilityRole="radio" accessibilityState={{ checked: item.rating === n }} accessibilityLabel={`${n} out of 10`} onPress={() => void updateItem(item.id, { rating: item.rating === n ? undefined : n })}
        style={{ flex: 1, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: item.rating === n ? c.accent : under ? c.mark : c.btn }}><T as="label" weight={600} tone={item.rating === n ? 'onAccent' : under ? 'onMark' : 'ink'} maxFontSizeMultiplier={1.1}>{n}</T></Pressable> })}</View>
    <AutoText label="Review" value={item.review ?? ''} placeholder="What stayed with you?" onSave={review => updateItem(item.id, { review })} />
    <AutoText label="Notes" value={item.notes ?? ''} placeholder="Where you're watching it, who recommended it" onSave={notes => updateItem(item.id, { notes })} />
  </Panel>
}

function Lists({ item }: { item: Item }) {
  const lists = useCollections() ?? [], [name, setName] = useState(''), create = () => { if (name.trim()) { void createCollection(name.trim(), [item.id]).catch(toastError); setName('') } }
  return <Panel title="Collections">{!!lists.length && <View>{lists.map(x => <CheckRow key={x.id} label={x.name} on={x.itemIds.includes(item.id)} onPress={() => void toggleInCollection(x.id, item.id)} />)}</View>}
    <Field label="New collection" value={name} maxLength={100} onChangeText={setName} returnKeyType="done" onSubmitEditing={create} right={name.trim() ? <Btn small icon={Plus} label="Create" onPress={create} style={{ marginRight: 8 }} /> : undefined} /></Panel>
}

export default function Title() {
  const id = useLocalSearchParams<{ id: string }>().id, item = useItem(id), c = useColors(), [busy, setBusy] = useState(false), [more, setMore] = useState(false)
  const movie = item?.mediaType === 'movie', { at, bar } = useParts('Sections', [!movie && 'Progress', 'Review', movie ? 'Collections' : 'Details'])
  if (item === undefined) return <Loading />
  if (!item) return <Page><Empty title="This title isn't in your library"><Btn primary label="Open library" onPress={() => { router.back(); openLibrary() }} /></Empty></Page>
  const refresh = async () => { setBusy(true); try { const m = await fullDetails(item); if (m) await applyMeta(item, m); toast('Details updated') } catch (e) { toastError(e) } finally { setBusy(false) } }
  const n = nextUp(item), menu = () => openActions(item.title, [
    item.source !== 'manual' && { label: 'Update details', icon: RefreshCw, onPress: () => void refresh() }, !!item.url && { label: 'View source', icon: ExternalLink, onPress: () => void Linking.openURL(item.url!) },
    { label: 'Share', icon: Share2, onPress: () => shareTitle(item) }, { label: 'Remove from library', icon: Trash2, danger: true, onPress: () => removeTitle(item, () => router.back()) }])
  return (
    <Page footer={n.more ? <Btn wide primary icon={Check} label={movie ? 'Mark watched' : `Mark ${n.next} ${n.verb}`} onPress={n.mark} /> : undefined}>
      <Stack.Screen options={{ headerRight: () => <View style={{ flexDirection: 'row' }}><IconBtn icon={Heart} label="Favourite" selected={item.favourite} fill={item.favourite} tone={item.favourite ? 'accent' : 'ink'} onPress={() => love(item, !item.favourite)} />
        <IconBtn icon={Ellipsis} label="More" busy={busy} onPress={menu} /></View> }} />
      <Flood meta={item} style={{ gap: 14 }}>
        <View style={{ flexDirection: 'row', gap: 16 }}><Poster meta={item} big width={116} />
          <View style={{ flex: 1, gap: 5 }}><T as="big" numberOfLines={3} style={{ fontSize: 21, lineHeight: 26 }}>{item.title}</T>{item.altTitle && item.altTitle !== item.title && <T as="small" tone="muted" numberOfLines={1}>{item.altTitle}</T>}
            <T as="small">{metaLine(item)}{item.score ? `. Public score ${item.score.toFixed(1)}` : ''}</T>
            <View style={{ flex: 1 }} /><Select compact label="Status" value={item.status} options={statusOptions(item.mediaType)} onChange={s => void changeStatus(item, s as Status).catch(toastError)} style={{ alignSelf: 'flex-start', backgroundColor: c.surface }} /></View></View>
        {item.description && <Pressable accessibilityHint={more ? 'Shows less' : 'Shows all of it'} onPress={() => setMore(!more)}><T as="label" weight={400} numberOfLines={more ? undefined : 2}>{item.description}</T></Pressable>}
        {!!item.genres.length && <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 4 }}>{item.genres.slice(0, more ? 20 : 4).map(g => <Link key={g} label={g} hint={`${g} in your library`} onPress={() => { router.dismissAll(); openLibrary({ genre: g }) }} />)}</View>}
      </Flood>
      {bar}
      {at === 0 && !movie && <Progress item={item} />}{at === 1 && <Journal item={item} />}
      {at === 2 && <>{!movie && <Panel title="Release day" about={isReading(item.mediaType) ? 'No service publishes chapter schedules. Pick the day new chapters come out to see them in your calendar.' : 'Episode dates are filled in automatically when known. Set a day yourself only if they are missing.'}>
        <Select label="Release day" value={String(item.releaseDay ?? '')} onChange={v => void updateItem(item.id, { releaseDay: v === '' ? undefined : Number(v) })} options={[{ value: '', label: 'No fixed day' }, ...WEEKDAYS.map((d, i) => ({ value: String(i), label: `Every ${d}` }))]} /></Panel>}<Lists item={item} /></>}
      {!movie && !canAdvance(item) && item.status !== 'completed' && at === 0 && <T as="small" tone="muted" center>You're caught up. New episodes appear here once they're announced.</T>}
    </Page>
  )
}
