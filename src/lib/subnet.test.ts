import { describe, expect, it } from 'vitest'
import { expandIPv6, formatAddress, parseAddress, parseIPv4, parseIPv6 } from './ip'
import cases from './subnet.cases.json'
import { contains, formatCount, NETMASKS, parseCidr, prefixForHosts, spanning, subnet, type Subnet } from './subnet'

const value = (input: string): Subnet => {
  const result = subnet(input)
  if (!result.ok) throw new Error(`${input}: ${result.error}`)
  return result.value
}
const error = (input: string): string => {
  const result = subnet(input)
  return result.ok ? 'no error' : result.error
}
const short = (text: string) => {
  const parsed = parseAddress(text)
  return parsed.ok ? formatAddress(parsed.value) : parsed.error
}

describe('subnet, against the reference cases', () => {
  // scripts/make_subnet_cases.py wrote them with Python's ipaddress module.
  it('has cases for both families', () => {
    expect(cases.filter((c) => c.input.includes(':')).length).toBeGreaterThan(40)
    expect(cases.filter((c) => !c.input.includes(':')).length).toBeGreaterThan(40)
  })

  it.each(cases)('$input', (expected) => {
    const got = value(expected.input)
    const { input: _input, total, hosts, ...texts } = expected
    expect({ ...got, total: got.total.toString(), hosts: got.hosts.toString() }).toMatchObject({ ...texts, total, hosts })
    if (expected.broadcast === undefined) expect(got.broadcast).toBeUndefined()
  })
})

describe('subnet', () => {
  it('takes a netmask, spaces around the slash, or an address alone', () => {
    expect(value('192.168.1.10 255.255.255.0').cidr).toBe('192.168.1.0/24')
    expect(value('192.168.1.10/255.255.254.0').cidr).toBe('192.168.0.0/23')
    expect(value('  10.1.2.3 / 16 ').cidr).toBe('10.1.0.0/16')
    expect(value('10.1.2.3').cidr).toBe('10.1.2.3/32')
    expect(value('2001:db8::5').cidr).toBe('2001:db8::5/128')
    expect(value('1.2.3.4 0.0.0.0').prefix).toBe(0)
  })

  it('names special ranges', () => {
    expect(value('192.168.1.10/24').kind).toContain('Private network')
    expect(value('100.64.0.1/10').kind).toContain('carrier-grade NAT')
    expect(value('127.0.0.1/8').kind).toContain('Loopback')
    expect(value('fd12:3456::1/48').kind).toContain('Unique local')
    expect(value('fe80::1/64').kind).toContain('Link-local')
    expect(value('2001:db8::1/64').kind).toContain('documentation')
    expect(value('8.8.8.8/24').kind).toBeNull()
    expect(value('2606:4700::1111/48').kind).toBeNull()
  })

  it('remarks on the prefixes that behave differently', () => {
    expect(value('10.0.0.0/31').note).toContain('RFC 3021')
    expect(value('10.0.0.0/31').hosts).toBe(2n)
    expect(value('10.0.0.7/32').hosts).toBe(1n)
    expect(value('10.0.0.0/24').note).toBeNull()
  })

  it('explains what is wrong', () => {
    expect(error('')).toContain('Enter an address with a prefix')
    expect(error('192.168.1/24')).toContain('has 3')
    expect(error('192.168.1.256/24')).toContain('256 is too large')
    expect(error('192.168.01.1/24')).toContain('leading zero')
    expect(error('192.168.1.x/24')).toContain('“x” is not a number')
    expect(error('192.168.1.1/33')).toContain('0 to 32')
    expect(error('2001:db8::1/129')).toContain('0 to 128')
    expect(error('192.168.1.1/abc')).toContain('is not a prefix')
    expect(error('192.168.1.1 255.0.255.0')).toContain('is not a netmask')
    expect(error('2001:db8::1::2/64')).toContain('only once')
    expect(error('2001:db8:1/64')).toContain('this has 3')
    expect(error('2001:db8::12345/64')).toContain('“12345” is not a group')
    expect(error('1:2:3:4:5:6:7:8:9/64')).toContain('this has 9')
    expect(error('1:2:3:4:5:6:7::8/64')).toContain('too many groups')
    expect(error('fe80::1%eth0/64')).toContain('Leave out the zone')
    expect(error('2001:db8:::1/64')).toContain('stray colon')
  })
})

