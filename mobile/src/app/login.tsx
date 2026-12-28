import { Image } from 'expo-image'
import { StatusBar } from 'expo-status-bar'
import { Mail, UserRound, X } from '@/ui/icons'
import { useEffect, useState } from 'react'
import { KeyboardAvoidingView, Pressable, ScrollView, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { cleanUsername, explain, logIn, returnTo, setCloud, signUp, supabase, useCloud, usernameFree, usernameProblem } from '@lib/cloud'
import { getProfile, saveProfile } from '@lib/profile'
import { saveSettings } from '@lib/settings'
import { useColors, useSkin } from '@/theme'
import { Deck } from '@/ui/art'
import { PasswordField, UsernameField } from '@/ui/auth'
import { Btn, Field, IconBtn, Link, Notice, T } from '@/ui/base'
import { toast } from '@/ui/host'
import { Change, Rise } from '@/ui/motion'

const TITLE = { in: '', up: '', reset: 'Reset your password', recover: 'Choose a new password' }

/** `onClose` when it was opened from inside the app, by someone already using it without an account. */
export function Auth({ onClose }: { onClose?: () => void }) {
  const cloud = useCloud(), c = useColors(), skin = useSkin(), { top, bottom } = useSafeAreaInsets(), { width } = useWindowDimensions(), [room, setRoom] = useState(0), card = Math.min(width * .24, (room - top) / 1.75)
  const [chosen, setMode] = useState<'in' | 'up' | 'reset'>('in'), mode = cloud.recovering ? 'recover' : chosen
  const [f, setF] = useState({ who: '', name: '', username: '', email: '', password: '' }), [errors, setErrors] = useState<Partial<typeof f>>({}), [message, setMessage] = useState<{ text: string; failed?: boolean }>(), [busy, setBusy] = useState(false)
  useEffect(() => { if (cloud.session && !cloud.recovering) onClose?.() }, [cloud.session, cloud.recovering])
  const set = (k: keyof typeof f) => (v: string) => { setF(s => ({ ...s, [k]: v })); setErrors(e => ({ ...e, [k]: undefined })) }
  const go = (m: typeof chosen) => { setMode(m); setMessage(undefined); setErrors({}) }

  const submit = async () => {
    const email = f.email.trim(), username = cleanUsername(f.username), name = f.name.trim(), wrong: Partial<typeof f> = {}
    if (mode === 'in' && !f.who.trim()) wrong.who = 'Enter your username or email'
    if (mode === 'up' && !name) wrong.name = 'Enter your name'
    if (mode === 'up' && usernameProblem(username)) wrong.username = username ? usernameProblem(username) : 'Choose a username'
    if ((mode === 'up' || mode === 'reset') && !/^\S+@\S+\.\S+$/.test(email)) wrong.email = email ? 'Check this address' : 'Enter your email'
    if (mode !== 'reset' && !f.password) wrong.password = 'Enter a password'
    else if ((mode === 'up' || mode === 'recover') && f.password.length < 8) wrong.password = 'Use at least 8 characters'
    setErrors(wrong)
    if (Object.keys(wrong).length) return
    setBusy(true); setMessage(undefined)
    try {
      if (mode === 'recover') {
        const { error } = await supabase!.auth.updateUser({ password: f.password })
        if (error) throw new Error(error.message)
        setCloud({ recovering: false }); toast('Password changed')
      } else if (mode === 'reset') {
        const { error } = await supabase!.auth.resetPasswordForEmail(email, { redirectTo: returnTo() })
        if (error) throw new Error(error.message)
        setMessage({ text: 'If that address has an account, a reset link is on its way. Open it on this phone.' })
      } else if (mode === 'up') {
        if (await usernameFree(username) === false) throw new Error('That username is taken. Try another.')
        const confirm = await signUp({ email, password: f.password, username, name })
        if (!(await getProfile()).name) await saveProfile({ name })
        if (confirm) { setMode('in'); setMessage({ text: 'Almost there. Open the link in the email we sent you, then log in.' }) }
      } else await logIn(f.who, f.password)
    } catch (e) { setMessage({ text: explain((e as Error).message), failed: true }) }
    setBusy(false)
  }
  const label = { in: busy ? 'Welcome back…' : 'Log in', up: busy ? 'Creating your account…' : 'Create account', reset: busy ? 'Sending link…' : 'Send reset link', recover: busy ? 'Changing password…' : 'Change password' }[mode]
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: c.surface }}><StatusBar style="light" />
      <ScrollView keyboardShouldPersistTaps="handled" bounces={false} contentContainerStyle={{ flexGrow: 1, backgroundImage: 'linear-gradient(165deg, #3c6df0, #16337f)' }}>
        <View onLayout={e => setRoom(e.nativeEvent.layout.height)} style={{ flex: 1, minHeight: top + 70 }}>
          {onClose && <View style={{ position: 'absolute', zIndex: 1, right: 14, top: top + 8 }}><IconBtn icon={X} label="Close" filled="surface" onPress={onClose} /></View>}
          {card > 44 && <View style={{ position: 'absolute', left: 0, right: 0, bottom: -18, alignItems: 'center' }}><Deck width={card} /></View>}</View>
        <Rise style={{ backgroundColor: c.surface, borderTopLeftRadius: skin.r(34), borderTopRightRadius: skin.r(34), paddingHorizontal: 24, paddingTop: 26, paddingBottom: bottom + 22, gap: 20 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Image source={require('../../assets/icon.png')} style={{ width: 42, height: 42, borderRadius: skin.r(12) }} /><T as="big">Next <T as="big" tone="accent">Watcher</T></T></View>
        {supabase && mode !== 'recover' && <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: c.btn, borderRadius: skin.pill(50), padding: 4 }}>{([['in', 'Log in'], ['up', 'Sign up']] as const).map(([m, l]) => { const on = (mode === 'up') === (m === 'up')
          return <Pressable key={m} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => go(m)} style={{ flex: 1, height: 42, borderRadius: skin.pill(42), alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.surface : 'transparent' }}><T as="label" weight={600} tone={on ? 'ink' : 'muted'}>{l}</T></Pressable> })}</View>}
        {(mode === 'reset' || mode === 'recover' || !supabase) && <T as="big">{supabase ? TITLE[mode] : 'Welcome'}</T>}{message && <Notice {...message} />}
        {supabase && <Change id={mode}><View style={{ gap: 14 }}>
          {mode === 'in' && <Field label="Username or email" icon={UserRound} value={f.who} onChangeText={set('who')} error={errors.who} autoCapitalize="none" autoCorrect={false} autoComplete="username" />}
          {mode === 'up' && <><Field label="Your name" icon={UserRound} value={f.name} onChangeText={set('name')} error={errors.name} maxLength={60} autoComplete="name" /><UsernameField value={f.username} onChange={set('username')} error={errors.username} /></>}
          {(mode === 'up' || mode === 'reset') && <Field label="Email" icon={Mail} value={f.email} onChangeText={set('email')} error={errors.email} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" />}
          {mode !== 'reset' && <PasswordField fresh={mode !== 'in'} label={mode === 'recover' ? 'New password' : 'Password'} value={f.password} onChange={set('password')} error={errors.password} onDone={() => void submit()} />}
          {mode === 'in' && <View style={{ alignItems: 'flex-end' }}><Link label="Forgot your password?" onPress={() => go('reset')} /></View>}
          <Btn primary wide label={label} disabled={busy} onPress={() => void submit()} style={{ marginTop: 6 }} />
          {mode === 'reset' && <View style={{ alignItems: 'center' }}><Link label="Back to log in" onPress={() => go('in')} /></View>}
        </View></Change>}
        {mode !== 'recover' && !onClose && <View style={{ alignItems: 'center', paddingTop: 4 }}><Link label="Use without an account" onPress={() => saveSettings({ guest: true })} /></View>}
        </Rise>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

export default function Login() { return <Auth /> }
