import { AtSign, Award, BadgeCheck, BookOpen, BookText, CalendarDays, Camera, CircleUserRound, Clapperboard, Cloud, CloudAlert, CloudCheck, CloudOff, Download, Flame, Hourglass, ImagePlus, KeyRound, Languages, LibraryBig, LogOut, Mail, MapPin, MonitorPlay, Pencil, PenLine, Quote, RefreshCw, Repeat, Shapes, Sparkles, Trash2, Tv, type LucideIcon } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Avatar, Banner, LEAVE } from '../components/personal'
import { Dialog, href, Loading, Meter, Notice, Poster, toast, toastError, useParts } from '../components/ui'
import { changeUsername, cleanUsername, explain, supabase, syncNow, useCloud, usernameProblem } from '../lib/cloud'
import { useEvents, useItems } from '../lib/hooks'
import { duration, eventLabel, shortDay, TYPE_PLURAL } from '../lib/labels'
import { unitMinutes, unitsConsumed } from '../lib/progress'
import { readPicture, saveProfile, useProfile, type Profile as Me } from '../lib/profile'
import { tasteProfile } from '../lib/recommend'
import { milestones, streaks } from '../lib/stats'
import { MEDIA_TYPES, type MediaType } from '../lib/types'
import { PasswordField, UsernameField } from './Login'

/** One picture: see it, choose it, and slide it until the right part shows. */
function PictureField({ label, src, at, longest, round, me, onChange }: {
  label: string; src?: string; at: number; longest: number; round?: boolean; me: Me; onChange: (src: string | undefined, at: number) => void
}) {
  const choose = async (file?: File) => {
    if (!file) return
    try { onChange(await readPicture(file, longest), 50) } catch (e) { toastError(e) }
  }
  return (
    <fieldset className={`picture-field ${round ? 'round' : ''}`}><legend>{label}</legend>
      {round ? <Avatar profile={me} src={src ?? ''} at={at} /> : <Banner src={src} at={at} />}
      <div className="stack">
        <div className="controls"><label className="button"><ImagePlus size={18} /> {src ? 'Change' : 'Choose'}<input type="file" accept="image/*" aria-label={`Choose ${label.toLowerCase()}`}
          onChange={e => { void choose(e.target.files?.[0]); e.target.value = '' }} /></label>
          {src && <button type="button" onClick={() => onChange(undefined, 50)}>Remove</button>}</div>
        {src ? <label className="slide">Position<input type="range" min={0} max={100} value={at} onChange={e => onChange(src, Number(e.target.value))} /></label>
          : round && <p className="muted small">Until then, your initial.</p>}
      </div>
    </fieldset>
  )
}

function EditDialog({ me, onClose }: { me: Me; onClose: () => void }) {
  const { session } = useCloud()
  const [pics, setPics] = useState({ avatar: me.avatar, avatarAt: me.avatarAt, banner: me.banner, bannerAt: me.bannerAt })
  const [error, setError] = useState<{ name: string; text: string }>()
  const [busy, setBusy] = useState(false)
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const username = cleanUsername(String(f.get('username') ?? ''))
    setBusy(true); setError(undefined)
    try {
      if (session) {
        if (username !== me.username) {
          const problem = usernameProblem(username)
          if (problem) throw new Error(problem)
          await changeUsername(username)
        }
      }
    } catch (err) { setError({ name: username, text: explain((err as Error).message) }); setBusy(false); return }
    const text = (k: string) => String(f.get(k) ?? '').trim()
    await saveProfile({ ...pics, name: text('name'), bio: text('bio'), location: text('location'), languages: [...new Set(text('languages').split(',').map(x => x.trim()).filter(Boolean))].slice(0, 8) })
    toast('Profile saved')
    onClose()
  }
  return (
    <Dialog title="Edit profile" className="edit-profile" onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <PictureField label="Profile picture" round src={pics.avatar} at={pics.avatarAt} longest={512} me={me} onChange={(avatar, avatarAt) => setPics(p => ({ ...p, avatar, avatarAt }))} />
        <PictureField label="Banner" src={pics.banner} at={pics.bannerAt} longest={1600} me={me} onChange={(banner, bannerAt) => setPics(p => ({ ...p, banner, bannerAt }))} />
        <div className="fields">
          <label>Name<input name="name" placeholder="Sam Rivera" maxLength={60} defaultValue={me.name} autoComplete="name" /></label>
          {session ? <UsernameField mine={me.username} initial={me.username} error={error} /> : <p className="muted small">Create an account to choose a username.</p>}
          <label>Location<input name="location" maxLength={80} defaultValue={me.location} placeholder="Gurgaon, India" /></label>
          <label>Languages<input name="languages" maxLength={160} defaultValue={me.languages.join(', ')} placeholder="English, Hindi" /></label>
          <label className="wide">About you<textarea name="bio" rows={3} maxLength={240} defaultValue={me.bio} placeholder="The film you'd watch forever, the series you'll never finish" /></label>
        </div>
        <footer><button type="button" onClick={onClose}>Cancel</button><button className="primary" disabled={busy}>{busy ? 'Saving' : 'Save profile'}</button></footer>
      </form>
    </Dialog>
  )
}

