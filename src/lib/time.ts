/** Unix time, dates and time zones. A moment is kept as milliseconds since
 * 1970-01-01 00:00 UTC. The time zone rules come from the browser (Intl), so
 * no zone data is shipped and none is fetched. Nothing here throws on what a
 * visitor types: the parsers answer with the value or with a message. */

import type { Result } from './encoding'

const ok = <T>(value: T): Result<T> => ({ ok: true, value })
const fail = <T = never>(error: string): Result<T> => ({ ok: false, error })

/** A date and time as a clock shows it, without a zone. */
export interface Fields {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
  ms: number
}

/** The moment at which UTC shows these fields. Unlike Date.UTC, a year
 * below 100 is that year, not 19xx. */
export function utcMs(f: Fields): number {
  const date = new Date(0)
  date.setUTCFullYear(f.year, f.month - 1, f.day)
  date.setUTCHours(f.hour, f.minute, f.second, f.ms)
  return date.getTime()
}

/** The years 1 to 9999, less a day at each end so that the date stays in
 * those years in every time zone. */
export const MIN_MS = utcMs({ year: 1, month: 1, day: 2, hour: 0, minute: 0, second: 0, ms: 0 })
export const MAX_MS = utcMs({ year: 9999, month: 12, day: 31, hour: 0, minute: 0, second: 0, ms: 0 }) - 1

const OUT_OF_RANGE = 'That is outside the years this page handles (1 to 9999).'

const inRange = (ms: number) => ms >= MIN_MS && ms <= MAX_MS

// ── Unix time ───────────────────────────────────────────────────

export type Unit = 's' | 'ms' | 'us' | 'ns'

/** `shift`: by how many digits the decimal point moves to reach milliseconds. */
export const UNITS: { unit: Unit; label: string; shift: number }[] = [
  { unit: 's', label: 'Seconds', shift: 3 },
  { unit: 'ms', label: 'Milliseconds', shift: 0 },
  { unit: 'us', label: 'Microseconds', shift: -3 },
  { unit: 'ns', label: 'Nanoseconds', shift: -6 },
]

const shiftOf = (unit: Unit) => UNITS.find((u) => u.unit === unit)!.shift

/** The unit a bare number most likely has, by its length. Seconds with up
 * to 11 digits reach past the year 5000, so a longer number is a finer
 * unit. A number with a decimal point is seconds. */
export function guessUnit(text: string): Unit {
  const match = /^[+-]?0*(\d*)(\.\d+)?$/.exec(text.trim())
  if (!match || match[2]) return 's'
  const digits = match[1].length
  return digits <= 11 ? 's' : digits <= 14 ? 'ms' : digits <= 17 ? 'us' : 'ns'
}

/** Reads a Unix time. The digits are moved as text, so a nanosecond value,
 * which is too long for a JavaScript number, loses nothing above the
 * millisecond. What is finer than a millisecond is dropped, towards the past. */
export function parseUnix(text: string, unit: Unit | 'auto' = 'auto'): Result<{ ms: number; unit: Unit }> {
  const match = /^([+-]?)(\d+)(?:\.(\d+))?$/.exec(text.trim())
  if (!match) return fail('Unix time is a number, such as 1700000000.')
  const used = unit === 'auto' ? guessUnit(text) : unit
  const shift = shiftOf(used)
  const negative = match[1] === '-'
  const whole = match[2]
  const fraction = match[3] ?? ''

  let kept: string
  let dropped: string
  if (shift >= 0) {
    kept = whole + fraction.slice(0, shift).padEnd(shift, '0')
    dropped = fraction.slice(shift)
  } else {
    kept = whole.slice(0, shift)
    dropped = whole.slice(shift) + fraction
  }
  kept = kept.replace(/^0+(?=\d)/, '') || '0'
  if (kept.length > 15) return fail(OUT_OF_RANGE)

  let ms = Number(kept)
  if (negative) ms = /[1-9]/.test(dropped) ? -ms - 1 : -ms
  if (ms === 0) ms = 0 // not -0
  return inRange(ms) ? ok({ ms, unit: used }) : fail(OUT_OF_RANGE)
}

/** A moment as Unix time in a unit. Seconds get a decimal part only when
 * the moment is not on a whole second. */
