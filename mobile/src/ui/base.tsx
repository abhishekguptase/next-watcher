import { router } from 'expo-router'
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react'
import { ActivityIndicator, Animated, KeyboardAvoidingView, Modal, PanResponder, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View,
  type RefreshControlProps, type StyleProp, type TextInputProps, type TextProps, type ViewStyle } from 'react-native'
import Moving, { interpolate, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ArrowLeft, Check, ChevronDown, CircleAlert, Search, X, type LucideIcon } from '@/ui/icons'
import { useFace, useFont, type Weight } from '@/fonts'
import { useColors, useSkin, type Colors } from '@/theme'
import { Grow, Swap, Tap, Underline } from './motion'

// ---- Text ----

const SIZES = { title: [30, 36, 700], big: [22, 28, 700], head: [17, 23, 600], body: [15, 22, 400], label: [14, 20, 500], small: [13, 18, 400], tiny: [11, 14, 500] } as const

export function T({ as = 'body', tone, weight, center, style, ...rest }: TextProps & { as?: keyof typeof SIZES; tone?: keyof Colors; weight?: Weight; center?: boolean }) {
  const c = useColors(), [size, lineHeight, usual] = SIZES[as], heading = size > 16, { face, scale } = useFont(weight ?? usual, heading)
  return <Text maxFontSizeMultiplier={1.5} accessibilityRole={as === 'title' || as === 'head' ? 'header' : undefined}
    style={[{ color: c[tone ?? 'ink'], fontSize: size * scale, lineHeight, letterSpacing: size > 24 ? -.7 : size > 20 ? -.4 : 0 }, face, center && { textAlign: 'center' }, style]} {...rest} />
}

// ---- Buttons ----

export function Btn({ label, icon: Icon, primary, danger, wide, small, disabled, busy, onPress, hint, style }: {
  label: string; icon?: LucideIcon; primary?: boolean; danger?: boolean; wide?: boolean; small?: boolean; disabled?: boolean; busy?: boolean
  onPress: () => void; /** What a screen reader says, when the label alone isn't enough. */ hint?: string; style?: StyleProp<ViewStyle>
}) {
  const c = useColors(), skin = useSkin(), off = disabled || busy, ink = primary ? 'onAccent' : danger ? 'danger' : 'ink', height = small ? 42 : 52
  return (
    <Tap accessibilityRole="button" accessibilityLabel={hint ?? label} accessibilityState={{ disabled: off, busy }} disabled={off} onPress={onPress}
      style={[{ minHeight: height, paddingHorizontal: small ? 16 : 22, borderRadius: skin.pill(height), flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: primary ? c.accent : c.btn, opacity: off ? .5 : 1 },
        primary ? skin.main : skin.btn, wide && { alignSelf: 'stretch' }, style]}>
      {Icon && <Icon size={18} color={c[ink]} strokeWidth={2.25} />}
      <T as="label" weight={600} tone={ink} numberOfLines={1} style={{ flexShrink: 1 }}>{label}</T>
    </Tap>
  )
}

export function IconBtn({ icon: Icon, label, onPress, tone = 'ink', filled, fill, size = 44, disabled, busy, selected }: {
  icon: LucideIcon; label: string; onPress: () => void; tone?: keyof Colors; filled?: keyof Colors; /** Paints the inside of the icon too. */ fill?: boolean
  size?: number; disabled?: boolean; busy?: boolean; selected?: boolean
}) {
  const c = useColors(), skin = useSkin()
  return (
    <Tap give={.86} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled, busy, selected }} disabled={disabled || busy} onPress={onPress} hitSlop={size < 44 ? (44 - size) / 2 : 0}
      style={[{ width: size, height: size, borderRadius: skin.pill(size), alignItems: 'center', justifyContent: 'center', backgroundColor: filled && c[filled], opacity: disabled ? .4 : 1 }, !!filled && (filled === 'accent' ? skin.main : skin.btn)]}>
      {busy ? <ActivityIndicator size="small" color={c[tone]} /> : <Icon size={size < 40 ? 17 : 21} color={c[tone]} fill={fill ? c[tone] : 'none'} strokeWidth={2.1} />}
    </Tap>
  )
}

export const Link = ({ label, onPress, hint }: { label: string; onPress: () => void; hint?: string }) => (
  <Pressable accessibilityRole="link" accessibilityLabel={hint ?? label} hitSlop={12} onPress={onPress}>
    {({ pressed }) => <T as="label" weight={600} tone={pressed ? 'press' : 'accent'}>{label}</T>}</Pressable>
)

