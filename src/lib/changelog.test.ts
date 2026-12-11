import { describe, expect, it } from 'vitest'
import text from '../../CHANGELOG.md?raw'
import { formatDate, parseChangelog, RELEASES } from './changelog'

describe('parseChangelog', () => {
  it('reads releases and their changes, and leaves the introduction out', () => {
    const source = '# Changelog\n\nAn introduction.\n- not a change\n\n## 2026-12-11\n\n- One\n- Two\n\n## 2026-12-10\n- Three\n'
    expect(parseChangelog(source)).toEqual({
      releases: [
        { date: '2026-12-11', items: ['One', 'Two'] },
        { date: '2026-12-10', items: ['Three'] },
      ],
      unknown: [],
    })
  })

  it('reads a file with Windows line ends', () => {
    expect(parseChangelog('## 2026-12-11\r\n\r\n- One\r\n').releases).toEqual([{ date: '2026-12-11', items: ['One'] }])
  })

  it('names every line it does not understand', () => {
    const source = '## 2026-12-11\n- One\nloose text\n### Fixed\n* a star\n-\n## 11 December\n'
    expect(parseChangelog(source).unknown).toEqual(['loose text', '### Fixed', '* a star', '-', '## 11 December'])
  })
})

describe('CHANGELOG.md', () => {
  const { releases, unknown } = parseChangelog(text)

  it('has only lines the page can show', () => {
    expect(unknown).toEqual([])
    expect(RELEASES).toEqual(releases)
  })

  it('lists real days, newest first, each once', () => {
    expect(releases.length).toBeGreaterThan(0)
    const dates = releases.map((r) => r.date)
    for (const date of dates) expect(new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10)).toBe(date)
    expect(dates).toEqual([...new Set(dates)].sort().reverse())
  })

  it('has no release without a change, and no change twice in a release', () => {
    for (const release of releases) {
      expect(release.items.length, release.date).toBeGreaterThan(0)
      expect(new Set(release.items).size, release.date).toBe(release.items.length)
    }
  })

  it('is plain text: the page shows a line as it is written', () => {
    for (const item of releases.flatMap((r) => r.items)) expect(item).not.toMatch(/[`*_[\]<>]|https?:/)
  })
})

describe('formatDate', () => {
  it('writes the day out', () => {
    expect(formatDate('2026-12-11')).toBe('11 December 2026')
    expect(formatDate('2027-01-02')).toBe('2 January 2027')
  })
})
