import { useEffect, type ReactNode } from 'react'
import { Pressable, type LayoutChangeEvent, type PressableProps, type StyleProp, type ViewStyle } from 'react-native'
import Animated, { Easing, FadeIn, FadeInDown, FadeInRight, FadeInLeft, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated'

/* Movement answers a touch or shows where something came from. All of it stands still when the phone asks for less motion. */

export const EASE = Easing.bezier(.22, 1, .36, 1)
const Box = Animated.createAnimatedComponent(Pressable)

/** Anything you can press: it gives a little under your finger. */
export function Tap({ style, give = .96, onPressIn, onPressOut, ...rest }: Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle>; give?: number }) {
  const down = useSharedValue(0)
  const moving = useAnimatedStyle(() => ({ transform: [{ scale: 1 - down.value * (1 - give) }] }))
  return <Box {...rest} style={[style, moving]} onPressIn={e => { down.value = withTiming(1, { duration: 90 }); onPressIn?.(e) }} onPressOut={e => { down.value = withSpring(0, { damping: 14, stiffness: 320 }); onPressOut?.(e) }} />
}

/** Rises into place when a screen opens. `n` is its turn; later ones wait a moment longer. */
export const Rise = ({ n = 0, children, style }: { n?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) =>
  <Animated.View entering={FadeInDown.duration(420).delay(Math.min(n, 8) * 55).easing(EASE)} style={style}>{children}</Animated.View>

/** Swaps one part of a page for another, from the side it is on. */
export const Swap = ({ id, back, children, style }: { id: string | number; back?: boolean; children: ReactNode; style?: StyleProp<ViewStyle> }) =>
  <Animated.View key={id} entering={(back ? FadeInLeft : FadeInRight).duration(320).easing(EASE)} style={style}>{children}</Animated.View>

/** Words that change where they stand. */
export const Change = ({ id, children }: { id: string | number; children: ReactNode }) => <Animated.View key={id} entering={FadeIn.duration(260)}>{children}</Animated.View>

/** A bar that grows to its length. */
export function Grow({ part, color, height, radius }: { part: number; color: string; height: number; radius: number }) {
  const at = useSharedValue(0)
  useEffect(() => { at.value = withTiming(part, { duration: 650, easing: EASE }) }, [part])
  const style = useAnimatedStyle(() => ({ width: `${at.value * 100}%` }))
  return <Animated.View style={[{ height, borderRadius: radius, backgroundColor: color }, style]} />
}

/** The line under the chosen tab, which slides to the next one. */
export function Underline({ at, color, radius }: { at?: { x: number; width: number }; color: string; radius: number }) {
  const x = useSharedValue(at?.x ?? 0), w = useSharedValue(at?.width ?? 0)
  useEffect(() => {
    if (!at) return
    const first = !w.value, to = (n: number) => first ? n : withTiming(n, { duration: 300, easing: EASE })
    x.value = to(at.x); w.value = to(at.width)
  }, [at?.x, at?.width])
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }], width: w.value }))
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, bottom: 0, height: 3, borderRadius: radius, backgroundColor: color }, style]} />
}
export type Layout = LayoutChangeEvent
