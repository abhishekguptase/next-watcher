import * as Haptics from 'expo-haptics'
import { Image } from 'expo-image'
import { router } from 'expo-router'
import { ArrowUpRight, Bookmark, Check, Heart, HeartOff, ListChecks, Play, Plus, Share2, Star, ThumbsDown, Trash2 } from '@/ui/icons'
import { useState, type ReactNode } from 'react'
import { ScrollView, Share, View, type StyleProp, type ViewStyle } from 'react-native'
import { leftLabel, positionLabel, statusLabel, TYPE_LABEL } from '@lib/labels'
import { canAdvance, fraction, isReading, unitLabel } from '@lib/progress'
import { hideSuggestion } from '@lib/profile'
import { addWithDetails } from '@lib/providers'
import { itemId, removeItem, setProgress, setStatus, updateItem } from '@lib/store'
import { STATUSES, type Item, type MediaType, type Meta, type Status } from '@lib/types'
import { useColors, useSkin, useTint } from '@/theme'
import { Btn, Choose, IconBtn, Link, Meter, Sheet, T } from './base'
import { confirm, openActions, openSheet, toast, toastError } from './host'
import { Rise, Tap } from './motion'

export const openTitle = (id: string) => router.push({ pathname: '/title/[id]', params: { id } })
export const metaLine = (m: Meta) => [TYPE_LABEL[m.mediaType], m.year].filter(Boolean).join(', ')
export const inPlay = (i: Item) => i.status === 'active' || i.status === 'again'
export const statusOptions = (type?: MediaType) => STATUSES.map(s => ({ value: s, label: statusLabel(s, type) }))
const buzz = (kind = Haptics.NotificationFeedbackType.Success) => void Haptics.notificationAsync(kind).catch(() => {})

// ---- What marking does ----

export async function advance(item: Item) {
  const n = item.progress + 1
  buzz()
  await setProgress(item.id, n)
  toast(`${item.title}: ${unitLabel(item, n)} ${isReading(item.mediaType) ? 'read' : 'watched'}`, () => void setProgress(item.id, item.progress))
}
export async function changeStatus(item: Item, s: Status) {
  if (s === 'completed') buzz()
  await setStatus(item.id, s)
  toast(`${item.title}: ${statusLabel(s, item.mediaType)}`)
}
/** What marking this title once would do. */
export function nextUp(item: Item) {
  const movie = item.mediaType === 'movie', next = unitLabel(item, item.progress + 1), verb = isReading(item.mediaType) ? 'read' : 'watched'
  return {
    next: movie ? 'Movie' : next, verb, more: canAdvance(item) && item.status !== 'completed', left: movie ? '' : leftLabel(item),
    part: item.total && !movie ? fraction(item) : undefined,
    mark: () => void (movie ? changeStatus(item, 'completed') : advance(item)).catch(toastError),
    label: movie ? `Mark ${item.title} watched` : `Mark ${item.title} ${next} ${verb}`,
  }
}
export const love = (i: Item, favourite: boolean) => {
  void Haptics.selectionAsync().catch(() => {})
  void updateItem(i.id, { favourite })
  toast(`${i.title} ${favourite ? 'added to' : 'removed from'} favourites`, () => void updateItem(i.id, { favourite: !favourite }))
}
export const shareTitle = (m: Meta) => void Share.share({ message: [m.title + (m.year ? ` (${m.year})` : ''), m.url].filter(Boolean).join('\n') }).catch(() => {})
export const removeTitle = (i: Item, then?: () => void) => confirm(`Remove ${i.title}?`, 'Your progress, rating, review and history for this title will be deleted on all your devices.', 'Remove',
  async () => { await removeItem(i.id); toast(`${i.title} removed`); then?.() })
export const pickStatus = (i: Item) => openSheet(close => <Choose title={i.title} value={i.status} options={statusOptions(i.mediaType)} onChange={s => void changeStatus(i, s as Status)} onClose={close} />)

/** Pressing and holding a title offers what you'd otherwise open it for. */
export function titleActions(i: Item) {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {})
  const n = nextUp(i)
  openActions(i.title, [
    n.more && { label: i.mediaType === 'movie' ? 'Mark watched' : `Mark ${n.next} ${n.verb}`, icon: Check, onPress: n.mark },
    { label: 'Change status', icon: ListChecks, onPress: () => pickStatus(i) },
    { label: i.favourite ? 'Remove from favourites' : 'Add to favourites', icon: i.favourite ? HeartOff : Heart, onPress: () => love(i, !i.favourite) },
    { label: 'Share', icon: Share2, onPress: () => shareTitle(i) },
    { label: 'Remove from library', icon: Trash2, danger: true, onPress: () => removeTitle(i) },
  ])
}

// ---- Posters ----

const large = (url: string) => url.replace('/t/p/w342/', '/t/p/w780/').replace('/medium_portrait/', '/original_untouched/')

