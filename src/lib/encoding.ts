/** Bytes and text: UTF-8, Base64 (standard and URL-safe), hex and URL
 * encoding. The decoders never throw: they answer with the value or with a
 * message that says what is wrong, for the page to show. */

export type Result<T> = { ok: true; value: T } | { ok: false; error: string }

const ok = <T>(value: T): Result<T> => ({ ok: true, value })
const fail = <T = never>(error: string): Result<T> => ({ ok: false, error })

export function utf8Encode(text: string): Uint8Array {
  return new TextEncoder().encode(text)
}

/** Strict: bytes that are not UTF-8 are an error, not replacement characters. */
export function utf8Decode(bytes: Uint8Array): Result<string> {
  try {
    return ok(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes))
  } catch {
    return fail('The decoded bytes are not text (not valid UTF-8).')
  }
}

// ── Hex ─────────────────────────────────────────────────────────

const HEX = '0123456789abcdef'

export function bytesToHex(bytes: Uint8Array): string {
  let out = ''
  for (const byte of bytes) out += HEX[byte >> 4] + HEX[byte & 15]
  return out
}

/** Accepts upper and lower case, a leading 0x, and spaces, line breaks and
 * colons between the digits (aa:bb:cc, "aa bb cc"). */
export function hexToBytes(text: string): Result<Uint8Array> {
  const digits: number[] = []
  const start = /^\s*0x/i.exec(text)?.[0].length ?? 0
  for (let i = start; i < text.length; i++) {
    const char = text[i]
    if (/[\s:]/.test(char)) continue
    const value = HEX.indexOf(char.toLowerCase())
    if (value < 0) return fail(`This is not valid hex: unexpected character “${char}” at position ${i + 1}.`)
    digits.push(value)
  }
  if (digits.length % 2 !== 0) return fail('Hex needs an even number of digits: two for every byte.')
  const bytes = new Uint8Array(digits.length / 2)
  for (let i = 0; i < bytes.length; i++) bytes[i] = digits[2 * i] * 16 + digits[2 * i + 1]
  return ok(bytes)
}

// ── Base64 ──────────────────────────────────────────────────────

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const B64_URL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

/** Standard Base64 with padding, or the URL-safe alphabet (- and _) without
 * padding, as tokens and addresses use it. */
export function bytesToBase64(bytes: Uint8Array, options: { urlSafe?: boolean } = {}): string {
  const alphabet = options.urlSafe ? B64_URL : B64
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]
    const b = bytes[i + 1]
    const c = bytes[i + 2]
    out += alphabet[a >> 2] + alphabet[((a & 3) << 4) | ((b ?? 0) >> 4)]
    if (b === undefined) {
      if (!options.urlSafe) out += '=='
    } else {
      out += alphabet[((b & 15) << 2) | ((c ?? 0) >> 6)]
      if (c === undefined) {
        if (!options.urlSafe) out += '='
      } else {
        out += alphabet[c & 63]
      }
    }
  }
  return out
}

/** Accepts both alphabets, with or without padding, and ignores spaces and
 * line breaks, so a value copied from anywhere decodes. */
export function base64ToBytes(text: string): Result<Uint8Array> {
  const values: number[] = []
  let padding = false
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (/\s/.test(char)) continue
    if (char === '=') {
      padding = true
      continue
    }
    let value = B64.indexOf(char)
    if (value < 0) value = B64_URL.indexOf(char)
    if (value < 0) return fail(`This is not valid Base64: unexpected character “${char}” at position ${i + 1}.`)
    if (padding) return fail(`This is not valid Base64: “${char}” at position ${i + 1} comes after the padding (=).`)
    values.push(value)
  }
  if (values.length % 4 === 1) {
    return fail('This is not valid Base64: the length is not possible. A character is missing or one is too many.')
  }
  const bytes = new Uint8Array(Math.floor((values.length * 3) / 4))
  let at = 0
  for (let i = 0; i < values.length; i += 4) {
    const [a, b, c, d] = [values[i], values[i + 1], values[i + 2], values[i + 3]]
    bytes[at++] = (a << 2) | (b >> 4)
    if (c !== undefined) bytes[at++] = ((b & 15) << 4) | (c >> 2)
    if (d !== undefined) bytes[at++] = ((c & 3) << 6) | d
  }
  return ok(bytes)
}

// ── URL encoding ────────────────────────────────────────────────

export function urlEncode(text: string): Result<string> {
  try {
    return ok(encodeURIComponent(text))
  } catch {
    // Half of a character pair (a lone surrogate), e.g. from a cut-off emoji.
    return fail('The text contains half of a character (a cut-off emoji, for example) and cannot be encoded.')
  }
}

export function urlDecode(text: string): Result<string> {
  const broken = /%(?![0-9a-fA-F]{2})/.exec(text)
  if (broken) {
    return fail(`This is not valid URL encoding: the % at position ${broken.index + 1} is not followed by two hex digits.`)
  }
  try {
    return ok(decodeURIComponent(text))
  } catch {
    return fail('The decoded bytes are not text (not valid UTF-8).')
  }
}

// ── Text in, text out: what the encode and decode page uses ─────

export type Format = 'base64' | 'base64url' | 'url' | 'hex'

export const FORMATS: { format: Format; label: string; note: string }[] = [
  { format: 'base64', label: 'Base64', note: 'The standard alphabet with + and /, padded with =.' },
  { format: 'base64url', label: 'Base64 URL-safe', note: 'With - and _ and no padding, as tokens and addresses use it.' },
  { format: 'url', label: 'URL', note: 'Percent encoding for a part of an address, such as a query value.' },
  { format: 'hex', label: 'Hex', note: 'Two hex digits for every byte of the text as UTF-8.' },
]

export function encodeText(format: Format, text: string): Result<string> {
  // Half of a character pair cannot be written as UTF-8; urlEncode has the message.
  const whole = urlEncode(text)
  if (!whole.ok || format === 'url') return whole
  const bytes = utf8Encode(text)
  if (format === 'hex') return ok(bytesToHex(bytes))
  return ok(bytesToBase64(bytes, { urlSafe: format === 'base64url' }))
}

export function decodeText(format: Format, encoded: string): Result<string> {
  if (format === 'url') return urlDecode(encoded)
  const bytes = format === 'hex' ? hexToBytes(encoded) : base64ToBytes(encoded)
  return bytes.ok ? utf8Decode(bytes.value) : bytes
}
