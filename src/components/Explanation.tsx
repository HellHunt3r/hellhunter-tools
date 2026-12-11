import type { ReactNode } from 'react'

/** The text after a tool: at most one sentence that is always shown, and
 * the rest behind "How it works", closed until it is asked for. */
export function Explanation({ lead, children }: { lead?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mt-8 max-w-2xl text-sm text-text-muted">
      {lead && <p className="m-0">{lead}</p>}
      {children && (
        <details className={`group ${lead ? 'mt-2' : ''}`}>
          <summary className="inline-flex cursor-pointer list-none items-center gap-2 rounded-md font-semibold text-accent max-sm:min-h-11 [&::-webkit-details-marker]:hidden">
            <svg
              viewBox="0 0 12 12"
              className="size-3 fill-none stroke-current stroke-2 group-open:rotate-90"
              aria-hidden="true"
            >
              <path d="M4 2l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            How it works
          </summary>
          <div className="mt-2 flex flex-col gap-3 [&>p]:m-0">{children}</div>
        </details>
      )}
    </div>
  )
}
