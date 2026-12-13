import { useEffect, useRef, type RefObject } from 'react'

/** Runs `action` when "/" is pressed anywhere on the page, the key for
 * "find a tool". Not while the visitor is typing in a field, where "/" is
 * a character, and not together with Ctrl, Alt or the command key. */
export function useSlashKey(action: () => void) {
  const latest = useRef(action)
  useEffect(() => {
    latest.current = action
  })
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return
      const el = event.target instanceof HTMLElement ? event.target : null
      if (el) {
        const ticked = el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')
        const typing = el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)
        if (typing && !ticked) return
      }
      event.preventDefault()
      latest.current()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])
}

/** A ref for a tool's main field: the field takes the cursor when the page
 * opens, but only on a device with a mouse or trackpad. On a touch screen
 * that would open the keyboard over the page before anything was read. */
export function useFocusOnFinePointer<T extends HTMLElement>(): RefObject<T | null> {
  const ref = useRef<T>(null)
  useEffect(() => {
    if (window.matchMedia('(pointer: fine)').matches) ref.current?.focus()
  }, [])
  return ref
}

/** The tool search that lies over every page but the start page
 * (ToolSearch). */
export const TOOL_SEARCH_ID = 'tool-search'

/** Opens the tool search. For the "/" key and the "Find a tool" button. */
export function openToolSearch() {
  const dialog = document.getElementById(TOOL_SEARCH_ID)
  if (dialog instanceof HTMLDialogElement && !dialog.open) dialog.showModal()
}
