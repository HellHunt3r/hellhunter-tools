import { describe, expect, it } from 'vitest'
import { changes, compare, diffWords, remarks, splitLines, summary, unified, type Block, type Lines, type Options } from './diff'

const PLAIN: Options = { ignoreCase: false, ignoreSpace: false }

/** A random source that gives the same numbers on every run. */
function seeded(seed: number): () => number {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** The length of a longest common subsequence, the slow and obvious way. */
function lcs(a: number[], b: number[]): number {
  const table = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      table[i][j] = a[i - 1] === b[j - 1] ? table[i - 1][j - 1] + 1 : Math.max(table[i - 1][j], table[i][j - 1])
    }
  }
  return table[a.length][b.length]
}

const sum = (flags: Uint8Array) => flags.reduce((total, flag) => total + flag, 0)
const kept = (items: number[], flags: Uint8Array) => items.filter((_, i) => flags[i] === 0)

/** One line per row of the comparison: " same", "-removed", "+added". */
function rows(a: Lines, b: Lines, blocks: Block[]): string[] {
  const out: string[] = []
  for (const block of blocks) {
    if (block.kind === 'same') for (let o = 0; o < block.count; o++) out.push(` ${a.lines[block.left + o]}`)
    else {
      for (let o = 0; o < block.removed; o++) out.push(`-${a.lines[block.left + o]}`)
      for (let o = 0; o < block.added; o++) out.push(`+${b.lines[block.right + o]}`)
    }
  }
  return out
}
const diff = (one: string, two: string, options = PLAIN) => {
  const a = splitLines(one)
  const b = splitLines(two)
  return rows(a, b, compare(a, b, options).blocks)
}

describe('changes', () => {
  it('finds the fewest changes, for random sequences', () => {
    const random = seeded(17)
    for (let run = 0; run < 1500; run++) {
      // Few different values give many chance matches; many give few.
      const values = 2 + Math.floor(random() * (run % 3 === 0 ? 3 : 12))
      const make = () => Array.from({ length: Math.floor(random() * 28) }, () => Math.floor(random() * values))
      const a = make()
      const b = run % 5 === 0 ? a.filter(() => random() > 0.2) : make()
      const found = changes(a, b, 1000)
      expect(found.capped).toBe(false)
      expect(kept(a, found.removed)).toEqual(kept(b, found.added))
      expect(sum(found.removed) + sum(found.added)).toBe(a.length + b.length - 2 * lcs(a, b))
    }
  })

  it('finds the fewest changes in long sequences with few changes', () => {
    const random = seeded(4)
    for (let run = 0; run < 30; run++) {
      const a = Array.from({ length: 400 }, () => Math.floor(random() * 50))
      const b = a.flatMap((value) => (random() < 0.03 ? [] : random() < 0.03 ? [value, 99] : [value]))
      const found = changes(a, b, 1000)
      expect(kept(a, found.removed)).toEqual(kept(b, found.added))
      expect(sum(found.removed) + sum(found.added)).toBe(a.length + b.length - 2 * lcs(a, b))
    }
  })

  it('handles empty sides and equal ones', () => {
    expect(changes([], [], 10)).toMatchObject({ capped: false })
    expect(sum(changes([1, 2], [], 10).removed)).toBe(2)
    expect(sum(changes([], [1, 2, 3], 10).added)).toBe(3)
    const same = changes([1, 2, 3], [1, 2, 3], 10)
    expect(sum(same.removed) + sum(same.added)).toBe(0)
  })

  it('gives up past the limit, and still tells no lie', () => {
    const a = Array.from({ length: 300 }, (_, i) => i)
    const b = Array.from({ length: 300 }, (_, i) => 1000 + i)
    const found = changes(a, b, 20)
    expect(found.capped).toBe(true)
    expect(kept(a, found.removed)).toEqual(kept(b, found.added))
    // Within the limit the answer is exact.
    expect(changes([1, 2, 3, 4], [5, 6, 7, 8], 20).capped).toBe(false)
  })

  it('stays exact up to the limit and correct beyond it, for random sequences', () => {
    const random = seeded(99)
    for (let run = 0; run < 400; run++) {
      const make = () => Array.from({ length: Math.floor(random() * 40) }, () => Math.floor(random() * 6))
      const a = make()
      const b = make()
      const found = changes(a, b, 1 + Math.floor(random() * 6))
      expect(kept(a, found.removed)).toEqual(kept(b, found.added))
      if (!found.capped) expect(sum(found.removed) + sum(found.added)).toBe(a.length + b.length - 2 * lcs(a, b))
    }
  })
})

