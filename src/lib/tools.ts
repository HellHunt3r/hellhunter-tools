/** Every tool of the site, in the order the start page shows them. A tool
 * with `ready: false` is listed as planned and has no page yet. Adding a
 * tool: one entry here, one component in src/tools/, one line in
 * src/tools/index.ts.
 *
 * A tool has one group, which decides its section on the start page, and
 * one or more tags, which the search finds it by. A tag is a topic that
 * runs across the groups, so it should not repeat a group's name. */

import { IP_ENDPOINTS } from './myip.ts'

export const GROUPS = ['Generators', 'Network', 'Encode and convert', 'Text and data', 'Time'] as const
export type Group = (typeof GROUPS)[number]

export const TAGS = ['security', 'developer', 'web', 'linux', 'everyday'] as const
export type Tag = (typeof TAGS)[number]

export interface Tool {
  /** The page's address: /<slug>. Lower case, digits and hyphens. */
  slug: string
  name: string
  /** One sentence for the start page and the page's description. */
  summary: string
  group: Group
  /** The topics the tool belongs to, at least one. */
  tags: Tag[]
  /** Extra words the search should find the tool by. */
  keywords: string[]
  ready: boolean
  /** Set for a tool that cannot work in the browser alone and asks this
   * site's server. Everything the site says about such tools comes from
   * here: the mark on the start page and on the tool's page, the list on
   * the privacy page, and the addresses the Content Security Policy allows
   * (src/lib/policy.ts). A tool without it makes no request, and the policy
   * does not let it.
   *
   * A new one also needs its addresses in nginx/security-headers.conf and
   * scripts/check_foreign_hosts.py, and its name in the README; tests fail
   * until the registry, the server's policy and the README agree. */
  asksServer?: ServerUse
}

export interface ServerUse {
  /** One sentence on what it asks and why, shown wherever the tool is marked. */
  why: string
  /** What a request carries and what comes back, for the privacy page. */
  sends: string
  /** Every address the tool may ask. The policy allows these and no others. */
  endpoints: string[]
}

/** The ready tools that ask the server. */
export function serverTools(tools: Tool[] = TOOLS): Tool[] {
  return tools.filter((t) => t.ready && t.asksServer)
}

/** The origins the ready tools may ask, each once, in registry order. */
export function serverOrigins(tools: Tool[] = TOOLS): string[] {
  const origins = serverTools(tools).flatMap((t) => t.asksServer!.endpoints.map((url) => new URL(url).origin))
  return [...new Set(origins)]
}

