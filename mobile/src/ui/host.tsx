import { CircleAlert, CircleCheck, type LucideIcon } from '@/ui/icons'
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react'
import { AccessibilityInfo, Alert, Animated, Platform, Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { FullWindowOverlay } from 'react-native-screens'
import { useColors, useSkin } from '@/theme'
import { Link, Sheet, T } from './base'

/** Holds one thing that is on screen for the whole app, whoever asked for it. */
function slot<V>() {
  let now: V | null = null
  const subs = new Set<() => void>()
  return {
    set: (v: V | null) => { now = v; subs.forEach(f => f()) },
    use: () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => now),
  }
}

// ---- Toasts ----

const toasts = slot<{ id: number; text: string; undo?: () => void; failed?: boolean }>()
let id = 0, timer: ReturnType<typeof setTimeout>
export function toast(text: string, undo?: () => void, failed = false) {
  clearTimeout(timer)
  toasts.set({ id: ++id, text, undo, failed })
  if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(text)
  timer = setTimeout(() => toasts.set(null), undo || failed ? 7000 : 4000)
}
export const toastError = (e: unknown) => toast(e instanceof Error ? e.message : 'Something went wrong. Try again.', undefined, true)

function Toast({ text, undo, failed }: { text: string; undo?: () => void; failed?: boolean }) {
  const c = useColors(), skin = useSkin(), { bottom } = useSafeAreaInsets(), rise = useRef(new Animated.Value(0)).current
  useEffect(() => { Animated.spring(rise, { toValue: 1, speed: 16, bounciness: 5, useNativeDriver: true }).start() }, [])
  const Icon = failed ? CircleAlert : CircleCheck
  return (
    <Animated.View accessibilityLiveRegion="polite" style={{ position: 'absolute', left: 16, right: 16, bottom: bottom + 92, opacity: rise, transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [36, 0] }) }] }}>
      <Pressable accessibilityLabel={text} accessibilityHint="Tap to dismiss" onPress={() => toasts.set(null)} style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: skin.r(20), paddingHorizontal: 18, paddingVertical: 15 }, skin.bar, { backgroundColor: c.surface }]}>
        <Icon size={20} color={failed ? c.danger : c.accent} /><T as="label" numberOfLines={3} style={{ flex: 1 }}>{text}</T>
        {undo && <Link label="Undo" onPress={() => { undo(); toasts.set(null) }} />}</Pressable>
    </Animated.View>
  )
}

// ---- Sheets that any screen can open ----

const sheets = slot<(close: () => void) => ReactNode>()
export const openSheet = (render: (close: () => void) => ReactNode) => sheets.set(render)

export interface Action { label: string; icon: LucideIcon; danger?: boolean; onPress: () => void }
export const openActions = (title: string, actions: (Action | false | undefined)[]) => openSheet(close => <Actions title={title} actions={actions.filter(a => !!a)} close={close} />)
function Actions({ title, actions, close }: { title: string; actions: Action[]; close: () => void }) {
  const c = useColors()
  return <Sheet title={title} onClose={close}><View>{actions.map(({ label, icon: Icon, danger, onPress }) => <Pressable key={label} accessibilityRole="button" onPress={() => { close(); onPress() }}
    style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 16 }}>
    <Icon size={21} color={danger ? c.danger : c.muted} /><T tone={danger ? 'danger' : 'ink'} style={{ flex: 1 }}>{label}</T></Pressable>)}</View></Sheet>
}

/** Above everything, including screens that slide over others. */
export function Host() {
  const t = toasts.use(), sheet = sheets.use(), shown = t && <Toast key={t.id} {...t} />
  return <>{sheet?.(() => sheets.set(null))}{Platform.OS === 'ios' ? shown && <FullWindowOverlay>{shown}</FullWindowOverlay> : shown}</>
}

/** The system's own question before something that can't be undone. */
export const confirm = (title: string, message: string, action: string, onConfirm: () => Promise<unknown>, danger = true) => Alert.alert(title, message, [
  { text: 'Cancel', style: 'cancel' }, { text: action, style: danger ? 'destructive' : 'default', onPress: () => void onConfirm().catch(toastError) },
], { cancelable: true })
