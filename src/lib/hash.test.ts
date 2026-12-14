import { describe, expect, it } from 'vitest'
import { bytesToHex, utf8Encode } from './encoding'
import {
  algorithmOf,
  ALGORITHMS,
  cleanExpected,
  compareExpected,
  createHasher,
  formatBytes,
  hashAll,
  hashBlob,
  hashBytes,
} from './hash'

/** The platform's own implementation (Web Crypto), as the reference. */
const NAMES = { sha1: 'SHA-1', sha256: 'SHA-256', sha384: 'SHA-384', sha512: 'SHA-512' }
const reference = async (algorithm: keyof typeof NAMES, bytes: Uint8Array<ArrayBuffer>) =>
  bytesToHex(new Uint8Array(await crypto.subtle.digest(NAMES[algorithm], bytes)))

const ABC = {
  sha1: 'a9993e364706816aba3e25717850c26c9cd0d89d',
  sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  sha384: 'cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7',
  sha512:
    'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f',
}

describe('the hashes', () => {
  it('give the published values for "abc" and for nothing', () => {
    expect(hashAll(utf8Encode('abc'))).toEqual(ABC)
    expect(hashBytes('sha256', new Uint8Array(0))).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')
  })

  it('have the length the list says', () => {
    for (const a of ALGORITHMS) expect(hashBytes(a.id, new Uint8Array(1))).toHaveLength(a.hexLength)
  })

  it('agree with the reference for random data of awkward sizes', async () => {
    for (const size of [1, 55, 56, 63, 64, 65, 111, 112, 127, 128, 129, 1000, 70_001]) {
      const bytes = new Uint8Array(size)
      for (let i = 0; i < size; i += 65_536) crypto.getRandomValues(bytes.subarray(i, i + 65_536))
      for (const a of ALGORITHMS) expect(hashBytes(a.id, bytes)).toBe(await reference(a.id, bytes))
    }
  })

  it('give the same result when the data comes in uneven pieces', async () => {
    const bytes = crypto.getRandomValues(new Uint8Array(50_000))
    for (const a of ALGORITHMS) {
      const hasher = createHasher(a.id)
      let at = 0
      for (const step of [1, 63, 64, 65, 1000, 7, 20_000, 99_999]) {
        hasher.update(bytes.subarray(at, at + step))
        at += step
      }
      expect(hasher.digest()).toBe(await reference(a.id, bytes))
    }
  })
})

describe('hashBlob', () => {
  it('hashes a file piece by piece and reports how far it is', async () => {
    const bytes = crypto.getRandomValues(new Uint8Array(10_000))
    const progress: number[] = []
    const hex = await hashBlob(new Blob([bytes]), 'sha256', (done) => progress.push(done), 4096)
    expect(hex).toBe(await reference('sha256', bytes))
    expect(progress).toEqual([4096, 8192, 10_000])
  })

  it('hashes an empty file', async () => {
    expect(await hashBlob(new Blob([]), 'sha1')).toBe('da39a3ee5e6b4b0d3255bfef95601890afd80709')
  })
})

describe('the expected value', () => {
  it('is cleaned of prefix, case, and the file name sha256sum prints', () => {
    expect(cleanExpected(`  ${ABC.sha256.toUpperCase()}  `)).toBe(ABC.sha256)
    expect(cleanExpected(`sha256:${ABC.sha256}`)).toBe(ABC.sha256)
    expect(cleanExpected(`SHA-256 = ${ABC.sha256}`)).toBe(ABC.sha256)
    expect(cleanExpected(`${ABC.sha256}  ubuntu.iso`)).toBe(ABC.sha256)
    expect(cleanExpected(`${ABC.sha256} *ubuntu.iso`)).toBe(ABC.sha256)
  })

  it('tells the algorithm from the length', () => {
    for (const a of ALGORITHMS) expect(algorithmOf(ABC[a.id])).toBe(a.id)
    expect(algorithmOf('abc123')).toBeNull()
    expect(algorithmOf('z'.repeat(64))).toBeNull()
  })

  it('matches, whatever the case', () => {
    expect(compareExpected(ABC.sha512.toUpperCase(), ABC)).toEqual({ state: 'match', algorithm: 'sha512' })
  })

  it('says where a different value first differs', () => {
    const wrong = ABC.sha256.slice(0, 10) + (ABC.sha256[10] === '0' ? '1' : '0') + ABC.sha256.slice(11)
    expect(compareExpected(wrong, ABC)).toEqual({ state: 'different', algorithm: 'sha256', position: 11 })
  })

  it('waits when that algorithm was not computed', () => {
    expect(compareExpected(ABC.sha1, { sha256: ABC.sha256 })).toEqual({ state: 'waiting', algorithm: 'sha1' })
  })

  it('explains a value that cannot be a checksum', () => {
    expect(compareExpected('  ', ABC)).toEqual({ state: 'empty' })
    expect(compareExpected('hello!', ABC)).toMatchObject({ state: 'notAHash' })
    const short = compareExpected(ABC.sha256.slice(0, 63), ABC)
    expect(short).toMatchObject({ state: 'notAHash' })
    expect(short.state === 'notAHash' && short.reason).toContain('63 hex digits')
  })
})

describe('formatBytes', () => {
  it('picks the unit that fits', () => {
    expect(formatBytes(0)).toBe('0 bytes')
    expect(formatBytes(1023)).toBe('1023 bytes')
    expect(formatBytes(1536, 'point')).toBe('1.5 KB')
    expect(formatBytes(1536, 'comma')).toBe('1,5 KB')
    expect(formatBytes(50 * 1024 * 1024)).toBe('50 MB')
    expect(formatBytes(1.4 * 1024 ** 3, 'point')).toBe('1.4 GB')
  })
})