export function Poster({ meta, item, width, big, radius = 16, corner }: { meta: Meta; item?: Item; width?: number; big?: boolean; radius?: number; /** Leaves room for a button at the lower right. */ corner?: boolean }) {
  const c = useColors(), skin = useSkin(), [failed, setFailed] = useState<string>(), done = item?.status === 'completed'
  const part = item && !done && item.progress > 0 ? fraction(item) : undefined, small = (width ?? 100) < 60
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={[{ width: width ?? '100%', aspectRatio: 2 / 3, borderRadius: skin.r(radius), overflow: 'hidden', backgroundColor: c[meta.mediaType], justifyContent: 'center' }, !small && skin.ring]}>
      {!small && <T as="small" weight={600} tone="onType" center numberOfLines={4} style={{ padding: 8 }}>{meta.title}</T>}
      {meta.poster && failed !== meta.poster && <Image source={{ uri: big ? large(meta.poster) : meta.poster }} placeholder={big ? { uri: meta.poster } : undefined} placeholderContentFit="cover" contentFit="cover" transition={260} cachePolicy="disk"
        recyclingKey={meta.poster} onError={() => setFailed(meta.poster)} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} />}
      {done && <View style={{ position: 'absolute', top: 8, left: 8, width: 24, height: 24, borderRadius: skin.pill(24), backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}><Check size={15} strokeWidth={3} color={c.onAccent} /></View>}
      {part !== undefined && !small && <View style={{ position: 'absolute', left: 10, right: corner ? 56 : 10, bottom: corner ? 25 : 10 }}><Meter part={part} on="surface" /></View>}
    </View>
  )
}

export function Flood({ meta, children, style }: { meta: Meta; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const skin = useSkin()
  return <View style={[{ backgroundColor: useTint(meta), borderRadius: skin.r(28), padding: 20 }, skin.flood, style]}>{children}</View>
}

/** Three posters fanned out like the ones in the logo. */
export function Fan({ items, width = 74 }: { items: Meta[]; width?: number }) {
  const shown = items.slice(0, 3)
  return <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ width: width * 2, height: width * 1.72, alignItems: 'center', justifyContent: 'center' }}>
    {shown.map((m, n) => ({ m, n })).reverse().map(({ m, n }) => <View key={n} style={{ position: 'absolute', transform: [{ translateX: [0, -width * .36, width * .36][n] }, { translateY: n ? 5 : 0 }, { rotate: `${[0, -11, 11][n]}deg` }] }}>
      <Poster meta={m} width={width} radius={10} /></View>)}</View>
}

