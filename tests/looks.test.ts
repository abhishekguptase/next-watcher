import { expect, it } from 'vitest'
import { knownLooks, PLAIN } from '../src/lib/looks'

it('keeps choices that exist and replaces the rest', () => {
  expect(knownLooks({})).toEqual(PLAIN)
  expect(knownLooks({ look: 'glass', palette: 'gone', hue: 900, font: 'lora' })).toEqual({ ...PLAIN, look: 'glass', font: 'lora' })
  expect(knownLooks({ font: 'instrument' }).font).toBe('inter') // the first default, since replaced
  expect(knownLooks({ palette: 'own', hue: 0 })).toEqual({ ...PLAIN, palette: 'own', hue: 0 })
})