export const TOOLS: Tool[] = [
  {
    slug: 'uuid',
    name: 'UUID generator',
    summary: 'Random UUIDs (version 4), time-ordered UUIDs (version 7) and ULIDs, one or many at once.',
    group: 'Generators',
    tags: ['developer'],
    keywords: ['guid', 'ulid', 'id', 'random', 'v4', 'v7'],
    ready: true,
  },
  {
    slug: 'password',
    name: 'Password generator',
    summary: 'Passwords and passphrases from your browser’s secure random source, with their strength in bits.',
    group: 'Generators',
    tags: ['security', 'everyday'],
    keywords: ['passphrase', 'secret', 'random', 'diceware', 'strength', 'entropy'],
    ready: true,
  },
  {
    slug: 'random',
    name: 'Random',
    summary: 'A number in a range, dice, a pick from your list, or the list in a random order.',
    group: 'Generators',
    tags: ['everyday'],
    keywords: ['number', 'dice', 'roll', 'pick', 'choose', 'shuffle', 'draw', 'lottery', 'winner'],
    ready: true,
  },
  {
    slug: 'qr',
    name: 'QR code generator',
    summary: 'A QR code for a text, a link or a Wi-Fi network, saved as SVG or PNG.',
    group: 'Generators',
    tags: ['everyday', 'web'],
    keywords: ['qrcode', 'wifi', 'wi-fi', 'wlan', 'barcode', 'scan', 'link', 'url', 'svg', 'png', 'image', 'share'],
    ready: true,
  },
  {
    slug: 'ip',
    name: 'What’s my IP',
    summary: 'Your public IPv4 and IPv6 address.',
    group: 'Network',
    tags: ['everyday', 'linux'],
    keywords: ['address', 'ipv4', 'ipv6'],
    ready: true,
    asksServer: {
      why: 'Asks this site’s server for your address. A browser cannot know it by itself.',
      sends:
        'Opening the page makes one request to each address. A request carries no cookie and nothing you typed, and the answer is the address it came from and nothing else.',
      endpoints: Object.values(IP_ENDPOINTS),
    },
  },
  {
    slug: 'subnet',
    name: 'Subnet calculator',
    summary: 'Network, range, mask and host count for an address with a prefix, and whether an address is in a network.',
    group: 'Network',
    tags: ['linux'],
    keywords: ['cidr', 'netmask', 'ipv4', 'ipv6', 'contains', 'in range', 'firewall', 'allow list'],
    ready: true,
  },
  {
    slug: 'base64',
    name: 'Base64, URL and hex',
    summary: 'Encode and decode text as Base64, URL encoding or hex.',
    group: 'Encode and convert',
    tags: ['developer', 'web'],
    keywords: ['encode', 'decode', 'percent'],
    ready: true,
  },
  {
    slug: 'url',
    name: 'URL parser',
    summary: 'Split a URL into scheme, host, port, path and fragment, with its query parameters decoded.',
    group: 'Encode and convert',
    tags: ['web', 'security', 'developer'],
    keywords: [
      'link', 'query string', 'parameters', 'params', 'decode', 'tracking', 'utm', 'redirect', 'punycode', 'idn',
      'domain', 'hostname', 'uri', 'split', 'parts', 'homograph', 'phishing',
    ],
    ready: true,
  },
  {
    slug: 'hash',
    name: 'Hashes',
    summary: 'SHA checksums of text or a file, compared with the value you expect.',
    group: 'Encode and convert',
    tags: ['security', 'developer'],
    keywords: ['sha256', 'sha512', 'checksum', 'digest'],
    ready: true,
  },
  {
    slug: 'jwt',
    name: 'JWT decoder',
    summary: 'Read the header and payload of a JSON Web Token.',
    group: 'Encode and convert',
    tags: ['security', 'web', 'developer'],
    keywords: ['token', 'json web token', 'claims'],
    ready: true,
  },
  {
    slug: 'units',
    name: 'Unit converter',
    summary: 'Data sizes and rates with MB and MiB told apart, the time a transfer takes, and everyday units.',
    group: 'Encode and convert',
    tags: ['everyday', 'developer', 'linux'],
    keywords: [
      'convert', 'mb', 'mib', 'gb', 'gib', 'tb', 'tib', 'kb', 'kib', 'megabyte', 'mebibyte', 'gigabyte', 'gibibyte',
      'bytes', 'bits', 'mbit', 'mbps', 'bandwidth', 'download', 'upload', 'transfer', 'disk', 'storage', 'length',
      'weight', 'mass', 'temperature', 'celsius', 'fahrenheit', 'kelvin', 'volume', 'area', 'speed', 'miles',
      'km', 'inch', 'feet', 'pounds', 'kg', 'litres', 'gallon', 'metric', 'imperial',
    ],
    ready: true,
  },
  {
    slug: 'json',
    name: 'JSON and YAML',
    summary: 'Format, minify and check JSON and YAML, and convert one into the other.',
    group: 'Text and data',
    tags: ['developer'],
    keywords: ['format', 'pretty', 'beautify', 'minify', 'validate', 'lint', 'convert', 'yml', 'json to yaml', 'yaml to json'],
    ready: true,
  },
  {
    slug: 'regex',
    name: 'Regex tester',
    summary: 'Try a regular expression on a text and see the matches and groups marked.',
    group: 'Text and data',
    tags: ['developer'],
    keywords: ['regular expression', 'regexp', 'pattern', 'match', 'capture', 'named group', 'flags', 'grep', 'log'],
    ready: true,
  },
  {
    slug: 'diff',
    name: 'Text diff',
    summary: 'Compare two texts line by line and see what was added, removed or changed.',
    group: 'Text and data',
    tags: ['developer', 'everyday'],
    keywords: ['compare', 'difference', 'changes', 'unified', 'patch', 'config', 'log', 'json'],
    ready: true,
  },
  {
    slug: 'unicode',
    name: 'Unicode inspector',
    summary: 'See every character of a text, with invisible characters, direction controls and mixed alphabets flagged.',
    group: 'Text and data',
    tags: ['security', 'developer'],
    keywords: ['code point', 'utf-8', 'bytes', 'invisible', 'hidden', 'zero width', 'bidi', 'trojan source', 'homoglyph', 'homograph', 'look-alike', 'cyrillic', 'clean'],
    ready: true,
  },
  {
    slug: 'clock',
    name: 'Clock',
    summary: 'A large clock with the date, a stopwatch and a timer, with the time in the tab’s title.',
    group: 'Time',
    tags: ['everyday', 'developer'],
    keywords: ['stopwatch', 'timer', 'countdown', 'alarm', 'world clock', 'time zone', 'timezone', 'full screen', 'fullscreen', 'tab', 'laps', 'date', 'today'],
    ready: true,
  },
  {
    slug: 'time',
    name: 'Unix time',
    summary: 'Convert between Unix time, dates and time zones, and see the Unix time now.',
    group: 'Time',
    tags: ['developer', 'linux'],
    keywords: ['timestamp', 'epoch', 'timezone', 'date', 'utc', 'iso 8601', 'daylight saving', 'milliseconds'],
    ready: true,
  },
]

/** The tools that match what was typed, in list order. Every word typed
 * must appear in the name, summary, group, tags or keywords. */
export function searchTools(query: string, tools: Tool[] = TOOLS): Tool[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return tools
  return tools.filter((tool) => {
    const text = [tool.name, tool.summary, tool.group, ...tool.tags, ...tool.keywords].join(' ').toLowerCase()
    return words.every((word) => text.includes(word))
  })
}

/** The other ready tools of a tool's group, in list order: where a visitor
 * may want to go next from that tool's page. */
export function groupMates(tool: Tool, tools: Tool[] = TOOLS): Tool[] {
  return tools.filter((t) => t.ready && t.group === tool.group && t.slug !== tool.slug)
}
