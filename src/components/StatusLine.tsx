/** The line under a box or a result: an error, or else a muted note that
 * says what will appear there. It is always there and one line high, so
 * nothing on the page moves when a message comes or goes. Only the error
 * is announced as an alert. */
export function StatusLine({
  error,
  note,
  className = 'mt-1.5',
}: {
  error?: string
  note?: string
  /** The space above the line. */
  className?: string
}) {
  return (
    <div className={`min-h-5 text-sm ${className}`}>
      <p role="alert" className="m-0 text-danger empty:hidden">
        {error}
      </p>
      {!error && note && <p className="m-0 text-text-muted">{note}</p>}
    </div>
  )
}
