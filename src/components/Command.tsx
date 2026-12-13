import { Actions } from './Actions'
import { CopyButton } from './CopyButton'

/** A command to copy into a terminal or a console, with its Copy button.
 * On a tool page one line is a row with the button at its end, as every
 * result row there. `inset` is for a command inside a card of a text page:
 * the box takes the page's colour so it stands out from the card, holds the
 * command alone, and the button stands under it, for one line as for
 * several. A command of several lines is always such a block; long lines
 * scroll sideways in the box. Copy copies all lines. */
export function Command({ children, inset = false }: { children: string; inset?: boolean }) {
  const box = inset ? 'rounded-md border border-border bg-bg' : 'rounded-lg border border-border bg-surface'
  if (!inset && !children.includes('\n')) {
    return (
      <div className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 ${box}`}>
        <code className="font-mono text-[13px] break-all text-text">{children}</code>
        <CopyButton text={children} />
      </div>
    )
  }
  return (
    <div>
      <pre className={`m-0 overflow-x-auto p-3 font-mono text-[13px] text-text ${box}`}>{children}</pre>
      <Actions className="mt-2">
        <CopyButton text={children} />
      </Actions>
    </div>
  )
}
