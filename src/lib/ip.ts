/** IPv4 and IPv6 addresses: reading them from text and writing them back.
 * An address is a whole number (BigInt, because IPv6 has 128 bits) plus its
 * family. Shared by the subnet calculator and What's my IP. */

import type { Result } from './encoding.ts'

export type Family = 4 | 6

export interface Address {
  family: Family
  value: bigint
}

export const BITS: Record<Family, number> = { 4: 32, 6: 128 }

const fail = (error: string): Result<never> => ({ ok: false, error })

export function parseIPv4(text: string): Result<Address> {
  const parts = text.split('.')
  if (parts.length !== 4) {
    return fail(`An IPv4 address has four numbers separated by dots, like 192.168.1.10; “${text}” has ${parts.length}.`)
  }
  let value = 0n
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return fail(`“${part}” is not a number. An IPv4 address has four numbers from 0 to 255.`)
    // 010 would be 8 for some programs and 10 for others.
    if (part.length > 1 && part.startsWith('0')) return fail(`“${part}” has a leading zero, which programs read differently. Write it without.`)
    if (Number(part) > 255) return fail(`${part} is too large: each number of an IPv4 address is 0 to 255.`)
    value = value * 256n + BigInt(part)
  }
  return { ok: true, value: { family: 4, value } }
}

export function parseIPv6(text: string): Result<Address> {
  if (text.includes('%')) return fail('Leave out the zone (the part from % on): it names a network interface, not an address.')
  let rest = text
  let tail: bigint[] = []
  // The last 32 bits may be written as IPv4: ::ffff:192.0.2.1
  const lastColon = rest.lastIndexOf(':')
  if (rest.includes('.')) {
    const v4 = parseIPv4(rest.slice(lastColon + 1))
    if (!v4.ok) return fail(`The IPv4 part at the end is wrong. ${v4.error}`)
    tail = [v4.value.value >> 16n, v4.value.value & 0xffffn]
    rest = rest.slice(0, lastColon + 1)
    // Keep "::" whole, drop a single separating colon.
    if (!rest.endsWith('::')) rest = rest.slice(0, -1)
  }
  const halves = rest.split('::')
  if (halves.length > 2) return fail('“::” may appear only once in an IPv6 address.')

  const groups = (part: string): Result<bigint[]> => {
    if (part === '') return { ok: true, value: [] }
    const out: bigint[] = []
    for (const group of part.split(':')) {
      if (group === '') return fail('There is a stray colon: use “::” once for a run of zeros, single colons elsewhere.')
      if (!/^[0-9a-fA-F]{1,4}$/.test(group)) return fail(`“${group}” is not a group of one to four hex digits.`)
      out.push(BigInt(`0x${group}`))
    }
    return { ok: true, value: out }
  }
  const head = groups(halves[0])
  if (!head.ok) return head
  const back = groups(halves[1] ?? '')
  if (!back.ok) return back

  const given = head.value.length + back.value.length + tail.length
  let all: bigint[]
  if (halves.length === 2) {
    if (given > 7) return fail('This has too many groups: an IPv6 address has eight, and “::” stands for at least one.')
    all = [...head.value, ...Array<bigint>(8 - given).fill(0n), ...back.value, ...tail]
  } else {
    if (given !== 8) return fail(`An IPv6 address has eight groups; this has ${given}. Use “::” for a run of zeros.`)
    all = [...head.value, ...tail]
  }
  return { ok: true, value: { family: 6, value: all.reduce((sum, group) => (sum << 16n) | group, 0n) } }
}

/** Either family, told apart by the colon. */
export function parseAddress(text: string): Result<Address> {
  const trimmed = text.trim()
  if (trimmed === '') return fail('Enter an address.')
  return trimmed.includes(':') ? parseIPv6(trimmed) : parseIPv4(trimmed)
}

const groupsOf = (value: bigint): number[] =>
  Array.from({ length: 8 }, (_, i) => Number((value >> BigInt(16 * (7 - i))) & 0xffffn))

/** IPv4 as dotted numbers. IPv6 in its short form (RFC 5952): lower case,
 * no leading zeros, the longest run of zero groups (two or more, the first
 * one if several are equally long) written as "::". */
export function formatAddress({ family, value }: Address): string {
  if (family === 4) return [24n, 16n, 8n, 0n].map((shift) => String((value >> shift) & 255n)).join('.')
  const groups = groupsOf(value)
  let bestStart = -1
  let bestLength = 1
  for (let i = 0; i < 8; i++) {
    let length = 0
    while (i + length < 8 && groups[i + length] === 0) length++
    if (length > bestLength) {
      bestStart = i
      bestLength = length
    }
    i += length
  }
  const hex = (part: number[]) => part.map((g) => g.toString(16)).join(':')
  if (bestStart < 0) return hex(groups)
  return `${hex(groups.slice(0, bestStart))}::${hex(groups.slice(bestStart + bestLength))}`
}

/** IPv6 with all eight groups and every zero written out. */
export function expandIPv6(value: bigint): string {
  return groupsOf(value)
    .map((g) => g.toString(16).padStart(4, '0'))
    .join(':')
}
