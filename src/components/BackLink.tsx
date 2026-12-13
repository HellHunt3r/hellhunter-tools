import { openToolSearch } from './hooks'
import { TAP_LINK } from './styles'
import { SlashHint } from './ToolList'

/** On top of every page but the start page: the way back to it, and the
 * search that leads straight to another tool. */
export function BackLink() {
  return (
    <div className="mt-6 mb-2 flex items-center justify-between gap-4 text-sm max-sm:mt-2 max-sm:mb-0">
      <a href="/" className={`text-accent ${TAP_LINK}`}>
        ← All tools
      </a>
      <button
        type="button"
        onClick={openToolSearch}
        className="inline-flex cursor-pointer items-center gap-2 rounded-md border-0 bg-transparent p-0 font-[inherit] text-accent max-sm:min-h-11 max-sm:min-w-11"
      >
        Find a tool
        <SlashHint />
      </button>
    </div>
  )
}
