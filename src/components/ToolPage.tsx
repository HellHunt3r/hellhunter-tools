import type { ReactNode } from 'react'
import { groupMates, type Tool } from '../lib/tools'
import { BackLink } from './BackLink'
import { TAP_LINK } from './styles'
import { ToolCard } from './ToolList'

/** The frame of one tool: the way back, its name and its one-line summary
 * on top; the other tools of its group below, so the next tool is one step
 * away. */
export function ToolPage({ tool, children }: { tool: Tool; children: ReactNode }) {
  const mates = groupMates(tool)
  return (
    <>
      <BackLink />
      <h1 className="mt-0 mb-2 text-3xl font-semibold">{tool.name}</h1>
      <p className="mt-0 mb-6 max-w-2xl text-text-muted">{tool.summary}</p>
      {tool.asksServer && (
        <p className="-mt-3 mb-6 flex max-w-2xl flex-wrap items-center gap-2 text-sm text-notice">
          <span className="rounded-full border border-notice px-2 py-0.5 text-xs font-semibold">Asks a server</span>
          {tool.asksServer.why}
        </p>
      )}
      {children}
      {mates.length > 0 && (
        <nav aria-labelledby="more-tools" className="mt-12">
          <h2 id="more-tools" className="mt-0 mb-3 text-sm font-semibold text-text-muted">
            More in {tool.group}
          </h2>
          <ul className="m-0 flex list-none flex-wrap items-center gap-3 p-0">
            {mates.map((mate) => (
              <li key={mate.slug}>
                <ToolCard tool={mate} compact />
              </li>
            ))}
            <li>
              <a href="/" className={`px-1 text-sm text-accent ${TAP_LINK}`}>
                All tools
              </a>
            </li>
          </ul>
        </nav>
      )}
    </>
  )
}
