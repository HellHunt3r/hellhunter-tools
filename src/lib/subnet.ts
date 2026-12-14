/** What a network written as address/prefix (CIDR) contains: network
 * address, range, mask and how many addresses. Both families, computed with
 * whole numbers. */

import type { Result } from './encoding.ts'
import { BITS, expandIPv6, formatAddress, parseAddress, parseIPv4, type Address, type Family } from './ip.ts'
import { grouped, localMark, type Mark } from './notation'

export interface Subnet {
  family: Family
  /** The address as entered, in its standard spelling. */
  address: string
  prefix: number
  /** The network in CIDR form, e.g. 192.168.1.0/24. */
  cidr: string
  network: string
  /** The last address of the block (the broadcast address in IPv4). */
  last: string
  /** How many addresses the block has, hosts or not. */
  total: bigint
  /** IPv4 only. */
  netmask?: string
  wildcard?: string
  /** IPv4: the broadcast address; none in a /31 or /32. */
  broadcast?: string
  /** The addresses a device can have. */
  firstHost: string
  lastHost: string
  hosts: bigint
  /** IPv6 only: address and network with every zero written out. */
  expandedAddress?: string
  expandedNetwork?: string
  /** What kind of range this is, when it is a special one. */
  kind: string | null
  /** A remark on a prefix that behaves differently (/31, /32, /127, /128). */
  note: string | null
}

const fail = (error: string): Result<never> => ({ ok: false, error })

/** 255.255.255.0 → 24; null when the ones are not all at the front. */
function maskToPrefix(mask: bigint): number | null {
  const inverted = ~mask & 0xffffffffn
  if ((inverted & (inverted + 1n)) !== 0n) return null
  return 32 - inverted.toString(2).replace(/^0$/, '').length
}

/** "192.168.1.10/24", "192.168.1.10 255.255.255.0", "2001:db8::1/64", or an
 * address alone (then the prefix is the whole address: /32 or /128). */
export function parseCidr(input: string): Result<{ address: Address; prefix: number }> {
  const text = input.trim()
  if (text === '') return fail('Enter an address with a prefix, like 192.168.1.10/24.')
  const match = /^(\S+?)(?:\s*\/\s*|\s+)(\S+)$/.exec(text)
  const address = parseAddress(match ? match[1] : text)
  if (!address.ok) return address
  const bits = BITS[address.value.family]
  if (!match) return { ok: true, value: { address: address.value, prefix: bits } }

  const suffix = match[2]
  if (/^\d+$/.test(suffix)) {
    const prefix = Number(suffix)
    if (prefix > bits) return fail(`The prefix of an IPv${address.value.family} network is 0 to ${bits}; ${suffix} is too large.`)
    return { ok: true, value: { address: address.value, prefix } }
  }
  if (address.value.family === 4 && suffix.includes('.')) {
    const mask = parseIPv4(suffix)
    if (!mask.ok) return fail(`The netmask is wrong. ${mask.error}`)
    const prefix = maskToPrefix(mask.value.value)
    if (prefix === null) return fail(`${suffix} is not a netmask: its ones must all come first, like 255.255.255.0.`)
    return { ok: true, value: { address: address.value, prefix } }
  }
  return fail(`“${suffix}” is not a prefix. Write a number after the slash, like /24${address.value.family === 4 ? ', or a netmask' : ''}.`)
}

/** Special ranges, most specific first (IANA special-purpose registries). */
const KINDS: [string, string][] = [
  ['0.0.0.0/8', 'This network (0.0.0.0/8)'],
  ['10.0.0.0/8', 'Private network (10.0.0.0/8)'],
  ['100.64.0.0/10', 'Shared address space for carrier-grade NAT (100.64.0.0/10)'],
  ['127.0.0.0/8', 'Loopback (127.0.0.0/8)'],
  ['169.254.0.0/16', 'Link-local (169.254.0.0/16)'],
  ['172.16.0.0/12', 'Private network (172.16.0.0/12)'],
  ['192.0.2.0/24', 'Reserved for documentation (192.0.2.0/24)'],
  ['192.168.0.0/16', 'Private network (192.168.0.0/16)'],
  ['198.18.0.0/15', 'Reserved for benchmark tests (198.18.0.0/15)'],
  ['198.51.100.0/24', 'Reserved for documentation (198.51.100.0/24)'],
  ['203.0.113.0/24', 'Reserved for documentation (203.0.113.0/24)'],
  ['224.0.0.0/4', 'Multicast (224.0.0.0/4)'],
  ['240.0.0.0/4', 'Reserved (240.0.0.0/4)'],
  ['::1/128', 'Loopback (::1)'],
  ['::/128', 'The unspecified address (::)'],
  ['::ffff:0:0/96', 'IPv4-mapped addresses (::ffff:0:0/96)'],
  ['64:ff9b::/96', 'IPv4/IPv6 translation, NAT64 (64:ff9b::/96)'],
  ['2001:db8::/32', 'Reserved for documentation (2001:db8::/32)'],
  ['fc00::/7', 'Unique local addresses, the private range (fc00::/7)'],
  ['fe80::/10', 'Link-local (fe80::/10)'],
  ['ff00::/8', 'Multicast (ff00::/8)'],
]

const maskOf = (family: Family, prefix: number): bigint => {
  const bits = BigInt(BITS[family])
  return ((1n << bits) - 1n) ^ ((1n << (bits - BigInt(prefix))) - 1n)
}

function kindOf(address: Address): string | null {
  for (const [cidr, label] of KINDS) {
    const range = parseCidr(cidr)
    if (!range.ok || range.value.address.family !== address.family) continue
    const mask = maskOf(address.family, range.value.prefix)
    if ((address.value & mask) === range.value.address.value) return label
  }
  return null
}

