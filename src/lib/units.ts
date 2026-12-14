/** Units and the sums between them. Every amount is a fraction of two whole
 * numbers of any length, so nothing is lost on the way: 1 GiB is 1073741824
 * bytes to the last digit, and only what is written out is rounded. The
 * functions never throw: they answer with the value or with a message for
 * the page to show. */

import type { Result } from './encoding'
import { DECIMAL, GROUP, type Mark } from './notation'

const ok = <T>(value: T): Result<T> => ({ ok: true, value })
const fail = <T = never>(error: string): Result<T> => ({ ok: false, error })

/** n / d, with d above zero. */
export interface Fraction {
  n: bigint
  d: bigint
}

const whole = (n: number | bigint): Fraction => ({ n: BigInt(n), d: 1n })
const ratio = (n: number | bigint, d: number | bigint): Fraction => ({ n: BigInt(n), d: BigInt(d) })
/** A decimal written out, such as '0.0254'. */
function dec(text: string): Fraction {
  const [int, part = ''] = text.split('.')
  return { n: BigInt(int + part), d: 10n ** BigInt(part.length) }
}
const mul = (a: Fraction, b: Fraction): Fraction => ({ n: a.n * b.n, d: a.d * b.d })
const div = (a: Fraction, b: Fraction): Fraction => (b.n < 0n ? { n: -a.n * b.d, d: a.d * -b.n } : { n: a.n * b.d, d: a.d * b.n })
const add = (a: Fraction, b: Fraction): Fraction => ({ n: a.n * b.d + b.n * a.d, d: a.d * b.d })
const sub = (a: Fraction, b: Fraction): Fraction => add(a, { n: -b.n, d: b.d })

export interface Unit {
  id: string
  /** As written after a number: MiB, km/h. */
  symbol: string
  /** In words, plural and lower case: mebibytes. */
  name: string
  /** One of this unit in the kind's base unit. */
  factor: Fraction
  /** Added after the factor; only temperatures have one. */
  offset?: Fraction
}

export interface UnitGroup {
  title: string
  /** Stands over the full width, above the groups that are compared. */
  wide?: boolean
  units: Unit[]
}

export type KindId = 'size' | 'rate' | 'length' | 'mass' | 'temperature' | 'volume' | 'area' | 'speed'

export interface Kind {
  id: KindId
  label: string
  /** Whether an amount may be below zero. */
  signed?: boolean
  groups: UnitGroup[]
}

const unit = (id: string, symbol: string, name: string, factor: Fraction, offset?: Fraction): Unit => ({ id, symbol, name, factor, offset })

const BYTE = 8n
const K = 1000n
const KI = 1024n