describe('addresses', () => {
  it('writes IPv6 in its short form (RFC 5952)', () => {
    expect(short('2001:0DB8:0000:0000:0000:0000:0000:0001')).toBe('2001:db8::1')
    expect(short('2001:db8:0:1:1:1:1:1')).toBe('2001:db8:0:1:1:1:1:1') // one zero group is not shortened
    expect(short('2001:0:0:1:0:0:0:1')).toBe('2001:0:0:1::1') // the longest run
    expect(short('2001:db8:0:0:1:0:0:1')).toBe('2001:db8::1:0:0:1') // the first of equal runs
    expect(short('0:0:0:0:0:0:0:0')).toBe('::')
    expect(short('1:0:0:0:0:0:0:0')).toBe('1::')
    expect(short('::ffff:192.0.2.128')).toBe('::ffff:c000:280')
    expect(short('64:ff9b::192.0.2.33')).toBe('64:ff9b::c000:221')
    expect(short('1:2:3:4:5:6:1.2.3.4')).toBe('1:2:3:4:5:6:102:304')
  })

  it('writes IPv6 in full', () => {
    const parsed = parseIPv6('2001:db8::1')
    expect(parsed.ok && expandIPv6(parsed.value.value)).toBe('2001:0db8:0000:0000:0000:0000:0000:0001')
  })

  it('refuses what is not an address', () => {
    expect(parseIPv4('1.2.3.4.5').ok).toBe(false)
    expect(parseIPv4('1.2.3.-4').ok).toBe(false)
    expect(parseIPv6('12345::').ok).toBe(false)
    expect(parseIPv6(':1:2:3:4:5:6:7').ok).toBe(false)
    expect(parseIPv6('::ffff:1.2.3').ok).toBe(false)
    expect(parseAddress('  ').ok).toBe(false)
    expect(parseCidr('hello').ok).toBe(false)
  })
})

describe('formatCount', () => {
  it('groups digits and shows huge powers of two', () => {
    expect(formatCount(256n)).toBe('256')
    expect(formatCount(16_777_216n, 'point')).toBe('16,777,216')
    expect(formatCount(16_777_216n, 'comma')).toBe('16.777.216')
    expect(formatCount(1n << 64n, 'point')).toBe('18,446,744,073,709,551,616 (2^64)')
    expect(formatCount(254n)).toBe('254')
  })
})

describe('prefixForHosts', () => {
  it('finds the smallest IPv4 network with room for the devices', () => {
    const cases: [bigint, number][] = [[1n, 32], [2n, 30], [3n, 29], [6n, 29], [7n, 28], [254n, 24], [255n, 23], [500n, 23], [65534n, 16], [65535n, 15]]
    for (const [hosts, prefix] of cases) expect(prefixForHosts(4, hosts)).toBe(prefix)
    expect(prefixForHosts(4, 2n ** 32n - 2n)).toBe(0)
  })

  it('always answers with a network that really has the room, and no smaller one would', () => {
    // From 3 on: for 2 devices a /31 would be smaller, and is left out on purpose.
    for (let hosts = 3n; hosts < 5000n; hosts += 37n) {
      const prefix = prefixForHosts(4, hosts)!
      expect(value(`10.0.0.0/${prefix}`).hosts).toBeGreaterThanOrEqual(hosts)
      expect(value(`10.0.0.0/${prefix + 1}`).hosts).toBeLessThan(hosts)
    }
  })

  it('counts every address in IPv6', () => {
    expect(prefixForHosts(6, 1n)).toBe(128)
    expect(prefixForHosts(6, 2n)).toBe(127)
    expect(prefixForHosts(6, 2n ** 64n)).toBe(64)
    expect(prefixForHosts(6, 2n ** 64n + 1n)).toBe(63)
  })

  it('has no answer for nothing or for more than the family holds', () => {
    expect(prefixForHosts(4, 0n)).toBeNull()
    expect(prefixForHosts(4, 2n ** 32n)).toBeNull()
    expect(prefixForHosts(6, 2n ** 128n + 1n)).toBeNull()
  })
})

