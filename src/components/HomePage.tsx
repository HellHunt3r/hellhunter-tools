import { useEffect, useRef, useState } from 'react'
import { GROUPS, searchTools, type Group } from '../lib/tools'
import { useSlashKey } from './hooks'
import { NoMatch, ToolCard, ToolSearchField } from './ToolList'

export function HomePage() {
  const [query, setQuery] = useState('')
  // Folded groups last for the visit only. While a search is active they
  // are ignored, so a match is never inside a folded group.
  const [folded, setFolded] = useState<ReadonlySet<Group>>(new Set())

  const field = useRef<HTMLInputElement>(null)

  const shown = searchTools(query)
  const typed = query.trim()
  const filtering = typed !== ''

  // "/" leads to the search from anywhere on the page. Nothing takes the
  // cursor when the page opens: on a phone that would open the keyboard.
  useSlashKey(() => {
    field.current?.focus()
    field.current?.select()
  })

  // The start page once had a filter kept in the address (/?tag=security).
  // Such a link shows every tool now, and the address is tidied.
  useEffect(() => {
    const url = new URL(window.location.href)
    if (!url.searchParams.has('tag')) return
    url.searchParams.delete('tag')
    window.history.replaceState(null, '', url)
  }, [])

  function toggle(group: Group) {
    const next = new Set(folded)
    if (!next.delete(group)) next.add(group)
    setFolded(next)
  }

  return (
    <>
      <h1 className="mt-6 mb-2 text-3xl font-semibold">Small tools that stay in your browser</h1>
      <p className="mt-0 mb-6 max-w-2xl text-text-muted">
        One job each. What you type stays on this page, and the source is open so you can check.
      </p>

      <ToolSearchField value={query} onChange={setQuery} inputRef={field} hint />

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

      {GROUPS.map((group) => {
        const tools = shown.filter((t) => t.group === group)
        if (tools.length === 0) return null
        const open = filtering || !folded.has(group)
        const listId = `group-${group.toLowerCase().replaceAll(' ', '-')}`
        const heading = 'mt-0 mb-3 text-sm font-semibold tracking-wide text-text-muted uppercase'
        return (
          <section key={group} className="mt-8">
            {filtering ? (
              <h2 className={heading}>{group}</h2>
            ) : (
              <h2 className={heading}>
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={listId}
                  onClick={() => toggle(group)}
                  className="-mx-2 -my-1 flex cursor-pointer items-center gap-2 rounded-md border-0 bg-transparent px-2 py-1 max-sm:min-h-11 font-[inherit] text-[length:inherit] tracking-[inherit] text-inherit uppercase hover:text-text"
                >
                  <svg
                    viewBox="0 0 12 12"
                    aria-hidden="true"
                    className={`size-3 fill-none stroke-current stroke-2 transition-transform ${open ? 'rotate-90' : ''}`}
                  >
                    <path d="M4 2l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  {group}
                  {!open && ' '}
                  {!open && (
                    <span className="font-normal tracking-normal normal-case">
                      {tools.length} {tools.length === 1 ? 'tool' : 'tools'}
                    </span>
                  )}
                </button>
              </h2>
            )}
            <ul id={listId} hidden={!open} className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
              {tools.map((tool) => (
                <li key={tool.slug}>
                  <ToolCard tool={tool} />
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </>
  )
}
