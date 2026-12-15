import { describe, expect, it } from 'vitest'
import { offlineFiles, workerSource } from './offline.ts'

describe('offlineFiles', () => {
  const built = ['uuid/index.html', 'index.html', 'favicon.svg', 'assets/index-b.js', 'assets/a.worker-c.js', 'sw.js']

  it('keeps one copy of the page and every other file', () => {
    expect(offlineFiles(built)).toEqual(['/', '/assets/a.worker-c.js', '/assets/index-b.js', '/favicon.svg'])
  })

  it('keeps nothing under /.well-known/', () => {
    expect(offlineFiles([...built, '.well-known/security.txt'])).toEqual(offlineFiles(built))
  })

  it('does not depend on the order the files were found in', () => {
    expect(offlineFiles([...built].reverse())).toEqual(offlineFiles(built))
  })
})

describe('workerSource', () => {
  it('puts the commit and the files in front of the code', () => {
    const source = workerSource('abc', ['/', '/assets/x.js'], '// code\n')
    expect(source).toBe('const BUILD = "abc"\nconst FILES = ["/","/assets/x.js"]\n// code\n')
  })
})
