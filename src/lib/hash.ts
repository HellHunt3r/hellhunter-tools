/** SHA checksums of text and files, and the comparison with an expected
 * value. The SHA code is @noble/hashes: unlike the browser's own
 * crypto.subtle.digest it takes the data piece by piece, so a file larger
 * than the memory can be hashed. */

import { sha1 } from '@noble/hashes/legacy.js'
import { sha256, sha384, sha512 } from '@noble/hashes/sha2.js'
import { bytesToHex } from './encoding.ts'
import { fixed, localMark, type Mark } from './notation'

export type Algorithm = 'sha256' | 'sha384' | 'sha512' | 'sha1'

export const ALGORITHMS: { id: Algorithm; label: string; hexLength: number; note: string }[] = [
  { id: 'sha256', label: 'SHA-256', hexLength: 64, note: 'The usual checksum for downloads.' },
  { id: 'sha384', label: 'SHA-384', hexLength: 96, note: 'A longer member of the same family.' },
  { id: 'sha512', label: 'SHA-512', hexLength: 128, note: 'The longest of the family.' },
  { id: 'sha1', label: 'SHA-1', hexLength: 40, note: 'For old checksums only: SHA-1 is broken and proves little.' },
]

const IMPLEMENTATIONS = { sha256, sha384, sha512, sha1 }

export const algorithmLabel = (id: Algorithm): string => ALGORITHMS.find((a) => a.id === id)?.label ?? id

/** A hash that is fed in pieces; `digest` gives the result as hex. */
export function createHasher(algorithm: Algorithm): { update(bytes: Uint8Array): void; digest(): string } {
  const state = IMPLEMENTATIONS[algorithm].create()
  return {
    update: (bytes) => void state.update(bytes),
    digest: () => bytesToHex(state.digest()),
  }
}

export function hashBytes(algorithm: Algorithm, bytes: Uint8Array): string {
  return bytesToHex(IMPLEMENTATIONS[algorithm](bytes))
}

export function hashAll(bytes: Uint8Array): Record<Algorithm, string> {
  return Object.fromEntries(ALGORITHMS.map((a) => [a.id, hashBytes(a.id, bytes)])) as Record<Algorithm, string>
}

/** How much of a file is read at a time. */
export const CHUNK_BYTES = 4 * 1024 * 1024

/** Hashes a file (or any Blob) piece by piece, so only one piece is in
 * memory at a time. `onProgress` gets the bytes done after every piece. */
export async function hashBlob(
  blob: Blob,
  algorithm: Algorithm,
  onProgress: (done: number) => void = () => {},
  chunkBytes: number = CHUNK_BYTES,
): Promise<string> {
  const hasher = createHasher(algorithm)
  for (let offset = 0; offset < blob.size; offset += chunkBytes) {
    hasher.update(new Uint8Array(await blob.slice(offset, offset + chunkBytes).arrayBuffer()))
    onProgress(Math.min(blob.size, offset + chunkBytes))
  }
  return hasher.digest()
}

// ── Comparing with the value a download page gives ──────────────

/** The bare hex of what someone pasted as the expected value: without a
 * prefix like "sha256:" or "SHA256=", and without the file name that
 * sha256sum prints after the hash. */
export function cleanExpected(expected: string): string {
  const withoutPrefix = expected.trim().replace(/^sha-?(1|256|384|512)\s*[:=]\s*/i, '')
  return (withoutPrefix.split(/\s+/)[0] ?? '').toLowerCase()
}

/** Which algorithm a pasted value belongs to, told from its length. */
export function algorithmOf(expected: string): Algorithm | null {
  const hex = cleanExpected(expected)
  if (!/^[0-9a-f]+$/.test(hex)) return null
  return ALGORITHMS.find((a) => a.hexLength === hex.length)?.id ?? null
}

export type Comparison =
  | { state: 'empty' }
  /** Not hex, or not the length of any of the four hashes. */
  | { state: 'notAHash'; reason: string }
  /** A hash of an algorithm that has not been computed (yet). */
  | { state: 'waiting'; algorithm: Algorithm }
  | { state: 'match'; algorithm: Algorithm }
  /** `position` is the first hex digit that differs, counted from 1. */
  | { state: 'different'; algorithm: Algorithm; position: number }

export function compareExpected(expected: string, results: Partial<Record<Algorithm, string>>): Comparison {
  const hex = cleanExpected(expected)
  if (hex === '') return { state: 'empty' }
  if (!/^[0-9a-f]+$/.test(hex)) {
    return { state: 'notAHash', reason: 'This is not a checksum: it has characters other than 0-9 and a-f.' }
  }
  const algorithm = algorithmOf(hex)
  if (!algorithm) {
    return {
      state: 'notAHash',
      reason: `This has ${hex.length} hex digits. SHA-1 has 40, SHA-256 has 64, SHA-384 has 96 and SHA-512 has 128.`,
    }
  }
  const actual = results[algorithm]
  if (actual === undefined) return { state: 'waiting', algorithm }
  if (actual === hex) return { state: 'match', algorithm }
  let position = 0
  while (actual[position] === hex[position]) position++
  return { state: 'different', algorithm, position: position + 1 }
}

/** "1.4 GB", "512 bytes": a file size in the unit that fits, powers of 1024. */
export function formatBytes(bytes: number, mark: Mark = localMark()): string {
  const units = ['bytes', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit++
  }
  return `${unit === 0 ? value : fixed(value, value < 10 ? 1 : 0, mark)} ${units[unit]}`
}
