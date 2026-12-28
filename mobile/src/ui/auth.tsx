import { AtSign, Eye, EyeOff, LockKeyhole } from '@/ui/icons'
import { useEffect, useState } from 'react'
import { cleanUsername, usernameFree, usernameProblem } from '@lib/cloud'
import { useDebounced } from '@lib/hooks'
import { passwordStrength, STRENGTH } from '@lib/password'
import { Field, IconBtn } from './base'

/** Says whether a username can be used as you type it. `mine` is the one you already have. */
export function UsernameField({ value, onChange, mine, error }: { value: string; onChange: (s: string) => void; mine?: string; error?: string }) {
  const name = cleanUsername(value), wanted = useDebounced(name, 400), [known, setKnown] = useState<{ name: string; free?: boolean }>()
  useEffect(() => {
    if (!wanted || wanted === mine || usernameProblem(wanted)) return
    let live = true
    usernameFree(wanted).then(free => live && setKnown({ name: wanted, free }), () => {})
    return () => { live = false }
  }, [wanted, mine])
  const checked = known?.name === name ? known.free : undefined, problem = error ?? (value ? usernameProblem(name) : undefined) ?? (checked === false && name !== mine ? 'That username is taken.' : undefined)
  return <Field label="Username" icon={AtSign} value={value} onChangeText={onChange} autoCapitalize="none" autoCorrect={false} autoComplete="username-new" maxLength={21} error={problem} hint={name && name === mine ? 'This is your username' : checked ? `${name} is available` : '3 to 20 characters'} />
}

export function PasswordField({ value, onChange, fresh, label = 'Password', error, onDone }: { value: string; onChange: (s: string) => void; fresh?: boolean; label?: string; error?: string; onDone?: () => void }) {
  const [visible, setVisible] = useState(false)
  return <Field label={label} icon={LockKeyhole} value={value} onChangeText={onChange} secureTextEntry={!visible} autoCapitalize="none" autoCorrect={false} autoComplete={fresh ? 'new-password' : 'current-password'} returnKeyType="done" onSubmitEditing={onDone}
    error={error} hint={fresh ? value ? STRENGTH[passwordStrength(value)] : 'At least 8 characters' : undefined} right={<IconBtn icon={visible ? EyeOff : Eye} label="Show password" tone="muted" selected={visible} onPress={() => setVisible(!visible)} />} />
}
