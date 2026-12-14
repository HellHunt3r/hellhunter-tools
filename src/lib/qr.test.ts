import jsQR from 'jsqr'
import { describe, expect, it } from 'vitest'
import { dataCodewords, encode, LEVELS, modeOf, pathData, QUIET_ZONE, TooLongError, toSvg, wifiText, type Level } from './qr'

/** Paints the code as a picture, as a camera would see it, and reads it
 * back with a decoder that shares no code with the encoder. */
function read(text: string, level: Level, scale = 3): string | undefined {
  const { modules, size } = encode(text, level)
  const side = (size + QUIET_ZONE * 2) * scale
  const pixels = new Uint8ClampedArray(side * side * 4).fill(255)
  modules.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (!dark) return
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          const at = (((y + QUIET_ZONE) * scale + dy) * side + (x + QUIET_ZONE) * scale + dx) * 4
          pixels[at] = pixels[at + 1] = pixels[at + 2] = 0
        }
      }
    }),
  )
  return jsQR(pixels, side, side)?.data
}

describe('encode', () => {
  it('picks the most compact mode for the whole text', () => {
    expect(modeOf('0123456789')).toBe('numeric')
    expect(modeOf('HTTPS://EXAMPLE.ORG/A-B')).toBe('alphanumeric')
    expect(modeOf('https://example.org')).toBe('bytes')
    expect(modeOf('Grüße')).toBe('bytes')
  })

  it('picks the smallest version, as the standard’s examples do', () => {
    expect(encode('HELLO WORLD', 'Q')).toMatchObject({ version: 1, size: 21, mode: 'alphanumeric' })
    expect(encode('01234567', 'M')).toMatchObject({ version: 1, mode: 'numeric' })
    // 17 bytes are the most that version 1 holds at level L.
    expect(encode('a'.repeat(17), 'L').version).toBe(1)
    expect(encode('a'.repeat(18), 'L').version).toBe(2)
    expect(encode('a'.repeat(2953), 'L')).toMatchObject({ version: 40, size: 177 })
  })

  it('knows how much each version holds', () => {
    expect(dataCodewords(1, 'L')).toBe(19)
    expect(dataCodewords(1, 'H')).toBe(9)
    expect(dataCodewords(10, 'M')).toBe(216)
    expect(dataCodewords(27, 'Q')).toBe(808)
    expect(dataCodewords(40, 'L')).toBe(2956)
    expect(dataCodewords(40, 'H')).toBe(1276)
  })

  it('refuses a text that fits no version', () => {
    expect(() => encode('a'.repeat(2954), 'L')).toThrow(TooLongError)
    expect(() => encode('a'.repeat(1274), 'H')).toThrow(TooLongError)
    expect(encode('a'.repeat(1273), 'H').version).toBe(40)
    expect(encode('1'.repeat(7089), 'L').version).toBe(40)
    expect(() => encode('1'.repeat(7090), 'L')).toThrow(TooLongError)
  })

  it('makes a square of 17 + 4 × version modules', () => {
    for (const length of [1, 50, 300, 1000]) {
      const code = encode('x'.repeat(length), 'M')
      expect(code.size).toBe(17 + 4 * code.version)
      expect(code.modules).toHaveLength(code.size)
      expect(code.modules.every((row) => row.length === code.size)).toBe(true)
    }
  })
})

describe('a decoder reads the code back', () => {
  const texts = [
    '7',
    '00012345678901234567890',
    'HELLO WORLD',
    'HTTPS://TOOLS.HELLHUNTER.DEV/QR',
    'https://tools.hellhunter.dev/qr?x=1&y=two#three',
    'Grüße aus Köln, ça va? 你好 🙂',
    wifiText({ ssid: 'Café; "Guest"', password: 'p:a\\ss,word;1', security: 'WPA', hidden: true }),
    'Line one\nLine two\n',
  ]
  for (const level of LEVELS) {
    it(`at level ${level}`, () => {
      for (const text of texts) expect(read(text, level)).toBe(text)
    })
  }

  it('in every version at every level', () => {
    let seed = 1
    const random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x80000000
    for (const level of LEVELS) {
      for (let version = 1; version <= 40; version++) {
        // The decoder has a wrong alignment position for version 23 (74
        // for 78) and so reads that version only where the error
        // correction makes up for it: at M, Q and H.
        if (version === 23 && level === 'L') continue
        // Three bytes less than the version holds: the mode and the length
        // take up to twenty bits.
        const length = dataCodewords(version, level) - 3
        const text = Array.from({ length }, () => 'abcdefghijklmnopqrstuvwxyz /:.'[Math.floor(random() * 30)]).join('')
        expect(encode(text, level).version).toBe(version)
        expect(read(text, level, 2), `version ${version} at ${level}`).toBe(text)
      }
    }
  }, 120_000)

  it('at the limits of the largest version', () => {
    for (const [text, level] of [
      ['a'.repeat(2953), 'L'],
      ['Z'.repeat(1852), 'H'],
      ['9'.repeat(7089), 'L'],
    ] as const) {
      expect(read(text, level, 2)).toBe(text)
    }
  }, 60_000)
})

describe('toSvg', () => {
  const { modules, size } = encode('HELLO WORLD', 'Q')

  it('draws the code with its quiet zone and no style', () => {
    const svg = toSvg(modules)
    const side = size + QUIET_ZONE * 2
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" /)
    expect(svg).toContain(`viewBox="0 0 ${side} ${side}"`)
    expect(svg).toContain(`<rect width="${side}" height="${side}" fill="#fff"/>`)
    expect(svg).not.toContain('style')
    expect(svg.trimEnd().endsWith('</svg>')).toBe(true)
  })

  it('covers exactly the dark modules', () => {
    const d = pathData(modules)
    // The top row of a finder pattern: seven dark modules from the corner.
    expect(d.startsWith(`M${QUIET_ZONE} ${QUIET_ZONE}h7v1h-7z`)).toBe(true)
    const covered = [...d.matchAll(/h(\d+)v1/g)].reduce((sum, m) => sum + Number(m[1]), 0)
    expect(covered).toBe(modules.flat().filter(Boolean).length)
  })
})

describe('wifiText', () => {
  it('writes the network as phones expect it', () => {
    expect(wifiText({ ssid: 'Home', password: 'secret', security: 'WPA', hidden: false })).toBe('WIFI:T:WPA;S:Home;P:secret;;')
    expect(wifiText({ ssid: 'Old', password: 'abcde', security: 'WEP', hidden: true })).toBe('WIFI:T:WEP;S:Old;P:abcde;H:true;;')
  })

  it('leaves the password out for an open network', () => {
    expect(wifiText({ ssid: 'Free', password: 'ignored', security: 'nopass', hidden: false })).toBe('WIFI:T:nopass;S:Free;;')
  })

  it('escapes the characters that structure the text', () => {
    expect(wifiText({ ssid: 'a;b,c:d', password: '"x"\\y', security: 'WPA', hidden: false })).toBe(
      'WIFI:T:WPA;S:a\\;b\\,c\\:d;P:\\"x\\"\\\\y;;',
    )
  })
})
