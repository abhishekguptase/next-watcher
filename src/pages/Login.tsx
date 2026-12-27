import { AtSign, Eye, EyeOff, LoaderCircle, LockKeyhole, Mail, UserRound, type LucideIcon } from 'lucide-react'
import { useEffect, useState, type ComponentProps, type FormEvent, type ReactNode } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { AuthArt } from '../components/AuthArt'
import { Notice, toast, Wordmark } from '../components/ui'
import { cleanUsername, explain, logIn, remember, returnTo, setCloud, signUp, supabase, useCloud, usernameFree, usernameProblem } from '../lib/cloud'
import { useDebounced } from '../lib/hooks'
import { passwordStrength, STRENGTH } from '../lib/password'
import { getProfile, saveProfile } from '../lib/profile'

const GUEST = 'nexus.guest'
export const isGuest = () => !!localStorage.getItem(GUEST)
export const forgetGuest = () => localStorage.removeItem(GUEST)

/** An input with a small picture of what goes in it. */
const Field = ({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) => <span className="field"><Icon size={18} aria-hidden="true" />{children}</span>

/** A labelled input. What is wrong with it goes beside the label, so the form keeps its height. */
const Entry = ({ label, icon, error, ...input }: { label: string; icon: LucideIcon; error?: string; name: string } & ComponentProps<'input'>) => (
  <div className="entry-line"><label>{label}<Field icon={icon}><input required aria-invalid={!!error || undefined} aria-describedby={error && `${input.name}-error`} {...input} /></Field></label>
    {error && <span id={`${input.name}-error`} className="field-error say">{error}</span>}</div>
)

/** Says whether a username can be used as you type it. `mine` is the one you already have. */
export function UsernameField({ mine, initial = '', missing, error }: { mine?: string; initial?: string; missing?: string; /** Why saving a certain name failed; it goes away once the name changes. */ error?: { name: string; text: string } }) {
  const [value, setValue] = useState(initial)
  const name = cleanUsername(value), wanted = useDebounced(name, 400)
  const [known, setKnown] = useState<{ name: string; free?: boolean }>()
  useEffect(() => {
    if (!wanted || wanted === mine || usernameProblem(wanted)) return
    let live = true
    usernameFree(wanted).then(free => live && setKnown({ name: wanted, free }), () => {})
    return () => { live = false }
  }, [wanted, mine])
  const bad = value && usernameProblem(name), checked = known?.name === name ? known.free : undefined
  const problem = (error?.name === name ? error.text : undefined) ?? (bad || (checked === false && name !== mine ? 'That username is taken.' : undefined)) ?? (value ? undefined : missing)
  return (
    <div className="entry-line"><label>Username<Field icon={AtSign}><input name="username" placeholder="sam.reads" required value={value} onChange={e => setValue(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false}
      maxLength={21} aria-invalid={!!problem || undefined} aria-describedby="username-hint" /></Field></label>
      <span id="username-hint" className={problem ? 'field-error' : 'hint muted'} aria-live="polite">{problem
        ?? (name && name === mine ? 'This is your username' : checked ? `${name} is available` : '3 to 20 characters')}</span></div>
  )
}

export function PasswordField({ fresh, label = 'Password', error }: { fresh?: boolean; label?: string; error?: string }) {
  const [visible, setVisible] = useState(false)
  const [level, setLevel] = useState<number>() // unknown until something is typed
  return (
    <div className="password entry-line">
      <label>{label}<Field icon={LockKeyhole}><input name="password" placeholder={fresh ? 'At least 8 characters' : 'Your password'} type={visible ? 'text' : 'password'} required minLength={fresh ? 8 : undefined}
        aria-invalid={!!error || undefined} aria-describedby="password-says" onChange={fresh ? e => setLevel(e.target.value ? passwordStrength(e.target.value) : undefined) : undefined} autoComplete={fresh ? 'new-password' : 'current-password'} /></Field></label>
      <button type="button" className="icon" aria-pressed={visible} aria-label="Show password" onClick={() => setVisible(!visible)}>
        {visible ? <EyeOff size={18} /> : <Eye size={18} />}</button>
      <span id="password-says" className={error ? 'field-error say' : 'strength say'} aria-live="polite" data-strength={level}>
        {error ?? (level !== undefined && <><i aria-hidden="true" />{STRENGTH[level]}</>)}</span></div>
  )
}

/** The browser decides what is wrong, by the same rules as ever; these are the words for it. */
const wrong = ({ name, validity: v }: HTMLInputElement) => v.valueMissing
  ? { who: 'Enter your username or email', name: 'Enter your name', username: 'Choose a username', email: 'Enter your email', password: 'Enter a password' }[name]
  : name === 'email' ? 'Check this address' : name === 'password' ? 'Use at least 8 characters' : undefined

const TITLE = { in: 'Welcome back', up: 'Create your account', reset: 'Reset your password', recover: 'Choose a new password' }
const ABOUT = { in: 'Log in to pick up where you left off.', up: 'Your library, safe on every device.',
  reset: "Tell us your email and we'll send you a link.", recover: 'Then you can carry on where you were.' }

export function Login() {
  const c = useCloud()
  const nav = useNavigate(), from = (useLocation().state as { from?: string } | null)?.from ?? '/'
  const [chosen, setMode] = useState<'in' | 'up' | 'reset'>('in')
  const mode = c.recovering ? 'recover' : chosen
  const [message, setMessage] = useState<{ text: string; failed?: boolean }>()
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState<Record<string, string | undefined>>({})
  if (c.session && !c.recovering && !busy) return <Navigate to={from} replace />
  const go = (m: typeof chosen) => { setMode(m); setMessage(undefined); setErrors({}) }

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget), get = (k: string) => String(f.get(k) ?? '')
    const password = get('password')
    setBusy(true); setMessage(undefined); setErrors({})
    try {
      if (mode === 'recover') {
        const { error } = await supabase!.auth.updateUser({ password })
        if (error) throw new Error(explain(error.message))
        setCloud({ recovering: false }); toast('Password changed')
      } else if (mode === 'reset') {
        const { error } = await supabase!.auth.resetPasswordForEmail(get('email').trim(), { redirectTo: returnTo() })
        if (error) throw new Error(explain(error.message))
        setMessage({ text: 'If that address has an account, a reset link is on its way. Open it in this browser.' })
      } else if (mode === 'up') {
        const username = cleanUsername(get('username')), problem = usernameProblem(username), name = get('name').trim()
        if (problem) throw new Error(`Username: ${problem}`)
        if (await usernameFree(username) === false) throw new Error('That username is taken. Try another.')
        remember(true)
        const confirm = await signUp({ email: get('email').trim(), password, username, name })
        if (name && !(await getProfile()).name) await saveProfile({ name })
        if (confirm) { setMode('in'); setMessage({ text: 'Almost there. Open the link in the email we sent you, then log in.' }) }
      } else { remember(f.has('remember')); await logIn(get('who'), password) }
    } catch (err) { setMessage({ text: explain((err as Error).message), failed: true }) }
    setBusy(false)
  }

  const invalid = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault() // our words in place of the browser's bubble
    const input = e.target as HTMLInputElement
    if (input === e.currentTarget.querySelector(':invalid')) input.focus()
    setErrors(was => ({ ...was, [input.name]: wrong(input) ?? input.validationMessage }))
  }

  const fine = matchMedia('(pointer: fine)').matches
  return (
    <main className="login" tabIndex={-1}>
      <AuthArt />
      <div className="login-form"><div className="login-box">
        <div className="login-top"><div className="login-brand"><img src="./icon.svg" alt="" /> <Wordmark /></div>
          {supabase && mode !== 'recover' && <div className="login-tabs" role="tablist" aria-label="Log in or sign up">
            <button type="button" role="tab" aria-selected={mode !== 'up'} onClick={() => go('in')}>Log in</button>
            <button type="button" role="tab" aria-selected={mode === 'up'} onClick={() => go('up')}>Sign up</button></div>}</div>
        <header><h1>{supabase ? TITLE[mode] : 'Welcome'}</h1>
          {message ? <Notice failed={message.failed}>{message.text}</Notice> : <p className="muted">{supabase ? ABOUT[mode] : "This copy of Next Watcher isn't connected to a cloud account, so your library stays on this device. The README explains how to connect it."}</p>}</header>
        {supabase && <form className="stack" onSubmit={submit} onInvalidCapture={invalid} key={mode}
          onInput={e => { const { name } = e.target as HTMLInputElement; if (errors[name]) setErrors({ ...errors, [name]: undefined }) }}>
          {mode === 'in' && <Entry label="Username or email" icon={UserRound} error={errors.who} name="who" placeholder="sam.reads or you@example.com" autoFocus={fine} autoComplete="username" autoCapitalize="none" spellCheck={false} />}
          {mode === 'up' && <div className="login-pair"><Entry label="Your name" icon={UserRound} error={errors.name} name="name" placeholder="Sam Rivera" autoFocus={fine} maxLength={60} autoComplete="name" /><UsernameField missing={errors.username} /></div>}
          {(mode === 'up' || mode === 'reset') && <Entry label="Email" icon={Mail} error={errors.email} name="email" type="email" placeholder="you@example.com" autoFocus={fine && mode === 'reset'} autoComplete="email" />}
          {mode !== 'reset' && <PasswordField fresh={mode !== 'in'} label={mode === 'recover' ? 'New password' : 'Password'} error={errors.password} />}
          {mode === 'in' && <div className="login-keep"><label className="check"><input type="checkbox" name="remember" defaultChecked />Remember me</label>
            <button type="button" className="link" onClick={() => go('reset')}>Forgot your password?</button></div>}
          <div className="login-go">
            {mode === 'in' && <span className="muted">New to Next Watcher? <button type="button" className="link" onClick={() => go('up')}>Sign up</button></span>}
            {mode === 'up' && <span className="muted">Have an account? <button type="button" className="link" onClick={() => go('in')}>Log in</button></span>}
            {mode === 'reset' && <button type="button" className="link" onClick={() => go('in')}>Back to log in</button>}
            <button className="primary" disabled={busy} aria-busy={busy}>{busy && <LoaderCircle className="turning" size={20} aria-hidden="true" />}
              {{ in: busy ? 'Logging in' : 'Log in', up: busy ? 'Creating account' : 'Create account', reset: busy ? 'Sending link' : 'Send reset link', recover: busy ? 'Changing password' : 'Change password' }[mode]}</button></div>
        </form>}
        {mode !== 'recover' && <div className="login-other">
          <button type="button" className="link" onClick={() => { localStorage.setItem(GUEST, '1'); nav('/') }}>Use without an account</button></div>}
      </div></div>
    </main>
  )
}