describe('spanning', () => {
  const cidr = (a: string, b: string) => {
    const result = spanning(a, b)
    return result.ok ? result.value.cidr : result.error
  }

  it('finds the smallest network that holds both addresses', () => {
    expect(cidr('192.168.1.10', '192.168.1.200')).toBe('192.168.1.0/24')
    expect(cidr('192.168.1.10', '192.168.2.10')).toBe('192.168.0.0/22')
    expect(cidr('10.0.0.1', '10.0.0.1')).toBe('10.0.0.1/32')
    expect(cidr('10.0.0.0', '10.0.0.1')).toBe('10.0.0.0/31')
    expect(cidr('0.0.0.1', '255.0.0.0')).toBe('0.0.0.0/0')
    expect(cidr('192.168.1.200', '192.168.1.10')).toBe('192.168.1.0/24')
    expect(cidr('2001:db8::1', '2001:db8:0:1::1')).toBe('2001:db8::/63')
    expect(cidr('2001:db8::1', '2001:db8::ffff')).toBe('2001:db8::/112')
  })

  it('holds both and nothing smaller does, for random pairs', () => {
    for (let i = 0; i < 200; i++) {
      const [a, b] = [0, 1].map(() => Array.from(crypto.getRandomValues(new Uint8Array(4))).join('.'))
      const net = spanning(a, b)
      if (!net.ok) throw new Error(net.error)
      for (const address of [a, b]) expect(value(`${address}/${net.value.prefix}`).cidr).toBe(net.value.cidr)
      if (a !== b) expect(value(`${a}/${net.value.prefix + 1}`).cidr).not.toBe(value(`${b}/${net.value.prefix + 1}`).cidr)
    }
  })

  it('explains what is wrong', () => {
    expect(cidr('192.168.1.300', '10.0.0.1')).toContain('First address: 300 is too large')
    expect(cidr('10.0.0.1', '')).toContain('Second address: Enter an address.')
    expect(cidr('10.0.0.1', '2001:db8::1')).toContain('one kind only')
  })
})

