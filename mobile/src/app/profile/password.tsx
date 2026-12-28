import { router } from 'expo-router'
import { useState } from 'react'
import { explain, supabase } from '@lib/cloud'
import { PasswordField } from '@/ui/auth'
import { Btn, Page } from '@/ui/base'
import { toast } from '@/ui/host'

export default function Password() {
  const [password, setPassword] = useState(''), [error, setError] = useState<string>(), [busy, setBusy] = useState(false)
  const save = async () => {
    if (password.length < 8) return setError('Use at least 8 characters')
    setBusy(true)
    const { error } = await supabase!.auth.updateUser({ password })
    setBusy(false)
    if (error) return setError(explain(error.message))
    toast('Password changed'); router.back()
  }
  return <Page close title="Change password" footer={<Btn wide primary label="Change password" disabled={!password} busy={busy} onPress={() => void save()} />}><PasswordField fresh label="New password" value={password} error={error} onChange={v => { setPassword(v); setError(undefined) }} onDone={() => void save()} /></Page>
}
