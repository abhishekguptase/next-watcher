import { useEffect, useState, type ReactNode } from 'react'
import { AppState, View } from 'react-native'
import Animated, { FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated'
import Svg, { Circle, G, Path, Rect } from 'react-native-svg'
import { TYPE_PLURAL } from '@lib/labels'
import { MEDIA_TYPES, type MediaType } from '@lib/types'
import { T } from './base'
import { EASE } from './motion'

/** A made-up poster for each kind of title, the same ones the website draws. 200 by 300. */
const SCENE: Record<MediaType, ReactNode> = {
  movie: <><Rect width="200" height="300" fill="#14264f" /><Circle cx="112" cy="138" r="54" fill="#ecd9b4" /><Path d="M0 214q52-58 104-20t96-26v132H0z" fill="#3f6fe0" /><Path d="M0 256q64-46 122-14t78-12v70H0z" fill="#bcd0f7" /></>,
  series: <><Rect width="200" height="300" fill="#ecd9b4" />{[150, 118, 86, 54].map((r, i) => <Circle key={r} cx="30" cy="272" r={r} fill={['#f6ebd3', '#8fb0f5', '#2f62d9', '#14264f'][i]} />)}</>,
  tv: <><Rect width="200" height="300" fill="#d9e5fb" /><Rect x="22" y="96" width="156" height="112" rx="20" fill="#14264f" /><Path d="M22 168h156v20a20 20 0 0 1-20 20H42a20 20 0 0 1-20-20z" fill="#2f62d9" /><Circle cx="76" cy="146" r="22" fill="#ecd9b4" /><Path d="M64 236h72" stroke="#14264f" strokeWidth="10" strokeLinecap="round" /></>,
  anime: <><Rect width="200" height="300" fill="#f6ebd3" /><Circle cx="100" cy="164" r="66" fill="#2f62d9" />{[0, 1, 2, 3].map(i => <Path key={i} d={`M-20 ${190 + i * 30}q30-26 60 0t60 0 60 0 60 0v140H-20z`} fill={['#8fb0f5', '#d9e5fb', '#ecd9b4', '#14264f'][i]} />)}</>,
  manga: <><Rect width="200" height="300" fill="#8fb0f5" /><G fill="#fff"><Path d="M16 62h104l-22 96H16z" /><Path d="M134 62h50v96h-72z" /><Path d="M16 172h168v50L16 244z" /><Path d="M16 258l168-22v48H16z" /></G><Circle cx="58" cy="112" r="24" fill="#14264f" /><Path d="M118 158l32-96 6 0-20 96zM150 158l22-96h6l-16 96z" fill="#2f62d9" /><Path d="M16 222l168-34v34L16 244z" fill="#ecd9b4" /></>,
  manhwa: <><Rect width="200" height="300" fill="#2f62d9" /><Rect x="58" y="58" width="126" height="80" rx="12" fill="#f6ebd3" /><Rect x="58" y="150" width="126" height="92" rx="12" fill="#14264f" /><Rect x="58" y="254" width="126" height="80" rx="12" fill="#bcd0f7" /><Circle cx="146" cy="98" r="20" fill="#8fb0f5" /><Path d="M58 222q36-46 70-16t56-14v38a12 12 0 0 1-12 12H70a12 12 0 0 1-12-12z" fill="#ecd9b4" /></>,
}
const PALE = new Set<MediaType>(['movie', 'manhwa'])

/** Dealt out from the middle on opening, then lifted in turn. */
function Card({ type, n, up, width }: { type: MediaType; n: number; up: boolean; width: number }) {
  const from = n - (MEDIA_TYPES.length - 1) / 2, open = useSharedValue(0), lift = useSharedValue(0)
  useEffect(() => { open.value = withDelay(120 + n * 60, withSpring(1, { damping: 16, stiffness: 90 })) }, [])
  useEffect(() => { lift.value = withTiming(up ? 1 : 0, { duration: 800, easing: EASE }) }, [up])
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: from * width * .52 * open.value }, { translateY: from * from * width * .045 * open.value + (1 - open.value) * 60 - lift.value * width * .2 }, { rotate: `${from * 8 * open.value}deg` }] }))
  return <Animated.View style={[{ position: 'absolute', width, height: width * 1.5, borderRadius: width * .1, overflow: 'hidden' }, style]}>
    <Svg width={width} height={width * 1.5} viewBox="0 0 200 300">{SCENE[type]}</Svg>
    <T as="tiny" weight={600} numberOfLines={1} maxFontSizeMultiplier={1} style={{ position: 'absolute', left: width * .08, top: width * .07, fontSize: width * .115, lineHeight: width * .15, color: PALE.has(type) ? '#ffffff' : '#14264f' }}>{TYPE_PLURAL[type]}</T></Animated.View>
}
export function Deck({ width }: { width: number }) {
  const [on, setOn] = useState(0), still = useReducedMotion()
  useEffect(() => {
    if (still) return
    const timer = setInterval(() => { if (AppState.currentState === 'active') setOn(i => (i + 1) % MEDIA_TYPES.length) }, 2800)
    return () => clearInterval(timer)
  }, [still])
  return <Animated.View entering={FadeInDown.duration(500)} accessible={false} importantForAccessibility="no-hide-descendants"><View style={{ height: width * 1.9, alignItems: 'center', justifyContent: 'center' }}>{MEDIA_TYPES.map((t, n) => <Card key={t} type={t} n={n} up={n === on} width={width} />)}</View></Animated.View>
}
