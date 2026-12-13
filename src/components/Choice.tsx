import type { ReactNode } from 'react'

/** A row of options where one is chosen, as joined buttons, as wide as
 * its options. Radio inputs
 * underneath, so the keyboard and screen readers treat it as one choice.
 * Switched off, it stays where it is, so the page does not move. */
export function Choice<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
  disabled = false,
}: {
  legend: string
  name: string
  options: { value: T; label: ReactNode }[]
  value: T
  onChange: (value: T) => void
  /** For a choice that does not apply right now. */
  disabled?: boolean
}) {
  return (
    <fieldset disabled={disabled} className="m-0 w-fit max-w-full min-w-0 border-0 p-0 disabled:opacity-50">
      <legend className="mb-1.5 p-0 text-sm text-text-muted">{legend}</legend>
      <div className="flex flex-wrap overflow-hidden rounded-lg border border-border">
        {options.map((option) => (
          <label
            key={option.value}
            className={`flex grow items-center justify-center px-4 py-2 text-center text-sm font-semibold max-sm:min-h-11 max-sm:min-w-11 has-focus-visible:outline-2 has-focus-visible:outline-accent ${disabled ? 'cursor-default' : 'cursor-pointer'} ${
              value === option.value ? 'bg-accent text-bg' : `bg-surface text-text ${disabled ? '' : 'hover:bg-surface-2'}`
            }`}
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