function PasswordDialog({ onClose }: { onClose: () => void }) {
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  return (
    <Dialog title="Change password" onClose={onClose}>
      <form className="stack" onSubmit={async e => {
        e.preventDefault()
        const password = String(new FormData(e.currentTarget).get('password'))
        setBusy(true)
        const { error } = await supabase!.auth.updateUser({ password })
        setBusy(false)
        if (error) return setError(explain(error.message))
        toast('Password changed'); onClose()
      }}>
        <PasswordField fresh label="New password" />
        {error && <Notice failed>{error}</Notice>}
        <footer><button type="button" onClick={onClose}>Cancel</button><button className="primary" disabled={busy}>Change password</button></footer>
      </form>
    </Dialog>
  )
}

/** Who you are signed in as, and whether your library is safe in the cloud. */
function Account({ onPassword }: { onPassword: () => void }) {
  const c = useCloud()
  if (!c.session) return (
    <section className="panel account" data-part={0}><h2>Account</h2>
      <div className="safe" data-state="local"><CloudOff size={22} /><div><strong>Only on this device</strong>
        <p>This copy isn't connected to a cloud account. Save a backup now and then.</p></div></div>
      <Link className="button" to="/settings"><Download size={18} /> Save a backup</Link></section>
  )
  const state = c.syncing ? 'saving' : c.error ? 'failed' : c.lastSync ? 'saved' : 'waiting'
  const Icon = state === 'failed' ? CloudAlert : state === 'saved' ? CloudCheck : Cloud
  return (
    <section className="panel account" data-part={0}><h2>Account</h2>
      <div className="safe" data-state={state}><Icon size={22} />
        <div role="status"><strong>{{ saving: 'Saving your library', failed: 'Not saved yet', saved: 'Your library is saved', waiting: 'Waiting to save' }[state]}</strong>
          <p>{state === 'failed' ? explain(c.error!) : c.lastSync ? `Last saved ${shortDay(c.lastSync)} at ${new Date(c.lastSync).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}` : 'This only takes a moment.'}</p></div>
        <button className="icon" aria-label="Save now" title="Save now" onClick={() => void syncNow()} disabled={c.syncing}><RefreshCw size={18} /></button></div>
      {c.noProfiles && <Notice failed>Your library is saved, but your profile isn't yet. Run 0002_profiles.sql in your Supabase project to turn on profiles and usernames.</Notice>}
      <dl className="account-rows">
        <div><Mail size={18} /><dt>Email</dt><dd title={c.session.user.email}>{c.session.user.email}</dd></div>
        <div><KeyRound size={18} /><dt>Password</dt><dd><button className="link" aria-label="Change password" onClick={onPassword}>Change</button></dd></div>
        <div><Download size={18} /><dt>Backup</dt><dd><Link to="/settings">Save a copy</Link></dd></div></dl>
      <button className="danger" onClick={() => dispatchEvent(new Event(LEAVE))}><LogOut size={18} /> Log out</button></section>
  )
}

const ICONS = [Award, Hourglass, Flame, Shapes, PenLine, Repeat]
const TYPE_ICONS: Record<MediaType, LucideIcon> = { movie: Clapperboard, series: MonitorPlay, tv: Tv, anime: Sparkles, manga: BookOpen, manhwa: BookText }

/** Changes a picture on the spot, with a way back. */
async function swapPicture(me: Me, kind: 'avatar' | 'banner', file?: File) {
  try {
    const src = file && await readPicture(file, kind === 'avatar' ? 512 : 1600), was = { src: me[kind], at: me[`${kind}At`] }
    const set = (v: string | undefined, at: number) => saveProfile(kind === 'avatar' ? { avatar: v, avatarAt: at } : { banner: v, bannerAt: at })
    await set(src, 50)
    toast(`${kind === 'avatar' ? 'Profile picture' : 'Banner'} ${src ? 'changed' : 'removed'}`, () => void set(was.src, was.at))
  } catch (e) { toastError(e) }
}
const PictureInput = ({ label, onFile }: { label: string; onFile: (f: File) => void }) => (
  <input type="file" accept="image/*" aria-label={label} title={label} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f) }} />
)

