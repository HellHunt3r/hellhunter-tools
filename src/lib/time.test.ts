import { describe, expect, it } from 'vitest'
import {
  dateToInstant,
  describeIn,
  fieldsIn,
  formatOffset,
  formatUnix,
  fromNow,
  guessUnit,
  isoIn,
  MAX_MS,
  MIN_MS,
  offsetSeconds,
  parseDate,
  parseUnix,
  plainIn,
  timeZones,
  utcMs,
  zonedToInstant,
  type Fields,
} from './time'

const at = (year: number, month: number, day: number, hour = 0, minute = 0, second = 0, ms = 0): Fields => ({
  year,
  month,
  day,
  hour,
  minute,
  second,
  ms,
})

/** The moment of a written date, or a failure of the test. */
function instant(text: string, zone: string) {
  const result = dateToInstant(text, zone)
  if (!result.ok) throw new Error(result.error)
  return result.value
}

describe('parseUnix', () => {
  it('reads seconds, also negative and with a decimal part', () => {
    expect(parseUnix('1700000000')).toEqual({ ok: true, value: { ms: 1700000000000, unit: 's' } })
    expect(parseUnix(' -1 ')).toEqual({ ok: true, value: { ms: -1000, unit: 's' } })
    expect(parseUnix('1700000000.25')).toEqual({ ok: true, value: { ms: 1700000000250, unit: 's' } })
    expect(parseUnix('0')).toEqual({ ok: true, value: { ms: 0, unit: 's' } })
    expect(Object.is(parseUnix('-0').ok && (parseUnix('-0') as { value: { ms: number } }).value.ms, 0)).toBe(true)
  })

  it('guesses the unit from the length', () => {
    expect(guessUnit('1700000000')).toBe('s')
    expect(guessUnit('99999999999')).toBe('s')
    expect(guessUnit('1700000000000')).toBe('ms')
    expect(guessUnit('1700000000000000')).toBe('us')
    expect(guessUnit('1700000000000000000')).toBe('ns')
    expect(guessUnit('-1700000000000')).toBe('ms')
    expect(guessUnit('0001700000000')).toBe('s')
    expect(guessUnit('1700000000000.5')).toBe('s')
  })

  it('keeps the millisecond of a value too long for a number', () => {
    // 1700000000123456789 is not a safe integer.
    expect(parseUnix('1700000000123456789')).toEqual({ ok: true, value: { ms: 1700000000123, unit: 'ns' } })
    expect(parseUnix('1700000000123456')).toEqual({ ok: true, value: { ms: 1700000000123, unit: 'us' } })
  })

  it('drops what is finer than a millisecond towards the past', () => {
    expect(parseUnix('1.9999', 's')).toMatchObject({ value: { ms: 1999 } })
    expect(parseUnix('-1.0001', 's')).toMatchObject({ value: { ms: -1001 } })
    expect(parseUnix('-1', 'us')).toMatchObject({ value: { ms: -1 } })
    expect(parseUnix('-1000', 'us')).toMatchObject({ value: { ms: -1 } })
    expect(parseUnix('999', 'us')).toMatchObject({ value: { ms: 0 } })
  })

  it('takes the unit it is told over the guess', () => {
    expect(parseUnix('1500', 'ms')).toEqual({ ok: true, value: { ms: 1500, unit: 'ms' } })
    expect(parseUnix('1700000000000', 's').ok).toBe(false)
  })

  it('refuses what is not a number or lies outside the years 1 to 9999', () => {
    for (const text of ['', 'abc', '1e9', '0x10', '1,5', '1.', '.5', '12 34']) expect(parseUnix(text).ok).toBe(false)
    expect(parseUnix(String(MAX_MS), 'ms').ok).toBe(true)
    expect(parseUnix(String(MAX_MS + 1), 'ms').ok).toBe(false)
    expect(parseUnix(String(MIN_MS), 'ms').ok).toBe(true)
    expect(parseUnix(String(MIN_MS - 1), 'ms').ok).toBe(false)
    expect(parseUnix('9'.repeat(40)).ok).toBe(false)
  })
})

describe('formatUnix', () => {
  it('writes each unit, and comes back through parseUnix', () => {
    expect(formatUnix(1700000000000, 's')).toBe('1700000000')
    expect(formatUnix(1700000000250, 's')).toBe('1700000000.250')
    expect(formatUnix(-1500, 's')).toBe('-1.500')
    expect(formatUnix(-500, 's')).toBe('-0.500')
    expect(formatUnix(1700000000123, 'ms')).toBe('1700000000123')
    expect(formatUnix(1700000000123, 'us')).toBe('1700000000123000')
    expect(formatUnix(1700000000123, 'ns')).toBe('1700000000123000000')
    expect(formatUnix(0, 'ns')).toBe('0')
    for (const ms of [0, 1, -1, -500, 1700000000123, -62000000000001, MIN_MS, MAX_MS]) {
      for (const unit of ['s', 'ms', 'us', 'ns'] as const) {
        expect(parseUnix(formatUnix(ms, unit), unit)).toEqual({ ok: true, value: { ms, unit } })
      }
    }
  })
})

