import { describe, expect, it } from 'vitest'
import { convert, durationWords, formatAmount, isGrouped, KINDS, MAX_DIGITS, parseAmount, transferTime, unitsOf, type KindId } from './units'

/** The answers of a conversion that must work. */
function values(kind: KindId, from: string, text: string): Record<string, string> {
  const result = convert(kind, from, text)
  if (!result.ok || result.value === null) throw new Error(`no answer for ${text} ${from}`)
  return result.value
}

describe('the units', () => {
  it('have one id each within a kind, and a kind has at least two', () => {
    for (const kind of KINDS) {
      const ids = unitsOf(kind.id).map((u) => u.id)
      expect(new Set(ids).size).toBe(ids.length)
      expect(ids.length).toBeGreaterThan(1)
    }
  })

  it('come back to the amount typed, in every unit of every kind', () => {
    for (const kind of KINDS) {
      for (const from of unitsOf(kind.id)) {
        const there = values(kind.id, from.id, '300')
        expect(there[from.id]).toBe('300')
        for (const to of unitsOf(kind.id)) {
          // Twelve digits went there, so eleven must come back.
          const back = Number(values(kind.id, to.id, there[to.id])[from.id])
          expect(Math.abs(back - 300)).toBeLessThan(1e-7)
        }
      }
    }
  })
})

describe('parseAmount', () => {
  const one = { ok: true, value: { n: 1000n, d: 1000n } }
  const thousand = { ok: true, value: { n: 1000n, d: 1n } }

  it('reads 1.000 as one with a point and as a thousand with a comma', () => {
    expect(parseAmount('1.000', false, 'point')).toEqual(one)
    expect(parseAmount('1.000', false, 'comma')).toEqual(thousand)
    expect(parseAmount('1,000', false, 'point')).toEqual(thousand)
    expect(parseAmount('1,000', false, 'comma')).toEqual(one)
  })

  it('reads the decimal mark of its notation', () => {
    expect(parseAmount('1.5')).toEqual({ ok: true, value: { n: 15n, d: 10n } })
    expect(parseAmount(' 1,5 ', false, 'comma')).toEqual({ ok: true, value: { n: 15n, d: 10n } })
    expect(parseAmount('.5')).toEqual({ ok: true, value: { n: 5n, d: 10n } })
    expect(parseAmount(',5', false, 'comma')).toEqual({ ok: true, value: { n: 5n, d: 10n } })
    expect(parseAmount('2.')).toEqual({ ok: true, value: { n: 2n, d: 1n } })
  })

  it('reads grouped thousands', () => {
    const big = { ok: true, value: { n: 12345675n, d: 10n } }
    expect(parseAmount('1,234,567.5', false, 'point')).toEqual(big)
    expect(parseAmount('1.234.567,5', false, 'comma')).toEqual(big)
    for (const mark of ['point', 'comma'] as const) {
      const decimal = mark === 'point' ? '.' : ','
      for (const sign of [' ', '\u00a0', '\u202f', "'", '\u2019']) {
        expect(parseAmount(`1${sign}234${sign}567${decimal}5`, false, mark)).toEqual(big)
      }
    }
    expect(parseAmount('-1,000', true)).toEqual({ ok: true, value: { n: -1000n, d: 1n } })
  })

  it('refuses a number that looks like the other notation, and says so', () => {
    expect(parseAmount('1,5', false, 'point')).toMatchObject({ ok: false, error: expect.stringContaining('decimal mark is a point') })
    expect(parseAmount('1.5', false, 'comma')).toMatchObject({ ok: false, error: expect.stringContaining('decimal mark is a comma') })
    expect(parseAmount('1.234,5', false, 'point').ok).toBe(false)
    expect(parseAmount('1,234.5', false, 'comma').ok).toBe(false)
  })

  it('refuses groups that are not threes or mix their signs', () => {
    for (const text of ['1,00', '1,0000', '1234,567', ',000', '1,,000', "1,000'000", '1 000,000', '1.5,000', '1.000,5']) {
      expect(parseAmount(text, false, 'point').ok).toBe(false)
    }
  })

  it('takes a field that is empty or only begun as nothing yet', () => {
    for (const text of ['', '  ', '.', '-', '+', '-.']) expect(parseAmount(text, true)).toEqual({ ok: true, value: null })
    for (const text of ['', ',', '-,']) expect(parseAmount(text, true, 'comma')).toEqual({ ok: true, value: null })
  })

  it('refuses what is not a plain number', () => {
    for (const text of ['abc', '1e6', '0x10', '1..2', '1.2.3', '1 .5']) expect(parseAmount(text).ok).toBe(false)
    expect(parseAmount('1'.repeat(MAX_DIGITS)).ok).toBe(true)
    expect(parseAmount('1'.repeat(MAX_DIGITS + 1)).ok).toBe(false)
    expect(parseAmount(`0.${'0'.repeat(30)}${'1'.repeat(MAX_DIGITS)}`).ok).toBe(true)
  })

  it('takes a minus sign only where it is asked for', () => {
    expect(parseAmount('-1').ok).toBe(false)
    expect(parseAmount('-1', true)).toEqual({ ok: true, value: { n: -1n, d: 1n } })
    expect(parseAmount('\u22121', true)).toEqual({ ok: true, value: { n: -1n, d: 1n } })
    expect(parseAmount('-0')).toEqual({ ok: true, value: { n: 0n, d: 1n } })
  })

  it('knows a grouped amount from a plain one', () => {
    expect(isGrouped('1,000.5', 'point')).toBe(true)
    expect(isGrouped('1.000', 'comma')).toBe(true)
    expect(isGrouped("1'000", 'comma')).toBe(true)
    expect(isGrouped('1000.5', 'point')).toBe(false)
    expect(isGrouped('1,000', 'comma')).toBe(false)
  })
})

