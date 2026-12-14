/** The clock, the stopwatch and the timer: how a time is written, how a
 * duration is read, and how the page's settings are kept in the address.
 * The settings stand after the "#", which a browser never sends to a
 * server, so they survive a bookmark without anything being stored. */

import type { Result } from './encoding'
import { describeIn, fieldsIn, offsetSeconds, type Fields } from './time'

const ok = <T>(value: T): Result<T> => ({ ok: true, value })
const fail = <T = never>(error: string): Result<T> => ({ ok: false, error })

const two = (n: number) => String(n).padStart(2, '0')

// ── Settings in the address ─────────────────────────────────────

export const MODES = ['clock', 'stopwatch', 'timer'] as const
export type Mode = (typeof MODES)[number]

export const MODE_NAMES: Record<Mode, string> = { clock: 'Clock', stopwatch: 'Stopwatch', timer: 'Timer' }

export type Hours = 12 | 24

export interface Settings {
  mode: Mode
  hours: Hours
  /** Whether the clock shows seconds. */
  seconds: boolean
  /** The clock's time zone; empty for the device's own. */
  zone: string
  /** A second zone shown under the clock; empty for none. */
  also: string
  /** Whether the timer's end opens a pop-up that has to be closed. */
  popup: boolean
  /** Whether the timer beeps at its end. */
  sound: boolean
  /** Whether the timer shows a system notification at its end. */
  notify: boolean
  /** The timer's duration as it was typed. */
  duration: string
}

/** What a page shows without anything in the address. `hours` is the
 * device's own habit, so it is passed in. */
export function defaultSettings(hours: Hours): Settings {
  return { mode: 'clock', hours, seconds: true, zone: '', also: '', popup: true, sound: true, notify: false, duration: '5:00' }
}

/** Whether the browser knows a time zone by this name. */
export function isZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone })
    return zone !== ''
  } catch {
    return false
  }
}

/** 12 or 24, as the device writes a time. */
export function deviceHours(): Hours {
  const cycle = new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hourCycle
  return cycle === 'h11' || cycle === 'h12' ? 12 : 24
}

const SWITCH: Record<string, boolean> = { '1': true, '0': false }

/** Reads the part of the address after "#". An entry that is unknown or
 * makes no sense is passed over, and the default stands in its place. */
export function parseSettings(hash: string, defaults: Settings): Settings {
  const settings = { ...defaults }
  for (const entry of hash.replace(/^#/, '').split('&')) {
    const at = entry.indexOf('=')
    if (at < 1) continue
    const key = entry.slice(0, at)
    let value: string
    try {
      value = decodeURIComponent(entry.slice(at + 1))
    } catch {
      continue
    }
    if (key === 'mode' && (MODES as readonly string[]).includes(value)) settings.mode = value as Mode
    else if (key === 'hours' && (value === '12' || value === '24')) settings.hours = Number(value) as Hours
    else if (key === 'seconds' && value in SWITCH) settings.seconds = SWITCH[value]
    else if (key === 'popup' && value in SWITCH) settings.popup = SWITCH[value]
    else if (key === 'sound' && value in SWITCH) settings.sound = SWITCH[value]
    else if (key === 'notify' && value in SWITCH) settings.notify = SWITCH[value]
    else if (key === 'zone' && isZone(value)) settings.zone = value
    else if (key === 'also' && isZone(value)) settings.also = value
    else if (key === 'duration' && parseDuration(value).ok) settings.duration = value.trim()
  }
  return settings
}

/** The settings as they stand after the "#": only what differs from the
 * default, so the plain address is the plain page. A zone keeps its slash
 * and a duration its colons, which are allowed there and easier to read. */
export function formatSettings(settings: Settings, defaults: Settings): string {
  const entries: [string, string][] = []
  const onOff = (on: boolean) => (on ? '1' : '0')
  if (settings.mode !== defaults.mode) entries.push(['mode', settings.mode])
  if (settings.hours !== defaults.hours) entries.push(['hours', String(settings.hours)])
  if (settings.seconds !== defaults.seconds) entries.push(['seconds', onOff(settings.seconds)])
  if (settings.zone !== defaults.zone) entries.push(['zone', settings.zone])
  if (settings.also !== defaults.also) entries.push(['also', settings.also])
  if (settings.popup !== defaults.popup) entries.push(['popup', onOff(settings.popup)])
  if (settings.sound !== defaults.sound) entries.push(['sound', onOff(settings.sound)])
  if (settings.notify !== defaults.notify) entries.push(['notify', onOff(settings.notify)])
  if (settings.duration !== defaults.duration && parseDuration(settings.duration).ok) entries.push(['duration', settings.duration.trim()])
  return entries.map(([key, value]) => `${key}=${encodeURIComponent(value).replace(/%2F/g, '/').replace(/%3A/g, ':')}`).join('&')
}

// ── The clock ───────────────────────────────────────────────────

/** A time of day as a clock writes it: 14:32:07, or 2:32:07 with "pm"
 * apart, so that a page can set the two in different sizes. */
export function clockParts(
  fields: Pick<Fields, 'hour' | 'minute' | 'second'>,
  { hours, seconds }: { hours: Hours; seconds: boolean },
): { time: string; period: '' | 'am' | 'pm' } {
  const tail = `:${two(fields.minute)}${seconds ? `:${two(fields.second)}` : ''}`
  if (hours === 24) return { time: two(fields.hour) + tail, period: '' }
  return { time: `${fields.hour % 12 || 12}${tail}`, period: fields.hour < 12 ? 'am' : 'pm' }
}

/** The same in one piece: 14:32:07 or 2:32:07 pm. */
export function clockText(fields: Pick<Fields, 'hour' | 'minute' | 'second'>, options: { hours: Hours; seconds: boolean }): string {
  const { time, period } = clockParts(fields, options)
  return period ? `${time} ${period}` : time
}

/** The time of day in a zone at a moment. */
export function clockIn(ms: number, zone: string, options: { hours: Hours; seconds: boolean }): string {
  return clockText(fieldsIn(ms, zone), options)
}

/** Monday, 14 December 2026: the date in a zone at a moment. Put together
 * from its parts, so that it reads the same in every browser. */
export function dateLine(ms: number, zone: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: zone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).formatToParts(ms)
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? ''
  return `${value('weekday')}, ${value('day')} ${value('month')} ${value('year')}`
}

