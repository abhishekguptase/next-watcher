import { describe, expect, it } from 'vitest'
import { dominant, palette } from '../src/lib/tint'

const fill = (...runs: [number, [number, number, number]][]) => runs.flatMap(([n, c]) => Array.from({ length: n }, () => [...c, 255]).flat())

describe('the colour a title takes from its poster', () => {
  it('picks the hue that covers the most, not the background grey', () => {
    const blue = dominant(fill([600, [40, 40, 40]], [250, [30, 90, 200]], [80, [220, 40, 30]]))!
    expect(blue.hue).toBeGreaterThan(240); expect(blue.hue).toBeLessThan(280)
  })
  it('averages reds that straddle 0 degrees', () => {
    const { hue } = dominant(fill([400, [200, 30, 60]], [100, [210, 30, 70]]))!
    expect(hue < 40 || hue > 340).toBe(true)
  })
  it('finds nothing in a black-and-white poster', () => {
    expect(dominant(fill([500, [20, 20, 20]], [500, [230, 230, 230]]))).toBeUndefined()
  })
  it('puts warm posters on one ground and cool ones on the other', () => {
    const hue = (n: number) => (palette({ hue: n }) as Record<string, string>)['--hue']
    expect([0, 25, 100, 350].map(hue)).toEqual(Array(4).fill('var(--warm-hue)'))
    expect([145, 220, 300].map(hue)).toEqual(Array(3).fill('var(--cool-hue)'))
  })
})
