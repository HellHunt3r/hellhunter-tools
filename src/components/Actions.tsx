import type { ReactNode } from 'react'

/** A row of buttons that act on the box or result right above it: the
 * input's actions under the input, the output's under the output. */
export function Actions({ children, className = 'mt-1' }: { children: ReactNode; className?: string }) {
  return <div className={`flex flex-wrap items-center gap-3 ${className}`}>{children}</div>
}
