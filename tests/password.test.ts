import { expect, test } from 'vitest'
import { passwordStrength, STRENGTH } from '../src/lib/password'

test.each([
  ['', 'Too short'], ['Ab1!xyz', 'Too short'], ['aaaaaaaaaaaaaaaaaa', 'Weak'], ['Password123!', 'Weak'], ['sunflower', 'Weak'],
  ['correct horse', 'Fair'], ['Tr4vel-ok', 'Fair'], ['Tr4vel-light-ok', 'Strong'], ['correct horse battery', 'Strong'],
])('%s is %s', (word, said) => expect(STRENGTH[passwordStrength(word)]).toBe(said))