export function formatUnix(ms: number, unit: Unit): string {
  if (unit === 'ms') return String(ms)
  if (unit === 'us') return String(BigInt(ms) * 1000n)
  if (unit === 'ns') return String(BigInt(ms) * 1000000n)
  const abs = Math.abs(ms)
  const part = abs % 1000
  const seconds = `${ms < 0 ? '-' : ''}${Math.floor(abs / 1000)}`
  return part === 0 ? seconds : `${seconds}.${String(part).padStart(3, '0')}`
}

// ── Time zones ──────────────────────────────────────────────────

/** Every zone the browser knows, UTC first. */
export function timeZones(): string[] {
  const known = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : []
  return ['UTC', ...known.filter((zone) => zone !== 'UTC')]
}

/** The zone the visitor's device is set to. */
export function localZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
}

/** The zones a page offers to choose from: every zone the browser knows,
 * and the device's own, which can go by a name that list does not use. */
export function zoneChoices(): string[] {
  const all = timeZones()
  const local = localZone()
  return all.includes(local) ? all : [...all, local]
}

const clocks = new Map<string, Intl.DateTimeFormat>()

function clock(zone: string): Intl.DateTimeFormat {
  let format = clocks.get(zone)
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    })
    clocks.set(zone, format)
  }
  return format
}

/** What a clock in the zone shows at a moment. */
export function fieldsIn(ms: number, zone: string): Fields {
  const fields: Fields = { year: 0, month: 0, day: 0, hour: 0, minute: 0, second: 0, ms: ((ms % 1000) + 1000) % 1000 }
  for (const part of clock(zone).formatToParts(ms)) {
    if (part.type in fields) fields[part.type as keyof Fields] = Number(part.value)
  }
  return fields
}

/** How far the zone is ahead of UTC at a moment, in seconds. Seconds, not
 * minutes: before standard time a town's offset was its sun time, such as
 * +00:53:28 for Berlin. */
export function offsetSeconds(ms: number, zone: string): number {
  return (utcMs(fieldsIn(ms, zone)) - ms) / 1000
}

const DAY = 86_400_000

/** The moment at which a clock in the zone shows the fields.
 * - `ok`: there is exactly one.
 * - `gap`: there is none, because the clocks were put forward over it. The
 *   answer is the moment the clock would have reached without the change.
 * - `twice`: the clocks were put back and showed this time twice. The
 *   answer is the first, `later` the second. */
export type Zoned = { kind: 'ok' | 'gap'; ms: number } | { kind: 'twice'; ms: number; later: number }

export function zonedToInstant(fields: Fields, zone: string): Zoned {
  const wall = utcMs(fields)
  // The offsets on both sides of any change close to this time. A moment
  // fits when the zone really has that offset then.
  const before = offsetSeconds(wall - DAY, zone)
  const after = offsetSeconds(wall + DAY, zone)
  const fits = [...new Set([before, after])]
    .map((offset) => ({ offset, ms: wall - offset * 1000 }))
    .filter((candidate) => offsetSeconds(candidate.ms, zone) === candidate.offset)
    .map((candidate) => candidate.ms)
    .sort((a, b) => a - b)
  if (fits.length === 2) return { kind: 'twice', ms: fits[0], later: fits[1] }
  if (fits.length === 1) return { kind: 'ok', ms: fits[0] }
  return { kind: 'gap', ms: wall - before * 1000 }
}

// ── Dates as text ───────────────────────────────────────────────

const two = (n: number) => String(n).padStart(2, '0')

/** +01:00, -03:30, and +00:53:28 for an offset that is not on a minute. */
export function formatOffset(seconds: number): string {
  const abs = Math.abs(seconds)
  const text = `${seconds < 0 ? '-' : '+'}${two(Math.floor(abs / 3600))}:${two(Math.floor(abs / 60) % 60)}`
  return abs % 60 === 0 ? text : `${text}:${two(abs % 60)}`
}

function dateText(f: Fields, separator: string): string {
  const date = `${String(f.year).padStart(4, '0')}-${two(f.month)}-${two(f.day)}`
  const time = `${two(f.hour)}:${two(f.minute)}:${two(f.second)}`
  return `${date}${separator}${time}${f.ms ? `.${String(f.ms).padStart(3, '0')}` : ''}`
}

/** 2026-03-29 14:30:00, as a clock in the zone shows the moment. */
export function plainIn(ms: number, zone: string): string {
  return dateText(fieldsIn(ms, zone), ' ')
}

/** ISO 8601 with the zone's offset: 2026-03-29T14:30:00+02:00, or Z for UTC. */
export function isoIn(ms: number, zone: string): string {
  const text = dateText(fieldsIn(ms, zone), 'T')
  return zone === 'UTC' ? `${text}Z` : text + formatOffset(offsetSeconds(ms, zone))
}