export const KINDS: Kind[] = [
  {
    id: 'size',
    label: 'Data size',
    groups: [
      {
        title: 'Bits and bytes',
        wide: true,
        units: [unit('bit', 'bit', 'bits', whole(1)), unit('B', 'B', 'bytes', whole(BYTE))],
      },
      {
        title: 'Decimal, steps of 1000',
        units: [
          unit('kB', 'kB', 'kilobytes', whole(BYTE * K)),
          unit('MB', 'MB', 'megabytes', whole(BYTE * K ** 2n)),
          unit('GB', 'GB', 'gigabytes', whole(BYTE * K ** 3n)),
          unit('TB', 'TB', 'terabytes', whole(BYTE * K ** 4n)),
          unit('PB', 'PB', 'petabytes', whole(BYTE * K ** 5n)),
        ],
      },
      {
        title: 'Binary, steps of 1024',
        units: [
          unit('KiB', 'KiB', 'kibibytes', whole(BYTE * KI)),
          unit('MiB', 'MiB', 'mebibytes', whole(BYTE * KI ** 2n)),
          unit('GiB', 'GiB', 'gibibytes', whole(BYTE * KI ** 3n)),
          unit('TiB', 'TiB', 'tebibytes', whole(BYTE * KI ** 4n)),
          unit('PiB', 'PiB', 'pebibytes', whole(BYTE * KI ** 5n)),
        ],
      },
    ],
  },
  {
    id: 'rate',
    label: 'Data rate',
    groups: [
      {
        title: 'Bits a second, as connections are sold',
        wide: true,
        units: [
          unit('bit/s', 'bit/s', 'bits a second', whole(1)),
          unit('kbit/s', 'kbit/s', 'kilobits a second', whole(K)),
          unit('Mbit/s', 'Mbit/s', 'megabits a second', whole(K ** 2n)),
          unit('Gbit/s', 'Gbit/s', 'gigabits a second', whole(K ** 3n)),
        ],
      },
      {
        title: 'Bytes a second, steps of 1000',
        units: [
          unit('kB/s', 'kB/s', 'kilobytes a second', whole(BYTE * K)),
          unit('MB/s', 'MB/s', 'megabytes a second', whole(BYTE * K ** 2n)),
          unit('GB/s', 'GB/s', 'gigabytes a second', whole(BYTE * K ** 3n)),
        ],
      },
      {
        title: 'Bytes a second, steps of 1024',
        units: [
          unit('KiB/s', 'KiB/s', 'kibibytes a second', whole(BYTE * KI)),
          unit('MiB/s', 'MiB/s', 'mebibytes a second', whole(BYTE * KI ** 2n)),
          unit('GiB/s', 'GiB/s', 'gibibytes a second', whole(BYTE * KI ** 3n)),
        ],
      },
    ],
  },
  {
    id: 'length',
    label: 'Length',
    groups: [
      {
        title: 'Metric',
        units: [
          unit('mm', 'mm', 'millimetres', dec('0.001')),
          unit('cm', 'cm', 'centimetres', dec('0.01')),
          unit('m', 'm', 'metres', whole(1)),
          unit('km', 'km', 'kilometres', whole(1000)),
        ],
      },
      {
        title: 'Imperial and US',
        units: [
          unit('in', 'in', 'inches', dec('0.0254')),
          unit('ft', 'ft', 'feet', dec('0.3048')),
          unit('yd', 'yd', 'yards', dec('0.9144')),
          unit('mi', 'mi', 'miles', dec('1609.344')),
          unit('nmi', 'nmi', 'nautical miles', whole(1852)),
        ],
      },
    ],
  },
  {
    id: 'mass',
    label: 'Mass',
    groups: [
      {
        title: 'Metric',
        units: [
          unit('mg', 'mg', 'milligrams', dec('0.001')),
          unit('g', 'g', 'grams', whole(1)),
          unit('kg', 'kg', 'kilograms', whole(1000)),
          unit('t', 't', 'tonnes', whole(1000000)),
        ],
      },
      {
        title: 'Imperial and US',
        units: [
          unit('oz', 'oz', 'ounces', dec('28.349523125')),
          unit('lb', 'lb', 'pounds', dec('453.59237')),
          unit('st', 'st', 'stone', dec('6350.29318')),
        ],
      },
    ],
  },
  {
    id: 'temperature',
    label: 'Temperature',
    signed: true,
    groups: [
      {
        title: 'Temperature',
        wide: true,
        units: [
          unit('C', '°C', 'degrees Celsius', whole(1), dec('273.15')),
          unit('F', '°F', 'degrees Fahrenheit', ratio(5, 9), ratio(45967, 180)),
          unit('K', 'K', 'kelvin', whole(1)),
        ],
      },
    ],
  },
  {
    id: 'volume',
    label: 'Volume',
    groups: [
      {
        title: 'Metric',
        units: [
          unit('ml', 'ml', 'millilitres', whole(1)),
          unit('l', 'l', 'litres', whole(1000)),
          unit('m3', 'm³', 'cubic metres', whole(1000000)),
        ],
      },
      {
        title: 'US',
        units: [
          unit('us-floz', 'US fl oz', 'US fluid ounces', dec('29.5735295625')),
          unit('us-cup', 'US cup', 'US cups', dec('236.5882365')),
          unit('us-pt', 'US pt', 'US pints', dec('473.176473')),
          unit('us-gal', 'US gal', 'US gallons', dec('3785.411784')),
        ],
      },
      {
        title: 'Imperial',
        units: [
          unit('imp-floz', 'imp fl oz', 'imperial fluid ounces', dec('28.4130625')),
          unit('imp-pt', 'imp pt', 'imperial pints', dec('568.26125')),
          unit('imp-gal', 'imp gal', 'imperial gallons', dec('4546.09')),
        ],
      },
    ],
  },
  {
    id: 'area',
    label: 'Area',
    groups: [
      {
        title: 'Metric',
        units: [
          unit('cm2', 'cm²', 'square centimetres', dec('0.0001')),
          unit('m2', 'm²', 'square metres', whole(1)),
          unit('ha', 'ha', 'hectares', whole(10000)),
          unit('km2', 'km²', 'square kilometres', whole(1000000)),
        ],
      },
      {
        title: 'Imperial and US',
        units: [
          unit('in2', 'in²', 'square inches', dec('0.00064516')),
          unit('ft2', 'ft²', 'square feet', dec('0.09290304')),
          unit('yd2', 'yd²', 'square yards', dec('0.83612736')),
          unit('ac', 'ac', 'acres', dec('4046.8564224')),
          unit('mi2', 'mi²', 'square miles', dec('2589988.110336')),
        ],
      },
    ],
  },
  {
    id: 'speed',
    label: 'Speed',
    groups: [
      {
        title: 'Speed',
        wide: true,
        units: [
          unit('m/s', 'm/s', 'metres a second', whole(1)),
          unit('km/h', 'km/h', 'kilometres an hour', ratio(5, 18)),
          unit('mph', 'mph', 'miles an hour', dec('0.44704')),
          unit('ft/s', 'ft/s', 'feet a second', dec('0.3048')),
          unit('kn', 'kn', 'knots', ratio(1852, 3600)),
        ],
      },
    ],
  },
]