/** One line of the details card. Anything missing offers to be filled in. */
function Detail({ icon: Icon, label, children, onAdd }: { icon: LucideIcon; label: string; children?: ReactNode; onAdd?: () => void }) {
  return <div><dt><Icon size={18} /> {label}</dt><dd>{children || (onAdd ? <button className="link" aria-label={`Add ${label.toLowerCase()}`} onClick={onAdd}>Add</button> : <span className="muted">Not set</span>)}</dd></div>
}

export function Profile() {
  const me = useProfile(), items = useItems(), events = useEvents(), { session } = useCloud()
  const [open, setOpen] = useState<'edit' | 'password'>()
  const parts = useParts()
  if (!me || !items || !events) return <Loading />
  const now = Date.now(), { best } = streaks(events, now), edit = () => setOpen('edit')
  const known = new Map(items.map(i => [i.id, i]))
  const minutes = items.reduce((s, i) => s + unitsConsumed(i) * unitMinutes(i), 0)
  const reviews = items.filter(i => i.review.trim()).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 3)
  const taste = [...tasteProfile(items)].filter(([, w]) => w > 0).slice(0, 7)
  const recent = events.filter(e => known.has(e.itemId)).slice(0, 4)
  const since = Math.min(me.since ?? now, ...items.map(i => i.addedAt))
  const finished = items.filter(i => i.timesCompleted > 0).length
  const kinds = MEDIA_TYPES.map(type => { const all = items.filter(i => i.mediaType === type); return { type, all: all.length, done: all.filter(i => i.timesCompleted > 0).length } })
  const stats: [LucideIcon, string | number, string][] = [[LibraryBig, items.length, items.length === 1 ? 'Title' : 'Titles'], [BadgeCheck, finished, 'Finished'],
    [Hourglass, duration(minutes), 'Time spent'], [Flame, `${best} ${best === 1 ? 'day' : 'days'}`, 'Longest streak']]
  const { at, bar } = parts('Profile', ['Details', 'Library', 'Activity', !!reviews.length && 'Reviews'])
  return (
    <div className="whole" data-at={at}>
      <section className="me-card" aria-label="About you">
        {me.banner ? <div className="me-cover"><Banner src={me.banner} at={me.bannerAt} />
          <div className="cover-tools"><label className="button"><ImagePlus size={18} /> Change banner<PictureInput label="Change banner" onFile={f => void swapPicture(me, 'banner', f)} /></label>
            <button className="icon" aria-label="Remove banner" title="Remove banner" onClick={() => void swapPicture(me, 'banner')}><Trash2 size={18} /></button></div></div>
          : <label className="me-cover"><Banner /><PictureInput label="Add a banner image" onFile={f => void swapPicture(me, 'banner', f)} /></label>}
        <div className="me-body">
          <div className="me-photo"><Avatar profile={me} />
            <label className="button icon"><Camera size={18} /><PictureInput label="Change profile picture" onFile={f => void swapPicture(me, 'avatar', f)} /></label></div>
          <div><h1>{me.name || me.username || 'Your profile'}</h1>
            <p className="who">{me.username && <span><AtSign size={16} /> {me.username}</span>}{me.location && <span><MapPin size={16} /> {me.location}</span>}
              <span><CalendarDays size={16} /> Joined {new Date(since).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</span></p></div>
          <button onClick={edit}><Pencil size={16} /> Edit profile</button>
        </div>
        <dl className="stats">{stats.map(([Icon, n, label]) => <div key={label}><Icon size={22} /><dd>{n}</dd><dt>{label}</dt></div>)}</dl>
      </section>
      {bar}
      <div className="even">
        <section className="panel" data-part={0}><div className="heading"><div><h2>Personal details</h2><p className="muted small">Shown on your profile only.</p></div>
          <button aria-label="Edit personal details" onClick={edit}><Pencil size={16} /> Edit</button></div>
          <dl className="details">
            <Detail icon={CircleUserRound} label="Full name" onAdd={edit}>{me.name}</Detail>
            <Detail icon={AtSign} label="Username" onAdd={session ? edit : undefined}>{me.username}</Detail>
            <Detail icon={MapPin} label="Location" onAdd={edit}>{me.location}</Detail>
            <Detail icon={Languages} label="Languages" onAdd={edit}>{!!me.languages.length && <span className="tags">{me.languages.map(l => <span key={l}>{l}</span>)}</span>}</Detail>
            <Detail icon={Quote} label="About you" onAdd={edit}>{me.bio}</Detail>
          </dl></section>
        <section className="panel" data-part={1}><div className="heading"><div><h2>Your library</h2><p className="muted small">{items.length} {items.length === 1 ? 'title' : 'titles'}, {finished} finished</p></div>
          <Link className="button" to="/library">Manage</Link></div>
          <ul className="kinds">{kinds.map(k => { const Icon = TYPE_ICONS[k.type]
            return <li key={k.type}><span className="kind-icon" data-type={k.type}><Icon size={18} /></span><Link to={`/library?type=${k.type}`}>{TYPE_PLURAL[k.type]}</Link>
              <div><span>{k.all ? <><b>{k.done}</b> of {k.all} finished</> : 'None yet'}</span><Meter part={k.all ? k.done / k.all : 0} /></div></li> })}</ul></section>
      </div>
      <div className="trio">
        <section className="panel" data-part={1}><h2>Your taste</h2>
          {taste.length ? <ul className="taste">{taste.map(([g, w]) => <li key={g}><Link to={`/library?genre=${encodeURIComponent(g)}`}>{g}</Link><Meter part={w / taste[0][1]} /></li>)}</ul>
            : <p className="muted">Rate a few titles and your favourite genres will show here.</p>}</section>
        <section className="panel" data-part={2}><div className="heading"><h2>Lately</h2><Link to="/history">History</Link></div>
          {recent.length ? <ul className="agenda">{recent.map(e => { const i = known.get(e.itemId)!
            return <li key={e.id}><Link to={href(i)}><Poster meta={i} /><strong>{i.title}</strong><span>{eventLabel(e, i)}, {shortDay(e.at)}</span></Link></li> })}</ul>
            : <p className="muted">What you watch and read will be listed here.</p>}</section>
        <Account onPassword={() => setOpen('password')} />
      </div>
      <section className="panel" data-part={2}><h2>Milestones</h2>
        <ul className="milestones">{milestones(items, events, now).map((m, n) => { const done = m.now >= m.need, Icon = done ? BadgeCheck : ICONS[n]
          return <li key={m.name} data-done={done || undefined}><Icon size={22} /><strong>{m.name}</strong><span>{m.about}</span>
            <Meter part={Math.min(1, m.now / m.need)} /><span>{done ? 'Done' : `${m.now} of ${m.need}`}</span></li> })}</ul></section>
      {!!reviews.length && <section className="panel" data-part={3}><h2>In your words</h2>
        <ul className="reviews">{reviews.map(i => <li key={i.id}><Link to={href(i)} tabIndex={-1} aria-hidden="true"><Poster meta={i} /></Link>
          <div><Link to={href(i)}>{i.title}</Link>{i.rating && <span className="muted"> {i.rating}/10</span>}<p>{i.review}</p></div></li>)}</ul></section>}
      {open === 'edit' && <EditDialog me={me} onClose={() => setOpen(undefined)} />}
      {open === 'password' && <PasswordDialog onClose={() => setOpen(undefined)} />}
    </div>
  )
}
