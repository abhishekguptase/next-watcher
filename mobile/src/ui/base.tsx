import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react'
import { ActivityIndicator, Animated, KeyboardAvoidingView, Modal, PanResponder, Platform, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View,
  type LayoutChangeEvent, type RefreshControlProps, type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Check, ChevronDown, CircleAlert, Search, X, type LucideIcon } from '@/ui/icons'
import { useSettings } from '@lib/settings'
import { useColors, type Colors } from '@/theme'

// ---- Text ----

const FACE = { 400: 'Inter_400Regular', 500: 'Inter_500Medium', 600: 'Inter_600SemiBold', 700: 'Inter_700Bold' }
type Weight = keyof typeof FACE
/** Android needs a separate family for each weight of a bundled font. */
export function useFace(weight: Weight = 400): TextStyle {
  return useSettings().font === 'system' ? { fontWeight: `${weight}` } : { fontFamily: FACE[weight] }
}
const SIZES = { title: [26, 32, 700], big: [22, 28, 700], head: [17, 23, 600], body: [15, 22, 400], label: [14, 20, 500], small: [13, 18, 400], tiny: [11, 14, 500] } as const

export function T({ as = 'body', tone, weight, center, style, ...rest }: TextProps & { as?: keyof typeof SIZES; tone?: keyof Colors; weight?: Weight; center?: boolean }) {
  const c = useColors(), [fontSize, lineHeight, usual] = SIZES[as], face = useFace(weight ?? usual)
  return <Text maxFontSizeMultiplier={1.5} accessibilityRole={as === 'title' || as === 'head' ? 'header' : undefined}
    style={[{ color: c[tone ?? 'ink'], fontSize, lineHeight, letterSpacing: fontSize > 20 ? -0.4 : 0 }, face, center && { textAlign: 'center' }, style]} {...rest} />
}

// ---- Buttons ----

export function Btn({ label, icon: Icon, primary, danger, wide, small, disabled, busy, onPress, hint, style }: {
  label: string; icon?: LucideIcon; primary?: boolean; danger?: boolean; wide?: boolean; small?: boolean; disabled?: boolean; busy?: boolean
  onPress: () => void; /** What a screen reader says, when the label alone isn't enough. */ hint?: string; style?: StyleProp<ViewStyle>
}) {
  const c = useColors(), off = disabled || busy, ink = primary ? 'onAccent' : danger ? 'danger' : 'ink'
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={hint ?? label} accessibilityState={{ disabled: off, busy }} disabled={off} onPress={onPress}
      android_ripple={{ color: primary ? c.press : c.track }}
      style={({ pressed }) => [{ minHeight: small ? 40 : 48, paddingHorizontal: small ? 14 : 18, borderRadius: 14, overflow: 'hidden', flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center',
        backgroundColor: primary ? c.accent : c.btn, opacity: off ? 0.55 : pressed && Platform.OS === 'ios' ? 0.75 : 1 }, wide && { alignSelf: 'stretch' }, style]}>
      {Icon && <Icon size={18} color={c[ink]} strokeWidth={2.25} />}
      <T as="label" weight={600} tone={ink} numberOfLines={1} style={{ flexShrink: 1 }}>{label}</T>
    </Pressable>
  )
}

export function IconBtn({ icon: Icon, label, onPress, tone = 'ink', filled, fill, size = 44, disabled, busy, selected }: {
  icon: LucideIcon; label: string; onPress: () => void; tone?: keyof Colors; filled?: keyof Colors; /** Paints the inside of the icon too. */ fill?: boolean
  size?: number; disabled?: boolean; busy?: boolean; selected?: boolean
}) {
  const c = useColors()
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled, busy, selected }} disabled={disabled || busy} onPress={onPress}
      hitSlop={size < 44 ? (44 - size) / 2 : 0} android_ripple={{ color: c.track, borderless: !filled, radius: size / 2 }}
      style={({ pressed }) => ({ width: size, height: size, borderRadius: size / 2, overflow: filled ? 'hidden' : 'visible', alignItems: 'center', justifyContent: 'center',
        backgroundColor: filled && c[filled], opacity: disabled ? 0.4 : pressed && Platform.OS === 'ios' ? 0.6 : 1 })}>
      {busy ? <ActivityIndicator size="small" color={c[tone]} /> : <Icon size={size < 40 ? 17 : 21} color={c[tone]} fill={fill ? c[tone] : 'none'} strokeWidth={2.25} />}
    </Pressable>
  )
}