// ---- Choices ----

export interface Option { value: string; label: string; count?: number }
/** One choice from a row that scrolls sideways. `tabs` splits a page into parts, so there is little to scroll down. A count is only read aloud. */
export function Chips({ label, value, options, onChange, tabs, pad = 20 }: { label: string; value: string; options: Option[]; onChange: (v: string) => void; tabs?: boolean; pad?: number }) {
  const c = useColors(), skin = useSkin(), row = useRef<ComponentRef<typeof ScrollView>>(null), [places, setPlaces] = useState<Record<string, { x: number; width: number }>>({}), at = places[value]
  useEffect(() => { if (at) row.current?.scrollTo({ x: Math.max(0, at.x - 56), animated: true }) }, [value, at?.x])
  return (
    <ScrollView ref={row} horizontal showsHorizontalScrollIndicator={false} accessibilityRole={tabs ? 'tablist' : 'radiogroup'} accessibilityLabel={label} keyboardShouldPersistTaps="handled"
      style={{ flexGrow: 0, marginHorizontal: -pad }} contentContainerStyle={{ paddingHorizontal: pad, paddingVertical: tabs ? 0 : 4, gap: tabs ? 24 : 8 }}>
      {options.map(o => {
        const on = o.value === value
        return <Tap key={o.value} give={.94} accessibilityRole={tabs ? 'tab' : 'radio'} accessibilityState={tabs ? { selected: on } : { checked: on }} accessibilityLabel={o.count === undefined ? o.label : `${o.label}, ${o.count}`}
          onPress={() => onChange(o.value)} hitSlop={{ top: 4, bottom: 4 }} onLayout={e => { const { x, width } = e.nativeEvent.layout; setPlaces(p => p[o.value]?.x === x && p[o.value]?.width === width ? p : { ...p, [o.value]: { x, width } }) }}
          style={tabs ? { height: 44, justifyContent: 'center' } : [{ height: 40, paddingHorizontal: 16, borderRadius: skin.pill(40), backgroundColor: on ? c.accent : c.btn, justifyContent: 'center' }, on ? skin.main : skin.btn]}>
          <T as={tabs ? 'body' : 'label'} weight={on ? 600 : 500} tone={on ? (tabs ? 'ink' : 'onAccent') : tabs ? 'muted' : 'ink'}>{o.label}</T>
        </Tap>
      })}
      {tabs && <Underline at={at} color={c.accent} radius={skin.r(2)} />}
    </ScrollView>
  )
}

/** Splits a page into tabs. A name left out drops its tab. `Part` holds what the open tab shows, and moves in from that side. */
export function useParts(label: string, names: (string | false)[]) {
  const [pick, setPick] = useState<number>(), was = useRef(0)
  const at = pick !== undefined && names[pick] ? pick : Math.max(0, names.findIndex(Boolean))
  const options = names.flatMap((n, i) => n ? [{ value: String(i), label: n }] : [])
  return { at, bar: options.length > 1 ? <Chips tabs label={label} value={String(at)} onChange={v => { was.current = at; setPick(Number(v)) }} options={options} /> : null,
    part: (children: ReactNode, gap = 20) => pick === undefined ? <View style={{ gap }}>{children}</View> : <Swap id={at} back={at < was.current} style={{ gap }}>{children}</Swap> }
}

// ---- Boxes ----

export function Panel({ title, about, right, children, style, tone = 'surface' }: { title?: string; about?: string; right?: ReactNode; children?: ReactNode; style?: StyleProp<ViewStyle>; tone?: keyof Colors }) {
  const c = useColors(), skin = useSkin()
  return (
    <View style={[{ backgroundColor: c[tone], borderRadius: skin.r(24), padding: 20, gap: 16 }, skin.card, tone !== 'surface' && { backgroundColor: c[tone] }, style]}>
      {title && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}><T as="head">{title}</T>{about && <T as="small" tone="muted">{about}</T>}</View>{right}</View>}
      {children}
    </View>
  )
}

export function Meter({ part, on = 'track', height = 5 }: { part: number; on?: keyof Colors; height?: number }) {
  const c = useColors(), skin = useSkin()
  return <View style={{ height, borderRadius: skin.r(height / 2), backgroundColor: c[on], overflow: 'hidden', alignSelf: 'stretch' }}><Grow part={part > 0 ? Math.max(.04, Math.min(1, part)) : 0} color={c.accent} height={height} radius={skin.r(height / 2)} /></View>
}

