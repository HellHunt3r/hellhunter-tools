import { suggestPage } from '../lib/suggest'
import { GROUPS, TOOLS } from '../lib/tools'
import { GROUP_HEADING, TAP_LINK } from './styles'
import { ToolCard } from './ToolList'

/** An address without a page. A mistyped one gets the page that was most
 * likely meant (src/lib/suggest.ts); any other gets every tool, so the
 * page always leads somewhere. */
export function NotFoundPage() {
  const typed = window.location.pathname
  const suggestion = suggestPage(typed)
  const ready = TOOLS.filter((t) => t.ready)

  return (
    <>
      <h1 className="mt-6 mb-2 text-3xl font-semibold">Page not found</h1>
      <p className="mt-0 mb-0 max-w-2xl text-text-muted">
        There is no page at <code className="font-mono text-sm break-all text-text">{typed}</code>.
        {suggestion ? ' The closest is:' : ' These are the tools:'}
      </p>

      {suggestion ? (
        <section className="mt-6">
          <div className="sm:max-w-md">
            {suggestion.tool ? (
              <ToolCard tool={suggestion.tool} />
            ) : (
              <a
                href={suggestion.path}
                className="block rounded-lg border border-border bg-surface p-4 font-semibold text-text no-underline hover:border-accent hover:bg-surface-2"
              >
                {suggestion.name}
              </a>
            )}
          </div>
          <p className="mt-4 mb-0 text-sm">
            <a href="/" className={`text-accent ${TAP_LINK}`}>
              See all tools
            </a>
          </p>
        </section>
      ) : (
        GROUPS.map((group) => (
          <section key={group} className="mt-8">
            <h2 className={GROUP_HEADING}>{group}</h2>
            <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
              {ready
                .filter((t) => t.group === group)
                .map((tool) => (
                  <li key={tool.slug}>
                    <ToolCard tool={tool} compact />
                  </li>
                ))}
            </ul>
          </section>
        ))
      )}
    </>
  )
}