export const Link = ({ label, onPress, hint }: { label: string; onPress: () => void; hint?: string }) => (
  <Pressable accessibilityRole="link" accessibilityLabel={hint ?? label} hitSlop={10} onPress={onPress}>
    {({ pressed }) => <T as="label" weight={600} tone={pressed ? 'press' : 'accent'}>{label}</T>}</Pressable>
)

// ---- Choices ----

export interface Option { value: string; label: string; count?: number }
/** One choice from a row that scrolls sideways. `tabs` splits a page into parts, so there is little to scroll down. */
export function Chips({ label, value, options, onChange, tabs, pad = 20 }: { label: string; value: string; options: Option[]; onChange: (v: string) => void; tabs?: boolean; pad?: number }) {
  const c = useColors(), row = useRef<ComponentRef<typeof ScrollView>>(null), places = useRef(new Map<string, number>())
  const show = (animated: boolean) => { const x = places.current.get(value); if (x !== undefined) row.current?.scrollTo({ x: Math.max(0, x - 48), animated }) }
  useEffect(() => show(true), [value])
  return (
    <ScrollView ref={row} horizontal showsHorizontalScrollIndicator={false} accessibilityRole={tabs ? 'tablist' : 'radiogroup'} accessibilityLabel={label} keyboardShouldPersistTaps="handled"
      style={{ flexGrow: 0, marginHorizontal: -pad }} contentContainerStyle={{ paddingHorizontal: pad, gap: tabs ? 22 : 8 }}>
      {options.map(o => {
        const on = o.value === value
        return <Pressable key={o.value} accessibilityRole={tabs ? 'tab' : 'radio'} accessibilityState={tabs ? { selected: on } : { checked: on }} accessibilityLabel={o.count === undefined ? o.label : `${o.label}, ${o.count}`}
          onPress={() => onChange(o.value)} hitSlop={{ top: 4, bottom: 4 }}
          onLayout={(e: LayoutChangeEvent) => { places.current.set(o.value, e.nativeEvent.layout.x); if (on) show(false) }}
          style={tabs ? { height: 42, justifyContent: 'center', borderBottomWidth: 2.5, borderColor: on ? c.accent : 'transparent', flexDirection: 'row', alignItems: 'center', gap: 6 }
            : { height: 38, paddingHorizontal: 14, borderRadius: 19, backgroundColor: on ? c.accent : c.btn, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <T as="label" weight={on ? 600 : 500} tone={on ? (tabs ? 'ink' : 'onAccent') : tabs ? 'muted' : 'ink'}>{o.label}</T>
          {o.count !== undefined && <T as="small" tone={on && !tabs ? 'onAccent' : 'muted'}>{o.count}</T>}
        </Pressable>
      })}
    </ScrollView>
  )
}

/** Splits a page into tabs. A name left out drops its tab. */
export function useParts(label: string, names: (string | false)[]) {
  const [pick, setPick] = useState<number>()
  const at = pick !== undefined && names[pick] ? pick : Math.max(0, names.findIndex(Boolean))
  const options = names.flatMap((n, i) => n ? [{ value: String(i), label: n }] : [])
  return { at, bar: options.length > 1 ? <Chips tabs label={label} value={String(at)} onChange={v => setPick(Number(v))} options={options} /> : null }
}

// ---- Boxes ----

export function Panel({ title, about, right, children, style, tone = 'surface' }: { title?: string; about?: string; right?: ReactNode; children?: ReactNode; style?: StyleProp<ViewStyle>; tone?: keyof Colors }) {
  const c = useColors()
  return (
    <View style={[{ backgroundColor: c[tone], borderRadius: 20, padding: 18, gap: 14 }, style]}>
      {title && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}><T as="head">{title}</T>{about && <T as="small" tone="muted">{about}</T>}</View>{right}</View>}
      {children}
    </View>
  )
}

export function Meter({ part, on = 'track' }: { part: number; on?: keyof Colors }) {
  const c = useColors()
  return <View style={{ height: 5, borderRadius: 3, backgroundColor: c[on], overflow: 'hidden', alignSelf: 'stretch' }}>
    <View style={{ height: 5, borderRadius: 3, backgroundColor: c.accent, width: `${part > 0 ? Math.max(4, Math.min(1, part) * 100) : 0}%` }} /></View>
}

export function Empty({ title, about, children }: { title: string; about?: string; children?: ReactNode }) {
  return <View style={{ alignItems: 'center', paddingVertical: 36, paddingHorizontal: 20, gap: 12 }}>
    <T as="head" center>{title}</T>{about && <T tone="muted" center style={{ maxWidth: 320 }}>{about}</T>}{children}</View>
}

export function Notice({ text, failed, action, onAction }: { text: string; failed?: boolean; action?: string; onAction?: () => void }) {
  const c = useColors()
  return <View accessibilityRole={failed ? 'alert' : undefined} accessibilityLiveRegion="polite" style={{ flexDirection: 'row', gap: 10, padding: 14, borderRadius: 14, backgroundColor: failed ? c.raised : c.mark }}>
    {failed && <CircleAlert size={20} color={c.danger} />}
    <View style={{ flex: 1, gap: 6, alignItems: 'flex-start' }}><T as="label" weight={400}>{text}</T>{action && <Link label={action} onPress={onAction!} />}</View></View>
}

export const Loading = () => { const c = useColors(); return <View style={{ flex: 1, backgroundColor: c.bg }} /> }

/** A page. Tabs have no bar at the top, so they draw their own title; other screens get one from the system. */
export function Page({ title, about, actions, refresh, children, footer }: { title?: string; about?: string; actions?: ReactNode; refresh?: React.ReactElement<RefreshControlProps>; children: ReactNode; footer?: ReactNode }) {
  const c = useColors(), top = useSafeAreaInsets().top, bottom = useSafeAreaInsets().bottom
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {title !== undefined && <PageHead title={title} about={about} actions={actions} top={top} />}
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }} enabled={title === undefined}>
        <ScrollView refreshControl={refresh} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingTop: title === undefined ? 12 : 6, gap: 18, paddingBottom: (title === undefined && !footer ? bottom : 0) + 28 }}>{children}</ScrollView>
        {footer && <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: bottom + 12, borderTopWidth: 1, borderColor: c.line, backgroundColor: c.bg }}>{footer}</View>}
      </KeyboardAvoidingView>
    </View>
  )
}
export function PageHead({ title, about, actions, top }: { title: string; about?: string; actions?: ReactNode; top: number }) {
  return <View style={{ paddingTop: top + 10, paddingHorizontal: 20, paddingBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
    <View style={{ flex: 1 }}><T as="title" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{title}</T>{about && <T as="label" weight={400} tone="muted" numberOfLines={2}>{about}</T>}</View>{actions}</View>
}

// ---- Forms ----

/** The label waits inside the field and moves up once something is typed, as on the website. */
export function Field({ label, error, hint, icon: Icon, right, area, value, onChangeText, ...rest }: Omit<TextInputProps, 'value' | 'onChangeText' | 'ref'> & {
  label: string; value: string; onChangeText: (s: string) => void; error?: string; hint?: string; icon?: LucideIcon; right?: ReactNode; area?: boolean
}) {
  const c = useColors(), face = useFace(500), [focus, setFocus] = useState(false), up = focus || !!value
  const lift = useRef(new Animated.Value(up ? 1 : 0)).current
  useEffect(() => { Animated.timing(lift, { toValue: up ? 1 : 0, duration: 130, useNativeDriver: false }).start() }, [up])
  return (
    <View style={{ gap: 5 }}>
      <View style={{ borderRadius: 14, borderWidth: 1.5, borderColor: error ? c.danger : focus ? c.accent : c.track, backgroundColor: c.surface, flexDirection: 'row', alignItems: area ? 'flex-start' : 'center', paddingLeft: 14 }}>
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
  const c = useColors(), face = useFace()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.surface, borderRadius: 14, paddingLeft: 14, borderWidth: 1, borderColor: c.line }}>
      <Search size={19} color={c.muted} />
      <TextInput accessibilityLabel={placeholder} value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={c.muted} autoFocus={autoFocus} autoCorrect={false} returnKeyType="search"
        cursorColor={c.accent} selectionColor={c.accent} maxFontSizeMultiplier={1.3} style={[{ flex: 1, height: 46, paddingHorizontal: 10, paddingVertical: 0, fontSize: 15.5, color: c.ink }, face]} />
      {!!value && <IconBtn icon={X} label="Clear search" size={40} tone="muted" onPress={() => onChangeText('')} />}
    </View>
  )
}

