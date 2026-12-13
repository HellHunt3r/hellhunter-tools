import { describe, expect, it } from 'vitest'
import { ABOUT_PATH, CHANGELOG_PATH, pagePaths, PRIVACY_PATH, resolveRoute } from './routes'
import readme from '../../README.md?raw'
import { groupMates, GROUPS, searchTools, serverOrigins, serverTools, TAGS, TOOLS } from './tools'
import { TOOL_PAGES } from '../tools'

describe('the tool list', () => {
  it('has unique, address-safe slugs', () => {
    const slugs = TOOLS.map((t) => t.slug)
    expect(new Set(slugs).size).toBe(slugs.length)
    for (const slug of slugs) expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  })

  it('uses known groups only', () => {
    for (const tool of TOOLS) expect(GROUPS).toContain(tool.group)
  })

  it('gives every tool at least one known tag, none twice', () => {
    for (const tool of TOOLS) {
      expect(tool.tags.length).toBeGreaterThan(0)
      expect(new Set(tool.tags).size).toBe(tool.tags.length)
      for (const tag of tool.tags) expect(TAGS).toContain(tag)
    }
  })

  it('uses every tag, and no tag repeats a group', () => {
    for (const tag of TAGS) expect(TOOLS.some((t) => t.tags.includes(tag))).toBe(true)
    const groups = GROUPS.map((g) => g.toLowerCase())
    for (const tag of TAGS) expect(groups).not.toContain(tag)
  })

  it('has a page for every ready tool, and none for a planned one', () => {
    const ready = TOOLS.filter((t) => t.ready).map((t) => t.slug)
    expect(Object.keys(TOOL_PAGES).sort()).toEqual(ready.sort())
  })
})

describe('tools that ask a server', () => {
  const marked = TOOLS.filter((t) => t.asksServer)

  it('say why, what is sent and where to', () => {
    for (const tool of marked) {
      const use = tool.asksServer!
      expect(use.why.length, tool.slug).toBeGreaterThan(20)
      expect(use.sends.length, tool.slug).toBeGreaterThan(20)
      expect(use.endpoints.length, tool.slug).toBeGreaterThan(0)
      for (const url of use.endpoints) expect(new URL(url).protocol, url).toBe('https:')
    }
  })

  it('are named in the README', () => {
    // The README is the one place that cannot read the registry.
    const text = readme.replace(/[’‘]/g, "'")
    for (const tool of marked) expect(text, tool.name).toContain(tool.name.replace(/’/g, "'"))
  })

  it('are listed with their addresses, a planned tool not yet', () => {
    const tools = [
      { ...TOOLS[0], slug: 'a', asksServer: { why: '', sends: '', endpoints: ['https://one.example/x', 'https://two.example/'] } },
      { ...TOOLS[0], slug: 'b', asksServer: { why: '', sends: '', endpoints: ['https://one.example/y'] } },
      { ...TOOLS[0], slug: 'c', ready: false, asksServer: { why: '', sends: '', endpoints: ['https://three.example/'] } },
      { ...TOOLS[0], slug: 'd' },
    ]
    expect(serverTools(tools).map((t) => t.slug)).toEqual(['a', 'b'])
    expect(serverOrigins(tools)).toEqual(['https://one.example', 'https://two.example'])
  })
})

describe('searchTools', () => {
  it('returns everything for an empty search', () => {
    expect(searchTools('  ')).toEqual(TOOLS)
  })

  it('finds a tool by keyword, any case, and needs every word', () => {
    expect(searchTools('GUID').map((t) => t.slug)).toEqual(['uuid'])
    expect(searchTools('uuid checksum')).toEqual([])
  })
})

describe('searchTools by tag', () => {
  it('finds the tools that carry a tag typed as a word', () => {
    const slugs = searchTools('linux').map((t) => t.slug)
    expect(slugs).toEqual(TOOLS.filter((t) => t.tags.includes('linux')).map((t) => t.slug))
  })
})

describe('groupMates', () => {
  it('lists the other ready tools of the same group, in list order', () => {
    const tools = [
      { ...TOOLS[0], slug: 'a', group: 'Network' as const },
      { ...TOOLS[0], slug: 'b', group: 'Generators' as const },
      { ...TOOLS[0], slug: 'c', group: 'Network' as const, ready: false },
      { ...TOOLS[0], slug: 'd', group: 'Network' as const },
    ]
    expect(groupMates(tools[0], tools).map((t) => t.slug)).toEqual(['d'])
    expect(groupMates(tools[1], tools)).toEqual([])
  })

  it('never lists the tool itself', () => {
    for (const tool of TOOLS) expect(groupMates(tool)).not.toContain(tool)
  })
})

describe('resolveRoute', () => {
  it('knows the start page and ready tools, with or without a trailing slash', () => {
    expect(resolveRoute('/')).toEqual({ page: 'home' })
    expect(resolveRoute('/uuid/')).toMatchObject({ page: 'tool', tool: { slug: 'uuid' } })
  })

  it('answers not found for planned tools and unknown paths', () => {
    const planned = [...TOOLS, { ...TOOLS[0], slug: 'planned', ready: false }]
    expect(resolveRoute('/planned', planned)).toEqual({ page: 'notFound' })
    expect(resolveRoute('/uuid', planned).page).toBe('tool')
    expect(resolveRoute('/nope')).toEqual({ page: 'notFound' })
  })
})

describe('pagePaths', () => {
  it('lists exactly the paths that resolve to a page', () => {
    expect(pagePaths()).toContain('/uuid')
    expect(pagePaths([...TOOLS, { ...TOOLS[0], slug: 'planned', ready: false }])).not.toContain('/planned')
    expect(new Set(pagePaths()).size).toBe(pagePaths().length)
    for (const path of pagePaths()) {
      const fixed: Record<string, string> = { [PRIVACY_PATH]: 'privacy', [ABOUT_PATH]: 'about', [CHANGELOG_PATH]: 'changelog' }
      const expected = fixed[path] ?? 'tool'
      expect(resolveRoute(path).page).toBe(expected)
    }
  })

  it('has the privacy page, which no tool may hide', () => {
    expect(resolveRoute('/privacy')).toEqual({ page: 'privacy' })
    expect(resolveRoute('/privacy/')).toEqual({ page: 'privacy' })
    expect(pagePaths()).toContain(PRIVACY_PATH)
    expect(TOOLS.map((t) => `/${t.slug}`)).not.toContain(PRIVACY_PATH)
  })

  it('has the about page, which no tool may hide', () => {
    expect(resolveRoute('/about')).toEqual({ page: 'about' })
    expect(resolveRoute('/about/')).toEqual({ page: 'about' })
    expect(pagePaths()).toContain(ABOUT_PATH)
    expect(TOOLS.map((t) => `/${t.slug}`)).not.toContain(ABOUT_PATH)
  })

  it('has the changelog page, which no tool may hide', () => {
    expect(resolveRoute('/changelog')).toEqual({ page: 'changelog' })
    expect(resolveRoute('/changelog/')).toEqual({ page: 'changelog' })
    expect(pagePaths()).toContain(CHANGELOG_PATH)
    expect(TOOLS.map((t) => `/${t.slug}`)).not.toContain(CHANGELOG_PATH)
  })
})
