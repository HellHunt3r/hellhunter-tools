import { describe, expect, it } from 'vitest'
import { fixed, grouped, localMark } from './notation'

describe('notation', () => {
  it('takes the notation of the language it runs in', () => {
    const decimal = new Intl.NumberFormat().format(1.5)
    expect(localMark()).toBe(decimal === '1,5' ? 'comma' : 'point')
  })

  it('sets thousands apart with the sign of the notation', () => {
    expect(grouped(999, 'point')).toBe('999')
    expect(grouped(1000, 'point')).toBe('1,000')
    expect(grouped(16_777_216, 'comma')).toBe('16.777.216')
    expect(grouped(1n << 64n, 'point')).toBe('18,446,744,073,709,551,616')
    expect(grouped(1n << 64n, 'comma')).toBe('18.446.744.073.709.551.616')
    expect(grouped(-1234, 'comma')).toBe('-1.234')
  })

  it('writes decimal places with the mark of the notation', () => {
    expect(fixed(1.46, 1, 'point')).toBe('1.5')
    expect(fixed(1.46, 1, 'comma')).toBe('1,5')
    expect(fixed(50, 0, 'comma')).toBe('50')
  })
})
