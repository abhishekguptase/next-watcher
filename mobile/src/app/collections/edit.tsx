import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { FlatList, KeyboardAvoidingView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useCollections, useItems } from '@lib/hooks'
import { createCollection, updateCollection } from '@lib/store'
import type { Collection, Item } from '@lib/types'
import { Backdrop, Btn, CheckRow, Field, Loading, SearchBox, T, Top } from '@/ui/base'
import { toast, toastError } from '@/ui/host'
import { metaLine, Poster } from '@/ui/titles'

export default function Edit() {
  const { id } = useLocalSearchParams<{ id?: string }>(), lists = useCollections(), items = useItems()
  if (!lists || !items) return <Loading />
  return <Form was={lists.find(c => c.id === id)} items={items} />
}

/** A name, and your whole library to tick from. */
function Form({ was, items }: { was?: Collection; items: Item[] }) {
  const { bottom } = useSafeAreaInsets(), [name, setName] = useState(was?.name ?? ''), [chosen, setChosen] = useState(was?.itemIds ?? []), [find, setFind] = useState(''), [busy, setBusy] = useState(false)
  const low = find.trim().toLowerCase(), shown = items.filter(i => i.title.toLowerCase().includes(low) || i.altTitle?.toLowerCase().includes(low)).sort((a, b) => a.title.localeCompare(b.title))
  const save = async () => {
    setBusy(true)
    try {
      if (was) { await updateCollection(was.id, () => ({ name: name.trim(), itemIds: chosen })); toast(`${name.trim()} saved`); router.back() }
      else { const id = await createCollection(name.trim(), chosen); router.back(); router.push({ pathname: '/collections/[id]', params: { id } }) }
    } catch (e) { toastError(e); setBusy(false) }
  }
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}><Backdrop /><Top close title={was ? 'Edit collection' : 'New collection'} actions={<T as="label" tone="muted" style={{ paddingRight: 12 }}>{items.filter(i => chosen.includes(i.id)).length} chosen</T>} />
      <View style={{ paddingHorizontal: 20, paddingBottom: 10, gap: 12 }}><Field label="Name" placeholder="Rainy day films" value={name} onChangeText={setName} maxLength={100} />
        <SearchBox value={find} onChangeText={setFind} placeholder="Search your library" /></View>
      <FlatList style={{ flex: 1 }} data={shown} keyExtractor={i => i.id} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, gap: 8, paddingBottom: 16 }}
        ListEmptyComponent={<T tone="muted">{items.length ? 'No titles match.' : 'Your library is empty. You can add titles later.'}</T>}
        renderItem={({ item: i }) => <CheckRow label={i.title} about={metaLine(i)} left={<Poster meta={i} width={40} radius={9} />} on={chosen.includes(i.id)} onPress={() => setChosen(l => l.includes(i.id) ? l.filter(x => x !== i.id) : [...l, i.id])} />} />
      <View style={{ padding: 20, paddingTop: 10, paddingBottom: bottom + 12 }}><Btn wide primary label={was ? 'Save collection' : 'Create collection'} disabled={!name.trim()} busy={busy} onPress={() => void save()} /></View>
    </KeyboardAvoidingView>
  )
}