export function kindOf(id: KindId): Kind {
  return KINDS.find((kind) => kind.id === id)!
}

export function unitsOf(id: KindId): Unit[] {
  return kindOf(id).groups.flatMap((group) => group.units)
}

function unitOf(kind: KindId, id: string): Unit {
  return unitsOf(kind).find((u) => u.id === id)!
}

/** The most digits an amount may have, not counting zeros in front: enough
 * for any real quantity, and every answer of this page can be typed back. */
export const MAX_DIGITS = 24

/** What may stand between thousands whatever the notation: a space (plain,
 * no-break, thin or narrow) or an apostrophe, as in Switzerland. */
const NEUTRAL_GROUPS = [' ', ' ', ' ', ' ', "'", '’']

const NOT_A_NUMBER: Record<Mark, string> = {
  point: 'Not a number. Write it as 1500 or 1.5.',
  comma: 'Not a number. Write it as 1500 or 1,5.',
}
const WRONG_GROUPS: Record<Mark, string> = {
  point: 'A comma stands between thousands here, as in 1,000. The decimal mark is a point.',
  comma: 'A point stands between thousands here, as in 1.000. The decimal mark is a comma.',
}

/** Reads an amount in a notation. Thousands may be grouped, but only in
 * threes and with one sign throughout: a number that looks like the other
 * notation is refused, not guessed at. Nothing to read yet (an empty field,
 * or only a sign or a decimal mark) is null, not an error. */
export function parseAmount(text: string, signed = false, mark: Mark = 'point'): Result<Fraction | null> {
  const decimal = DECIMAL[mark]
  const group = GROUP[mark]
  const match = /^([+-]?)(.*)$/s.exec(text.trim().replace(/^−/, '-'))!
  const body = match[2]
  if (body === '' || body === decimal) return ok(null)

  const parts = body.split(decimal)
  let int = parts[0]
  const part = parts[1] ?? ''
  const wrong = () => fail<Fraction | null>(body.includes(group) ? WRONG_GROUPS[mark] : NOT_A_NUMBER[mark])
  if (parts.length > 2 || !/^\d*$/.test(part)) return wrong()
  if (!/^\d*$/.test(int)) {
    const sign = [group, ...NEUTRAL_GROUPS].find((candidate) => int.includes(candidate))
    const groups = sign === undefined ? [] : int.split(sign)
    if (groups.length < 2 || !/^\d{1,3}$/.test(groups[0]) || !groups.slice(1).every((g) => /^\d{3}$/.test(g))) return wrong()
    int = groups.join('')
  }

  if ((int + part).replace(/^0+/, '').length > MAX_DIGITS) return fail(`Too long: at most ${MAX_DIGITS} digits.`)
  let n = BigInt(int + part)
  if (match[1] === '-') n = -n
  if (n < 0n && !signed) return fail('This cannot be below zero.')
  return ok({ n, d: 10n ** BigInt(part.length) })
}

