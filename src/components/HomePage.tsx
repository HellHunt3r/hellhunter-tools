import { useState } from 'react'
import { filterTools, GROUPS, parseTag, TAGS, type Group, type Tag, type Tool } from '../lib/tools'
import { Button } from './Button'
import { Choice } from './Choice'

const TAG_NAMES: Record<Tag, string> = {
  security: 'Security',
  developer: 'Developer',
  web: 'Web',
  linux: 'Linux',
  everyday: 'Everyday',
}

/** Puts the chosen tag into the address (`/?tag=security`) without a page
 * load, so the filtered list can be reloaded, bookmarked and shared. The
 * site stores nothing in the browser, the address is the only memory. */
function writeTag(tag: Tag | null) {
  const url = new URL(window.location.href)
  if (tag) url.searchParams.set('tag', tag)
  else url.searchParams.delete('tag')
  window.history.replaceState(null, '', url)
}

export function HomePage() {
  const [query, setQuery] = useState('')
  const [tag, setTag] = useState<Tag | null>(() => parseTag(window.location.search))
  // Folded groups last for the visit only. While a search or a tag is
  // active they are ignored, so a match is never inside a folded group.
  const [folded, setFolded] = useState<ReadonlySet<Group>>(new Set())

  const { shown, counts, hiddenByTag } = filterTools(query, tag)
  const typed = query.trim()
  const filtering = typed !== '' || tag !== null

  function chooseTag(next: Tag | null) {
    setTag(next)
    writeTag(next)
  }

  function toggle(group: Group) {
    const next = new Set(folded)
    if (!next.delete(group)) next.add(group)
    setFolded(next)
  }

  // The space is for screen readers and copied text; the gap is the margin.
  const count = (n: number) => (
    <>
      {' '}
      <span className="ml-0.5 font-normal opacity-70">{n}</span>
    </>
  )

  return (
    <>
      <h1 className="mt-6 mb-2 text-3xl font-semibold">Small tools that stay in your browser</h1>
      <p className="mt-0 mb-6 max-w-2xl text-text-muted">
        One job each, no adverts, no tracking. What you type stays on this page, and the source is open so you can check.
      </p>
      <p className="-mt-3 mb-6 max-w-2xl text-sm text-text-muted">
        The tools work without the network. A tool that cannot is marked{' '}
        <span className="rounded-full border border-notice px-2 py-0.5 text-xs font-semibold text-notice">
          Asks a server
        </span>{' '}
        before you open it, and says what it asks. Once you have been here, the site also opens without a connection.
      </p>

      <label className="block">
        <span className="sr-only">Search the tools</span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search the tools"
          autoFocus
          className="w-full rounded-lg border border-border bg-surface px-4 py-3 text-text placeholder:text-text-muted"
        />
      </label>

      <div className="mt-4">
        <Choice
          legend="Show"
          name="tag"
          value={tag ?? 'all'}
          onChange={(value) => chooseTag(value === 'all' ? null : value)}
          options={[
            { value: 'all', label: <>All{count(counts.all)}</> },
            ...TAGS.map((each) => ({
              value: each,
              label: (
                <>
                  {TAG_NAMES[each]}
                  {count(counts[each])}
                </>
              ),
            })),
          ]}
        />
      </div>

      <div role="status">
        {shown.length === 0 && hiddenByTag === 0 && <p className="mt-8 mb-0 text-text-muted">No tool matches “{typed}”.</p>}
        {tag && typed !== '' && hiddenByTag > 0 && (
          <p className="mt-4 mb-0 flex flex-wrap items-center gap-3 text-sm text-text-muted">
            <span>
              {shown.length === 0
                ? `No ${TAG_NAMES[tag]} tool matches “${typed}”, but ${hiddenByTag} other ${hiddenByTag === 1 ? 'tool does' : 'tools do'}.`
                : `${hiddenByTag} more ${hiddenByTag === 1 ? 'tool matches' : 'tools match'} “${typed}” outside ${TAG_NAMES[tag]}.`}
            </span>
            <Button className="px-3 py-1" onClick={() => chooseTag(null)}>
              Show all
            </Button>
          </p>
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
                  className="-mx-2 -my-1 flex cursor-pointer items-center gap-2 rounded-md border-0 bg-transparent px-2 py-1 font-[inherit] text-[length:inherit] tracking-[inherit] text-inherit uppercase hover:text-text"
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

function ToolCard({ tool }: { tool: Tool }) {
  const body = (
    <>
      <span className="flex items-center justify-between gap-3">
        <span className="font-semibold text-text">{tool.name}</span>
        {!tool.ready && (
          <span className="rounded-full border border-border px-2 py-0.5 text-xs text-text-muted">Planned</span>
        )}
        {tool.ready && tool.asksServer && (
          <span className="shrink-0 rounded-full border border-notice px-2 py-0.5 text-xs font-semibold text-notice">
            Asks a server
          </span>
        )}
      </span>
      <span className="mt-1 block text-sm text-text-muted">{tool.summary}</span>
      {tool.asksServer && <span className="mt-2 block text-sm text-notice">{tool.asksServer.why}</span>}
    </>
  )
  const box = 'block h-full rounded-lg border p-4'
  return tool.ready ? (
    <a
      href={`/${tool.slug}`}
      className={`${box} bg-surface no-underline hover:bg-surface-2 ${tool.asksServer ? 'border-notice' : 'border-border hover:border-accent'}`}
    >
      {body}
    </a>
  ) : (
    <div className={`${box} border-dashed border-border`}>{body}</div>
  )
}
