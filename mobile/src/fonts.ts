import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular'
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium'
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold'
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold'
import { JetBrainsMono_400Regular } from '@expo-google-fonts/jetbrains-mono/400Regular'
import { JetBrainsMono_500Medium } from '@expo-google-fonts/jetbrains-mono/500Medium'
import { JetBrainsMono_600SemiBold } from '@expo-google-fonts/jetbrains-mono/600SemiBold'
import { JetBrainsMono_700Bold } from '@expo-google-fonts/jetbrains-mono/700Bold'
import { Literata_400Regular } from '@expo-google-fonts/literata/400Regular'
import { Literata_500Medium } from '@expo-google-fonts/literata/500Medium'
import { Literata_600SemiBold } from '@expo-google-fonts/literata/600SemiBold'
import { Literata_700Bold } from '@expo-google-fonts/literata/700Bold'
import { Lora_600SemiBold } from '@expo-google-fonts/lora/600SemiBold'
import { Lora_700Bold } from '@expo-google-fonts/lora/700Bold'
import { Nunito_400Regular } from '@expo-google-fonts/nunito/400Regular'
import { Nunito_500Medium } from '@expo-google-fonts/nunito/500Medium'
import { Nunito_600SemiBold } from '@expo-google-fonts/nunito/600SemiBold'
import { Nunito_700Bold } from '@expo-google-fonts/nunito/700Bold'
import { SpaceGrotesk_400Regular } from '@expo-google-fonts/space-grotesk/400Regular'
import { SpaceGrotesk_500Medium } from '@expo-google-fonts/space-grotesk/500Medium'
import { SpaceGrotesk_600SemiBold } from '@expo-google-fonts/space-grotesk/600SemiBold'
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk/700Bold'
import { isLoaded, loadAsync } from 'expo-font'
import type { TextStyle } from 'react-native'
import { useSettings } from '@lib/settings'

export type Weight = 400 | 500 | 600 | 700
/** Android needs a separate family for each weight. These differ in how large they look at one size, so each is scaled for headings and for text. */
interface Family { files: Record<string, number>; name: string; head: number; text: number }
const NAMES: Record<Weight, string> = { 400: '400Regular', 500: '500Medium', 600: '600SemiBold', 700: '700Bold' }
const FONTS: Record<string, Family> = {
  inter: { name: 'Inter', files: { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold }, head: 1, text: 1 },
  nunito: { name: 'Nunito', files: { Nunito_400Regular, Nunito_500Medium, Nunito_600SemiBold, Nunito_700Bold }, head: 1.03, text: 1.05 },
  grotesk: { name: 'SpaceGrotesk', files: { SpaceGrotesk_400Regular, SpaceGrotesk_500Medium, SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold }, head: 1, text: 1.01 },
  lora: { name: 'Lora', files: { Lora_600SemiBold, Lora_700Bold }, head: 1, text: 1 },
  literata: { name: 'Literata', files: { Literata_400Regular, Literata_500Medium, Literata_600SemiBold, Literata_700Bold }, head: .96, text: 1 },
  mono: { name: 'JetBrainsMono', files: { JetBrainsMono_400Regular, JetBrainsMono_500Medium, JetBrainsMono_600SemiBold, JetBrainsMono_700Bold }, head: .84, text: .87 },
}
export async function loadFont(id: string) {
  // Lora is for headings only, with Inter beneath it.
  const files = { ...(id === 'lora' ? FONTS.inter.files : {}), ...FONTS[id]?.files }, missing = Object.entries(files).filter(([name]) => !isLoaded(name))
  if (missing.length) await loadAsync(Object.fromEntries(missing))
}
export const loadFonts = () => Promise.all(Object.keys(FONTS).map(loadFont))

export function faceOf(id: string, weight: Weight, heading: boolean): { face: TextStyle; scale: number } {
  const f = FONTS[id === 'lora' && !heading ? 'inter' : id]
  if (!f) return { face: { fontWeight: `${weight}` }, scale: 1 }
  return { face: { fontFamily: `${f.name}_${NAMES[id === 'lora' && heading && weight < 600 ? 600 : weight]}` }, scale: heading ? f.head : f.text }
}
export const useFont = (weight: Weight = 400, heading = false) => faceOf(useSettings().font, weight, heading)
export const useFace = (weight: Weight = 400, heading = false) => useFont(weight, heading).face
