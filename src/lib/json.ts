/** Formats and checks JSON without turning it into values first.
 *
 * The text is read token by token (RFC 8259, strictly) and written out again
 * with new white space. Compared with JSON.parse and JSON.stringify that
 * gives three things:
 *   - an error has a line and a column, the same in every browser;
 *   - a number is never changed: JSON.parse reads 12345678901234567890 as
 *     12345678901234567000 and 1.0 as 1;
 *   - a key that appears twice stays twice, as written.
 */

export interface Position {
  /** Both count from 1. A column is a UTF-16 unit, as editors count. */
  line: number
  column: number
}

export type JsonResult = { ok: true; output: string } | ({ ok: false; message: string } & Position)

/** Line and column of an offset in a text. */
export function positionAt(text: string, offset: number): Position {
  let line = 1
  let lineStart = 0
  for (let i = text.indexOf('\n'); i !== -1 && i < offset; i = text.indexOf('\n', i + 1)) {
    line++
    lineStart = i + 1
  }
  return { line, column: offset - lineStart + 1 }
}

const NUMBER = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y
const HEX4 = /[0-9a-fA-F]{4}/y

/** How a character is named in a message. */
function show(text: string, at: number): string {
  if (at >= text.length) return 'the end of the text'
  const code = text.codePointAt(at)!
  if (code === 0x0a || code === 0x0d) return 'a line break'
  if (code === 0x09) return 'a tab'
  if (code < 0x20) return `a control character (U+${code.toString(16).toUpperCase().padStart(4, '0')})`
  return `“${String.fromCodePoint(code)}”`
}

class JsonError extends Error {
  at: number
  constructor(message: string, at: number) {
    super(message)
    this.at = at
  }
}

/** What may come next while reading. */
type Expect = 'value' | 'valueOrEnd' | 'keyOrEnd' | 'key' | 'colon' | 'commaOrEnd' | 'end'

/** Writes JSON again with the given indent, or without any white space when
 * the indent is null. The values are copied as they are written. */
