export const STRENGTH = ['Too short', 'Weak', 'Fair', 'Strong']

/** 0 to 3, an index into STRENGTH. Advice only: 8 characters is the one rule. Length counts most, then variety. */
export function passwordStrength(s: string) {
  if (s.length < 8) return 0
  if (new Set(s.toLowerCase()).size < 5 || /^(passw|qwert|12345|abcde|letmein|iloveyou)/i.test(s)) return 1
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z\d]/].filter(r => r.test(s)).length
  return Math.min(3, 1 + Number(s.length >= 12) + Number(s.length >= 16) + Number(kinds >= 3))
}