export function Empty({ title, about, children }: { title: string; about?: string; children?: ReactNode }) {
  return <View style={{ alignItems: 'center', paddingVertical: 48, paddingHorizontal: 20, gap: 14 }}>
    <T as="big" center>{title}</T>{about && <T tone="muted" center style={{ maxWidth: 290 }}>{about}</T>}{children && <View style={{ marginTop: 6 }}>{children}</View>}</View>
}

export function Notice({ text, failed, action, onAction }: { text: string; failed?: boolean; action?: string; onAction?: () => void }) {
  const c = useColors(), skin = useSkin()
  return <View accessibilityRole={failed ? 'alert' : undefined} accessibilityLiveRegion="polite" style={{ flexDirection: 'row', gap: 10, padding: 16, borderRadius: skin.r(18), backgroundColor: failed ? c.raised : c.mark }}>
    {failed && <CircleAlert size={20} color={c.danger} />}
    <View style={{ flex: 1, gap: 6, alignItems: 'flex-start' }}><T as="label" weight={400}>{text}</T>{action && <Link label={action} onPress={onAction!} />}</View></View>
}

/** The page's own colour, with whatever the chosen style paints over it. */
export function Backdrop() {
  const c = useColors(), { page } = useSkin()
  return <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: c.bg, backgroundImage: page }} />
}
export const Loading = () => <View style={{ flex: 1 }}><Backdrop /></View>

/** Room at the end of a tab's page, so nothing hides behind the bar that floats over it. */
export const BAR = 62
export const useFoot = () => useSafeAreaInsets().bottom + BAR + 34

/** The top of a page. A tab says its name large; other screens have a way back, and their name in the middle once it has scrolled away (`late`). */
export function Top({ title, about, actions, tab, close, y, late }: { title?: string; about?: string; actions?: ReactNode; tab?: boolean; close?: boolean; y?: { value: number }; late?: boolean }) {
  const c = useColors(), { top } = useSafeAreaInsets(), name = useAnimatedStyle(() => ({ opacity: late && y ? interpolate(y.value, [170, 230], [0, 1], 'clamp') : 1 }))
  const edge = useAnimatedStyle(() => ({ opacity: y ? interpolate(y.value, [0, 24], [0, 1], 'clamp') : 0 }))
  return (
    <View style={{ paddingTop: top + (tab ? 14 : 6), paddingBottom: tab ? 12 : 6, paddingLeft: tab ? 20 : 8, paddingRight: tab ? 14 : 8, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      {tab ? <View style={{ flex: 1 }}>{about && <T as="label" tone="muted" numberOfLines={1}>{about}</T>}<T as="title" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.7}>{title}</T></View>
        : <><IconBtn icon={close ? X : ArrowLeft} label={close ? 'Close' : 'Back'} onPress={() => router.canGoBack() ? router.back() : router.replace('/')} /><Moving.View style={[{ flex: 1 }, name]}><T as="head" numberOfLines={1}>{title}</T></Moving.View></>}
      {actions}
      <Moving.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 1, backgroundColor: c.line }, edge]} />
    </View>
  )
}

export function Page({ refresh, children, footer, gap = 28, ...top }: { title?: string; about?: string; actions?: ReactNode; tab?: boolean; close?: boolean; late?: boolean; refresh?: React.ReactElement<RefreshControlProps>; children: ReactNode; footer?: ReactNode; gap?: number }) {
  const bottom = useSafeAreaInsets().bottom, foot = useFoot(), y = useSharedValue(0), onScroll = useAnimatedScrollHandler(e => { y.value = e.contentOffset.y })
  return (
    <View style={{ flex: 1 }}><Backdrop />
      <Top {...top} y={y} />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }} enabled={!top.tab}>
        <Moving.ScrollView onScroll={onScroll} scrollEventThrottle={16} refreshControl={refresh} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 10, gap, paddingBottom: top.tab ? foot : footer ? 24 : bottom + 32 }}>{children}</Moving.ScrollView>
        {footer && <View style={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: bottom + 14 }}>{footer}</View>}
      </KeyboardAvoidingView>
    </View>
  )
}

// ---- Forms ----

