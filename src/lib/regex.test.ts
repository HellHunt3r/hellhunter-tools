import { describe, expect, it } from 'vitest'
import { findMatches, groupNames, pieces, type Found } from './regex.ts'

function ok(found: Found) {
  if (!found.ok) throw new Error(found.error)
  return found
}
const texts = (text: string, found: Found) => ok(found).matches.map((m) => text.slice(m.start, m.end))

describe('findMatches', () => {
  it('finds every match with g and only the first without', () => {
    const text = 'a1 b22 c333'
    expect(texts(text, findMatches({ pattern: '\\d+', flags: 'g', text }))).toEqual(['1', '22', '333'])
    expect(texts(text, findMatches({ pattern: '\\d+', flags: '', text }))).toEqual(['1'])
  })

  it('reports positions', () => {
    const { matches } = ok(findMatches({ pattern: 'b+', flags: 'g', text: 'abba b' }))
    expect(matches.map((m) => [m.start, m.end])).toEqual([[1, 3], [5, 6]])
  })

  it('reports numbered and named groups, and a group that took no part', () => {
    const { matches } = ok(findMatches({ pattern: '(?<year>\\d{4})-(\\d{2})|(x)', flags: 'g', text: '2026-12 x' }))
    expect(matches[0].groups).toEqual([
      { number: 1, name: 'year', value: '2026' },
      { number: 2, value: '12' },
      { number: 3, value: null },
    ])
    expect(matches[1].groups.map((g) => g.value)).toEqual([null, null, 'x'])
  })

  it('reports no match as an empty list', () => {
    expect(ok(findMatches({ pattern: 'z', flags: 'g', text: 'abc' })).matches).toEqual([])
  })

  it('gives the reason for an invalid expression', () => {
    const found = findMatches({ pattern: '(', flags: 'g', text: 'abc' })
    expect(found.ok).toBe(false)
    expect(!found.ok && found.error).toMatch(/\S/)
  })

  it('does not loop on empty matches', () => {
    const { matches } = ok(findMatches({ pattern: 'x*', flags: 'g', text: 'ab' }))
    expect(matches.map((m) => m.start)).toEqual([0, 1, 2])
    expect(ok(findMatches({ pattern: '', flags: 'g', text: '' })).matches).toHaveLength(1)
  })

  it('steps over a whole character after an empty match with u', () => {
    const { matches } = ok(findMatches({ pattern: '', flags: 'gu', text: '😀' }))
    expect(matches.map((m) => m.start)).toEqual([0, 2])
  })

  it('follows the flags', () => {
    expect(texts('A a', findMatches({ pattern: 'a', flags: 'gi', text: 'A a' }))).toEqual(['A', 'a'])
    expect(texts('a\nb', findMatches({ pattern: '^.', flags: 'gm', text: 'a\nb' }))).toEqual(['a', 'b'])
    expect(texts('a\nb', findMatches({ pattern: 'a.b', flags: 's', text: 'a\nb' }))).toEqual(['a\nb'])
    expect(texts('😀', findMatches({ pattern: '^.$', flags: 'u', text: '😀' }))).toEqual(['😀'])
    expect(texts('ab', findMatches({ pattern: 'b', flags: 'y', text: 'ab' }))).toEqual([])
    expect(texts('aab', findMatches({ pattern: 'a', flags: 'gy', text: 'aab' }))).toEqual(['a', 'a'])
  })

  it('stops at the cap and says there are more', () => {
    const found = ok(findMatches({ pattern: 'a', flags: 'g', text: 'aaaaa' }, 3))
    expect(found.matches).toHaveLength(3)
    expect(found.more).toBe(true)
    expect(ok(findMatches({ pattern: 'a', flags: 'g', text: 'aaa' }, 3)).more).toBe(false)
  })
})

describe('groupNames', () => {
  it('counts only capturing groups', () => {
    expect(groupNames('(a)(?:b)(?=c)(?<!d)(?<=e)(?<n>f)')).toEqual([null, 'n'])
  })

  it('skips escaped brackets and brackets in a class', () => {
    expect(groupNames('\\((a)[(\\]](b)')).toEqual([null, null])
  })
})

describe('pieces', () => {
  it('cuts the text into matched and unmatched stretches', () => {
    const text = 'a1b22'
    const { matches } = ok(findMatches({ pattern: '\\d+', flags: 'g', text }))
    expect(pieces(text, matches)).toEqual([
      { text: 'a', match: null },
      { text: '1', match: 0 },
      { text: 'b', match: null },
      { text: '22', match: 1 },
    ])
  })

  it('keeps an empty match as an empty piece and loses no text', () => {
    const text = 'ab'
    const { matches } = ok(findMatches({ pattern: '(?=b)', flags: 'g', text }))
    const cut = pieces(text, matches)
    expect(cut).toEqual([
      { text: 'a', match: null },
      { text: '', match: 0 },
      { text: 'b', match: null },
    ])
    expect(cut.map((p) => p.text).join('')).toBe(text)
  })
})