export function CheckRow({ label, on, onPress, left, about }: { label: string; on: boolean; onPress: () => void; left?: ReactNode; about?: string }) {
  const c = useColors()
  return <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={label} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 }}>
    {left}<View style={{ flex: 1 }}><T as="label" numberOfLines={1}>{label}</T>{about && <T as="small" tone="muted">{about}</T>}</View>
    <View style={{ width: 24, height: 24, borderRadius: 8, borderWidth: on ? 0 : 2, borderColor: c.control, backgroundColor: on ? c.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{on && <Check size={16} strokeWidth={3} color={c.onAccent} />}</View></Pressable>
}

// ---- Sheets ----

/** Slides up from the bottom. Drag its handle down, tap outside or press back to close it. */
export function Sheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const c = useColors(), { height } = useWindowDimensions(), { bottom } = useSafeAreaInsets()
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
        <Animated.View accessibilityViewIsModal style={{ maxHeight: height * 0.86, backgroundColor: c.bg, borderTopLeftRadius: 26, borderTopRightRadius: 26, transform: [{ translateY: y }], paddingBottom: bottom + 14 }}>
          <View {...drag.panHandlers}>
            <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: c.track, marginTop: 10 }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 20, paddingRight: 10, paddingVertical: 6 }}>
              <T as="head" numberOfLines={2} style={{ flex: 1 }}>{title}</T><IconBtn icon={X} label="Close" onPress={() => close.current()} /></View>
          </View>
          <ScrollView style={{ flexGrow: 0 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 10, gap: 16 }}>{children}</ScrollView>
          {footer && <View style={{ paddingHorizontal: 20, paddingTop: 10 }}>{footer}</View>}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

