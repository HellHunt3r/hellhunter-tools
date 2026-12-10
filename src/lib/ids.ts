/** UUID version 4 and 7 (RFC 9562) and ULID. All randomness comes from
 * crypto.getRandomValues, the browser's secure source. */

export type IdKind = 'uuid4' | 'uuid7' | 'ulid'

type RandomBytes = (length: number) => Uint8Array

const secureBytes: RandomBytes = (length) => crypto.getRandomValues(new Uint8Array(length))

function formatUuid(bytes: Uint8Array): string {
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/** Version and variant bits, the same places in every UUID version. */
function stamp(bytes: Uint8Array, version: number): Uint8Array {
  bytes[6] = (bytes[6] & 0x0f) | (version << 4)
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  return bytes
}

/** The 48-bit millisecond timestamp, most significant byte first. */
function timeBytes(ms: number): number[] {
  const out: number[] = []
  let rest = Math.floor(ms)
  for (let i = 0; i < 6; i++) {
    out.unshift(rest % 256)
    rest = Math.floor(rest / 256)
  }
  return out
}

export function uuid4(random: RandomBytes = secureBytes): string {
  return formatUuid(stamp(random(16), 4))
}

export function uuid7(now: number = Date.now(), random: RandomBytes = secureBytes): string {
  const bytes = random(16)
  bytes.set(timeBytes(now), 0)
  return formatUuid(stamp(bytes, 7))
}

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

/** 26 characters: 10 for the time (48 bits), 16 for 80 random bits. */
export function ulid(now: number = Date.now(), random: RandomBytes = secureBytes): string {
  let value = 0n
  for (const byte of [...timeBytes(now), ...random(10)]) value = (value << 8n) | BigInt(byte)
  let out = ''
  for (let i = 0; i < 26; i++) {
    out = CROCKFORD[Number(value & 31n)] + out
    value >>= 5n
  }
  return out
}

export const MAX_COUNT = 1000

export function generateIds(kind: IdKind, count: number): string[] {
  const n = Math.min(MAX_COUNT, Math.max(1, Math.floor(count) || 1))
  const make = kind === 'uuid4' ? () => uuid4() : kind === 'uuid7' ? () => uuid7() : () => ulid()
  return Array.from({ length: n }, make)
}
