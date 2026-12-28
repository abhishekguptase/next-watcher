import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs'
import { View } from 'react-native'
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { fade } from '@/look'
import { useColors, useSkin } from '@/theme'
import { BAR, T } from '@/ui/base'
import { CalendarDays, Compass, House, LibraryBig, Menu, type LucideIcon } from '@/ui/icons'
import { EASE, Tap } from '@/ui/motion'

const TABS: Record<string, [string, LucideIcon]> = { index: ['Home', House], library: ['Library', LibraryBig], discover: ['For you', Compass], calendar: ['Calendar', CalendarDays], more: ['More', Menu] }
const SLIDE = LinearTransition.duration(280).easing(EASE)

/** Floats over the page. Only the tab you're on spells out its name. */
function Bar({ state, navigateToTab }: BottomTabBarProps) {
  const c = useColors(), skin = useSkin(), { bottom } = useSafeAreaInsets(), high = BAR - 14
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingBottom: bottom + 12, paddingTop: 26, paddingHorizontal: 20, backgroundImage: `linear-gradient(${fade(c.bg, 0)}, ${fade(c.bg, skin.page ? .85 : 1)} 60%)` }}>
      <View accessibilityRole="tablist" style={[{ height: BAR, padding: 7, borderRadius: skin.pill(BAR), backgroundColor: c.surface, flexDirection: 'row', justifyContent: 'space-between' }, skin.bar]}>
        {state.routes.filter(r => TABS[r.name]).map(route => {
          const [label, Icon] = TABS[route.name], on = state.routes[state.index].key === route.key
          return <Animated.View key={route.key} layout={SLIDE} style={{ flexGrow: on ? 0 : 1 }}>
            <Tap give={.9} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={() => { if (!on) navigateToTab(route.key) }}
              style={{ height: high, minWidth: 48, paddingHorizontal: on ? 16 : 0, borderRadius: skin.pill(high), flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.mark : 'transparent' }}>
              <Icon size={22} color={on ? c.onMark : c.muted} strokeWidth={on ? 2.3 : 1.9} />
              {on && <Animated.View entering={FadeIn.duration(220).delay(60)}><T as="label" weight={600} tone="onMark" numberOfLines={1} maxFontSizeMultiplier={1.15}>{label}</T></Animated.View>}
            </Tap></Animated.View>
        })}
      </View>
    </View>
  )
}

export default function Layout() {
  const c = useColors()
  return (
    <Tabs backBehavior="initialRoute" tabBar={p => <Bar {...p} />} screenOptions={{ headerShown: false, animation: 'shift', sceneStyle: { backgroundColor: c.bg } }}>
      {Object.keys(TABS).map(name => <Tabs.Screen key={name} name={name} options={{ title: TABS[name][0] }} />)}
    </Tabs>
  )
}
