/** JSON and YAML: format either, and convert one into the other.
 *
 * JSON to JSON goes through formatJson, which copies every value as written.
 * Everything that touches YAML goes through the yaml package. Whatever a
 * conversion cannot carry over is either refused with a reason or named in
 * the notes; nothing is changed silently. */

import { isAlias, isScalar, parseAllDocuments, visit, type Document } from 'yaml'
import { formatJson, positionAt, type Position } from './json.ts'

export type Format = 'json' | 'yaml'
export type Target = 'json' | 'json-min' | 'yaml'
export type Indent = 2 | 4 | 'tab'

export interface Request {
  input: string
  /** 'auto': JSON when the text opens with a bracket or reads as JSON, otherwise YAML. */
  from: Format | 'auto'
  to: Target
  indent: Indent
}

export type Converted =
  | { ok: true; output: string; from: Format; notes: string[] }
  /** An error without a position concerns the whole text. */
  | ({ ok: false; from: Format; message: string } & Partial<Position>)

class Refused extends Error {
  position?: Position
  constructor(message: string, position?: Position) {
    super(message)
    this.position = position
  }
}

/** A decimal number as digits and a power of ten, so that 1.50, 15e-1 and
 * 1.5 compare equal. Null for anything that is not written as a decimal. */
function decimalKey(text: string): string | null {
  const match = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(text)
  if (!match || (match[2] === '' && (match[3] ?? '') === '')) return null
  const fraction = match[3] ?? ''
  let digits = (match[2] + fraction).replace(/^0+/, '')
  let exponent = Number(match[4] ?? 0) - fraction.length
  const zeros = /0+$/.exec(digits)?.[0].length ?? 0
  digits = digits.slice(0, digits.length - zeros)
  exponent += zeros
  if (digits === '') return '0'
  return `${match[1] === '-' ? '-' : ''}${digits}e${exponent}`
}

/** True when a number as written is exactly the value it was read as. */
export function keepsValue(source: string, value: number): boolean {
  const written = decimalKey(source)
  return written === null || written === decimalKey(String(value))
}

/** Words that YAML 1.1 readers, still common, take for true, false or null.
 * Written in quotes they stay text everywhere. */
const YAML_11_WORDS = /^(?:y|n|yes|no|on|off|true|false|null|~)$/i

interface Read {
  docs: Document.Parsed[]
  rounded: string[]
  hasComments: boolean
  hasAliases: boolean
}

function readYaml(text: string, fromJson: boolean): Read {
  let docs: Document.Parsed[]
  try {
    const parsed = parseAllDocuments(text, { intAsBigInt: true })
    docs = Array.isArray(parsed) ? parsed : []
  } catch (error) {
    if (error instanceof RangeError) throw new Refused('The text is nested too deeply to read.')
    throw error
  }
  for (const doc of docs) {
    const error = doc.errors[0]
    if (error) {
      // The package adds the place and a copy of the line to its message.
      const message = error.message.replace(/ at line \d+, column \d+:[\s\S]*$/, '')
      const at = error.linePos?.[0]
      throw new Refused(/[.!?]$/.test(message) ? message : `${message}.`, at && { line: at.line, column: at.col })
    }
  }

  const read: Read = { docs, rounded: [], hasComments: false, hasAliases: false }
  for (const doc of docs) {
    if (doc.comment || doc.commentBefore) read.hasComments = true
    visit(doc, {
      Node(_key, node) {
        if (node.comment || node.commentBefore) read.hasComments = true
        if (isAlias(node)) read.hasAliases = true
        if (!isScalar(node)) {
          // JSON read as YAML is "flow" style; the output should be blocks.
          if (fromJson && 'items' in node && node.items.length > 0) node.flow = false
          return
        }
        if (typeof node.value === 'number' && typeof node.source === 'string') {
          if (!Number.isFinite(node.value) && fromJson) {
            throw new Refused(`The number ${node.source} is too large to convert.`, positionAt(text, node.range?.[0] ?? 0))
          }
          if (!keepsValue(node.source, node.value) && read.rounded.length < 3) read.rounded.push(node.source)
        }
        if (fromJson && typeof node.value === 'string') {
          node.type = YAML_11_WORDS.test(node.value) ? 'QUOTE_DOUBLE' : undefined
        }
      },
    })
  }
  return read
}

function roundedNote(rounded: string[]): string[] {
  if (rounded.length === 0) return []
  return [
    `A number with more digits than a conversion can keep was rounded: ${rounded
      .map((n) => (n.length > 40 ? `${n.slice(0, 40)}…` : n))
      .join(', ')}${rounded.length === 3 ? ' and perhaps more' : ''}.`,
  ]
}

