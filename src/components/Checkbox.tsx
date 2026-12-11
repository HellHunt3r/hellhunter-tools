/** A labelled checkbox in the site's look. The real input stays underneath,
 * so the keyboard and screen readers treat it as a checkbox; the box and
 * its tick are drawn next to it. The tick is an SVG element, not a
 * background image, because the Content Security Policy allows images from
 * this site's files only. */
export function Checkbox({
  label,
  checked,
  onChange,
  className = '',
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
  className?: string
}) {
  return (
    <label className={`group flex cursor-pointer items-center gap-2.5 text-sm max-sm:min-h-11 ${className}`}>
      <input
        type="checkbox"
        className="peer sr-only"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span
        aria-hidden="true"
        className="flex size-5 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-transparent transition-colors group-hover:border-accent peer-checked:border-accent peer-checked:bg-accent peer-checked:text-bg peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent"
      >
        <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.5">
          <path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      {label}
    </label>
  )
}