export function subnet(input: string): Result<Subnet> {
  const parsed = parseCidr(input)
  if (!parsed.ok) return parsed
  const { address, prefix } = parsed.value
  const { family } = address
  const bits = BITS[family]
  const mask = maskOf(family, prefix)
  const networkValue = address.value & mask
  const total = 1n << BigInt(bits - prefix)
  const lastValue = networkValue + total - 1n
  const text = (value: bigint) => formatAddress({ family, value })

  // IPv4 keeps the first address for the network and the last for
  // broadcast, except in a /31 (two routers, RFC 3021) and a /32 (one host).
  // IPv6 has no broadcast; every address can be a host.
  const reserved = family === 4 && prefix < 31
  const firstHost = reserved ? networkValue + 1n : networkValue
  const lastHost = reserved ? lastValue - 1n : lastValue

  let note: string | null = null
  if (family === 4 && prefix === 31) note = 'A /31 has no network or broadcast address: both addresses are usable, for a link between two routers (RFC 3021).'
  if (family === 4 && prefix === 32) note = 'A /32 is a single address.'
  if (family === 6 && prefix === 128) note = 'A /128 is a single address.'
  if (family === 6 && prefix === 127) note = 'A /127 is for a link between two routers (RFC 6164).'

  return {
    ok: true,
    value: {
      family,
      address: text(address.value),
      prefix,
      cidr: `${text(networkValue)}/${prefix}`,
      network: text(networkValue),
      last: text(lastValue),
      total,
      ...(family === 4
        ? { netmask: text(mask), wildcard: text(~mask & 0xffffffffn), broadcast: reserved ? text(lastValue) : undefined }
        : { expandedAddress: expandIPv6(address.value), expandedNetwork: expandIPv6(networkValue) }),
      firstHost: text(firstHost),
      lastHost: text(lastHost),
      hosts: lastHost - firstHost + 1n,
      kind: kindOf(address),
      note,
    },
  }
}

/** The longest prefix (the smallest network) with room for `hosts` devices.
 * IPv4 sets two addresses aside, for the network and for broadcast; a
 * single device gets a /32. A /31 is never the answer: it is only for a
 * link between two routers. Null when no network of the family is that big. */
export function prefixForHosts(family: Family, hosts: bigint): number | null {
  if (hosts < 1n) return null
  const bits = BITS[family]
  if (hosts === 1n) return bits
  const needed = family === 4 ? hosts + 2n : hosts
  for (let prefix = family === 4 ? 30 : bits - 1; prefix >= 0; prefix--) {
    if (1n << BigInt(bits - prefix) >= needed) return prefix
  }
  return null
}

/** The smallest network that contains both addresses: the prefix is as long
 * as the leading bits the two have in common. */
export function spanning(first: string, second: string): Result<Subnet> {
  const a = parseAddress(first)
  if (!a.ok) return fail(`First address: ${a.error}`)
  const b = parseAddress(second)
  if (!b.ok) return fail(`Second address: ${b.error}`)
  if (a.value.family !== b.value.family) {
    return fail('One address is IPv4 and the other IPv6. A network holds addresses of one kind only.')
  }
  const bits = BITS[a.value.family]
  const different = (a.value.value ^ b.value.value).toString(2).replace(/^0$/, '').length
  return subnet(`${formatAddress(a.value)}/${bits - different}`)
}

export interface Containment {
  /** The address, in its standard spelling. */
  address: string
  net: Subnet
  inside: boolean
  /** Where the address lies: before the network's first address, after its
   * last, or in it. In it, IPv4's network and broadcast addresses are named,
   * because no device can have them. */
  where: 'below' | 'above' | 'network' | 'broadcast' | 'host'
}

/** Whether an address lies in a network. The network is written like the
 * calculator's input, so 10.1.2.3/16 means the network 10.1.0.0/16. */
export function contains(address: string, network: string): Result<Containment> {
  if (/[/\s]/.test(address.trim())) {
    return fail('Address: enter one address without a prefix, like 192.168.1.10. The prefix belongs to the network.')
  }
  const a = parseAddress(address)
  if (!a.ok) return fail(`Address: ${a.error}`)
  const parsed = parseCidr(network)
  if (!parsed.ok) return fail(`Network: ${parsed.error}`)
  const net = subnet(network)
  if (!net.ok) return fail(`Network: ${net.error}`)
  const { family } = a.value
  if (family !== parsed.value.address.family) {
    return fail(
      `The address is IPv${family} and the network IPv${parsed.value.address.family}. A network holds addresses of one kind only.`,
    )
  }
  const first = parsed.value.address.value & maskOf(family, parsed.value.prefix)
  const last = first + net.value.total - 1n
  const value = a.value.value
  let where: Containment['where'] = 'host'
  if (value < first) where = 'below'
  else if (value > last) where = 'above'
  else if (net.value.broadcast !== undefined && value === first) where = 'network'
  else if (net.value.broadcast !== undefined && value === last) where = 'broadcast'
  return {
    ok: true,
    value: { address: formatAddress(a.value), net: net.value, inside: where !== 'below' && where !== 'above', where },
  }
}

/** Every IPv4 netmask, by prefix: NETMASKS[24] is 255.255.255.0. */
export const NETMASKS: string[] = Array.from({ length: 33 }, (_, prefix) =>
  formatAddress({ family: 4, value: maskOf(4, prefix) }),
)

/** 16,777,216 or, for the huge counts of IPv6, also as a power of two. */
export function formatCount(count: bigint, mark: Mark = localMark()): string {
  const digits = grouped(count, mark)
  const power = count.toString(2).length - 1
  return count === 1n << BigInt(power) && power >= 32 ? `${digits} (2^${power})` : digits
}
