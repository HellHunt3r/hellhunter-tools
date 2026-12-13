import type { Ref } from 'react'
import type { Tool } from '../lib/tools'
import { Button } from './Button'
import { fieldClass } from './styles'

/** The mark of a tool that asks a server. It is shown wherever such a tool
 * can be opened from, so nobody opens one without having seen it. */
function AsksServer() {
  return (
    <span className="shrink-0 rounded-full border border-notice px-2 py-0.5 text-xs font-semibold text-notice">
      Asks a server
    </span>
  )
}

/** One tool as a card that opens it. `compact` is the name alone, for a row
 * of tools under another tool. */
export function ToolCard({ tool, compact = false }: { tool: Tool; compact?: boolean }) {
  const marked = tool.ready && tool.asksServer
  if (compact) {
    return (
      <a
        href={`/${tool.slug}`}
        className={`flex h-full items-center gap-3 rounded-lg border bg-surface px-4 py-2 text-sm font-semibold text-text no-underline hover:bg-surface-2 max-sm:min-h-11 ${
          marked ? 'border-notice' : 'border-border hover:border-accent'
        }`}
      >
        {tool.name}
        {marked && <AsksServer />}
      </a>
    )
  }
  const body = (
    <>
      <span className="flex items-center justify-between gap-3">
        <span className="font-semibold text-text">{tool.name}</span>
        {!tool.ready && (
          <span className="rounded-full border border-border px-2 py-0.5 text-xs text-text-muted">Planned</span>
        )}
        {marked && <AsksServer />}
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

/** The "/" key, drawn where pressing it does something. Only on a device
 * with a mouse or trackpad, which is where a keyboard is. */
export function SlashHint({ className = '' }: { className?: string }) {
  return (
    <kbd
      aria-hidden="true"
      className={`hidden rounded-md border border-border px-1.5 font-mono text-xs leading-5 font-normal text-text-muted pointer-fine:inline-block ${className}`}
    >
      /
    </kbd>
  )
}

/** The field that searches the tools, on the start page and in the search
 * that opens over every other page. */
export function ToolSearchField({
  value,
  onChange,
  inputRef,
  hint = false,
}: {
  value: string
  onChange: (value: string) => void
  inputRef?: Ref<HTMLInputElement>
  /** Show the "/" key in the empty field. */
  hint?: boolean
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm text-text-muted">Find a tool</span>
      <span className="relative block">
        <input
          ref={inputRef}
          type="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Search by name or task, for example checksum, cidr, uuid"
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="off"
          autoComplete="off"
          className={`w-full ${fieldClass()}`}
        />
        {hint && value === '' && <SlashHint className="absolute top-2 right-3" />}
      </span>
    </label>
  )
}

/** What a search without a match shows: what is the case, and the way out. */
export function NoMatch({ typed, onClear }: { typed: string; onClear: () => void }) {
  return (
    <p className="mt-8 mb-0 flex flex-wrap items-center gap-3 text-text-muted">
      <span>No tool matches “{typed}”.</span>
      <Button onClick={onClear}>Clear search</Button>
    </p>
  )
}
