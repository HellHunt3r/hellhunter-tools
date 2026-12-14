/** A QR code encoder (ISO/IEC 18004, model 2): versions 1 to 40, the four
 * error correction levels, and the numeric, alphanumeric and byte modes.
 * The whole text is written in one mode, the most compact one that can hold
 * it; other text goes in as UTF-8 bytes, which is what phones expect. */

export type Level = 'L' | 'M' | 'Q' | 'H'
export type Mode = 'numeric' | 'alphanumeric' | 'bytes'

export const LEVELS: Level[] = ['L', 'M', 'Q', 'H']

export interface QrCode {
  /** The modules by row, then column; true is dark. Without the quiet zone. */
  modules: boolean[][]
  /** Modules per side: 17 + 4 × version. */
  size: number
  version: number
  mode: Mode
}

/** The text does not fit the largest code at the chosen level. */
export class TooLongError extends Error {
  constructor() {
    super('Too long for a QR code')
    this.name = 'TooLongError'
  }
}

/** The light border a reader needs around the code, in modules. */
export const QUIET_ZONE = 4

// Error correction codewords per block and the number of blocks, by level
// and version (index 0 is version 1). From the standard's table 9.
const ECC_PER_BLOCK: Record<Level, number[]> = {
  L: [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  M: [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
  Q: [13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  H: [17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
}
const BLOCKS: Record<Level, number[]> = {
  L: [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  M: [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  Q: [1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  H: [1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
}

/** The two bits that name the level in the format information. */
const LEVEL_BITS: Record<Level, number> = { L: 1, M: 0, Q: 3, H: 2 }

const MODE_BITS: Record<Mode, number> = { numeric: 1, alphanumeric: 2, bytes: 4 }

const ALPHANUMERIC = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:'

/** How many bits the length field has: it grows at versions 10 and 27. */
function lengthBits(mode: Mode, version: number): number {
  const step = version < 10 ? 0 : version < 27 ? 1 : 2
  return { numeric: [10, 12, 14], alphanumeric: [9, 11, 13], bytes: [8, 16, 16] }[mode][step]
}

/** The most compact mode that can hold the whole text. */
export function modeOf(text: string): Mode {
  if (/^\d+$/.test(text)) return 'numeric'
  if ([...text].every((c) => ALPHANUMERIC.includes(c))) return 'alphanumeric'
  return 'bytes'
}

/** The modules that carry data or error correction, before any are set
 * aside: the whole square without the function patterns. */
function rawModules(version: number): number {
  let count = (16 * version + 128) * version + 64
  if (version >= 2) {
    const align = Math.floor(version / 7) + 2
    count -= (25 * align - 10) * align - 55
    if (version >= 7) count -= 36
  }
  return count
}

/** The data codewords (bytes) a version holds at a level. */
export function dataCodewords(version: number, level: Level): number {
  return Math.floor(rawModules(version) / 8) - ECC_PER_BLOCK[level][version - 1] * BLOCKS[level][version - 1]
}

/** The text as bits, without the mode and the length in front. */
function payload(text: string, mode: Mode): { bits: number[]; count: number } {
  const bits: number[] = []
  const push = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1)
  }
  if (mode === 'numeric') {
    for (let i = 0; i < text.length; i += 3) {
      const group = text.slice(i, i + 3)
      push(Number(group), group.length * 3 + 1)
    }
    return { bits, count: text.length }
  }
  if (mode === 'alphanumeric') {
    for (let i = 0; i + 1 < text.length; i += 2) {
      push(ALPHANUMERIC.indexOf(text[i]) * 45 + ALPHANUMERIC.indexOf(text[i + 1]), 11)
    }
    if (text.length % 2 === 1) push(ALPHANUMERIC.indexOf(text[text.length - 1]), 6)
    return { bits, count: text.length }
  }
  const bytes = new TextEncoder().encode(text)
  for (const byte of bytes) push(byte, 8)
  return { bits, count: bytes.length }
}

// Reed–Solomon over GF(2^8) with the polynomial x^8 + x^4 + x^3 + x^2 + 1.

function multiply(x: number, y: number): number {
  let z = 0
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d)
    z ^= ((y >>> i) & 1) * x
  }
  return z
}

/** The generator polynomial of a degree, without its leading 1. */
function divisor(degree: number): number[] {
  const result = Array<number>(degree).fill(0)
  result[degree - 1] = 1
  let root = 1
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      result[j] = multiply(result[j], root)
      if (j + 1 < degree) result[j] ^= result[j + 1]
    }
    root = multiply(root, 2)
  }
  return result
}

function remainder(data: number[], by: number[]): number[] {
  const result = Array<number>(by.length).fill(0)
  for (const byte of data) {
    const factor = byte ^ (result.shift() as number)
    result.push(0)
    by.forEach((coefficient, i) => {
      result[i] ^= multiply(coefficient, factor)
    })
  }
  return result
}

/** Splits the data into blocks, gives each its error correction and weaves
 * the blocks into the order they are written in. */
function withErrorCorrection(data: number[], version: number, level: Level): number[] {
  const blocks = BLOCKS[level][version - 1]
  const eccLength = ECC_PER_BLOCK[level][version - 1]
  const total = Math.floor(rawModules(version) / 8)
  const shortBlocks = blocks - (total % blocks)
  const shortLength = Math.floor(total / blocks) - eccLength
  const by = divisor(eccLength)

  const dataBlocks: number[][] = []
  const eccBlocks: number[][] = []
  let at = 0
  for (let i = 0; i < blocks; i++) {
    const length = shortLength + (i < shortBlocks ? 0 : 1)
    const block = data.slice(at, at + length)
    at += length
    dataBlocks.push(block)
    eccBlocks.push(remainder(block, by))
  }

  const result: number[] = []
  for (let i = 0; i <= shortLength; i++) {
    for (const block of dataBlocks) if (i < block.length) result.push(block[i])
  }
  for (let i = 0; i < eccLength; i++) {
    for (const block of eccBlocks) result.push(block[i])
  }
  return result
}

/** Where the centres of the alignment patterns are, on both axes. */
function alignmentPositions(version: number): number[] {
  if (version === 1) return []
  const size = version * 4 + 17
  const count = Math.floor(version / 7) + 2
  const step = version === 32 ? 26 : Math.ceil((version * 4 + 4) / (count * 2 - 2)) * 2
  const result = [6]
  for (let position = size - 7; result.length < count; position -= step) result.splice(1, 0, position)
  return result
}

const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
]

/** The square with every function pattern drawn and the codewords laid in,
 * before a mask. `fixed` marks the modules a mask must leave alone. */
function layOut(codewords: number[], version: number): { modules: boolean[][]; fixed: boolean[][] } {
  const size = version * 4 + 17
  const modules = Array.from({ length: size }, () => Array<boolean>(size).fill(false))
  const fixed = Array.from({ length: size }, () => Array<boolean>(size).fill(false))
  const set = (x: number, y: number, dark: boolean) => {
    modules[y][x] = dark
    fixed[y][x] = true
  }

  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0)
    set(i, 6, i % 2 === 0)
  }

  // The three finder patterns, each with its light border.
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx
        const y = cy + dy
        if (x < 0 || x >= size || y < 0 || y >= size) continue
        const ring = Math.max(Math.abs(dx), Math.abs(dy))
        set(x, y, ring !== 2 && ring !== 4)
      }
    }
  }

  const align = alignmentPositions(version)
  const last = align.length - 1
  align.forEach((cx, i) => {
    align.forEach((cy, j) => {
      // Not where a finder pattern is.
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
      }
    })
  })

  // The format information is written once the mask is known; its place is
  // kept free here.
  for (let i = 0; i < 9; i++) {
    if (!fixed[i][8]) set(8, i, false)
    if (!fixed[8][i]) set(i, 8, false)
  }
  for (let i = 0; i < 8; i++) {
    set(size - 1 - i, 8, false)
    set(8, size - 1 - i, false)
  }
  set(8, size - 8, true)

  if (version >= 7) {
    let rest = version
    for (let i = 0; i < 12; i++) rest = (rest << 1) ^ ((rest >>> 11) * 0x1f25)
    const bits = (version << 12) | rest
    for (let i = 0; i < 18; i++) {
      const dark = ((bits >>> i) & 1) === 1
      const a = size - 11 + (i % 3)
      const b = Math.floor(i / 3)
      set(a, b, dark)
      set(b, a, dark)
    }
  }

  // The codewords go in two-module columns from the right, up and down in
  // turn, around everything that is fixed.
  let bit = 0
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let step = 0; step < size; step++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j
        const upward = ((right + 1) & 2) === 0
        const y = upward ? size - 1 - step : step
        if (fixed[y][x]) continue
        if (bit < codewords.length * 8) modules[y][x] = ((codewords[bit >>> 3] >>> (7 - (bit & 7))) & 1) === 1
        bit++
      }
    }
  }
  return { modules, fixed }
}