/** The label waits inside the field and moves up once something is typed, as on the website. */
export function Field({ label, error, hint, icon: Icon, right, area, value, onChangeText, ...rest }: Omit<TextInputProps, 'value' | 'onChangeText' | 'ref'> & {
  label: string; value: string; onChangeText: (s: string) => void; error?: string; hint?: string; icon?: LucideIcon; right?: ReactNode; area?: boolean
}) {
  const c = useColors(), skin = useSkin(), face = useFace(500), [focus, setFocus] = useState(false), up = focus || !!value
  const lift = useRef(new Animated.Value(up ? 1 : 0)).current
  useEffect(() => { Animated.timing(lift, { toValue: up ? 1 : 0, duration: 130, useNativeDriver: false }).start() }, [up])
  return (
    <View style={{ gap: 5 }}>
      <View style={[{ borderRadius: skin.r(16), backgroundColor: c.surface, flexDirection: 'row', alignItems: area ? 'flex-start' : 'center', paddingLeft: 16, borderColor: c.track }, skin.field, (focus || error) && { borderWidth: skin.heavy ? 3 : 1.5, borderColor: error ? c.danger : c.accent }]}>
        {Icon && <Icon size={19} color={focus ? c.accent : c.muted} style={{ marginRight: 10 }} />}
        <View style={{ flex: 1 }}>
          <Animated.Text accessible={false} importantForAccessibility="no" maxFontSizeMultiplier={1.2} numberOfLines={1} pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 8, color: error ? c.danger : focus ? c.accent : c.muted,
            top: lift.interpolate({ inputRange: [0, 1], outputRange: [17, 7] }), fontSize: lift.interpolate({ inputRange: [0, 1], outputRange: [15, 11.5] }) }, face]}>{label}</Animated.Text>
          <TextInput accessibilityLabel={error ? `${label}. ${error}` : label} value={value} onChangeText={onChangeText} multiline={area} maxFontSizeMultiplier={1.3} cursorColor={c.accent} selectionColor={c.accent} placeholderTextColor={c.control} {...rest}
            placeholder={focus ? rest.placeholder : undefined} onFocus={e => { setFocus(true); rest.onFocus?.(e) }} onBlur={e => { setFocus(false); rest.onBlur?.(e) }}
            style={[{ minHeight: area ? 104 : 56, paddingTop: 22, paddingBottom: 8, paddingRight: 12, paddingLeft: 0, fontSize: 15.5, color: c.ink, textAlignVertical: area ? 'top' : 'center' }, face]} />
        </View>
        {right}
      </View>
      {(error || hint) && <T as="small" tone={error ? 'danger' : 'muted'} accessibilityLiveRegion="polite" style={{ paddingLeft: 4 }}>{error ?? hint}</T>}
    </View>
  )
}

export function SearchBox({ value, onChangeText, placeholder, autoFocus }: { value: string; onChangeText: (s: string) => void; placeholder: string; autoFocus?: boolean }) {
  const c = useColors(), skin = useSkin(), face = useFace()
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.surface, borderRadius: skin.pill(48), paddingLeft: 16, borderColor: c.line }, skin.field, !skin.heavy && { borderWidth: Math.min(1, Number(skin.field.borderWidth ?? 1)) }]}>
      <Search size={19} color={c.muted} />
      <TextInput accessibilityLabel={placeholder} value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={c.muted} autoFocus={autoFocus} autoCorrect={false} returnKeyType="search"
        cursorColor={c.accent} selectionColor={c.accent} maxFontSizeMultiplier={1.3} style={[{ flex: 1, height: 46, paddingHorizontal: 10, paddingVertical: 0, fontSize: 15.5, color: c.ink }, face]} />
      {!!value && <IconBtn icon={X} label="Clear search" size={40} tone="muted" onPress={() => onChangeText('')} />}
    </View>
  )
}