describe('splitLines', () => {
  it('does not count the line break at the end as an empty line', () => {
    expect(splitLines('')).toEqual({ lines: [], finalNewline: true, crlf: false })
    expect(splitLines('a\nb\n')).toEqual({ lines: ['a', 'b'], finalNewline: true, crlf: false })
    expect(splitLines('a\nb')).toEqual({ lines: ['a', 'b'], finalNewline: false, crlf: false })
    expect(splitLines('\n')).toEqual({ lines: [''], finalNewline: true, crlf: false })
    expect(splitLines('a\n\n')).toEqual({ lines: ['a', ''], finalNewline: true, crlf: false })
  })

  it('drops the CR of Windows line endings and says so', () => {
    expect(splitLines('a\r\nb\r\n')).toEqual({ lines: ['a', 'b'], finalNewline: true, crlf: true })
  })
})

describe('compare', () => {
  it('marks removed, added and unchanged lines', () => {
    expect(diff('one\ntwo\nthree\n', 'one\n2\nthree\nfour\n')).toEqual([' one', '-two', '+2', ' three', '+four'])
    expect(diff('a\nb\nc\n', 'a\nc\n')).toEqual([' a', '-b', ' c'])
  })

  it('handles empty and equal texts', () => {
    expect(diff('', '')).toEqual([])
    expect(diff('a\nb', '')).toEqual(['-a', '-b'])
    expect(diff('', 'a\nb')).toEqual(['+a', '+b'])
    expect(diff('a\nb\n', 'a\nb\n')).toEqual([' a', ' b'])
  })

  it('shows a moved block as removed in one place and added in the other', () => {
    const got = diff('a\nb\nc\nd\ne\n', 'd\ne\na\nb\nc\n')
    expect(got.filter((row) => row.startsWith('-')).length).toBe(got.filter((row) => row.startsWith('+')).length)
    expect(got.filter((row) => row.startsWith(' '))).toEqual([' a', ' b', ' c'])
  })

  it('does not count line endings or the line break at the end', () => {
    const a = splitLines('one\r\ntwo\r\n')
    const b = splitLines('one\ntwo')
    const got = compare(a, b, PLAIN)
    expect(summary(got)).toBe('The two texts are the same.')
    expect(remarks(a, b, got)).toEqual([
      'The original has Windows line endings (CR LF) and the changed text does not. This is not counted as a change.',
      'Only the original ends with a line break. This is not counted as a change.',
    ])
    expect(remarks(b, a, compare(b, a, PLAIN))[1]).toContain('Only the changed text ends')
    expect(remarks(a, a, compare(a, a, PLAIN))).toEqual([])
  })

  it('can ignore case and white space', () => {
    expect(diff('Key = 1\n', 'key = 1\n')).toEqual(['-Key = 1', '+key = 1'])
    expect(diff('Key = 1\n', 'key = 1\n', { ignoreCase: true, ignoreSpace: false })).toEqual([' Key = 1'])
    expect(diff('  a   b\t\n', 'a b\n')).toEqual(['-  a   b\t', '+a b'])
    expect(diff('  a   b\t\n', 'a b\n', { ignoreCase: false, ignoreSpace: true })).toEqual(['   a   b\t'])
    expect(diff('ab\n', 'a b\n', { ignoreCase: false, ignoreSpace: true })).toEqual(['-ab', '+a b'])
  })

  it('counts lines that stand against each other as changed', () => {
    const a = splitLines('a\nb\nc\nd\n')
    const b = splitLines('a\nB\nC\nX\nY\nd\n')
    const got = compare(a, b, PLAIN)
    expect(got).toMatchObject({ changed: 2, added: 2, removed: 0, capped: false })
    expect(summary(got)).toBe('2 lines changed, 2 lines added')
    expect(summary(compare(b, a, PLAIN))).toBe('2 lines changed, 2 lines removed')
    expect(summary(compare(splitLines('a\n'), splitLines('b\n'), PLAIN))).toBe('1 line changed')
  })

  it('says when the texts differ too much', () => {
    const text = (from: number) => Array.from({ length: 7000 }, (_, i) => `line ${from + i}`).join('\n')
    const a = splitLines(text(0))
    const b = splitLines(text(100_000))
    const got = compare(a, b, PLAIN)
    expect(got.capped).toBe(true)
    expect(got.changed).toBe(7000)
    expect(remarks(a, b, got)[0]).toContain('differ in very many places')
  })

  it('compares a large text with scattered changes exactly', () => {
    const random = seeded(8)
    const lines = Array.from({ length: 60_000 }, (_, i) => `row ${i}: ${Math.floor(random() * 1e9)}`)
    const other = lines.flatMap((line, i) => (i % 97 === 0 ? [] : i % 101 === 0 ? [`${line}!`] : i % 103 === 0 ? [line, 'new'] : [line]))
    const got = compare(splitLines(lines.join('\n')), splitLines(other.join('\n')), PLAIN)
    expect(got.capped).toBe(false)
    const dropped = lines.filter((_, i) => i % 97 === 0).length
    const edited = lines.filter((_, i) => i % 97 !== 0 && i % 101 === 0).length
    const inserted = lines.filter((_, i) => i % 97 !== 0 && i % 101 !== 0 && i % 103 === 0).length
    expect(got.changed * 2 + got.removed + got.added).toBe(dropped + 2 * edited + inserted)
  })
})

