# Ideas

Ideas for Peak that were looked at and not built (yet). Each one is feasible within Peak's script
rules (PLAN §8.9): it only enhances markup that works without it, reads `data-*` attributes, runs
once per page and has no dependencies. Sizes are estimates in Peak's style (long header comments);
tests are Playwright in both builds.

From the script review of December 2026. Built from it in 1.11.0: `peak-form.js` (validation,
counters, submit once), `peak-toast.js` and `.peak-compare` (CSS only, where a script was
planned). Already in Peak before: scroll reveal (`.peak-reveal`, 1.9.5).

The bar for building one: a project template or a real site needs it (EXAMPLES.md, peak-stack's
template reports), not that it would be nice.

| Idea | Where it would go | Script | CSS | Tests | gzip |
|---|---|---|---|---|---|
| [Number count-up](#number-count-up) | new `peak-count.js` | 100–120 | – | ~120 | ~0.9 KB |
| [Rotating words](#rotating-words-typewriter) | new script | 90–110 | ~15 | ~100 | ~0.8 KB |
| [Table sort](#table-sort) | new `peak-table.js` | 170–200 | +30 | ~250 | ~1.5 KB |
| [Text search](#text-search) | `peak-filter.js` | +60–80 | – | ~80 | ~0.5 KB |
| [Password toggle](#password-toggle-and-requirements) | `peak-commands.js` | +25 | +20 | ~60 | ~0.2 KB |
| [Password requirements](#password-toggle-and-requirements) | `peak-form.js` | +60 | +10 | ~60 | ~0.4 KB |
| [Reading time](#reading-time-and-progress) | new `peak-reading.js` | 90–110 | ~30 | ~120 | ~0.8 KB |
| [Reading progress bar](#reading-time-and-progress) | CSS, the script as fallback | (in the above) | ~20 | ~40 | – |
| [Header shadow](#header-shadow-and-hide-on-scroll) | CSS only | – | ~15 | ~30 | – |
| [Header hide on scroll](#header-shadow-and-hide-on-scroll) | new script | 70–90 | ~35 | ~120 | ~0.6 KB |
| [Auto-growing textarea](#auto-growing-textarea) | CSS only | – | ~5 | ~20 | – |
| [Reveal fallback](#reveal-fallback) | new script | ~40 | ~15 | ~40 | ~0.3 KB |
| [Compare fallback](#compare-fallback) | new script | ~10 | – | ~30 | ~0.1 KB |

## Number count-up

Numbers that count up from zero when they come into view ("1,284 members").

- Read the number from the element's own text, not from `data-peak-count-to`: a page without the
  script, screen readers and search engines then get the real number, and "1,284", "98 %" and
  "€2.5M" keep their prefix, suffix and format (parsed and written with `Intl.NumberFormat` in
  the page's language).
- Runs once, when the number comes into view; not at all with reduced motion.
- Screen readers read a hidden copy of the final number; the counting copy is `aria-hidden`.
- The width is fixed to the final number's (tabular figures), so nothing shifts while it counts.
- Why not now: decoration. No template asked for it; `.peak-stats` shows the numbers already.

## Rotating words (typewriter)

"We build [sites | apps | shops]" with the last word changing.

- Text that changes or grows is hard for screen readers and causes layout shift. If built: only
  rotating words, the slot sized to the longest word, every word in the markup and readable for
  screen readers (the visible rotation `aria-hidden`), nothing moving with reduced motion, and a
  pause on hover and focus (WCAG 2.2.2).
- Why not now: decoration, and the accessible version is most of the work.

## Table sort

- Each sortable header cell gets a `<button>` (a click on a bare `th` isn't reachable by keyboard)
  and `aria-sort` on the cell.
- Types: numbers read in the page's language; dates from `<time datetime>`; text with
  `Intl.Collator` in numeric mode; `data-sort-value` on a cell overrides.
- A stable sort with three states: ascending, descending, the original order.
- Rows that `peak-csv.js` made group labels sort within their group. `peak-csv.js` would need to
  announce that it has built a table (a `peak-csv:load` event).
- A status message says the new order to screen readers ("Sorted by price, ascending").
- Why not now: no template has a table long enough to need it.

## Text search

- `<input type="search" data-peak-filter="id">` in `peak-filter.js`, not tied to tables: it then
  filters any list, grid, masonry or table, together with the chips. The empty state, groups, the
  screen-reader count and the choice kept in the address already exist there.
- Matches the item's text, or `data-peak-filter-text`; case- and accent-insensitive
  (`Intl.Collator` with `sensitivity: "base"`).
- Why not now: the docs site's search needs a search service over all pages, which this can't
  replace; no template has a list long enough.

## Password toggle and requirements

- **Toggle:** `<button command="--peak-password" commandfor="pw">` in `peak-commands.js`, next to
  `--peak-dismiss` and `--peak-print`. It switches the field's `type` and `aria-pressed`, with
  labels from `data-*`; an eye icon in CSS; the button inside a `.peak-input` adornment.
- **Requirements:** not a strength score (a real one, zxcvbn, is about 400 KB; simple rules give
  false confidence) but a list of the field's own rules (`minlength`, `pattern` with a
  `data-peak-rule` per part) with Peak's check and minus marks, updated as the visitor types, in
  `peak-form.js`.
- Why not now: the templates have no sign-up form; site builders' forms rarely ask for a password.

## Reading time and progress

- **Reading time:** `data-peak-reading-time` counts the words of an article (or `main`) and writes
  the time from a template such as `{n} min read` (characters for Chinese, Japanese and Korean).
  Useful in page builders, where no build step can work it out.
- **Progress bar:** a CSS bar with `animation-timeline: scroll()` (Chromium, Safari 26); the
  script sets `--peak-scroll-progress` only where that's missing, and for one article's progress
  rather than the page's.
- Why not now: the docs-site template shows reading time written by hand; no template asked for a
  progress bar.

## Header shadow and hide on scroll

- **Shadow:** a CSS scroll-driven animation adds a shadow to the sticky header over the first
  4rem of scroll, about 15 lines, no script. Browsers without scroll timelines get no shadow.
- **Hide on scroll down, show on scroll up:** needs a script setting `data-scrolled` and
  `data-hidden`. The header never hides while something in it has focus; a sticky Tab Nav moves up
  with it; an overlay header is left alone; no transition with reduced motion.
- Why not now: the shadow is the likelier one to build first; hiding headers often annoys more
  than it helps.

## Auto-growing textarea

- A class (or a default for `textarea`) with `field-sizing: content` and a `min-block-size`, so a
  message field grows with its text. Chromium and Safari 26; others keep the fixed height.
- Why not now: small enough to add with the next form work.

## Reveal fallback

- `.peak-reveal` uses scroll-driven animations; where a browser has no view timelines (Firefox)
  content simply shows. A fallback with `IntersectionObserver` would be about 40 lines plus 15 of
  CSS.
- Why not now: showing content at once is a fine fallback.

## Compare fallback

- `.peak-compare` anchors the line to the range's thumb. Checked in Chromium and on an iPhone. If a
  browser turns out to support anchor positioning but not on a range's thumb, the line would stay
  in the middle while the range moves: a ten-line script copying the range's value into a custom
  property would fix it.
- Why not now: no browser is known to need it; Firefox is not checked yet.
