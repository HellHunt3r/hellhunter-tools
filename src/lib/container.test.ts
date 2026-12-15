import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
// The container's configuration as text (Vite's ?raw), so the test needs no file access.
import composeText from '../../compose.yml?raw'
import nginx from '../../nginx/nginx.conf?raw'
import dockerfile from '../../Dockerfile?raw'

interface Service {
  build?: { args?: Record<string, string> }
  mem_limit?: string
  memswap_limit?: string
  pids_limit?: number
  tmpfs?: string[]
  logging?: { driver?: string; options?: Record<string, string> }
}

const service = (parse(composeText) as { services: { tools: Service } }).services.tools

// The server is shared with other sites, so the container must not be able to
// take all of its memory, processes or disk.
describe('the container’s bounds', () => {
  it('has a memory limit, and no swap on top of it', () => {
    expect(service.mem_limit).toMatch(/^\d+[mg]$/)
    expect(service.memswap_limit).toBe(service.mem_limit)
  })

  it('has a limit on the number of processes', () => {
    expect(service.pids_limit).toBeGreaterThan(0)
  })

  it('keeps a log of bounded size', () => {
    expect(service.logging?.driver).toBe('json-file')
    expect(service.logging?.options?.['max-size']).toMatch(/^\d+[km]$/)
    expect(service.logging?.options?.['max-file']).toMatch(/^\d+$/)
  })

  it('gives /tmp a size', () => {
    const tmp = (service.tmpfs ?? []).find((entry) => entry === '/tmp' || entry.startsWith('/tmp:'))
    expect(tmp).toMatch(/^\/tmp:(.*,)?size=\d+[km]\b/)
  })

  it('starts a fixed number of nginx workers', () => {
    expect(nginx).toMatch(/^worker_processes \d+;$/m)
  })
})

// Docker reuses the result of the package upgrade until a line above it
// changes. The day's date as a build argument in front of it makes the first
// build of a day run it again.
describe('the image’s operating system packages', () => {
  it('gets the day’s date from compose.yml as a build argument', () => {
    expect(service.build?.args?.OS_UPDATES_DATE).toBe('${OS_UPDATES_DATE:-}')
  })

  it('takes the date in the serving stage, in front of the upgrade, and keeps it', () => {
    const serving = dockerfile.slice(dockerfile.lastIndexOf('\nFROM '))
    const argument = serving.search(/^ARG OS_UPDATES_DATE\b/m)
    const upgrade = serving.indexOf('apk upgrade')
    expect(argument).toBeGreaterThan(-1)
    expect(upgrade).toBeGreaterThan(argument)
    expect(serving).toMatch(/^RUN printf '%s\\n' "\$OS_UPDATES_DATE" > \/etc\/os-updates-date/m)
  })
})
