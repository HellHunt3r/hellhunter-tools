import { useId, type ReactNode } from 'react'
import { Actions } from './Actions'
import { StatusLine } from './StatusLine'

/** A labelled text area for input or output. Under it one reserved line for
 * an error or a note, then the buttons that act on this box.
 * Spell check, auto-correct and auto-complete are off: the tools hold tokens
 * and secrets, and a browser's spell check may send what is typed to a
 * service. */
export function TextBox({
  label,
  value,
  onChange,
  error,
  note,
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
  /** A muted line under the box while there is no error, such as what
   * will appear in an empty output. */
  note?: string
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
        className={`block w-full resize-y rounded-lg border bg-surface p-3 font-mono text-[13px] text-text placeholder:font-display placeholder:text-text-muted sm:text-sm ${
          wrap ? 'break-all' : 'whitespace-pre'
        } ${error ? 'border-danger' : 'border-border'}`}
      />
      <StatusLine error={error} note={note} />
      {actions && <Actions>{actions}</Actions>}
    </div>
  )
}