describe('utcMs', () => {
  it('agrees with Date.UTC, and takes a year below 100 as written', () => {
    expect(utcMs(at(2026, 3, 29, 1, 2, 3, 4))).toBe(Date.UTC(2026, 2, 29, 1, 2, 3, 4))
    expect(new Date(utcMs(at(33, 4, 3))).toISOString()).toBe('0033-04-03T00:00:00.000Z')
  })
})

describe('a zone’s clock', () => {
  it('shows the fields and the offset in winter and in summer', () => {
    const winter = Date.UTC(2026, 0, 15, 12)
    const summer = Date.UTC(2026, 6, 15, 12)
    expect(fieldsIn(winter, 'Europe/Berlin')).toEqual(at(2026, 1, 15, 13))
    expect(fieldsIn(summer, 'Europe/Berlin')).toEqual(at(2026, 7, 15, 14))
    expect(offsetSeconds(winter, 'Europe/Berlin')).toBe(3600)
    expect(offsetSeconds(summer, 'Europe/Berlin')).toBe(7200)
    expect(offsetSeconds(summer, 'America/New_York')).toBe(-4 * 3600)
    expect(offsetSeconds(summer, 'Asia/Kolkata')).toBe(5.5 * 3600)
    expect(offsetSeconds(summer, 'UTC')).toBe(0)
  })

  it('shows midnight as 00, not 24, and keeps the milliseconds', () => {
    expect(fieldsIn(Date.UTC(2026, 0, 1, 0, 0, 0, 7), 'UTC')).toEqual(at(2026, 1, 1, 0, 0, 0, 7))
    expect(fieldsIn(-1, 'UTC')).toEqual(at(1969, 12, 31, 23, 59, 59, 999))
  })

  it('works at both ends of the range', () => {
    expect(isoIn(MIN_MS, 'UTC')).toBe('0001-01-02T00:00:00Z')
    expect(isoIn(MAX_MS, 'UTC')).toBe('9999-12-30T23:59:59.999Z')
    expect(fieldsIn(MIN_MS, 'America/Los_Angeles').year).toBe(1)
    expect(fieldsIn(MAX_MS, 'Pacific/Kiritimati').year).toBe(9999)
  })
})

