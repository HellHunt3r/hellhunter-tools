import { describe, expect, it } from 'vitest'
import {
  BEEP_EVERY_MS,
  BEEP_FOR_MS,
  beepNumber,
  clockIn,
  clockParts,
  clockText,
  countdownText,
  dateLine,
  defaultSettings,
  formatSettings,
  isZone,
  lapRows,
  lapsText,
  parseDuration,
  parseSettings,
  stopwatchText,
  titleText,
  zoneDifference,
} from './clock'

const at = (hour: number, minute: number, second: number) => ({ hour, minute, second })
const DEFAULTS = defaultSettings(24)

/** 14 December 2026, 13:32:07 UTC: winter in the north. */
const WINTER = Date.UTC(2026, 11, 14, 13, 32, 7)
/** 14 July 2026, 13:32:07 UTC. */
const SUMMER = Date.UTC(2026, 6, 14, 13, 32, 7)

describe('parseSettings', () => {
  it('gives the defaults for an empty address', () => {
    expect(parseSettings('', DEFAULTS)).toEqual(DEFAULTS)
    expect(parseSettings('#', DEFAULTS)).toEqual(DEFAULTS)
  })

  it('reads every setting', () => {
    expect(parseSettings('#mode=timer&hours=12&seconds=0&zone=Europe/Berlin&also=UTC&popup=0&sound=0&notify=1&duration=25:00', DEFAULTS)).toEqual({
      mode: 'timer',
      hours: 12,
      seconds: false,
      zone: 'Europe/Berlin',
      also: 'UTC',
      popup: false,
      sound: false,
      notify: true,
      duration: '25:00',
    })
  })

  it('reads an encoded value, and a zone with a plus sign', () => {
    expect(parseSettings('#zone=Europe%2FBerlin', DEFAULTS).zone).toBe('Europe/Berlin')
    expect(parseSettings('#zone=Etc/GMT+1', DEFAULTS).zone).toBe('Etc/GMT+1')
  })

  it('passes over what it does not know or cannot use', () => {
    expect(parseSettings('#mode=alarm&hours=13&seconds=yes&zone=Mars/Olympus&duration=soon&other=1&=x&%E0%A4%A', DEFAULTS)).toEqual(DEFAULTS)
  })

  it('keeps the settings that are right next to one that is wrong', () => {
    expect(parseSettings('#mode=nope&seconds=0', DEFAULTS)).toEqual({ ...DEFAULTS, seconds: false })
  })
})

describe('formatSettings', () => {
  it('writes nothing for the defaults', () => {
    expect(formatSettings(DEFAULTS, DEFAULTS)).toBe('')
  })

  it('writes only what differs, with slashes and colons left readable', () => {
    expect(formatSettings({ ...DEFAULTS, zone: 'America/New_York', duration: '1:30:00' }, DEFAULTS)).toBe('zone=America/New_York&duration=1:30:00')
  })

  it('writes the hours when they differ from the device’s', () => {
    expect(formatSettings({ ...DEFAULTS, hours: 12 }, DEFAULTS)).toBe('hours=12')
    expect(formatSettings({ ...DEFAULTS, hours: 12 }, defaultSettings(12))).toBe('')
  })

  it('leaves out a duration that cannot be read', () => {
    expect(formatSettings({ ...DEFAULTS, duration: 'soon' }, DEFAULTS)).toBe('')
  })

  it('gives back the same settings when read again', () => {
    const settings = { mode: 'stopwatch', hours: 12, seconds: false, zone: 'Etc/GMT+1', also: 'Asia/Kolkata', popup: false, sound: false, notify: true, duration: '90' } as const
    expect(parseSettings(`#${formatSettings(settings, DEFAULTS)}`, DEFAULTS)).toEqual(settings)
  })
})