/** Whether an amount is written with a sign between its thousands. */
export function isGrouped(text: string, mark: Mark = 'point'): boolean {
  const whole = text.split(DECIMAL[mark])[0]
  return /\d\D+\d/.test(whole)
}

/** Writes an amount as a plain decimal, without signs between thousands,
 * so that it can be copied anywhere. A whole number is written in full;
 * anything else is rounded to `digits` significant digits. */
export function formatAmount(value: Fraction, digits = 12, mark: Mark = 'point'): string {
  if (value.n === 0n) return '0'
  const sign = value.n < 0n ? '-' : ''
  const n = value.n < 0n ? -value.n : value.n
  const d = value.d
  const int = n / d

  let decimals: number
  if (int > 0n) {
    decimals = Math.max(0, digits - String(int).length)
  } else {
    // The place of the first digit that is not a zero.
    let first = 1
    while (n * 10n ** BigInt(first) < d) first++
    decimals = first - 1 + digits
  }
  const scale = 10n ** BigInt(decimals)
  const rounded = String((2n * n * scale + d) / (2n * d)).padStart(decimals + 1, '0')
  if (decimals === 0) return sign + rounded
  const at = rounded.length - decimals
  const part = rounded.slice(at).replace(/0+$/, '')
  return sign + rounded.slice(0, at) + (part ? DECIMAL[mark] + part : '')
}

/** An amount in one unit, written in every unit of its kind, by unit id.
 * Null while there is nothing to convert. */
export function convert(kind: KindId, from: string, text: string, mark: Mark = 'point'): Result<Record<string, string> | null> {
  const { signed } = kindOf(kind)
  const amount = parseAmount(text, signed, mark)
  if (!amount.ok) return amount
  if (amount.value === null) return ok(null)
  const source = unitOf(kind, from)
  const base = add(mul(amount.value, source.factor), source.offset ?? whole(0))
  if (kind === 'temperature' && base.n < 0n) return fail('Below absolute zero, the lowest temperature there is.')
  const values: Record<string, string> = {}
  for (const u of unitsOf(kind)) {
    values[u.id] = formatAmount(div(sub(base, u.offset ?? whole(0)), u.factor), 12, mark)
  }
  return ok(values)
}

const SPANS: [bigint, string][] = [
  [86400n, 'd'],
  [3600n, 'h'],
  [60n, 'min'],
  [1n, 's'],
]

/** "1 h 2 min 5 s": a number of seconds to the nearest second, without the
 * parts that are zero. Under a second it is written as a decimal. */
export function durationWords(seconds: Fraction, mark: Mark = 'point'): string {
  if (seconds.n * 2n < seconds.d) return `${formatAmount(seconds, 3, mark)} s`
  if (seconds.n < seconds.d) return '1 s'
  let rest = (2n * seconds.n + seconds.d) / (2n * seconds.d)
  const parts: string[] = []
  for (const [length, symbol] of SPANS) {
    const count = rest / length
    rest %= length
    if (count > 0n) parts.push(`${count} ${symbol}`)
  }
  return parts.join(' ')
}

export interface Transfer {
  /** The time in seconds, as a decimal. */
  seconds: string
  /** The same in days, hours, minutes and seconds. */
  words: string
}

type TransferError = { side: 'size' | 'rate'; message: string }

/** How long a size takes at a rate. Null while either is missing; an error
 * names the field it belongs to. */
export function transferTime(
  sizeText: string,
  sizeUnit: string,
  rateText: string,
  rateUnit: string,
  mark: Mark = 'point',
): { ok: true; value: Transfer | null } | { ok: false; error: TransferError } {
  const size = parseAmount(sizeText, false, mark)
  if (!size.ok) return { ok: false, error: { side: 'size', message: size.error } }
  const rate = parseAmount(rateText, false, mark)
  if (!rate.ok) return { ok: false, error: { side: 'rate', message: rate.error } }
  if (size.value === null || rate.value === null) return { ok: true, value: null }
  if (rate.value.n === 0n) return { ok: false, error: { side: 'rate', message: 'At a rate of 0 nothing arrives.' } }
  const bits = mul(size.value, unitOf('size', sizeUnit).factor)
  const bitsPerSecond = mul(rate.value, unitOf('rate', rateUnit).factor)
  const seconds = div(bits, bitsPerSecond)
  return { ok: true, value: { seconds: formatAmount(seconds, 12, mark), words: durationWords(seconds, mark) } }
}
