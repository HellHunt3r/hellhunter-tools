import { CopyButton } from './CopyButton'

/** A row as it is shown: its label, its value (null while there is none),
 * and a remark after the value that is not copied with it: muted, or in
 * the danger colour when it warns about the value. */
export type Shown = [label: string, value: string | null, remark?: string, warns?: boolean]

/** A result as rows, each with its own Copy button. The button's cell keeps
 * room for "Copied", so the value beside it does not wrap anew when the
 * word appears. A row without a value shows a dash and no button, at the
 * height it has with one: nothing there looks like a result or can be
 * copied by mistake, and nothing moves when the values arrive. */
export function Rows({ rows, className = '' }: { rows: Shown[]; className?: string }) {
  return (
    <dl className={`mb-0 overflow-hidden rounded-lg border border-border ${className}`}>
      {rows.map(([label, value, remark, warns]) => (
        <div
          key={label}
          className="grid grid-cols-[1fr_auto] items-center gap-x-4 border-b border-border bg-surface px-3 py-2 last:border-b-0 sm:grid-cols-[14rem_1fr_auto]"
        >
          <dt className="text-sm text-text-muted">{label}</dt>
          {value === null ? (
            <dd className="col-start-1 m-0 text-sm text-text-muted sm:col-start-2">–</dd>
          ) : (
            <dd className="col-start-1 m-0 font-mono text-[13px] break-all sm:col-start-2 sm:text-sm">
              {value}
              {remark && (
                <span className={`block font-display text-sm break-normal ${warns ? 'text-danger' : 'text-text-muted'}`}>{remark}</span>
              )}
            </dd>
          )}
          <dd className="col-start-2 row-span-2 row-start-1 m-0 min-h-9.5 min-w-34 max-sm:min-h-11 sm:col-start-3 sm:row-span-1">
            {value !== null && <CopyButton text={value} />}
          </dd>
        </div>
      ))}
    </dl>
  )
}