describe('diffWords', () => {
  const marked = (left: string, right: string) => {
    const parts = diffWords(left, right)
    if (!parts) return null
    return parts.map((side) => side.map((part) => (part.changed ? `[${part.text}]` : part.text)).join(''))
  }

  it('marks the words that differ', () => {
    expect(marked('listen 8080;', 'listen 8443;')).toEqual(['listen [8080];', 'listen [8443];'])
    expect(marked('"tag": "1.4.2",', '"tag": "1.5.0",')).toEqual(['"tag": "1.[4].[2]",', '"tag": "1.[5].[0]",'])
    expect(marked('a b c', 'a b c d')).toEqual(['a b c', 'a b c[ d]'])
  })

  it('gives back both lines whole', () => {
    const random = seeded(3)
    const words = ['alpha', 'beta', ' ', '  ', '=', '"', 'x1', 'é', '😀', '\t', '.']
    for (let run = 0; run < 300; run++) {
      const make = () => Array.from({ length: Math.floor(random() * 12) }, () => words[Math.floor(random() * words.length)]).join('')
      const [left, right] = [make(), make()]
      const parts = diffWords(left, right)
      if (!parts) continue
      expect(parts[0].map((part) => part.text).join('')).toBe(left)
      expect(parts[1].map((part) => part.text).join('')).toBe(right)
      const same = (side: typeof parts[0]) => side.filter((part) => !part.changed).map((part) => part.text).join('')
      expect(same(parts[0])).toBe(same(parts[1]))
    }
  })

  it('leaves unrelated or very long lines unmarked', () => {
    expect(diffWords('server_name example.org;', 'return 301 https://$host$request_uri;')).toBeNull()
    expect(diffWords('x'.repeat(3000), `${'x'.repeat(3000)} y`)).toBeNull()
  })

  it('is used for the pairs of a change', () => {
    const got = compare(splitLines('port: 80\nunrelated words here\n'), splitLines('port: 81\n{}\n'), PLAIN)
    expect(got.blocks).toHaveLength(1)
    const block = got.blocks[0]
    expect(block.kind === 'change' && block.parts.map((pair) => pair !== null)).toEqual([true, false])
  })
})

