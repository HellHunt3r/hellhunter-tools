import { TAP_LINK } from './styles'

/** The way back to the start page, on top of every page but that one. */
export function BackLink() {
  return (
    <p className="mt-6 mb-2 text-sm max-sm:mt-2 max-sm:mb-0">
      <a href="/" className={`text-accent ${TAP_LINK}`}>
        ← All tools
      </a>
    </p>
  )
}
