import { useId, type ReactNode } from 'react'

/** A labelled text area for input or output, with an error line below it.
 * Spell check, auto-correct and auto-complete are off: the tools hold tokens
 * and secrets, and a browser's spell check may send what is typed to a
 * service. */
export function TextBox({
  label,
  value,
  onChange,
  error,
  rows = 5,
  placeholder,
  actions,
  wrap = true,
}: {
  label: string
  value: string
  /** Without it the box is read-only output. */
  onChange?: (value: string) => void
  error?: string
  rows?: number
  placeholder?: string
  /** Buttons shown under the box, such as copy. */
  actions?: ReactNode
  /** False for text whose lines and indents matter, such as JSON: long lines
   * then scroll sideways instead of breaking. */
  wrap?: boolean
}) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm text-text-muted">
        {label}
      </label>
      <textarea
        id={id}
        value={value}
        readOnly={!onChange}
        onChange={onChange && ((e) => onChange(e.target.value))}
        rows={rows}
        placeholder={placeholder}
        spellCheck={false}
        autoCorrect="off"
        autoCapitalize="off"
        autoComplete="off"
        wrap={wrap ? undefined : 'off'}
        aria-invalid={error ? true : undefined}
        className={`block w-full resize-y rounded-lg border bg-surface p-3 font-mono text-[13px] text-text placeholder:text-text-muted sm:text-sm ${
          wrap ? 'break-all' : 'whitespace-pre'
        } ${error ? 'border-danger' : 'border-border'}`}
      />
      {/* Always there, so a message does not move the page when it appears. */}
      <p role="alert" className="mt-1.5 mb-0 min-h-5 text-sm text-danger">
        {error}
      </p>
      {actions && <div className="mt-1 flex flex-wrap items-center gap-3">{actions}</div>}
    </div>
  )
}