/** Applies a unified diff the way `patch` does, checking every line it passes. */
function patch(text: string, diffText: string): string {
  const source = splitLines(text)
  let sourceOpen = !source.finalNewline
  const out: string[] = []
  let outOpen = false
  let at = 0
  const lines = diffText.split('\n')
  if (diffText === '') return text
  expect(lines.slice(0, 2)).toEqual(['--- original', '+++ changed'])
  for (let i = 2; i < lines.length - 1; i++) {
    const line = lines[i]
    const open = lines[i + 1] === '\\ No newline at end of file'
    if (line.startsWith('@@')) {
      const [, start, size] = /^@@ -(\d+),(\d+) \+\d+,\d+ @@$/.exec(line)!
      const from = Number(size) === 0 ? Number(start) : Number(start) - 1
      while (at < from) out.push(source.lines[at++])
      continue
    }
    if (line.startsWith('\\')) continue
    const body = line.slice(1)
    if (line[0] === '+') {
      out.push(body)
      outOpen = open
      continue
    }
    expect(source.lines[at]).toBe(body)
    expect(open).toBe(sourceOpen && at === source.lines.length - 1)
    at++
    if (line[0] === ' ') {
      out.push(body)
      outOpen = open
    }
  }
  if (at < source.lines.length) {
    while (at < source.lines.length) out.push(source.lines[at++])
    outOpen = sourceOpen
  }
  sourceOpen = false
  return out.length === 0 ? '' : out.join('\n') + (outOpen ? '' : '\n')
}

describe('unified', () => {
  const text = (one: string, two: string, context?: number) => {
    const a = splitLines(one)
    const b = splitLines(two)
    return unified(a, b, compare(a, b, PLAIN).blocks, context)
  }

  it('writes what diff -u writes', () => {
    const one = '1\n2\n3\n4\n5\n6\n7\n8\n9\n10\n11\n12\n13\n14\n15\n16\n'
    const two = '1\n2\n3\nfour\n5\n6\n7\n8\n9\n10\n11\n12\n13\n14\n16\n17\n'
    expect(text(one, two)).toBe(
      `--- original
+++ changed
@@ -1,7 +1,7 @@
 1
 2
 3
-4
+four
 5
 6
 7
@@ -12,5 +12,5 @@
 12
 13
 14
-15
 16
+17
`,
    )
  })

  it('names an empty side by the line before it', () => {
    expect(text('', 'a\nb\n')).toBe('--- original\n+++ changed\n@@ -0,0 +1,2 @@\n+a\n+b\n')
    expect(text('a\nb\n', '')).toBe('--- original\n+++ changed\n@@ -1,2 +0,0 @@\n-a\n-b\n')
    expect(text('a\nb\nc\n', 'a\nc\n', 0)).toBe('--- original\n+++ changed\n@@ -2,1 +1,0 @@\n-b\n')
  })

  it('is empty when nothing differs', () => {
    expect(text('a\nb\n', 'a\nb\n')).toBe('')
    expect(text('', '')).toBe('')
  })

  it('says where a line break at the end is missing', () => {
    expect(text('a\nb', 'a\nc')).toBe(
      '--- original\n+++ changed\n@@ -1,2 +1,2 @@\n a\n-b\n\\ No newline at end of file\n+c\n\\ No newline at end of file\n',
    )
    expect(text('a\nb\n', 'a\nb')).toBe('--- original\n+++ changed\n@@ -1,2 +1,2 @@\n a\n-b\n+b\n\\ No newline at end of file\n')
    expect(text('a\nb', 'a\nb\nc')).toBe(
      '--- original\n+++ changed\n@@ -1,2 +1,3 @@\n a\n-b\n\\ No newline at end of file\n+b\n+c\n\\ No newline at end of file\n',
    )
    expect(text('a\nb', 'a\nb')).toBe('')
  })

  it('is a patch that turns the first text into the second, for random texts', () => {
    const random = seeded(23)
    for (let run = 0; run < 1500; run++) {
      const make = () => {
        const lines = Array.from({ length: Math.floor(random() * 14) }, () => 'abcd'[Math.floor(random() * 4)])
        return lines.length === 0 ? '' : lines.join('\n') + (random() < 0.5 ? '\n' : '')
      }
      const one = make()
      const two = run % 4 === 0 ? one.replace(/b/, 'x') : make()
      const context = run % 3 === 0 ? 3 : Math.floor(random() * 3)
      expect(patch(one, text(one, two, context)), JSON.stringify([one, two, context])).toBe(two)
    }
  })
})
