# Design notes

How the pages look, read and behave, so that a visitor who has used one tool
knows where everything is on the next. Colours, fonts and spacing are the
`@theme` variables in `src/index.css`; the shared pieces are in
`src/components/`.

## What must not break

These follow from the site's promises and its Content Security Policy
(`src/lib/policy.ts`).

- Nothing is loaded from another host: no web fonts, scripts, images or
  embeds.
- No font files. Text uses the display stack (Inter, then the system sans);
  values use the system monospace stack.
- No inline `style` attributes and no inline scripts. Style with classes.
  Small graphics are inline `<svg>` elements.
- `notice` (amber) marks a tool that asks a server, and nothing else.
- No motion other than the checkbox fill. Nothing slides, fades or bounces.
  A disclosure that simply opens is fine.
- One dark theme. No gradients, no shadows, and no transparency other than
  a disabled control at 50 %.

## Voice

- Plain, short sentences that say what happens. The visitor is "you"; the
  site never says "we".
- Sentence case everywhere. Only a group heading on the start page is in
  upper case.
- British spelling: adverts, colours, licence.
- Status text is a word or two without an exclamation mark: "Copied",
  "Asking…".
- An empty or failed state says what is the case, not that something went
  wrong.
- No emoji. Typographic quotes and apostrophes (“ ” ’) and a real ellipsis
  (…).
- A tool page does not repeat the promise that nothing is sent or stored;
  the footer says it on every page. A point about privacy that belongs to
  one tool stays, such as "a JWT is a credential".

## Colour

- The page is on `bg`; anything with a border is on `surface`. `surface-2`
  is a hover state only.
- `text` for copy; `text-muted` for summaries, labels, placeholders, notes
  and the footer. Nothing is dimmer than `text-muted`.
- `accent` means "you can act here" or "this is chosen": links, the primary
  button, the chosen option, a ticked checkbox, the focus ring, a hover
  border. Text on accent is `bg`.
- `ok` and `danger` for words about a result, and `danger` for the border
  of the field an error belongs to.

## Type

- Headings and controls have weight 600, everything else 400.
- One page title per page with a muted summary under it, at most
  `max-w-2xl` wide.
- Anything copied or typed as data (values, tokens, addresses, hashes,
  commands) is monospace.
- A placeholder is in the display font even where the value is monospace,
  and is written as a hint ("For example a date: …"), so that it does not
  look like data.
- Long values break anywhere (`break-all`) instead of making the page
  scroll sideways.

## Shape and space

- Borders are 1 px in the `border` colour, with `rounded-lg` on everything
  bordered (checkbox `rounded-md`, badges `rounded-full`).
- Spacing in multiples of `--spacing` (0.25 rem). Button `py-2 px-4`, text
  box `p-3`, card `p-4`.
- One centred column, `max-w-4xl`, with a gutter of `px-4` (`px-6` from
  40 rem). Cards in two columns from 40 rem, one below.
- Every single-line field, select and number field has one height: 38 px,
  the height of a button (`fieldClass` in `src/components/styles.ts`).
- Below 40 rem every link and control has a hit area of at least 44 × 44 px,
  gained through height and padding, not larger text. A link inside a
  sentence is the exception.
- A `Choice` is as wide as its options, not as wide as the page.

## States

- Focus: a 2 px solid accent outline, offset 2 px, on everything focusable.
- Hover: a plain button or a card gets an accent border; a card and an
  unchosen option also fill with `surface-2`; the primary button gets 10 %
  brighter.
- Disabled: 50 % opacity and the default cursor. The control stays where it
  is; the line under its box says why there is nothing to act on.
- Error: the field's border turns `danger` and a `text-sm text-danger` line
  appears under it. The space for that line is always kept, so the page
  never jumps (`StatusLine`).

## The layout of a tool page

- **Actions sit under what they act on.** Buttons about the input (Open a
  file, Show an example, Clear) are directly under the input box; buttons
  about the output (Copy, Download) directly under the output box. Use the
  `actions` slot of `TextBox`, or `Actions` where the output is not a text
  box. Two boxes side by side have the same height, so their buttons line
  up.
- **A result made of rows or cards carries its Copy button in each row.**
  This is the pattern for the hashes, the times, the addresses and the
  terminal commands, where each line is copied on its own.
- **An empty result area shows one muted line saying what will appear**
  ("Matches appear here."), or the tool shows a first result when it opens.
  The line stands in the space that is kept under the box, the same one an
  error uses, so one line covers the empty state, the disabled buttons
  ("Nothing to copy yet.") and the error, and nothing moves when the result
  arrives.
- **Explanations past one sentence go in a closed "How it works"
  disclosure** (`Explanation`). At most one sentence is shown; the rest is
  kept, not deleted, and opens on request.
- **A `primary` button is used only where pressing a button produces the
  result** (Generate, Draw). Tools that update as you type have no primary
  button. There is at most one on a page.

## Components

In `src/components/`:

- `Button`: `plain` by default; `primary` as described above.
- `Choice`: two to four options shown at once, more only where they are
  short.
- `Checkbox`.
- `TextBox`: any multi-line input or output, with `error`, `note` and
  `actions`.
- `TextField` and `fieldClass`: single-line fields and selects.
- `NumberField`: a whole number with a minus and a plus button.
- `StatusLine`: the kept line under a box or result.
- `Actions`: a row of buttons under a result.
- `CopyButton`: goes with the output it copies.
- `Explanation`: the text after a tool.
- `BackLink`, `ToolPage`, `Layout`: the frame of a page.
