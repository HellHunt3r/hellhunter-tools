import { useId, type InputHTMLAttributes } from 'react'
import { StatusLine } from './StatusLine'
import { fieldClass } from './styles'

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'className'> & {
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  /** A muted line under the field, shown while there is no error. */
  note?: string
  /** For values that are data: addresses, numbers, patterns. */
  mono?: boolean
  /** The field's width; the whole row by default. */
  width?: string
  className?: string
}

/** A labelled single-line field with the reserved line under it. Spell
 * check, auto-correct and auto-complete are off, as in TextBox. */
export function TextField({ label, value, onChange, error, note, mono, width = 'block w-full', className, ...rest }: Props) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm text-text-muted">
        {label}
      </label>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        spellCheck={false}
        autoCorrect="off"
        autoCapitalize="off"
        autoComplete="off"
        aria-invalid={error ? true : undefined}
        className={`${width} ${fieldClass({ mono, error: Boolean(error) })}`}
        {...rest}
      />
      <StatusLine error={error} note={note} />
    </div>
  )
}

/** A labelled select in the look and height of a field: for a choice among
 * more options than fit side by side. */
export function SelectField<T extends string>({
  label,
  value,
  onChange,
  options,
  mono,
  width = 'block w-full',
  className,
}: {
  label: string
  value: T
  onChange: (value: T) => void
  options: { value: T; label: string }[]
  mono?: boolean
  /** The select's width; the whole row by default. */
  width?: string
  className?: string
}) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm text-text-muted">
        {label}
      </label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value as T)} className={`${width} ${fieldClass({ mono })}`}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  )
}