describe('formatAmount', () => {
  it('writes whole numbers in full and drops zeros at the end', () => {
    expect(formatAmount({ n: 0n, d: 7n })).toBe('0')
    expect(formatAmount({ n: 1125899906842624n, d: 1n })).toBe('1125899906842624')
    expect(formatAmount({ n: 1500n, d: 1000n })).toBe('1.5')
    expect(formatAmount({ n: -5n, d: 2n })).toBe('-2.5')
    expect(formatAmount({ n: -5n, d: 2n }, 12, 'comma')).toBe('-2,5')
    expect(formatAmount({ n: 5000000n, d: 2n }, 12, 'comma')).toBe('2500000')
  })

  it('rounds to twelve significant digits', () => {
    expect(formatAmount({ n: 1n, d: 3n })).toBe('0.333333333333')
    expect(formatAmount({ n: 2n, d: 3n })).toBe('0.666666666667')
    expect(formatAmount({ n: 2000n, d: 3n })).toBe('666.666666667')
    expect(formatAmount({ n: 1n, d: 3000n })).toBe('0.000333333333333')
    expect(formatAmount({ n: 9999999999999n, d: 10000000000000n })).toBe('1')
    expect(formatAmount({ n: 12345678901234567n, d: 10n })).toBe('1234567890123457')
  })
})

describe('data sizes', () => {
  it('tells decimal and binary apart, exactly', () => {
    const mib = values('size', 'MiB', '1')
    expect(mib.B).toBe('1048576')
    expect(mib.MB).toBe('1.048576')
    expect(mib.KiB).toBe('1024')
    expect(mib.bit).toBe('8388608')

    const gib = values('size', 'GiB', '1')
    expect(gib.B).toBe('1073741824')
    expect(gib.GB).toBe('1.073741824')

    expect(values('size', 'PiB', '1').B).toBe('1125899906842624')
    expect(values('size', 'MB', '1').MiB).toBe('0.953674316406')
  })

  it('shows why a 500 GB disk is listed as 465 GB', () => {
    expect(values('size', 'GB', '500').GiB).toBe('465.661287308')
    expect(values('size', 'TB', '1').TiB).toBe('0.909494701773')
  })

  it('has no rounding of its own, however small the step', () => {
    expect(values('size', 'kB', '0.1').B).toBe('100')
    expect(values('size', 'B', '0.3').bit).toBe('2.4')
    expect(values('size', 'bit', '1').PiB).toBe('0.000000000000000111022302463')
  })
})

describe('data rates', () => {
  it('turns the bits of a connection into the bytes of a download', () => {
    const line = values('rate', 'Mbit/s', '100')
    expect(line['MB/s']).toBe('12.5')
    expect(line['MiB/s']).toBe('11.9209289551')
    expect(line['kbit/s']).toBe('100000')
    expect(values('rate', 'Gbit/s', '1')['MB/s']).toBe('125')
  })
})