/** A field that opens its choices in a sheet. */
export function Select({ label, value, options, onChange, compact, style }: { label: string; value: string; options: Option[]; onChange: (v: string) => void; compact?: boolean; style?: StyleProp<ViewStyle> }) {
  const c = useColors(), [open, setOpen] = useState(false), now = options.find(o => o.value === value)?.label ?? ''
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${now}`} accessibilityHint="Opens a list of choices" onPress={() => setOpen(true)} android_ripple={{ color: c.track }}
      style={[{ minHeight: compact ? 40 : 48, borderRadius: 14, overflow: 'hidden', backgroundColor: c.btn, paddingLeft: 14, paddingRight: 10, flexDirection: 'row', alignItems: 'center', gap: 6 }, style]}>
      <T as="label" weight={600} numberOfLines={1} style={{ flex: compact ? undefined : 1, flexShrink: 1 }}>{now}</T><ChevronDown size={18} color={c.muted} /></Pressable>
    {open && <Choose title={label} value={value} options={options} onChange={onChange} onClose={() => setOpen(false)} />}
  </>
}
export function Choose({ title, value, options, onChange, onClose }: { title: string; value: string; options: Option[]; onChange: (v: string) => void; onClose: () => void }) {
  const c = useColors()
  return <Sheet title={title} onClose={onClose}><View accessibilityRole="radiogroup">{options.map(o => <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ checked: o.value === value }} accessibilityLabel={o.label}
    onPress={() => { onClose(); onChange(o.value) }} android_ripple={{ color: c.track }} style={{ minHeight: 50, flexDirection: 'row', alignItems: 'center' }}>
    <T style={{ flex: 1 }} weight={o.value === value ? 600 : 400}>{o.label}</T>{o.value === value && <Check size={20} color={c.accent} strokeWidth={2.5} />}</Pressable>)}</View></Sheet>
}