describe('isZone', () => {
  it('knows a zone of the browser and no other', () => {
    expect(isZone('Europe/Berlin')).toBe(true)
    expect(isZone('UTC')).toBe(true)
    expect(isZone('Mars/Olympus')).toBe(false)
    expect(isZone('')).toBe(false)
  })
})

describe('clockText', () => {
  it('writes 24 hours with two digits each', () => {
    expect(clockText(at(14, 32, 7), { hours: 24, seconds: true })).toBe('14:32:07')
    expect(clockText(at(0, 5, 0), { hours: 24, seconds: true })).toBe('00:05:00')
    expect(clockText(at(9, 5, 59), { hours: 24, seconds: false })).toBe('09:05')
  })

  it('writes 12 hours with am and pm, and twelve for midnight and noon', () => {
    expect(clockText(at(14, 32, 7), { hours: 12, seconds: true })).toBe('2:32:07 pm')
    expect(clockText(at(0, 5, 0), { hours: 12, seconds: false })).toBe('12:05 am')
    expect(clockText(at(12, 0, 0), { hours: 12, seconds: false })).toBe('12:00 pm')
    expect(clockText(at(11, 59, 59), { hours: 12, seconds: true })).toBe('11:59:59 am')
  })

  it('gives the period apart', () => {
    expect(clockParts(at(23, 1, 2), { hours: 12, seconds: false })).toEqual({ time: '11:01', period: 'pm' })
    expect(clockParts(at(23, 1, 2), { hours: 24, seconds: false })).toEqual({ time: '23:01', period: '' })
  })
})

describe('clockIn and dateLine', () => {
  it('show the time of a zone', () => {
    expect(clockIn(WINTER, 'UTC', { hours: 24, seconds: true })).toBe('13:32:07')
    expect(clockIn(WINTER, 'Europe/Berlin', { hours: 24, seconds: false })).toBe('14:32')
    expect(clockIn(SUMMER, 'Europe/Berlin', { hours: 24, seconds: false })).toBe('15:32')
  })

  it('show the date of a zone, which can be another day', () => {
    expect(dateLine(WINTER, 'UTC')).toBe('Monday, 14 December 2026')
    expect(dateLine(WINTER, 'Pacific/Auckland')).toBe('Tuesday, 15 December 2026')
  })
})

describe('zoneDifference', () => {
  it('says how far the other zone is ahead or behind', () => {
    expect(zoneDifference(WINTER, 'Europe/Berlin', 'America/New_York')).toBe('6 hours behind')
    expect(zoneDifference(WINTER, 'UTC', 'Europe/Berlin')).toBe('1 hour ahead')
    expect(zoneDifference(SUMMER, 'UTC', 'Europe/Berlin')).toBe('2 hours ahead')
  })

  it('names the minutes of a zone that is not on the hour', () => {
    expect(zoneDifference(WINTER, 'UTC', 'Asia/Kolkata')).toBe('5 hours 30 minutes ahead')
    expect(zoneDifference(WINTER, 'Asia/Kolkata', 'Asia/Kathmandu')).toBe('15 minutes ahead')
  })

  it('says when both show the same time', () => {
    expect(zoneDifference(WINTER, 'Europe/Berlin', 'Europe/Paris')).toBe('the same time')
  })
})

describe('stopwatchText', () => {
  it('counts to the hundredth and drops what is finer', () => {
    expect(stopwatchText(0)).toBe('00:00.00')
    expect(stopwatchText(9)).toBe('00:00.00')
    expect(stopwatchText(83_459)).toBe('01:23.45')
    expect(stopwatchText(59 * 60_000 + 59_999)).toBe('59:59.99')
  })

  it('shows hours from an hour on', () => {
    expect(stopwatchText(3_600_000)).toBe('1:00:00.00')
    expect(stopwatchText(25 * 3_600_000 + 61_230)).toBe('25:01:01.23')
  })

  it('never goes below zero', () => {
    expect(stopwatchText(-5)).toBe('00:00.00')
  })
})