/** The weekday and the zone's name at a moment, which tells summer time
 * from standard time: "Sunday", "Central European Summer Time". */
export function describeIn(ms: number, zone: string): { weekday: string; zoneName: string } {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: zone, weekday: 'long', timeZoneName: 'long' }).formatToParts(ms)
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? ''
  return { weekday: value('weekday'), zoneName: value('timeZoneName') }
}

const DATE =
  /^(\d{4})-(\d{1,2})-(\d{1,2})(?:(?:T|\s+)(\d{1,2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,9}))?)?)?\s*(Z|UTC|GMT|[+-]\d{2}(?::?\d{2})?)?$/i

/** Reads a date with an optional time and an optional offset:
 * 2026-03-29, 2026-03-29 14:30, 2026-03-29T14:30:00.250+02:00, ...Z.
 * `offset` is in seconds, null when none was written. */
export function parseDate(text: string): Result<{ fields: Fields; offset: number | null }> {
  const match = DATE.exec(text.trim())
  if (!match) return fail('Write the date as 2026-03-29 14:30:00. The time is optional, and so are its seconds.')
  const [year, month, day, hour, minute, second] = match.slice(1, 7).map((part) => Number(part ?? 0))
  const fields: Fields = { year, month, day, hour, minute, second, ms: Number((match[7] ?? '').slice(0, 3).padEnd(3, '0')) }

  // A date is real when turning it into a moment and back gives it again:
  // 30 February would come back as 2 March.
  const back = new Date(utcMs(fields))
  const real =
    year >= 1 &&
    back.getUTCFullYear() === year &&
    back.getUTCMonth() === month - 1 &&
    back.getUTCDate() === day &&
    back.getUTCHours() === hour &&
    back.getUTCMinutes() === minute &&
    back.getUTCSeconds() === second
  if (!real) return fail('There is no such date or time.')

  const zone = match[8]
  if (zone === undefined) return ok({ fields, offset: null })
  if (!/^[+-]/.test(zone)) return ok({ fields, offset: 0 })
  const digits = zone.slice(1).replace(':', '')
  const hours = Number(digits.slice(0, 2))
  const minutes = Number(digits.slice(2) || 0)
  if (hours > 23 || minutes > 59) return fail('The offset must be between -23:59 and +23:59.')
  return ok({ fields, offset: (zone[0] === '-' ? -1 : 1) * (hours * 3600 + minutes * 60) })
}

/** How a written date became a moment: by the offset written with it, or by
 * the zone's rules (see Zoned). */
export type DateReading = { ms: number; how: 'offset' | 'ok' | 'gap' } | { ms: number; how: 'twice'; later: number }

/** The moment a written date means. An offset written with the date wins
 * over the zone. */
export function dateToInstant(text: string, zone: string): Result<DateReading> {
  const parsed = parseDate(text)
  if (!parsed.ok) return parsed
  const { fields, offset } = parsed.value
  let reading: DateReading
  if (offset !== null) {
    reading = { ms: utcMs(fields) - offset * 1000, how: 'offset' }
  } else {
    const zoned = zonedToInstant(fields, zone)
    reading = zoned.kind === 'twice' ? { ms: zoned.ms, how: 'twice', later: zoned.later } : { ms: zoned.ms, how: zoned.kind }
  }
  return inRange(reading.ms) ? ok(reading) : fail(OUT_OF_RANGE)
}

// ── From now ────────────────────────────────────────────────────

const STEPS: { unit: Intl.RelativeTimeFormatUnit; seconds: number }[] = [
  { unit: 'year', seconds: 31_557_600 },
  { unit: 'day', seconds: 86_400 },
  { unit: 'hour', seconds: 3600 },
  { unit: 'minute', seconds: 60 },
  { unit: 'second', seconds: 1 },
]

/** "in 3 hours", "2 days ago", in the largest unit that fits, rounded down.
 * A year is 365.25 days here, so years are marked as about. */
export function fromNow(ms: number, now: number): string {
  const seconds = Math.trunc((ms - now) / 1000)
  if (seconds === 0) return 'now'
  const step = STEPS.find((s) => Math.abs(seconds) >= s.seconds)!
  const text = new Intl.RelativeTimeFormat('en', { numeric: 'always' }).format(Math.trunc(seconds / step.seconds), step.unit)
  return step.unit === 'year' ? `about ${text}` : text
}