function writeFormat(modules: boolean[][], level: Level, mask: number) {
  const size = modules.length
  const data = (LEVEL_BITS[level] << 3) | mask
  let rest = data
  for (let i = 0; i < 10; i++) rest = (rest << 1) ^ ((rest >>> 9) * 0x537)
  const bits = ((data << 10) | rest) ^ 0x5412
  const bitAt = (i: number) => ((bits >>> i) & 1) === 1

  for (let i = 0; i <= 5; i++) modules[i][8] = bitAt(i)
  modules[7][8] = bitAt(6)
  modules[8][8] = bitAt(7)
  modules[8][7] = bitAt(8)
  for (let i = 9; i < 15; i++) modules[8][14 - i] = bitAt(i)

  for (let i = 0; i < 8; i++) modules[8][size - 1 - i] = bitAt(i)
  for (let i = 8; i < 15; i++) modules[size - 15 + i][8] = bitAt(i)
}

/** How hard a pattern is to read, by the standard's four rules; lower is
 * better. */
function penalty(modules: boolean[][]): number {
  const size = modules.length
  let result = 0
  let dark = 0

  const lines: boolean[][] = []
  for (let i = 0; i < size; i++) {
    lines.push(modules[i])
    lines.push(modules.map((row) => row[i]))
  }
  for (const line of lines) {
    // Rule 1: five or more of one colour in a row.
    let run = 1
    for (let i = 1; i <= size; i++) {
      if (i < size && line[i] === line[i - 1]) {
        run++
      } else {
        if (run >= 5) result += run - 2
        run = 1
      }
    }
    // Rule 3: what looks like a finder pattern, 1:1:3:1:1 with four light
    // modules on one side.
    for (let i = 0; i + 11 <= size; i++) {
      const is = (offset: number, pattern: string) =>
        [...pattern].every((c, k) => line[i + offset + k] === (c === '1'))
      if (is(0, '10111010000') || is(0, '00001011101')) result += 40
    }
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const colour = modules[y][x]
      if (colour) dark++
      // Rule 2: a block of two by two in one colour.
      if (x + 1 < size && y + 1 < size && colour === modules[y][x + 1] && colour === modules[y + 1][x] && colour === modules[y + 1][x + 1]) {
        result += 3
      }
    }
  }

  // Rule 4: how far the share of dark modules is from one half.
  const total = size * size
  result += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10
  return result
}