describe('everyday units', () => {
  it('uses the exact definitions', () => {
    expect(values('length', 'mi', '1').km).toBe('1.609344')
    expect(values('length', 'in', '1').cm).toBe('2.54')
    expect(values('length', 'ft', '3').yd).toBe('1')
    expect(values('mass', 'lb', '1').g).toBe('453.59237')
    expect(values('mass', 'st', '1').lb).toBe('14')
    expect(values('mass', 'lb', '1').oz).toBe('16')
    expect(values('volume', 'us-gal', '1').l).toBe('3.785411784')
    expect(values('volume', 'imp-gal', '1').l).toBe('4.54609')
    expect(values('volume', 'imp-gal', '1')['imp-pt']).toBe('8')
    expect(values('area', 'ha', '1').m2).toBe('10000')
    expect(values('area', 'ac', '640').mi2).toBe('1')
    expect(values('speed', 'km/h', '36')['m/s']).toBe('10')
    expect(values('speed', 'mph', '60')['km/h']).toBe('96.56064')
    expect(values('speed', 'kn', '1')['km/h']).toBe('1.852')
  })

  it('converts temperatures, which do not start at the same zero', () => {
    expect(values('temperature', 'C', '0')).toEqual({ C: '0', F: '32', K: '273.15' })
    expect(values('temperature', 'C', '100').F).toBe('212')
    expect(values('temperature', 'F', '-40').C).toBe('-40')
    expect(values('temperature', 'F', '98.6').C).toBe('37')
    expect(values('temperature', 'K', '0')).toEqual({ C: '-273.15', F: '-459.67', K: '0' })
  })

  it('refuses what cannot be', () => {
    expect(convert('temperature', 'C', '-273.16').ok).toBe(false)
    expect(convert('temperature', 'K', '-1').ok).toBe(false)
    expect(convert('length', 'm', '-1').ok).toBe(false)
    expect(convert('size', 'MB', 'lots').ok).toBe(false)
    expect(convert('size', 'MB', '')).toEqual({ ok: true, value: null })
  })

  it('answers in the notation it was asked in', () => {
    expect(convert('size', 'GiB', '1.000', 'comma')).toMatchObject({ ok: true, value: { GiB: '1000', TiB: '0,9765625', GB: '1073,741824' } })
    expect(convert('size', 'GiB', '1.000', 'point')).toMatchObject({ ok: true, value: { GiB: '1', GB: '1.073741824' } })
    expect(convert('temperature', 'C', '-0,5', 'comma')).toMatchObject({ ok: true, value: { F: '31,1' } })
  })
})

describe('durationWords', () => {
  const words = (seconds: number) => durationWords({ n: BigInt(Math.round(seconds * 1000)), d: 1000n })

  it('leaves out the parts that are zero', () => {
    expect(words(752)).toBe('12 min 32 s')
    expect(words(3600)).toBe('1 h')
    expect(words(90061)).toBe('1 d 1 h 1 min 1 s')
    expect(words(86400 * 400 + 5)).toBe('400 d 5 s')
  })

  it('rounds to the second, and writes less than one as a decimal', () => {
    expect(words(59.5)).toBe('1 min')
    expect(words(59.4)).toBe('59 s')
    expect(words(0.7)).toBe('1 s')
    expect(words(0.25)).toBe('0.25 s')
    expect(words(0)).toBe('0 s')
  })
})

describe('transferTime', () => {
  it('divides the size by the rate, whatever their units', () => {
    expect(transferTime('4.7', 'GB', '50', 'Mbit/s')).toEqual({ ok: true, value: { seconds: '752', words: '12 min 32 s' } })
    expect(transferTime('1', 'GiB', '1', 'MiB/s')).toEqual({ ok: true, value: { seconds: '1024', words: '17 min 4 s' } })
    expect(transferTime('1', 'TB', '100', 'Mbit/s')).toEqual({ ok: true, value: { seconds: '80000', words: '22 h 13 min 20 s' } })
    expect(transferTime('1', 'MB', '32', 'Mbit/s', 'comma')).toEqual({ ok: true, value: { seconds: '0,25', words: '0,25 s' } })
    expect(transferTime('4,7', 'GB', '50', 'Mbit/s', 'comma')).toMatchObject({ ok: true, value: { seconds: '752' } })
  })

  it('waits for both fields and names the one that is wrong', () => {
    expect(transferTime('1', 'GB', '', 'Mbit/s')).toEqual({ ok: true, value: null })
    expect(transferTime('', 'GB', '5', 'Mbit/s')).toEqual({ ok: true, value: null })
    expect(transferTime('x', 'GB', '5', 'Mbit/s')).toMatchObject({ ok: false, error: { side: 'size' } })
    expect(transferTime('1', 'GB', 'x', 'Mbit/s')).toMatchObject({ ok: false, error: { side: 'rate' } })
    expect(transferTime('1', 'GB', '0', 'Mbit/s')).toMatchObject({ ok: false, error: { side: 'rate' } })
  })
})