describe('contains', () => {
  const where = (address: string, network: string) => {
    const result = contains(address, network)
    return result.ok ? result.value.where : result.error
  }
  const inside = (address: string, network: string) => {
    const result = contains(address, network)
    if (!result.ok) throw new Error(result.error)
    return result.value.inside
  }

  it('knows the edges of an IPv4 network', () => {
    expect(where('192.168.0.255', '192.168.1.0/24')).toBe('below')
    expect(where('192.168.1.0', '192.168.1.0/24')).toBe('network')
    expect(where('192.168.1.1', '192.168.1.0/24')).toBe('host')
    expect(where('192.168.1.254', '192.168.1.0/24')).toBe('host')
    expect(where('192.168.1.255', '192.168.1.0/24')).toBe('broadcast')
    expect(where('192.168.2.0', '192.168.1.0/24')).toBe('above')
    // A network that does not end on a byte.
    expect(where('10.20.15.255', '10.20.16.0/20')).toBe('below')
    expect(where('10.20.16.0', '10.20.16.0/20')).toBe('network')
    expect(where('10.20.31.255', '10.20.16.0/20')).toBe('broadcast')
    expect(where('10.20.32.0', '10.20.16.0/20')).toBe('above')
  })

  it('knows the edges of an IPv6 network, which has no network or broadcast address', () => {
    expect(where('2001:db8:0:11:ffff:ffff:ffff:ffff', '2001:db8:0:12::/64')).toBe('below')
    expect(where('2001:db8:0:12::', '2001:db8:0:12::/64')).toBe('host')
    expect(where('2001:db8:0:12:ffff:ffff:ffff:ffff', '2001:db8:0:12::/64')).toBe('host')
    expect(where('2001:db8:0:13::', '2001:db8:0:12::/64')).toBe('above')
    expect(where('fdff:ffff:ffff:ffff:ffff:ffff:ffff:ffff', 'fc00::/7')).toBe('host')
    expect(where('fe00::', 'fc00::/7')).toBe('above')
    expect(where('fbff:ffff:ffff:ffff:ffff:ffff:ffff:ffff', 'fc00::/7')).toBe('below')
  })

  it('handles the smallest and the largest networks', () => {
    expect(where('0.0.0.0', '0.0.0.0/0')).toBe('network')
    expect(where('255.255.255.255', '0.0.0.0/0')).toBe('broadcast')
    expect(where('8.8.8.8', '0.0.0.0/0')).toBe('host')
    expect(where('::', '::/0')).toBe('host')
    expect(where('ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff', '::/0')).toBe('host')
    // /31 and /32 have no network or broadcast address.
    expect(where('10.0.0.4', '10.0.0.4/31')).toBe('host')
    expect(where('10.0.0.5', '10.0.0.4/31')).toBe('host')
    expect(where('10.0.0.3', '10.0.0.4/31')).toBe('below')
    expect(where('10.0.0.6', '10.0.0.4/31')).toBe('above')
    expect(where('10.0.0.7', '10.0.0.7/32')).toBe('host')
    expect(where('10.0.0.8', '10.0.0.7/32')).toBe('above')
    expect(where('2001:db8::1', '2001:db8::1/128')).toBe('host')
    expect(where('2001:db8::2', '2001:db8::1/128')).toBe('above')
    expect(where('2001:db8::', '2001:db8::1/128')).toBe('below')
  })

  it('reads the network like the calculator does', () => {
    expect(inside('10.1.200.7', '10.1.2.3/16')).toBe(true) // host bits set: the network is 10.1.0.0/16
    expect(inside('10.2.0.0', '10.1.2.3/16')).toBe(false)
    expect(inside('192.168.1.77', '192.168.1.0 255.255.255.0')).toBe(true)
    expect(inside('192.168.1.77', '192.168.1.77')).toBe(true) // alone: a /32
    expect(inside(' 2001:DB8::ABCD ', ' 2001:db8::/32 ')).toBe(true)
    const result = contains('2001:0DB8::0001', '2001:db8::5/64')
    expect(result.ok && [result.value.address, result.value.net.cidr]).toEqual(['2001:db8::1', '2001:db8::/64'])
  })

  it('agrees with the range the calculator shows, for random cases', () => {
    const number = (text: string) => {
      const parsed = parseAddress(text)
      if (!parsed.ok) throw new Error(parsed.error)
      return parsed.value.value
    }
    for (let i = 0; i < 300; i++) {
      const [a, b] = [0, 1].map(() => Array.from(crypto.getRandomValues(new Uint8Array(4))).join('.'))
      // Short prefixes for one half, so that both answers come up.
      const network = `${b}/${crypto.getRandomValues(new Uint8Array(1))[0] % (i % 2 ? 33 : 4)}`
      const net = value(network)
      expect(inside(a, network)).toBe(number(a) >= number(net.network) && number(a) <= number(net.last))
      expect(inside(net.network, network)).toBe(true)
      expect(inside(net.last, network)).toBe(true)
    }
  })

  it('explains what is wrong', () => {
    expect(where('10.0.0.1', '2001:db8::/32')).toContain('The address is IPv4 and the network IPv6')
    expect(where('2001:db8::1', '10.0.0.0/8')).toContain('The address is IPv6 and the network IPv4')
    expect(where('::ffff:10.0.0.1', '10.0.0.0/8')).toContain('one kind only')
    expect(where('10.0.0.1/24', '10.0.0.0/8')).toContain('Address: enter one address without a prefix')
    expect(where('10.0.0.1 255.0.0.0', '10.0.0.0/8')).toContain('without a prefix')
    expect(where('10.0.0.300', '10.0.0.0/8')).toContain('Address: 300 is too large')
    expect(where('', '10.0.0.0/8')).toContain('Address: Enter an address.')
    expect(where('10.0.0.1', '10.0.0.0/33')).toContain('Network: The prefix')
    expect(where('10.0.0.1', '')).toContain('Network: Enter an address with a prefix')
  })
})

describe('NETMASKS', () => {
  it('lists the mask of every prefix', () => {
    expect(NETMASKS).toHaveLength(33)
    expect([NETMASKS[0], NETMASKS[8], NETMASKS[20], NETMASKS[24], NETMASKS[32]]).toEqual(['0.0.0.0', '255.0.0.0', '255.255.240.0', '255.255.255.0', '255.255.255.255'])
  })
})