describe('laps', () => {
  it('gives each lap its own time and the total', () => {
    expect(lapRows([10_000, 25_500, 26_000])).toEqual([
      { number: 1, lap: '00:10.00', total: '00:10.00' },
      { number: 2, lap: '00:15.50', total: '00:25.50' },
      { number: 3, lap: '00:00.50', total: '00:26.00' },
    ])
  })

  it('writes them a line each to copy', () => {
    expect(lapsText([10_000, 25_500])).toBe('Lap 1\t00:10.00\t00:10.00\nLap 2\t00:15.50\t00:25.50')
    expect(lapsText([])).toBe('')
  })
})

describe('parseDuration', () => {
  const ms = (text: string) => {
    const result = parseDuration(text)
    return result.ok ? result.value : result.error
  }

  it('reads a bare number as minutes', () => {
    expect(ms('25')).toBe(25 * 60_000)
    expect(ms(' 90 ')).toBe(90 * 60_000)
  })

  it('reads minutes and seconds, and hours, minutes and seconds', () => {
    expect(ms('1:30')).toBe(90_000)
    expect(ms('0:05')).toBe(5_000)
    expect(ms('90:00')).toBe(90 * 60_000)
    expect(ms('1:00:00')).toBe(3_600_000)
    expect(ms('2:05:09')).toBe(((2 * 60 + 5) * 60 + 9) * 1000)
  })

  it('answers with a hint for what is not a duration', () => {
    for (const text of ['', 'soon', '1:60', '1:60:00', '1:2:3:4', '-5', '1.5', '25m']) {
      expect(parseDuration(text).ok, text).toBe(false)
    }
    expect(ms('soon')).toMatch(/^Write minutes/)
  })

  it('wants at least a second and at most 99:59:59', () => {
    expect(ms('0')).toBe('A timer needs at least one second.')
    expect(ms('0:00')).toBe('A timer needs at least one second.')
    expect(ms('99:59:59')).toBe((100 * 3600 - 1) * 1000)
    expect(ms('100:00:00')).toBe('The longest timer is 99:59:59.')
    expect(ms('6000')).toBe('The longest timer is 99:59:59.')
  })
})

describe('countdownText', () => {
  it('counts a started second as a whole one', () => {
    expect(countdownText(1_450_000)).toBe('24:10')
    expect(countdownText(1)).toBe('00:01')
    expect(countdownText(0)).toBe('00:00')
    expect(countdownText(-200)).toBe('00:00')
  })

  it('shows hours from an hour on', () => {
    expect(countdownText(3_600_000)).toBe('1:00:00')
    expect(countdownText(3_599_001)).toBe('1:00:00')
    expect(countdownText(3_599_000)).toBe('59:59')
  })
})

describe('beepNumber', () => {
  const since = 1_000_000

  it('counts a beep every two seconds from the end of the timer', () => {
    expect(beepNumber(since, since)).toBe(0)
    expect(beepNumber(since + BEEP_EVERY_MS - 1, since)).toBe(0)
    expect(beepNumber(since + BEEP_EVERY_MS, since)).toBe(1)
    expect(beepNumber(since + 7_300, since)).toBe(3)
  })

  it('is over after five minutes, and has not begun before the end', () => {
    expect(BEEP_FOR_MS).toBe(300_000)
    expect(beepNumber(since + BEEP_FOR_MS - 1, since)).toBe(149)
    expect(beepNumber(since + BEEP_FOR_MS, since)).toBeNull()
    expect(beepNumber(since - 1, since)).toBeNull()
  })
})

describe('titleText', () => {
  it('puts the value before the name of what is shown', () => {
    expect(titleText('14:32', 'clock')).toBe('14:32 · Clock')
    expect(titleText('Time is up', 'timer')).toBe('Time is up · Timer')
    expect(titleText('01:23', 'stopwatch')).toBe('01:23 · Stopwatch')
  })
})
