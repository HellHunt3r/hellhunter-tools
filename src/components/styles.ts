/** For a text link that stands alone: on a narrow screen it gets a hit area
 * of 44 px without larger text. Not for a link inside a sentence. */
export const TAP_LINK = 'max-sm:inline-flex max-sm:min-h-11 max-sm:min-w-11 max-sm:items-center'

/** The look of every single-line field, select and number field: one
 * height (38 px, as a button; 44 px on a narrow screen). The placeholder is
 * in the display font even where the value is monospace, so a hint does
 * not look like data. */
export function fieldClass({ mono = false, error = false }: { mono?: boolean; error?: boolean } = {}): string {
  return `h-9.5 rounded-lg border bg-surface px-3 text-sm text-text placeholder:font-display placeholder:text-text-muted disabled:opacity-50 max-sm:h-11 ${
    mono ? 'font-mono' : ''
  } ${error ? 'border-danger' : 'border-border'}`
}

/** The heading over a group of tools: the only upper-case text of the site. */
export const GROUP_HEADING = 'mt-0 mb-3 text-sm font-semibold tracking-wide text-text-muted uppercase'