describe('across a daylight-saving change', () => {
  // Europe/Berlin 2026: forward on 29 March at 02:00 (01:00 UTC), back on
  // 25 October at 03:00 (01:00 UTC).
  const forward = Date.UTC(2026, 2, 29, 1)
  const back = Date.UTC(2026, 9, 25, 1)

  it('Unix time to date: the clock jumps from 01:59:59 to 03:00:00', () => {
    expect(isoIn(forward - 1000, 'Europe/Berlin')).toBe('2026-03-29T01:59:59+01:00')
    expect(isoIn(forward, 'Europe/Berlin')).toBe('2026-03-29T03:00:00+02:00')
  })

  it('Unix time to date: the hour from 02:00 to 03:00 comes twice', () => {
    expect(isoIn(back - 1000, 'Europe/Berlin')).toBe('2026-10-25T02:59:59+02:00')
    expect(isoIn(back, 'Europe/Berlin')).toBe('2026-10-25T02:00:00+01:00')
    expect(isoIn(back + 3600_000, 'Europe/Berlin')).toBe('2026-10-25T03:00:00+01:00')
  })

  it('date to Unix time: either side of the jump forward', () => {
    expect(zonedToInstant(at(2026, 3, 29, 1, 59, 59), 'Europe/Berlin')).toEqual({ kind: 'ok', ms: forward - 1000 })
    expect(zonedToInstant(at(2026, 3, 29, 3), 'Europe/Berlin')).toEqual({ kind: 'ok', ms: forward })
  })

  it('date to Unix time: a time in the skipped hour is moved past it', () => {
    const zoned = zonedToInstant(at(2026, 3, 29, 2, 30), 'Europe/Berlin')
    expect(zoned).toEqual({ kind: 'gap', ms: forward + 30 * 60_000 })
    expect(isoIn(zoned.ms, 'Europe/Berlin')).toBe('2026-03-29T03:30:00+02:00')
  })

  it('date to Unix time: a time in the repeated hour gives both moments', () => {
    expect(zonedToInstant(at(2026, 10, 25, 2, 30), 'Europe/Berlin')).toEqual({
      kind: 'twice',
      ms: back - 30 * 60_000,
      later: back + 30 * 60_000,
    })
    expect(zonedToInstant(at(2026, 10, 25, 1, 59, 59), 'Europe/Berlin').kind).toBe('ok')
    expect(zonedToInstant(at(2026, 10, 25, 3), 'Europe/Berlin')).toEqual({ kind: 'ok', ms: back + 3600_000 })
  })

  it('a day with a change has 23 or 25 hours', () => {
    const midnight = (text: string) => instant(text, 'Europe/Berlin').ms
    expect(midnight('2026-03-30') - midnight('2026-03-29')).toBe(23 * 3600_000)
    expect(midnight('2026-10-26') - midnight('2026-10-25')).toBe(25 * 3600_000)
    expect(midnight('2026-06-02') - midnight('2026-06-01')).toBe(24 * 3600_000)
  })

  it('holds south of the equator and for a half-hour change', () => {
    // Sydney: forward on 4 October 2026 at 02:00, back on 5 April 2026 at 03:00.
    expect(zonedToInstant(at(2026, 10, 4, 2, 30), 'Australia/Sydney').kind).toBe('gap')
    expect(zonedToInstant(at(2026, 4, 5, 2, 30), 'Australia/Sydney').kind).toBe('twice')
    // Lord Howe Island moves by half an hour: 02:00 becomes 02:30.
    expect(zonedToInstant(at(2026, 10, 4, 2, 15), 'Australia/Lord_Howe').kind).toBe('gap')
    expect(zonedToInstant(at(2026, 10, 4, 2, 30), 'Australia/Lord_Howe').kind).toBe('ok')
  })

  it('between two zones: New York and Berlin are 5 hours apart in the weeks their changes differ', () => {
    // The United States change on 8 March 2026, Europe on 29 March.
    const noon = instant('2026-03-20 12:00', 'America/New_York').ms
    expect(plainIn(noon, 'Europe/Berlin')).toBe('2026-03-20 17:00:00')
    const later = instant('2026-04-20 12:00', 'America/New_York').ms
    expect(plainIn(later, 'Europe/Berlin')).toBe('2026-04-20 18:00:00')
  })

  it('every moment of both change days comes back through its date and offset', () => {
    for (const start of [forward, back]) {
      for (let ms = start - 3 * 3600_000; ms <= start + 3 * 3600_000; ms += 15 * 60_000) {
        expect(instant(isoIn(ms, 'Europe/Berlin'), 'UTC').ms).toBe(ms)
        const zoned = zonedToInstant(fieldsIn(ms, 'Europe/Berlin'), 'Europe/Berlin')
        expect(zoned.kind).not.toBe('gap')
        expect(zoned.kind === 'twice' ? [zoned.ms, zoned.later] : [zoned.ms]).toContain(ms)
      }
    }
  })
})

describe('a zone without changes', () => {
  it('reads every time once', () => {
    expect(zonedToInstant(at(2026, 3, 29, 2, 30), 'UTC')).toEqual({ kind: 'ok', ms: Date.UTC(2026, 2, 29, 2, 30) })
    expect(zonedToInstant(at(2026, 3, 29, 2, 30), 'Asia/Tokyo')).toEqual({ kind: 'ok', ms: Date.UTC(2026, 2, 28, 17, 30) })
  })
})

