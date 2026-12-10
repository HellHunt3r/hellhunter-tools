import { describe, expect, it } from 'vitest'
import { generateIds, MAX_COUNT, ulid, uuid4, uuid7 } from './ids'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-([0-9a-f])[0-9a-f]{3}-([0-9a-f])[0-9a-f]{3}-[0-9a-f]{12}$/
const ones = (length: number) => new Uint8Array(length).fill(0xff)
const zeros = (length: number) => new Uint8Array(length)

describe('uuid4', () => {
  it('sets version 4 and the RFC variant, whatever the random bytes are', () => {
    for (const random of [ones, zeros]) {
      const match = UUID.exec(uuid4(random))
      expect(match?.[1]).toBe('4')
      expect(['8', '9', 'a', 'b']).toContain(match?.[2])
    }
  })

  it('does not repeat', () => {
    expect(new Set(Array.from({ length: 1000 }, () => uuid4())).size).toBe(1000)
  })
})

describe('uuid7', () => {
  it('starts with the time in milliseconds and sets version 7', () => {
    const id = uuid7(0x0123456789ab, ones)
    expect(id.startsWith('01234567-89ab-7')).toBe(true)
    expect(UUID.exec(id)?.[2]).toBe('b')
  })

  it('sorts by time', () => {
    expect(uuid7(1000) < uuid7(2000)).toBe(true)
  })
})

describe('ulid', () => {
  it('matches the examples of the ULID spec for the time part', () => {
    // 1469918176385 is the timestamp the spec encodes as 01ARYZ6S41.
    expect(ulid(1469918176385, zeros)).toBe('01ARYZ6S410000000000000000')
  })

  it('is 26 characters, all ones at the largest time and random value', () => {
    expect(ulid(2 ** 48 - 1, ones)).toBe('7ZZZZZZZZZZZZZZZZZZZZZZZZZ')
  })
})

describe('generateIds', () => {
  it('keeps the count between 1 and the maximum', () => {
    expect(generateIds('uuid4', 0)).toHaveLength(1)
    expect(generateIds('ulid', 5)).toHaveLength(5)
    expect(generateIds('uuid7', 1e9)).toHaveLength(MAX_COUNT)
    expect(generateIds('uuid4', Number.NaN)).toHaveLength(1)
  })
})
