import { useState } from 'react'
import { Button } from './Button'

/** Copies `text` to the clipboard and says so next to the button. The note
 * belongs to the text that was copied: it goes away when the text changes,
 * so it never claims an old copy. */
export function CopyButton({ text, label = 'Copy', disabled }: { text: string; label?: string; disabled?: boolean }) {
  const [last, setLast] = useState<{ text: string; copied: boolean } | null>(null)
  const state = last?.text !== text ? 'idle' : last.copied ? 'copied' : 'failed'

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setLast({ text, copied: true })
    } catch {
      setLast({ text, copied: false })
    }
  }

  return (
    <span className="inline-flex items-center gap-3">
      <Button onClick={copy} disabled={disabled || text === ''}>
        {label}
      </Button>
      <span role="status" className={`text-sm ${state === 'failed' ? 'text-danger' : 'text-ok'}`}>
        {state === 'copied' ? 'Copied' : state === 'failed' ? 'Could not copy' : ''}
      </span>
    </span>
  )
}