/** Writes a value read from YAML as JSON. Maps arrive as Map, so that keys
 * that are not text can be seen and named. */
function writeJson(value: unknown, indent: string | null, notes: Set<string>): string {
  const out: string[] = []
  const write = (v: unknown, depth: string) => {
    if (v === null || v === undefined) out.push('null')
    else if (typeof v === 'string') out.push(JSON.stringify(v))
    else if (typeof v === 'boolean' || typeof v === 'bigint') out.push(String(v))
    else if (typeof v === 'number') {
      if (!Number.isFinite(v)) {
        throw new Refused(`JSON cannot hold ${Number.isNaN(v) ? '.nan (not a number)' : '.inf (infinity)'}.`)
      }
      out.push(Object.is(v, -0) ? '-0' : String(v))
    } else if (Array.isArray(v) || v instanceof Set) {
      const items = [...v]
      if (items.length === 0) return void out.push('[]')
      const inner = indent === null ? '' : depth + indent
      out.push('[')
      items.forEach((item, i) => {
        out.push(i ? ',' : '', inner)
        write(item, inner)
      })
      out.push(depth, ']')
    } else if (v instanceof Map) {
      if (v.size === 0) return void out.push('{}')
      const inner = indent === null ? '' : depth + indent
      out.push('{')
      let first = true
      for (const [key, item] of v) {
        if (typeof key === 'object' && key !== null) {
          throw new Refused('A key is a list or a map. JSON keys must be text, so this cannot be converted.')
        }
        if (typeof key !== 'string') notes.add('A key that is not text (a number, true, false or null) was written as text.')
        out.push(first ? '' : ',', inner, JSON.stringify(String(key)), indent === null ? ':' : ': ')
        first = false
        write(item, inner)
      }
      out.push(depth, '}')
    } else {
      throw new Refused('The text holds a value that JSON cannot hold.')
    }
  }
  write(value, indent === null ? '' : '\n')
  return out.join('')
}

function toJson(text: string, indent: string | null): { output: string; notes: string[] } {
  const read = readYaml(text, false)
  if (read.docs.length > 1) {
    throw new Refused(
      `The text holds ${read.docs.length} YAML documents, separated by “---”. JSON can hold one: convert them one at a time.`,
      positionAt(text, read.docs[1].range[0]),
    )
  }
  const notes = new Set<string>()
  if (read.hasComments) notes.add('Comments were left out: JSON has none.')
  if (read.hasAliases) notes.add('Anchors and aliases were written out in full: JSON has none.')
  let value: unknown = null
  try {
    value = read.docs[0]?.toJS({ mapAsMap: true }) ?? null
  } catch (error) {
    if (error instanceof ReferenceError) throw new Refused('The aliases in this text expand to more data than can be converted.')
    throw error
  }
  return { output: writeJson(value, indent, notes), notes: [...notes, ...roundedNote(read.rounded)] }
}

function toYaml(text: string, fromJson: boolean, indent: number): { output: string; notes: string[] } {
  const read = readYaml(text, fromJson)
  const output = read.docs.map((doc) => doc.toString({ indent, lineWidth: 0 })).join('')
  return { output, notes: roundedNote(read.rounded) }
}

function run(input: string, from: Format, to: Target, indent: Indent): Converted {
  try {
    const jsonIndent = to === 'json-min' ? null : indent === 'tab' ? '\t' : ' '.repeat(indent)
    if (from === 'json') {
      // Strictly JSON first: the YAML reader would accept more.
      const checked = formatJson(input, jsonIndent)
      if (!checked.ok) return { ...checked, from }
      if (to !== 'yaml') return { ok: true, output: checked.output, from, notes: [] }
    }
    const result = to === 'yaml' ? toYaml(input, from === 'json', indent === 'tab' ? 2 : indent) : toJson(input, jsonIndent)
    return { ok: true, from, ...result }
  } catch (error) {
    if (error instanceof Refused) return { ok: false, from, message: error.message, ...error.position }
    if (error instanceof RangeError) return { ok: false, from, message: 'The text is nested too deeply to convert.' }
    throw error
  }
}

export function convert({ input, from, to, indent }: Request): Converted {
  if (from !== 'auto') return run(input, from, to, indent)
  // Text that opens with a bracket is JSON, even when it has an error: the
  // JSON error is then what the visitor needs. (YAML may be written with
  // brackets too, and would forgive a trailing comma; for that, YAML can be
  // chosen by hand.) Any other text is JSON when it reads as JSON, such as a
  // lone string or number, and YAML otherwise.
  const json = /^\uFEFF?\s*[[{]/.test(input) || formatJson(input, null).ok
  return run(input, json ? 'json' : 'yaml', to, indent)
}
