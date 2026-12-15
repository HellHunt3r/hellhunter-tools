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
- No sound and no question from the browser, with one exception: the
  Clock's timer beeps at its end and can show a notification. Both have a
  switch on the page, the sound is made by the browser (no sound file), and
  the browser asks about notifications only when the visitor ticks the box.
  A sound that repeats (the timer's pop-up) ends by itself, after five
  minutes.
- Nothing opens over the page by itself, with one exception: the pop-up at
  the end of the Clock's timer, which the visitor asked for by starting the
  timer and can switch off. It is a `<dialog>` in the page, never the
  browser's `alert()`, which would stop the page, and never a new window.
- Nothing is stored in the browser. A tool whose settings are worth keeping
  writes them into the address after the "#" (the Clock), which a browser
  does not send to a server: the visitor bookmarks the page as they like
  it. Only what differs from the default is written, so the plain address
  is the plain page. What is typed as data never goes into the address.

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
- The privacy policy, the terms and the contact page are on hellhunter.dev
  and are valid for this site; the foot of every page links to them, in the
  order Privacy policy, Terms, Contact (`src/lib/build.ts`). This site does
  not say a second time what the server logs or for how long: "Privacy and
  how to check it" links to the policy. It states no terms of its own either:
  what applies is said on that page only.
  Should the site ever need a legal notice, it is a redirect to
  hellhunter.dev's, not a page of its own.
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
- The one exception, on purpose: the Diff's side-by-side view does not
  break a line, because a config line cut mid-word is hard to compare. Its
  box scrolls sideways instead (and can be scrolled with the keyboard); the
  page itself still never does. The one-column view wraps as everything
  else. Do not "fix" this.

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
  is; the line under its box says why there is nothing to act on. An option
  that does not apply right now is switched off, not taken away (Indent
  while the JSON is minified), so nothing below it moves.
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
- **Options stand above the texts they apply to, buttons under them.** A
  way of reading or showing the input (a format, an ignore option) is an
  option, not a button beside Clear.
- **No result is shown for no input.** A result of the empty text (its
  hashes) looks like an answer and can be copied by mistake. Rows with a
  dash are not a result (see below).
- **An empty result area shows one muted line saying what will appear**
  ("Matches appear here."), or the tool shows a first result when it opens,
  as every generator does, or its rows with a dash each.
  The line stands in the space that is kept under the box, the same one an
  error uses, so one line covers the empty state, the disabled buttons
  ("Nothing to copy yet.") and the error, and nothing moves when the result
  arrives.
- **Several calculators on one page stand behind a `Choice` at the top**,
  and one is shown at a time with only its own fields and result (Subnet).
  Each keeps what was typed while another is shown. A button that leads to
  another calculator takes its value along, and the button that fills a
  field stands directly under that field.
- **A result made of fixed rows shows its rows from the start** (Subnet):
  each with its label, a muted dash for the value and no Copy button, so
  the page says what it will work out, nothing there looks like a result
  and nothing can be copied by mistake. The controls that work on the
  result stand in their place, switched off, and one line says what to do
  first. An answer in words has a box that is there from the start. When
  the result comes, or the input stops making sense, nothing above or
  beside it moves.
- **A tool that reads or writes a number with a decimal part offers both
  notations** (the Unit converter): `1,234.5`, with a point as the decimal
  mark, and `1.234,5`, with a comma, because `1.000` is one in the first and
  a thousand in the second. The tool puts `MarkChoice` among its options,
  starts it with `localMark()` (`src/lib/notation.ts`), the notation of the
  browser's language, and passes the choice to `parseAmount` and
  `formatAmount` (`src/lib/units.ts`), which read and write in it. A grouped amount says
  how it was read ("Read as 1000."); one that looks like the other notation
  is refused with a line that names the decimal mark in use, never guessed
  at. Answers carry no sign between thousands, so they can be copied
  anywhere. The choice is not stored. Not for a technical format with one
  notation of its own (Unix time is written with a point everywhere), and
  not for whole numbers or for counts in a sentence.
- **A number that is only shown follows the browser's notation, without a
  control**: a count ("16,777,216 addresses", "1,234 lines") goes through
  `grouped`, a size with a decimal place ("1.4 GB") through `fixed`, both in
  `src/lib/notation.ts`. A German browser then reads 16.777.216 and 1,4 GB.
  No number is written with `toLocaleString` or a bare `toFixed`, which
  would fix one notation for everybody. A value that is copied into a
  program (an address, a hash, a Unix time) is never grouped.
- **Explanations past one sentence go in a closed "How it works"
  disclosure** (`Explanation`). At most one sentence is shown; the rest is
  kept, not deleted, and opens on request.
- **A value that changes by itself is not announced.** A running time
  (the Clock) is plain text, never a live region: a screen reader would
  read every second aloud. The line beside it that changes only when
  something happens ("Ends at …", "Time is up") is the status. Such a
  value changing is not motion; it still does not slide, fade or blink.
- **A running time is read from the clock, not counted.** Ticks come from
  `src/lib/ticker.ts`, which a browser does not slow down in a background
  tab, and each one only says that time has passed.
- **Full screen shows the display and its buttons alone** (the Clock), on
  `bg`, with "Leave full screen" among the buttons, for a touch screen
  without an Escape key.
- **A `primary` button is used only where pressing a button produces the
  result** (Generate, Draw). Tools that update as you type have no primary
  button. There is at most one on a page.

## Moving between tools

- **The start page has one structure: the groups.** A tool's tags are words
  the search finds it by; they are not shown and not filtered by.
- **"/" leads to the tool search from every page.** On the start page it
  puts the cursor into the search field; on every other page it opens the
  search over the page (`ToolSearch`), where Enter opens the first match
  and Escape closes. The key does nothing while the visitor types in a
  field. "Find a tool" beside "← All tools" opens the same search, for
  touch screens and for whoever does not know the key.
- **A tool page ends with "More in" its group**: the other tools of the
  group, then "All tools".
- **Wherever a tool can be opened from, a tool that asks a server carries
  its mark**: the start page, the search and the "More in" row.
- **What is typed into the search stays on the page.** It is not written
  into the address, which would send it to the server on a reload.
- **Nothing takes the cursor when the start page opens.** A tool may put it
  into its main field, but only on a device with a mouse or trackpad
  (`useFocusOnFinePointer`); on a touch screen that would open the keyboard
  over the page.
- **A search without a match** says so and offers "Clear search".
- **An address without a page leads somewhere.** The not-found page names
  the address and offers the page that was most likely meant
  (`src/lib/suggest.ts`: a keyword, the start of an address, or a typing
  mistake or two), or else every tool by group.
- **A long text page has a contents list under its summary** (the privacy
  page): plain links to its parts. The ids of the parts are addresses and
  are not renamed.

## Components

In `src/components/`:

- `Button`: `plain` by default; `primary` as described above.
- `Choice`: two to four options shown at once, more only where they are
  short; `disabled` while it does not apply. More options than that are a
  `SelectField`.
- `Checkbox`.
- `TextBox`: any multi-line input or output, with `error`, `note` and
  `actions`.
- `TextField`, `SelectField` and `fieldClass`: single-line fields and
  selects.
- `NumberField`: a whole number with a minus and a plus button.
- `StatusLine`: the kept line under a box or result.
- `Rows`: a result of fixed rows, each with its label, its value and its
  own Copy button, or a dash while there is no value (Subnet, URL parser).
  A remark after a value is not copied with it.
- `Actions`: a row of buttons under a result.
- `CopyButton`: goes with the output it copies.
- `MarkChoice`: the choice between `1,234.5` and `1.234,5`, described
  above.
- `ZoneSelect`: a choice of time zone, with the zones of `zoneChoices`.
- `Command`: a command to copy into a terminal. On a tool page one line
  is a row with its Copy button at the end. Inside a card of a text page
  (`inset`), and for several lines, the box holds the command alone and
  the button stands under it.
- `Explanation`: the text after a tool.
- `ToolCard`, `ToolSearchField`, `NoMatch` (`ToolList.tsx`): a tool as a
  card, the search field and the empty search, shared by the start page and
  `ToolSearch`.
- `BackLink`, `ToolPage`, `Layout`: the frame of a page.
