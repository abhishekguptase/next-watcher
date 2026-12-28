import { Palette } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { PageHead, toast, toastError, useParts } from '../components/ui'
import { ThemeChips } from './Appearance'
import { saveSettings, useSettings } from '../lib/settings'
import { useCloud } from '../lib/cloud'
import { saveProfile, useProfile } from '../lib/profile'
import { exportBackup, importBackup } from '../lib/store'

async function saveBackup() {
  const text = await exportBackup()
  const file = new File([text], `next-watcher-backup-${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}
const native = 'Capacitor' in window && (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()

const builtInKey = !!import.meta.env.VITE_TMDB_KEY

const Group = ({ title, about, part, children }: { title: string; part: number; about?: ReactNode; children: ReactNode }) => (
  <section className="panel" data-part={part}><div><h2>{title}</h2>{about && <p className="muted small">{about}</p>}</div>{children}</section>
)

/** People with an account change their name on their profile. */
function YourName() {
  const me = useProfile(), [name, setName] = useState<string>()
  if (!me) return null
  const text = (name ?? me.name).trim()
  return (
    <Group part={0} title="Your name" about="Used in your greeting and the name of your library.">
      <form className="inline" onSubmit={async e => {
        e.preventDefault()
        try { await saveProfile({ name: text }); setName(undefined); toast(text ? 'Name saved' : 'Name removed') } catch (err) { toastError(err) }
      }}><input aria-label="Your name" placeholder="Sam Rivera" maxLength={60} autoComplete="name" value={name ?? me.name} onChange={e => setName(e.target.value)} />
        <button disabled={text === me.name}>Save name</button></form></Group>
  )
}

export function Settings() {
  const { session } = useCloud()
  const s = useSettings()
  const [key, setKey] = useState(s.tmdbKey)
  const { at, bar } = useParts()('Settings', ['General', 'Movies', 'Backup', 'Credits'])
  return (
    <>
      <PageHead title="Settings" />
      {bar}
      <div className="even settings" data-at={at}>
      {!session && <YourName />}
      <Group part={0} title="Appearance" about="Choose a style, colours and a font, or switch between light and dark.">
        <ThemeChips /><div className="controls"><Link className="button" to="/settings/appearance"><Palette size={18} /> Style, colours and font</Link></div></Group>
      <Group part={1} title="Movie search" about={<>Movies come from TMDB. {builtInKey ? 'This app already has a key, so you only need this to use your own.' : 'It needs a free key.'} <a
        href="https://www.themoviedb.org/settings/api" target="_blank" rel="noreferrer">Get a key</a></>}>
        <form className="inline" onSubmit={e => {
          e.preventDefault()
          saveSettings({ tmdbKey: key.trim() })
          toast(key.trim() ? 'Key saved' : builtInKey ? "Using the app's own key" : 'Key removed')
        }}>
          <input aria-label="TMDB key" type="password" autoComplete="off" placeholder={builtInKey ? 'Your own key (optional)' : 'Paste your key'}
            value={key} onChange={e => setKey(e.target.value)} />
          <button disabled={key.trim() === s.tmdbKey}>Save key</button></form>
        <p className="muted">Your key is stored only on this device.</p></Group>
      <Group part={2} title="Backup" about={native ? 'Copy your library and profile as text, or restore one from a backup file.' : 'Save your library and profile to a file, or restore one.'}>
        <div className="controls">
          {native ? <button onClick={() => void exportBackup().then(t => navigator.clipboard.writeText(t)).then(() => toast('Backup copied'), toastError)}>Copy backup</button>
            : <button onClick={() => void saveBackup().then(() => toast('Backup saved'), toastError)}>Save backup</button>}
          <label className="button">Restore backup<input type="file" accept="application/json,.json" onChange={async e => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (!file) return
            try { toast(`Backup restored: ${await importBackup(await file.text())} records updated`) } catch (err) { toastError(err) }
          }} /></label></div>
        <p className="muted">Restoring merges with what's here and keeps the newer copy of each title.</p></Group>
      <Group part={3} title="Credits">
        <p className="muted">TV data from <a href="https://www.tvmaze.com">TVmaze</a> (CC BY-SA). Anime, manga and manhwa data from <a href="https://anilist.co">AniList</a>.</p>
        <p className="muted">This product uses the TMDB API but is not endorsed or certified by TMDB.</p></Group>
      </div>
    </>
  )
}
