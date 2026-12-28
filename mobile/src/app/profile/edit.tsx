import { router } from 'expo-router'
import { useState } from 'react'
import { changeUsername, cleanUsername, explain, useCloud, usernameProblem } from '@lib/cloud'
import { saveProfile, useProfile, type Profile } from '@lib/profile'
import { UsernameField } from '@/ui/auth'
import { Btn, Chips, Field, Loading, Page, Panel, T } from '@/ui/base'
import { toast, toastError } from '@/ui/host'

export default function Edit() { const me = useProfile(); return me ? <Form me={me} /> : <Loading /> }

const PLACES = [{ value: '0', label: 'Top' }, { value: '25', label: 'Upper' }, { value: '50', label: 'Middle' }, { value: '75', label: 'Lower' }, { value: '100', label: 'Bottom' }]
const near = (n: number) => String(Math.round(n / 25) * 25)

function Form({ me }: { me: Profile }) {
  const { session } = useCloud(), [f, setF] = useState({ name: me.name, username: me.username ?? '', location: me.location, languages: me.languages.join(', '), bio: me.bio }), [at, setAt] = useState({ avatarAt: me.avatarAt, bannerAt: me.bannerAt }), [error, setError] = useState<string>(), [busy, setBusy] = useState(false)
  const set = (k: keyof typeof f) => (v: string) => { setF(s => ({ ...s, [k]: v })); if (k === 'username') setError(undefined) }
  const save = async () => {
    const username = cleanUsername(f.username)
    setBusy(true)
    try { if (session && username !== (me.username ?? '')) { const problem = usernameProblem(username); if (problem) throw new Error(problem); await changeUsername(username) } }
    catch (e) { setError(explain((e as Error).message)); return setBusy(false) }
    await saveProfile({ ...at, name: f.name.trim(), bio: f.bio.trim(), location: f.location.trim(), languages: [...new Set(f.languages.split(',').map(x => x.trim()).filter(Boolean))].slice(0, 8) })
    toast('Profile saved'); router.back()
  }
  return (
    <Page footer={<Btn wide primary label={busy ? 'Saving' : 'Save profile'} disabled={busy} onPress={() => void save().catch(e => { toastError(e); setBusy(false) })} />}>
      <Field label="Name" placeholder="Sam Rivera" maxLength={60} autoComplete="name" value={f.name} onChangeText={set('name')} />
      {session ? <UsernameField mine={me.username} value={f.username} onChange={set('username')} error={error} /> : <T as="small" tone="muted">Create an account to choose a username.</T>}
      <Field label="Location" placeholder="Gurgaon, India" maxLength={80} value={f.location} onChangeText={set('location')} />
      <Field label="Languages" placeholder="English, Hindi" maxLength={160} value={f.languages} onChangeText={set('languages')} />
      <Field area label="About you" placeholder="The film you'd watch forever, the series you'll never finish" maxLength={240} value={f.bio} onChangeText={set('bio')} />
      {me.avatar && <Panel title="Profile picture" about="Which part shows when it's cropped."><Chips pad={18} label="Profile picture position" value={near(at.avatarAt)} onChange={v => setAt(s => ({ ...s, avatarAt: Number(v) }))} options={PLACES} /></Panel>}
      {me.banner && <Panel title="Banner" about="Which part shows when it's cropped."><Chips pad={18} label="Banner position" value={near(at.bannerAt)} onChange={v => setAt(s => ({ ...s, bannerAt: Number(v) }))} options={PLACES} /></Panel>}
    </Page>
  )
}