/** The zone's own name at a moment, which tells summer time from standard
 * time: "Central European Standard Time". */
export function zoneName(ms: number, zone: string): string {
  return describeIn(ms, zone).zoneName
}

/** How far the clocks of `other` are from those of `zone` at a moment, in
 * words: "6 hours behind", "5 hours 30 minutes ahead", "the same time". */
export function zoneDifference(ms: number, zone: string, other: string): string {
  const seconds = offsetSeconds(ms, other) - offsetSeconds(ms, zone)
  if (seconds === 0) return 'the same time'
  const minutes = Math.round(Math.abs(seconds) / 60)
  const count = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`
  const parts = [Math.floor(minutes / 60) ? count(Math.floor(minutes / 60), 'hour') : '', minutes % 60 ? count(minutes % 60, 'minute') : '']
  return `${parts.filter(Boolean).join(' ')} ${seconds > 0 ? 'ahead' : 'behind'}`
}

// ── The stopwatch ───────────────────────────────────────────────

/** A running time to the hundredth of a second: 01:23.45, and 1:01:23.45
 * from an hour on. What is finer is dropped, never rounded up: a stopwatch
 * must not show a time that has not passed yet. */
export function stopwatchText(ms: number): string {
  const hundredths = Math.floor(Math.max(0, ms) / 10)
  const seconds = Math.floor(hundredths / 100)
  const hours = Math.floor(seconds / 3600)
  const rest = `${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}.${two(hundredths % 100)}`
  return hours ? `${hours}:${rest}` : rest
}

export interface Lap {
  number: number
  /** The time of this lap alone. */
  lap: string
  /** The time on the stopwatch when the lap ended. */
  total: string
}

/** The laps as rows, from the totals the stopwatch showed at each press. */
export function lapRows(totals: number[]): Lap[] {
  return totals.map((total, index) => ({
    number: index + 1,
    lap: stopwatchText(total - (index ? totals[index - 1] : 0)),
    total: stopwatchText(total),
  }))
}

/** The laps as text to copy, a line each. */
export function lapsText(totals: number[]): string {
  return lapRows(totals)
    .map((row) => `Lap ${row.number}\t${row.lap}\t${row.total}`)
    .join('\n')
}

// ── The timer ───────────────────────────────────────────────────

/** The longest timer: one second short of a hundred hours. */
export const MAX_DURATION_MS = (100 * 3600 - 1) * 1000

const DURATION_HELP = 'Write minutes (25), minutes and seconds (1:30) or hours, minutes and seconds (1:00:00).'

/** Reads a duration into milliseconds. A bare number is minutes; with one
 * colon it is minutes and seconds, with two hours, minutes and seconds. */
export function parseDuration(text: string): Result<number> {
  const match = /^(\d{1,4})(?::(\d{1,2}))?(?::(\d{1,2}))?$/.exec(text.trim())
  if (!match) return fail(DURATION_HELP)
  const numbers = match.slice(1).filter((part) => part !== undefined).map(Number)
  const [hours, minutes, seconds] = numbers.length === 3 ? numbers : numbers.length === 2 ? [0, ...numbers] : [0, numbers[0], 0]
  // With a colon before it, a part counts up to 59. The first part may be
  // larger: 90:00 is an hour and a half.
  if (seconds > 59 || (numbers.length === 3 && minutes > 59)) return fail(DURATION_HELP)
  const ms = ((hours * 60 + minutes) * 60 + seconds) * 1000
  if (ms === 0) return fail('A timer needs at least one second.')
  if (ms > MAX_DURATION_MS) return fail('The longest timer is 99:59:59.')
  return ok(ms)
}

/** The time left as a timer shows it: 24:10, and 1:00:00 from an hour on.
 * A started second counts as a whole one, so the timer shows 00:01 until
 * the very end and 00:00 only when the time is up. */
export function countdownText(ms: number): string {
  const seconds = Math.ceil(Math.max(0, ms) / 1000)
  const hours = Math.floor(seconds / 3600)
  const rest = `${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`
  return hours ? `${hours}:${rest}` : rest
}

/** While the pop-up of a finished timer is open, the beep comes again this
 * often, and stops by itself after this long: a timer that ends in an
 * empty room must not beep all night. */
export const BEEP_EVERY_MS = 2000
export const BEEP_FOR_MS = 5 * 60_000

/** Which beep is due at a moment, counted from 0 at `since`, the end of
 * the timer; null once the beeping is over. Whoever beeps keeps the number
 * of the last one and beeps when this one is higher. Counting the beeps
 * from the end, and not the time since the last one, keeps their pace
 * when the moments asked about come a little early or late. */
export function beepNumber(now: number, since: number): number | null {
  const passed = now - since
  return passed < 0 || passed >= BEEP_FOR_MS ? null : Math.floor(passed / BEEP_EVERY_MS)
}

// ── The tab's title ─────────────────────────────────────────────

/** What the browser tab reads, so the time is in view while another tab
 * is open: "14:32 · Clock". */
export function titleText(value: string, mode: Mode): string {
  return `${value} · ${MODE_NAMES[mode]}`
}