export function CheckRow({ label, on, onPress, left, about }: { label: string; on: boolean; onPress: () => void; left?: ReactNode; about?: string }) {
  const c = useColors(), skin = useSkin()
  return <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={label} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 }}>
    {left}<View style={{ flex: 1 }}><T as="label" numberOfLines={1}>{label}</T>{about && <T as="small" tone="muted">{about}</T>}</View>
    <View style={{ width: 24, height: 24, borderRadius: skin.r(8), borderWidth: on ? 0 : 2, borderColor: c.control, backgroundColor: on ? c.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{on && <Check size={16} strokeWidth={3} color={c.onAccent} />}</View></Pressable>
}

// ---- Sheets ----

/** Slides up from the bottom. Drag its handle down, tap outside or press back to close it. */
export function Sheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const c = useColors(), skin = useSkin(), { height } = useWindowDimensions(), { bottom } = useSafeAreaInsets()
  const y = useRef(new Animated.Value(height)).current, closing = useRef(false)
  const close = useRef(() => {})
  close.current = () => {
    if (closing.current) return
    closing.current = true
    Animated.timing(y, { toValue: height, duration: 170, useNativeDriver: true }).start(() => onClose())
  }
  useEffect(() => { Animated.spring(y, { toValue: 0, useNativeDriver: true, bounciness: 0, speed: 18 }).start() }, [])
  const drag = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => g.dy > 4,
    onPanResponderMove: (_, g) => y.setValue(Math.max(0, g.dy)),
    onPanResponderRelease: (_, g) => { if (g.dy > 90 || g.vy > 0.8) close.current(); else Animated.spring(y, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start() },
  })).current
  return (
    <Modal transparent visible animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={() => close.current()}>
      <Animated.View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: '#0009', opacity: y.interpolate({ inputRange: [0, height], outputRange: [1, 0], extrapolate: 'clamp' }) }}>
        <Pressable accessibilityLabel="Close" style={{ flex: 1 }} onPress={() => close.current()} /></Animated.View>
      <KeyboardAvoidingView behavior="padding" pointerEvents="box-none" style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Animated.View accessibilityViewIsModal style={{ maxHeight: height * 0.86, ...skin.sheet, borderBottomWidth: 0, backgroundColor: c.bg, borderTopLeftRadius: skin.r(30), borderTopRightRadius: skin.r(30), transform: [{ translateY: y }], paddingBottom: bottom + 18 }}>
          <View {...drag.panHandlers}>
            <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: c.track, marginTop: 10 }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 24, paddingRight: 12, paddingTop: 10, paddingBottom: 8 }}>
              <T as="big" numberOfLines={2} style={{ flex: 1 }}>{title}</T><IconBtn icon={X} label="Close" onPress={() => close.current()} /></View>
          </View>
          <ScrollView style={{ flexGrow: 0 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 6, paddingBottom: 12, gap: 22 }}>{children}</ScrollView>
          {footer && <View style={{ paddingHorizontal: 24, paddingTop: 12 }}>{footer}</View>}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

/** A field that opens its choices in a sheet. */
export function Select({ label, value, options, onChange, compact, style }: { label: string; value: string; options: Option[]; onChange: (v: string) => void; compact?: boolean; style?: StyleProp<ViewStyle> }) {
  const c = useColors(), skin = useSkin(), [open, setOpen] = useState(false), now = options.find(o => o.value === value)?.label ?? ''
  return <>
    <Tap accessibilityRole="button" accessibilityLabel={`${label}: ${now}`} accessibilityHint="Opens a list of choices" onPress={() => setOpen(true)}
      style={[{ minHeight: compact ? 42 : 52, borderRadius: skin.pill(compact ? 42 : 52), backgroundColor: c.btn, paddingLeft: 18, paddingRight: 12, flexDirection: 'row', alignItems: 'center', gap: 6 }, skin.btn, style]}>
      <T as="label" weight={600} numberOfLines={1} style={{ flex: compact ? undefined : 1, flexShrink: 1 }}>{now}</T><ChevronDown size={18} color={c.muted} /></Tap>
    {open && <Choose title={label} value={value} options={options} onChange={onChange} onClose={() => setOpen(false)} />}
  </>
}
export function Choose({ title, value, options, onChange, onClose }: { title: string; value: string; options: Option[]; onChange: (v: string) => void; onClose: () => void }) {
  const c = useColors()
  return <Sheet title={title} onClose={onClose}><View accessibilityRole="radiogroup">{options.map(o => <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ checked: o.value === value }} accessibilityLabel={o.label}
    onPress={() => { onClose(); onChange(o.value) }} style={{ minHeight: 50, flexDirection: 'row', alignItems: 'center' }}>
    <T style={{ flex: 1 }} weight={o.value === value ? 600 : 400}>{o.label}</T>{o.value === value && <Check size={20} color={c.accent} strokeWidth={2.5} />}</Pressable>)}</View></Sheet>
}
