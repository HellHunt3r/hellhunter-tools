import { describe, expect, it } from 'vitest'
import { beginning, LARGE, size } from './bigtext'

describe('beginning', () => {
  it('leaves a text of ordinary size whole', () => {
    expect(beginning('a\nb')).toBe('a\nb')
    expect(beginning('x'.repeat(LARGE))).toHaveLength(LARGE)
  })

  it('cuts a large text at the end of a line', () => {
    const text = `${'line\n'.repeat(LARGE / 5)}last`
    const shown = beginning(text)
    expect(shown.length).toBeLessThanOrEqual(100_000)
    expect(shown.endsWith('line')).toBe(true)
    expect(beginning('x'.repeat(LARGE + 1))).toHaveLength(100_000)
  })
})

describe('size', () => {
  it('names the size in kB or MB', () => {
    expect(size('x'.repeat(512_000))).toBe('512 kB')
    expect(size('x'.repeat(3_200_000), 'point')).toBe('3.2 MB')
    expect(size('x'.repeat(3_200_000), 'comma')).toBe('3,2 MB')
  })
})