/** The QR code of a text at a level, in the smallest version that holds
 * it. Throws TooLongError when no version does. */
export function encode(text: string, level: Level): QrCode {
  const mode = modeOf(text)
  const { bits: body, count } = payload(text, mode)

  let version = 1
  for (; ; version++) {
    if (version > 40) throw new TooLongError()
    const needed = 4 + lengthBits(mode, version) + body.length
    if (count < 2 ** lengthBits(mode, version) && needed <= dataCodewords(version, level) * 8) break
  }

  const capacity = dataCodewords(version, level) * 8
  const bits: number[] = []
  const push = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1)
  }
  push(MODE_BITS[mode], 4)
  push(count, lengthBits(mode, version))
  for (const bit of body) bits.push(bit)
  // The end mark, then zeros up to a whole byte, then the two fill bytes
  // in turn.
  push(0, Math.min(4, capacity - bits.length))
  push(0, (8 - (bits.length % 8)) % 8)
  for (let fill = 0xec; bits.length < capacity; fill ^= 0xec ^ 0x11) push(fill, 8)

  const data: number[] = []
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0
    for (let k = 0; k < 8; k++) byte = (byte << 1) | bits[i + k]
    data.push(byte)
  }

  const { modules: plain, fixed } = layOut(withErrorCorrection(data, version, level), version)
  let best: boolean[][] = plain
  let lowest = Infinity
  for (let mask = 0; mask < MASKS.length; mask++) {
    const masked = plain.map((row, y) => row.map((dark, x) => (fixed[y][x] ? dark : dark !== MASKS[mask](x, y))))
    writeFormat(masked, level, mask)
    const score = penalty(masked)
    if (score < lowest) {
      lowest = score
      best = masked
    }
  }
  return { modules: best, size: best.length, version, mode }
}

/** The dark modules as the data of one SVG path, a rectangle per run in a
 * row, with the quiet zone as an offset. */
export function pathData(modules: boolean[][], margin: number = QUIET_ZONE): string {
  let d = ''
  modules.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (!row[x]) continue
      let end = x
      while (end + 1 < row.length && row[end + 1]) end++
      const width = end - x + 1
      d += `M${x + margin} ${y + margin}h${width}v1h-${width}z`
      x = end
    }
  })
  return d
}

/** The code as an SVG file: black on white with the quiet zone, a module
 * being one unit, shown at `scale` pixels a module where a size is asked. */
export function toSvg(modules: boolean[][], margin: number = QUIET_ZONE, scale = 8): string {
  const side = modules.length + margin * 2
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${side * scale}" height="${side * scale}" viewBox="0 0 ${side} ${side}" shape-rendering="crispEdges">` +
    `<rect width="${side}" height="${side}" fill="#fff"/>` +
    `<path d="${pathData(modules, margin)}" fill="#000"/>` +
    `</svg>\n`
  )
}

export type WifiSecurity = 'WPA' | 'WEP' | 'nopass'

export interface Wifi {
  ssid: string
  password: string
  security: WifiSecurity
  hidden: boolean
}

/** The text a phone reads as "join this network". The characters that
 * structure it are escaped with a backslash. An open network has no
 * password field. */
export function wifiText({ ssid, password, security, hidden }: Wifi): string {
  const escape = (value: string) => value.replace(/[\\;,:"]/g, '\\$&')
  return (
    `WIFI:T:${security};S:${escape(ssid)};` +
    (security === 'nopass' ? '' : `P:${escape(password)};`) +
    (hidden ? 'H:true;' : '') +
    ';'
  )
}
