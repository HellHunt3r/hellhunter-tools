import type { ReactNode } from 'react'
import type { Tool } from '../lib/tools'

/** The frame of one tool: the way back, its name and its one-line summary. */
export function ToolPage({ tool, children }: { tool: Tool; children: ReactNode }) {
  return (
    <>
      <p className="mt-6 mb-2 text-sm">
        <a href="/" className="text-accent">
          ← All tools
        </a>
      </p>
      <h1 className="mt-0 mb-2 text-3xl font-semibold">{tool.name}</h1>
      <p className="mt-0 mb-6 max-w-2xl text-text-muted">{tool.summary}</p>
      {tool.asksServer && (
        <p className="-mt-3 mb-6 flex max-w-2xl flex-wrap items-center gap-2 text-sm text-notice">
          <span className="rounded-full border border-notice px-2 py-0.5 text-xs font-semibold">Asks a server</span>
          {tool.asksServer.why}
        </p>
      )}
      {children}
    </>
  )
}