/** What everyone else gave it. */
export function Score({ value }: { value?: number }) {
  const c = useColors()
  return value ? <View accessible accessibilityLabel={`Public score ${value.toFixed(1)}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><Star size={14} color={c.read} fill={c.read} /><T as="label" weight={600}>{value.toFixed(1)}</T></View> : null
}

// ---- Cards and rows ----

export function Rating({ item, tone = 'muted' }: { item: Item; tone?: 'muted' | 'ink' }) {
  const c = useColors()
  return item.rating ? <View accessibilityLabel={`Rated ${item.rating} out of 10`} style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}><Star size={12} color={c[tone]} fill={c[tone]} /><T as="small" tone={tone}>{item.rating}</T></View> : null
}

/** The one-tap tick. */
export function Mark({ item, size = 44 }: { item: Item; size?: number }) {
  const n = nextUp(item)
  return n.more ? <IconBtn icon={Check} label={n.label} size={size} filled="mark" tone="onMark" onPress={n.mark} /> : null
}

/** `next` shows what comes next, for titles you are in the middle of. */
export function TitleCard({ item, width, next, corner, n: turn = 0 }: { item: Item; width: number; next?: boolean; corner?: ReactNode; n?: number }) {
  const n = nextUp(item), says = next ? n.more ? n.next : 'Caught up' : positionLabel(item)
  return (
    <Rise n={turn} style={{ width }}>
      <Tap accessibilityRole="link" accessibilityLabel={`${item.title}, ${says}`} accessibilityHint="Hold for more" onPress={() => openTitle(item.id)} onLongPress={() => titleActions(item)}>
        <Poster meta={item} item={item} width={width} corner={!!corner || (next && n.more)} />
        <T as="label" weight={600} numberOfLines={1} style={{ marginTop: 10 }}>{item.title}</T>
        {next && <T as="small" tone="muted" numberOfLines={1}>{says}</T>}
      </Tap>
      {(corner || (next && n.more)) && <View style={{ position: 'absolute', right: 8, top: width * 1.5 - 48 }}>{corner ?? <Mark item={item} size={40} />}</View>}
    </Rise>
  )
}

/** One line with a small poster. */
export function TitleRow({ meta, line, right, onPress, onLongPress }: { meta: Meta; line: string; right?: ReactNode; onPress?: () => void; onLongPress?: () => void }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
    <Tap give={.98} accessibilityRole={onPress && 'link'} accessibilityLabel={`${meta.title}, ${line}`} disabled={!onPress} onPress={onPress} onLongPress={onLongPress} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 8 }}>
      <Poster meta={meta} width={48} radius={10} /><View style={{ flex: 1, gap: 1 }}><T weight={600} numberOfLines={1}>{meta.title}</T><T as="small" tone="muted" numberOfLines={2}>{line}</T></View></Tap>{right}</View>
}

/** A row that scrolls sideways, to the edges of the screen. */
export const Shelf = ({ children }: { children: ReactNode }) => (
  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 4, gap: 16 }}>{children}</ScrollView>
)

// ---- Suggestions ----

/** Adds a suggestion to your list, remembering it so its card can stay where it was. */
export function useAdder() {
  const [added, setAdded] = useState<ReadonlySet<string>>(new Set())
  const add = async (meta: Meta) => {
    const id = itemId(meta), release = () => setAdded(s => { const n = new Set(s); n.delete(id); return n })
    setAdded(s => new Set(s).add(id))
    try { await addWithDetails(meta, 'want') } catch (e) { release(); return toastError(e) }
    buzz()
    toast(`${meta.title} added to ${statusLabel('want', meta.mediaType)}`, () => { void removeItem(id); release() })
  }
  return { added, add }
}
export const turnDown = (meta: Meta) => {
  const id = itemId(meta)
  void hideSuggestion(id, true)
  toast(`${meta.title} won't be suggested again`, () => void hideSuggestion(id, false))
}

export function SuggestionCard({ meta, reason, width, owned, busy, onAdd, n = 0 }: { meta: Meta; reason?: string; width: number; owned: boolean; busy: boolean; onAdd: () => void; n?: number }) {
  const id = itemId(meta), want = statusLabel('want', meta.mediaType)
  return (
    <Rise n={n} style={{ width }}>
      <Tap accessibilityRole="button" accessibilityLabel={`${meta.title}, ${owned ? 'in your library' : metaLine(meta)}`} accessibilityHint={owned ? undefined : 'Hold for more'} onPress={() => owned ? openTitle(id) : openSuggestion(meta, reason)}
        onLongPress={owned ? undefined : () => openActions(meta.title, [
          { label: want, icon: Bookmark, onPress: onAdd }, { label: 'Details', icon: ArrowUpRight, onPress: () => openSuggestion(meta, reason) }, { label: 'Not for me', icon: ThumbsDown, onPress: () => turnDown(meta) }])}>
        <Poster meta={meta} width={width} />
        <T as="label" weight={600} numberOfLines={1} style={{ marginTop: 10 }}>{meta.title}</T>
      </Tap>
      <View style={{ position: 'absolute', right: 8, top: width * 1.5 - 48 }}><IconBtn icon={owned ? Check : Plus} size={40} filled={owned ? 'accent' : 'mark'} tone={owned ? 'onAccent' : 'onMark'} label={owned ? `Open ${meta.title}` : `Add ${meta.title} to ${want}`} busy={busy} onPress={owned ? () => openTitle(id) : onAdd} /></View>
    </Rise>
  )
}

/** Details of a title that isn't in the library yet. */
export const openSuggestion = (meta: Meta, reason?: string) => openSheet(close => <Suggestion meta={meta} reason={reason} close={close} />)
function Suggestion({ meta, reason, close }: { meta: Meta; reason?: string; close: () => void }) {
  const [busy, setBusy] = useState(false), begin: Status = meta.mediaType === 'movie' ? 'completed' : 'active', [open, setOpen] = useState(false)
  const add = async (status: Status) => {
    setBusy(true)
    let id
    try { id = await addWithDetails(meta, status) } catch (e) { toastError(e); return setBusy(false) }
    buzz(); close()
    toast(`${meta.title} added to ${statusLabel(status, meta.mediaType)}`, () => void removeItem(id))
  }
  return (
    <Sheet title={meta.title} onClose={close} footer={<View style={{ flexDirection: 'row', gap: 10 }}>
      <Btn primary icon={Plus} label={statusLabel('want', meta.mediaType)} busy={busy} onPress={() => void add('want')} style={{ flex: 1 }} />
      <Btn icon={begin === 'completed' ? Check : Play} label={begin === 'completed' ? 'Seen it' : statusLabel('active', meta.mediaType)} busy={busy} onPress={() => void add(begin)} /></View>}>
      <View style={{ flexDirection: 'row', gap: 16 }}><Poster meta={meta} width={112} />
        <View style={{ flex: 1, gap: 8 }}><T weight={500}>{metaLine(meta)}</T><Score value={meta.score} />
          {!!meta.genres.length && <T as="small" tone="muted">{meta.genres.slice(0, 4).join(', ')}</T>}{reason && <T as="small" tone="muted">{reason}</T>}</View></View>
      <T tone="muted" numberOfLines={open ? undefined : 6}>{meta.description ?? 'No description available.'}</T>
      {(meta.description?.length ?? 0) > 280 && <Link label={open ? 'Show less' : 'Read more'} onPress={() => setOpen(!open)} />}
      {reason && <Link label="Not for me" onPress={() => { close(); turnDown(meta) }} />}
    </Sheet>
  )
}
