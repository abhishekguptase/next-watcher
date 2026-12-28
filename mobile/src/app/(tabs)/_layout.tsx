import { NativeTabs } from 'expo-router/native-tabs'
import { useColors } from '@/theme'
import { useFace } from '@/ui/base'

const TABS = [
  ['index', 'Home', require('../../../assets/tabs/home.png')],
  ['library', 'Library', require('../../../assets/tabs/library.png')],
  ['discover', 'For you', require('../../../assets/tabs/discover.png')],
  ['calendar', 'Calendar', require('../../../assets/tabs/calendar.png')],
  ['more', 'More', require('../../../assets/tabs/more.png')],
] as const

export default function Tabs() {
  const c = useColors(), face = useFace(600)
  return (
    <NativeTabs backgroundColor={c.surface} indicatorColor={c.mark} rippleColor={c.track} labelVisibilityMode="labeled" backBehavior="initialRoute" tintColor={c.accent}
      iconColor={{ default: c.muted, selected: c.accent }} labelStyle={{ default: { ...face, fontSize: 12, color: c.muted }, selected: { ...face, fontSize: 12, color: c.accent } }}>
      {TABS.map(([name, label, icon]) => <NativeTabs.Trigger key={name} name={name}>
        <NativeTabs.Trigger.Label>{label}</NativeTabs.Trigger.Label><NativeTabs.Trigger.Icon src={icon} renderingMode="template" /></NativeTabs.Trigger>)}
    </NativeTabs>
  )
}