export function formatJson(text: string, indent: string | null): JsonResult {
  const out: string[] = []
  // The open brackets, innermost last: '{' or '['.
  const open: string[] = []
  const indents: string[] = ['\n']
  const newline = () => {
    if (indent === null) return
    while (indents.length <= open.length) indents.push(indents[indents.length - 1] + indent)
    out.push(indents[open.length])
  }

  let pos = text.charCodeAt(0) === 0xfeff ? 1 : 0
  let expect: Expect = 'value'

  const skipSpace = () => {
    for (;;) {
      const c = text.charCodeAt(pos)
      if (c === 0x20 || c === 0x0a || c === 0x0d || c === 0x09) pos++
      else return
    }
  }

  /** Reads a string that starts at pos and leaves pos after it. */
  const string = () => {
    const start = pos
    pos++
    for (;;) {
      const c = text.charCodeAt(pos)
      if (c === 0x22) {
        pos++
        return text.slice(start, pos)
      }
      if (Number.isNaN(c)) throw new JsonError('The text ends inside a string: a closing " is missing.', start)
      if (c < 0x20) {
        throw new JsonError(
          c === 0x0a || c === 0x0d
            ? 'A string cannot run over a line break. Write \\n for one, or close the string with ".'
            : `A string cannot hold ${show(text, pos)} as it is. Write it as an escape, such as \\t for a tab.`,
          pos,
        )
      }
      if (c === 0x5c) {
        const e = text[pos + 1]
        if (e === 'u') {
          HEX4.lastIndex = pos + 2
          if (!HEX4.test(text)) throw new JsonError('\\u must be followed by four hexadecimal digits.', pos)
          pos += 6
        } else if (e !== undefined && '"\\/bfnrt'.includes(e)) {
          pos += 2
        } else {
          throw new JsonError(
            `\\${e ?? ''} is not an escape JSON knows. The escapes are \\" \\\\ \\/ \\b \\f \\n \\r \\t and \\u with four digits.`,
            pos,
          )
        }
      } else {
        pos++
      }
    }
  }

  /** After a value: what the bracket around it allows next. */
  const afterValue = (): Expect => (open.length === 0 ? 'end' : 'commaOrEnd')

  const close = (bracket: string, empty: boolean) => {
    const opened = open.pop()
    const wanted = opened === '{' ? '}' : ']'
    if (bracket !== wanted) {
      open.push(opened!)
      throw new JsonError(`Expected “${wanted}” to close the ${opened === '{' ? 'object' : 'list'}, but found “${bracket}”.`, pos)
    }
    if (!empty) newline()
    out.push(bracket)
    pos++
    expect = afterValue()
  }

  try {
    for (;;) {
      skipSpace()
      const c = text[pos]

      if (c === undefined && open.length > 0) {
        const missing = open.map((b) => (b === '{' ? '}' : ']')).reverse().join('')
        throw new JsonError(
          `The text ends before the ${open[open.length - 1] === '{' ? 'object' : 'list'} is closed: “${missing}” is missing.`,
          pos,
        )
      }

      if (expect === 'end') {
        if (c === undefined) break
        throw new JsonError(`The value is complete, but ${show(text, pos)} follows it.`, pos)
      }

      if (expect === 'commaOrEnd') {
        const inObject = open[open.length - 1] === '{'
        if (c === ',') {
          out.push(',')
          pos++
          newline()
          expect = inObject ? 'key' : 'value'
        } else if (c === '}' || c === ']') {
          close(c, false)
        } else {
          throw new JsonError(
            `Expected “,” or “${inObject ? '}' : ']'}” after the ${inObject ? 'value' : 'item'}, but found ${show(text, pos)}.`,
            pos,
          )
        }
        continue
      }

      if (expect === 'colon') {
        if (c !== ':') throw new JsonError(`Expected “:” after the key, but found ${show(text, pos)}.`, pos)
        out.push(indent === null ? ':' : ': ')
        pos++
        expect = 'value'
        continue
      }

      if (expect === 'keyOrEnd' || expect === 'key') {
        if (c === '}' && expect === 'keyOrEnd') {
          close(c, true)
        } else if (c === '"') {
          if (expect === 'keyOrEnd') newline()
          out.push(string())
          expect = 'colon'
        } else if (c === '}') {
          throw new JsonError('There is a “,” before “}” with no entry after it. JSON allows no trailing comma.', pos)
        } else {
          throw new JsonError(`Expected a key in double quotes, but found ${show(text, pos)}.`, pos)
        }
        continue
      }

      // A value.
      if (c === ']' && expect === 'valueOrEnd') {
        close(c, true)
        continue
      }
      if (expect === 'valueOrEnd') newline()
      if (c === '{' || c === '[') {
        out.push(c)
        open.push(c)
        pos++
        expect = c === '{' ? 'keyOrEnd' : 'valueOrEnd'
        continue
      }
      if (c === '"') {
        out.push(string())
      } else if (c === '-' || (c !== undefined && c >= '0' && c <= '9')) {
        NUMBER.lastIndex = pos
        const match = NUMBER.exec(text)
        if (!match) throw new JsonError('A “-” must be followed by a digit.', pos)
        const end = pos + match[0].length
        const next = text[end]
        if (next !== undefined && /[0-9.eE+-]/.test(next)) {
          throw new JsonError(
            match[0] === '0' || match[0] === '-0'
              ? 'A number cannot start with a zero that other digits follow.'
              : `The number ${match[0]} is followed by ${show(text, end)}, which cannot be part of it.`,
            match[0] === '0' || match[0] === '-0' ? pos : end,
          )
        }
        out.push(match[0])
        pos = end
      } else if (text.startsWith('true', pos) || text.startsWith('null', pos)) {
        out.push(text.slice(pos, pos + 4))
        pos += 4
      } else if (text.startsWith('false', pos)) {
        out.push('false')
        pos += 5
      } else if (c === undefined) {
        throw new JsonError(out.length === 0 ? 'There is nothing to read.' : 'The text ends where a value is expected.', pos)
      } else if (c === ']') {
        throw new JsonError('There is a “,” before “]” with no item after it. JSON allows no trailing comma.', pos)
      } else if (c === "'") {
        throw new JsonError('JSON strings need double quotes ("), not single ones.', pos)
      } else {
        throw new JsonError(
          `Expected a value (a string, a number, an object, a list, true, false or null), but found ${show(text, pos)}.`,
          pos,
        )
      }
      expect = afterValue()
    }
  } catch (error) {
    if (!(error instanceof JsonError)) throw error
    return { ok: false, message: error.message, ...positionAt(text, error.at) }
  }

  return { ok: true, output: out.join('') }
}