describe('dates as text', () => {
  it('writes offsets', () => {
    expect(formatOffset(0)).toBe('+00:00')
    expect(formatOffset(7200)).toBe('+02:00')
    expect(formatOffset(-12600)).toBe('-03:30')
    expect(formatOffset(3208)).toBe('+00:53:28')
  })

  it('writes a moment plainly and as ISO 8601', () => {
    const ms = Date.UTC(2026, 6, 15, 12, 0, 0, 250)
    expect(plainIn(ms, 'Europe/Berlin')).toBe('2026-07-15 14:00:00.250')
    expect(isoIn(ms, 'Europe/Berlin')).toBe('2026-07-15T14:00:00.250+02:00')
    expect(isoIn(ms, 'UTC')).toBe('2026-07-15T12:00:00.250Z')
    expect(isoIn(0, 'UTC')).toBe('1970-01-01T00:00:00Z')
  })

  it('names the weekday and tells summer time from standard time', () => {
    expect(describeIn(Date.UTC(2026, 6, 15, 12), 'Europe/Berlin')).toEqual({
      weekday: 'Wednesday',
      zoneName: 'Central European Summer Time',
    })
    expect(describeIn(Date.UTC(2026, 0, 15, 12), 'Europe/Berlin').zoneName).toBe('Central European Standard Time')
    // Saturday in UTC, already Sunday in Tokyo.
    expect(describeIn(Date.UTC(2026, 0, 3, 20), 'Asia/Tokyo').weekday).toBe('Sunday')
  })

  it('reads a date with optional time, seconds, fraction and offset', () => {
    expect(parseDate('2026-03-29')).toEqual({ ok: true, value: { fields: at(2026, 3, 29), offset: null } })
    expect(parseDate(' 2026-03-29 14:30 ')).toMatchObject({ value: { fields: at(2026, 3, 29, 14, 30), offset: null } })
    expect(parseDate('2026-03-29T14:30:05.25')).toMatchObject({ value: { fields: at(2026, 3, 29, 14, 30, 5, 250) } })
    expect(parseDate('2026-03-29 14:30:05,123456789')).toMatchObject({ value: { fields: at(2026, 3, 29, 14, 30, 5, 123) } })
    expect(parseDate('2026-03-29T14:30:00Z')).toMatchObject({ value: { offset: 0 } })
    expect(parseDate('2026-03-29 14:30 utc')).toMatchObject({ value: { offset: 0 } })
    expect(parseDate('2026-03-29T14:30:00+02:00')).toMatchObject({ value: { offset: 7200 } })
    expect(parseDate('2026-03-29T14:30:00-0330')).toMatchObject({ value: { offset: -12600 } })
    expect(parseDate('2026-03-29 14:30 +05')).toMatchObject({ value: { offset: 18000 } })
    expect(parseDate('2026-3-9 7:05')).toMatchObject({ value: { fields: at(2026, 3, 9, 7, 5) } })
  })

  it('refuses dates and times that do not exist', () => {
    for (const text of ['2026-02-30', '2026-13-01', '2026-00-10', '2026-01-00', '2026-01-01 24:00', '2026-01-01 12:60', '2026-01-01 12:00:60', '2025-02-29', '0000-01-01']) {
      expect(parseDate(text)).toEqual({ ok: false, error: 'There is no such date or time.' })
    }
    expect(parseDate('2024-02-29').ok).toBe(true)
    expect(parseDate('2026-01-01 12:00 +24:00').ok).toBe(false)
    expect(parseDate('2026-01-01 12:00 +01:60').ok).toBe(false)
  })

  it('refuses other shapes', () => {
    for (const text of ['', 'tomorrow', '29.03.2026', '03/29/2026', '2026-03-29 14', '2026-03-29T14:30:00+2', '26-03-29']) {
      expect(parseDate(text).ok).toBe(false)
    }
  })

  it('lets a written offset win over the zone', () => {
    expect(instant('2026-07-15T12:00:00Z', 'Asia/Tokyo')).toEqual({ ms: Date.UTC(2026, 6, 15, 12), how: 'offset' })
    expect(instant('2026-07-15 12:00', 'Asia/Tokyo')).toEqual({ ms: Date.UTC(2026, 6, 15, 3), how: 'ok' })
    // The way to mean the second 02:30 on the day the clocks go back.
    expect(instant('2026-10-25 02:30 +01:00', 'Europe/Berlin').ms).toBe(Date.UTC(2026, 9, 25, 1, 30))
  })

  it('says how a date in a change was read', () => {
    expect(instant('2026-03-29 02:30', 'Europe/Berlin').how).toBe('gap')
    expect(instant('2026-10-25 02:30', 'Europe/Berlin')).toMatchObject({ how: 'twice', later: Date.UTC(2026, 9, 25, 1, 30) })
  })

  it('refuses a date outside the range', () => {
    expect(dateToInstant('0001-01-01', 'UTC').ok).toBe(false)
    expect(dateToInstant('0001-01-02', 'UTC').ok).toBe(true)
    expect(dateToInstant('9999-12-31', 'UTC').ok).toBe(false)
  })
})

describe('timeZones', () => {
  it('lists UTC first and once, and zones the clock accepts', () => {
    const zones = timeZones()
    expect(zones[0]).toBe('UTC')
    expect(zones.filter((zone) => zone === 'UTC')).toHaveLength(1)
    expect(zones).toContain('Europe/Berlin')
    for (const zone of zones) expect(() => fieldsIn(0, zone)).not.toThrow()
  })
})

describe('fromNow', () => {
  const now = Date.UTC(2026, 0, 1)
  it('uses the largest unit that fits, rounded down', () => {
    expect(fromNow(now, now)).toBe('now')
    expect(fromNow(now + 999, now)).toBe('now')
    expect(fromNow(now + 59_000, now)).toBe('in 59 seconds')
    expect(fromNow(now + 60_000, now)).toBe('in 1 minute')
    expect(fromNow(now - 3 * 3600_000 - 59 * 60_000, now)).toBe('3 hours ago')
    expect(fromNow(now - 400 * 86_400_000, now)).toBe('about 1 year ago')
    expect(fromNow(now + 364 * 86_400_000, now)).toBe('in 364 days')
    expect(fromNow(0, now)).toBe('about 56 years ago')
  })
})
