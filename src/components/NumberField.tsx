import { useId, useState } from 'react'

const STEP =
  'flex w-9 shrink-0 cursor-pointer items-center justify-center text-text-muted transition-colors hover:bg-surface-2 hover:text-accent disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-text-muted'

/** A whole number between two limits, with a minus and a plus button in
 * the site's look in place of the browser's own small arrows (those are
 * hidden in index.css). The arrow keys still step the value.
 *
 * What is typed is kept as it is while the field has the focus, so "16"
 * can be typed where 1 is below the minimum; `onChange` is called for
 * every value inside the limits, and on leaving the field it shows the
 * last such value again. */
export function NumberField({
  label,
  min,
  max,
  value,
  onChange,
  decreaseLabel = 'Decrease',
  increaseLabel = 'Increase',
  mono = false,
}: {
  label: string
  min: number
  max: number
  /** null when there is nothing to step yet: the field is switched off. */
  value: number | null
  onChange: (value: number) => void
  decreaseLabel?: string
  increaseLabel?: string
  mono?: boolean
}) {
  const id = useId()
  const [draft, setDraft] = useState<string | null>(null)
  const off = value === null

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm text-text-muted">
        {label}
      </label>
      <div
        className={`inline-flex ${mono ? 'h-[38px]' : 'h-[42px]'} items-stretch rounded-lg border border-border bg-surface has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-accent ${off ? 'opacity-50' : ''}`}
      >
        <button
          type="button"
          aria-label={decreaseLabel}
          disabled={off || value <= min}
          onClick={() => !off && onChange(Math.max(min, value - 1))}
          className={`rounded-l-[7px] border-r border-border ${STEP}`}
        >
          <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M3.5 8h9" strokeLinecap="round" />
          </svg>
        </button>
        <input
          id={id}
          type="number"
          min={min}
          max={max}
          disabled={off}
          value={draft ?? value ?? ''}
          onChange={(e) => {
            const text = e.target.value
            setDraft(text)
            const next = Number(text)
            if (/^\d+$/.test(text) && next >= min && next <= max) onChange(next)
          }}
          onBlur={() => setDraft(null)}
          className={`w-16 min-w-0 bg-transparent px-1 text-center text-text outline-none! ${mono ? 'font-mono text-sm' : ''}`}
        />
        <button
          type="button"
          aria-label={increaseLabel}
          disabled={off || value >= max}
          onClick={() => !off && onChange(Math.min(max, value + 1))}
          className={`rounded-r-[7px] border-l border-border ${STEP}`}
        >
          <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M3.5 8h9M8 3.5v9" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  )
}
