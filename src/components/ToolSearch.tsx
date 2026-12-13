import { useRef, useState, type FormEvent } from 'react'
import { searchTools } from '../lib/tools'
import { Button } from './Button'
import { openToolSearch, TOOL_SEARCH_ID, useSlashKey } from './hooks'
import { NoMatch, ToolCard, ToolSearchField } from './ToolList'

/** The way from any page to any tool without going over the start page: a
 * search over the page, opened with "/" or "Find a tool". It lists the
 * tools as the start page does, with the mark of a tool that asks a server.
 * Enter opens the first match, Escape closes. Nothing typed here leaves
 * the page. */
export function ToolSearch() {
  const [query, setQuery] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const field = useRef<HTMLInputElement>(null)
  useSlashKey(openToolSearch)

  const typed = query.trim()
  const shown = searchTools(query).filter((t) => t.ready)

  function openFirst(event: FormEvent) {
    event.preventDefault()
    if (typed !== '' && shown.length > 0) window.location.assign(`/${shown[0].slug}`)
  }

  return (
    <dialog
      ref={dialog}
      id={TOOL_SEARCH_ID}
      aria-label="Find a tool"
      onClose={() => setQuery('')}
      // A search field takes the first Escape to empty itself; here the
      // key always closes.
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.preventDefault()
        dialog.current?.close()
      }}
      className="mx-auto mt-16 mb-auto max-h-[calc(100%-5rem)] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-lg border border-border bg-bg p-4 text-text backdrop:bg-bg max-sm:mt-4 max-sm:max-h-[calc(100%-2rem)]"
    >
      <form onSubmit={openFirst} className="flex items-end gap-3">
        <div className="grow">
          <ToolSearchField value={query} onChange={setQuery} inputRef={field} />
        </div>
        <Button onClick={() => dialog.current?.close()}>Close</Button>
      </form>
      <div role="status">
        {shown.length === 0 && (
          <NoMatch
            typed={typed}
            onClear={() => {
              setQuery('')
              field.current?.focus()
            }}
          />
        )}
      </div>
      {shown.length > 0 && (
        <ul className="m-0 mt-4 grid list-none gap-3 p-0 sm:grid-cols-2">
          {shown.map((tool) => (
            <li key={tool.slug}>
              <ToolCard tool={tool} />
            </li>
          ))}
        </ul>
      )}
    </dialog>
  )
}
