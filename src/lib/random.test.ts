import { describe, expect, it } from 'vitest'
import { lines, pick, randomBelow, randomInt, randomInts, shuffle, type RandomBytes } from './random'

/** A random source that gives the listed draws in turn, then zeros. */
function draws(...fills: number[]): RandomBytes & { calls: number } {
  const source = ((length: number) => new Uint8Array(length).fill(fills[source.calls++] ?? 0)) as RandomBytes & {
    calls: number
  }
  source.calls = 0
  return source
}

describe('randomBelow', () => {
  it('throws away a draw from the uneven rest and draws again', () => {
    // 2^53 leaves a rest of 2 when divided by 3, so the two highest draws
    // would favour 0 and 1. All bits set is the highest draw.
    const source = draws(0xff, 0)
    expect(randomBelow(3, source)).toBe(0)
    expect(source.calls).toBe(2)
  })

  it('keeps every draw when the size divides 2^53', () => {
    const source = draws(0xff)
    expect(randomBelow(256, source)).toBe(255)
    expect(source.calls).toBe(1)
  })

  it('reaches the whole range and nothing outside', () => {
    expect(randomBelow(2 ** 53, draws(0xff))).toBe(2 ** 53 - 1)
    expect(randomBelow(1)).toBe(0)
    const seen = new Set(Array.from({ length: 500 }, () => randomBelow(6)))
    expect([...seen].sort()).toEqual([0, 1, 2, 3, 4, 5])
  })

  it('gives each result about equally often', () => {
    const counts = [0, 0, 0]
    for (let i = 0; i < 30000; i++) counts[randomBelow(3)]++
    // 10000 expected each; 600 is more than six standard deviations.
    for (const count of counts) expect(Math.abs(count - 10000)).toBeLessThan(600)
  })

  it('refuses a size that is not a whole number from 1 to 2^53', () => {
    for (const size of [0, -1, 1.5, 2 ** 53 + 2, Number.NaN]) expect(() => randomBelow(size)).toThrow(RangeError)
  })
})

describe('randomInt', () => {
  it('includes both ends', () => {
    expect(randomInt(-5, 5, draws(0))).toBe(-5)
    expect(randomInt(10, 10)).toBe(10)
    const seen = new Set(Array.from({ length: 200 }, () => randomInt(1, 2)))
    expect(seen).toEqual(new Set([1, 2]))
  })

  it('refuses a range that is backwards, not whole or too large', () => {
    expect(() => randomInt(2, 1)).toThrow(RangeError)
    expect(() => randomInt(0.5, 3)).toThrow(RangeError)
    expect(() => randomInt(-Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER)).toThrow(RangeError)
  })
})

describe('shuffle', () => {
  it('keeps every item and leaves the input alone', () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8]
    const out = shuffle(input)
    expect(input).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect([...out].sort()).toEqual(input)
  })

  it('gives each of the six orders of three items about equally often', () => {
    const counts = new Map<string, number>()
    for (let i = 0; i < 12000; i++) {
      const order = shuffle(['a', 'b', 'c']).join('')
      counts.set(order, (counts.get(order) ?? 0) + 1)
    }
    expect(counts.size).toBe(6)
    for (const count of counts.values()) expect(Math.abs(count - 2000)).toBeLessThan(300)
  })
})

describe('pick', () => {
  it('draws no item twice without repeats, and at most all of them', () => {
    const items = ['a', 'b', 'c', 'd']
    expect(new Set(pick(items, 3)).size).toBe(3)
    expect(pick(items, 10).sort()).toEqual(items)
  })

  it('draws as many as asked with repeats', () => {
    const out = pick(['a', 'b'], 20, true)
    expect(out).toHaveLength(20)
    for (const item of out) expect(['a', 'b']).toContain(item)
  })

  it('gives nothing for an empty list or a count below one', () => {
    expect(pick([], 3)).toEqual([])
    expect(pick(['a'], 0)).toEqual([])
  })
})

describe('randomInts', () => {
  it('stays in the range', () => {
    for (const n of randomInts(1, 6, 200)) expect(n >= 1 && n <= 6).toBe(true)
  })

  it('gives different numbers without repeats, from a small or a huge range', () => {
    expect(randomInts(1, 10, 10, false).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(randomInts(1, 5, 50, false)).toHaveLength(5)
    const huge = randomInts(0, Number.MAX_SAFE_INTEGER, 100, false)
    expect(new Set(huge).size).toBe(100)
  })
})

describe('lines', () => {
  it('drops empty lines and the spaces around an entry', () => {
    expect(lines(' a \n\n  \r\nb c\n')).toEqual(['a', 'b c'])
  })
})
