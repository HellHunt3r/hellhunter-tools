import { TOOLS, type Tool } from './tools.ts'

export type Route =
  | { page: 'home' }
  | { page: 'tool'; tool: Tool }
  | { page: 'privacy' }
  | { page: 'about' }
  | { page: 'changelog' }
  | { page: 'notFound' }

/** The site's name, the end of every page's title. */
export const SITE_NAME = 'HellHunter Tools'

/** The pages that are not tools. A tool must not take one of these slugs
 * (tools.test.ts checks). */
export const PRIVACY_PATH = '/privacy'
export const PRIVACY_TITLE = 'Privacy and how to check it'
export const ABOUT_PATH = '/about'
export const ABOUT_TITLE = 'About this site'
export const CHANGELOG_PATH = '/changelog'
export const CHANGELOG_TITLE = 'What’s new'

/** Which page a path shows. No router library: the web server answers every
 * page with index.html and this picks what to render.
 *   /           the start page with every tool
 *   /<slug>     one tool (src/lib/tools.ts), once it is ready
 *   /privacy    what the site promises and how to check it
 *   /about      why the site exists and who it is for
 *   /changelog  what changed, release by release
 * Anything else is the not-found page. */
export function resolveRoute(pathname: string, tools: Tool[] = TOOLS): Route {
  const path = pathname.replace(/\/+$/, '')
  if (path === '') return { page: 'home' }
  if (path === PRIVACY_PATH) return { page: 'privacy' }
  if (path === ABOUT_PATH) return { page: 'about' }
  if (path === CHANGELOG_PATH) return { page: 'changelog' }
  const tool = tools.find((t) => t.ready && `/${t.slug}` === path)
  return tool ? { page: 'tool', tool } : { page: 'notFound' }
}

/** The address of every page except the start page. The build writes one
 * index.html per entry (vite.config.ts), so the web server needs no list of
 * pages: a path without a file is a real 404. */
export function pagePaths(tools: Tool[] = TOOLS): string[] {
  return [...tools.filter((t) => t.ready).map((t) => `/${t.slug}`), PRIVACY_PATH, ABOUT_PATH, CHANGELOG_PATH]
}
