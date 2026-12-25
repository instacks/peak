# Review of Peak for 2.0.0

24 and 25 December 2026, branch `claude/confident-noether-u77scw`, compared with 1.11.0. Issue numbers (B97 to
B107) are the ones in `docs/PLAN.md` §6; the changelog entry is in the same file.

## Baseline (1.11.0, before any change)

- **Source:** `src/` (CSS and scripts), `tokens.json`, `classes.json`, `site/` (docs). **Build:** `npm run build` (Lightning CSS, Rollup). **Upstream:** `@sveti/blades` 3.1.4, a fork of Pico CSS, imported whole into its own layer and never edited.
- **Tests:** `npm test`, 631 of 631 pass. The project has no linter.
- **Docs:** 33 pages and 34 examples build.
- **Screenshots:** 272 (every page, light and dark, 390 and 1280 pixels wide): no script errors, no sideways scroll.
- **axe (WCAG 2.2 A and AA):** 61 findings.

## Fixed

| | Problem | Before | After |
|---|---|---|---|
| B99 | Cards, callouts, tables, segmented controls and dates on a filled band, a backdrop or a banner had the band's text color on their own background; `.secondary`/`.contrast` links and eyebrows, summaries and focus rings had too little contrast with the fill | 1.0 to 3.3:1 | text 4.5:1 or more, rings 3:1 or more |
| B97 | The copy button's label on hover, on focus and once copied | 1.04:1 light, 1.06:1 dark | 15.3:1 and 14.1:1 |
| B102 | A float label at rest; on a filled band it was white on a light field | 3.2:1 light, 4.3:1 dark | 4.5:1 or more |
| B100 | Forced colors (Windows High Contrast): chosen segments, pressed buttons and chips, current tabs, checked checkboxes, switches, ranges, progress bars, list icons, timeline and slider dots | no visible state, or not drawn | drawn in system colors |
| B104 | Text on a filled band in print | white on white, or pale gray | dark |
| B101 | The icons of `.peak-list.files`/`.checks` in print | missing | printed |
| B98 | Reduced motion: accordions with a site's own `--peak-duration`, zoom of lightbox thumbnails | moved | still |
| B103 | A muted row in a striped table, odd rows | lost its surface | keeps it |
| B105 | `.peak-text-secondary`, `-accent` and similar, and outline badges, on a filled band | little contrast on the fill | the band's text color, 4.5:1 or more |
| B106 | A plain button on a primary band, a `.contrast` one on a contrast band | the band's own color, no visible shape | inverted: label 4.5:1, shape 3:1 or more, in every hue |
| B107 | Figures in a `.peak-table.numeric.stacked` on a phone | at the end, away from their label | under it |
| Focus | Keyboard focus on a scrolling table or code block | the browser's ring, cut off by some parents | Peak's ring, inside the box |
| Docs | CDN examples pinned to `@1.9`, comparison pages with the size of 1.9.2, text on bands, accessibility and print, the home page's "New in 1.9" | out of date | match 2.0.0 |
| Docs | Labels of switched-off inputs in the customizer; the white-on-color demo on the OKLCH page; tables and code Safari's keyboard can't scroll | 2.8:1; 1.07:1; no `tabindex` | readable; values in a caption below; `tabindex="0"` and a name |

Each fix has a test in both builds (`test/review2.test.mjs`); each of these tests fails with the 1.11.0
stylesheet. One older test was adjusted: `test/photo.test.mjs` checked the thumbnail zoom with reduced motion
on, where it no longer zooms (B98), so it now checks it with reduced motion off.

## Final checks (2.0.0)

- `npm test`: 668 of 668 pass (the 631 from before and 37 new ones). `npm run docs`: 34 pages, 34 examples.
- Modern syntax kept in all four stylesheets, no polyfill classes, upstream license headers unchanged.
- `peak.min.css` is 37.2 KB compressed, 1.4 KB more than 1.11.0.

## Checked, nothing to fix

- No undefined variable, no unknown class or variable in the docs, README or `classes.json`.
- `!important` is only in `src/stacks.css`, where it has to beat Stacks' own unlayered rules.
- Variables Peak declares but doesn't read itself (such as `--peak-space-xl`, `--peak-z-toast`, `--peak-success-border`) are public tokens a site may use: kept.
- Compared with 1.11.0, the public API differs only by the renames and removals under “Breaking changes” and one new modifier, `.peak-card.clear`. No file in `dist/` was added or removed. New helpers are private (`--_peak-*`).

## Every visible difference

The 272 screenshots were taken again and compared pixel by pixel with 1.11.0. What differs:

- **Event example:** the two eyebrows on the purple hero are white instead of black (B99).
- **Forms page:** the resting float label is darker (B102).
- **Home page:** "New in 2.0", and its size is 37 kB instead of 35.
- **Every docs page:** the version number in the header and footer.
- **OKLCH page:** the color values stand under the swatches. **Customizer:** labels of switched-off inputs are darker.
- **Tokens page:** one swatch and one row less (the removed alias).
- **Cards, Elements, Layout, Accessibility, Utilities, Getting started, Class reference, Slider, Dialogs, Navigation and the comparison pages:** new or changed text; the Cards page has a new section on `.peak-card.clear`, the band on the Layout page a plain button.
- **New page:** Upgrading to 2.0, also in every docs page's list.
- **Examples:** the two photographer pages have 20px more space at the end of the page, the design studio's Work and Contact pages 20px more above their title and Contact also at the end (Blades 3.1.6).
- **No change of Peak's:** loading spinners at another moment, and differences in antialiasing on four examples, too small to see.

None of the breaking changes shows on an example page: none of them has a plain button on a primary band, or a numeric table that stacks.

axe (WCAG 2.2 A and AA) reports 5 findings instead of 61. All five are the OKLCH page's white samples on pure
sRGB colors, which show unreadable text on purpose; they are hidden from screen readers, and each value is in a
readable caption. Forced colors and print don't appear in the screenshots; they were checked with separate pages and the
tests.

## Breaking changes

How to move a site from 1.x is in the docs (`site/pages/upgrading.html`).

- **Data attributes** of Peak's own all start with `data-peak-`, the slider's commands with `--peak-`. Blades' keep their names.
- **Renamed:** `.peak-wide` and `.peak-full` to `.peak-dialog-wide` and `.peak-dialog-full`; `--peak-logo-height` to `--peak-logos-height`.
- **Removed:** `--peak-card-bg` (use `--peak-surface`), `--peak-primary-inverse` (use `--peak-on-primary`), the slider's `startAutoplay()` and `stopAutoplay()` (use `play()` and `pause()`).
- **Buttons on a filled band** in its own color are inverted (B106). For the old look, use `.outline`.
- **`.peak-text-*` and outline badges on a filled band** take its text color (B105).
- **`.peak-table.numeric.stacked`:** stacked figures start under their label (B107).
- **Blades 3.1.6** (3.1.4 before) pads a header, a main and a footer directly in the body. `.site-header`, `.site-main` and `.site-footer` look as before, and a main that starts or ends with a band or a cover slider stays flush with the header or the footer.

**New:** `.peak-card.clear`, a card without a background, which takes a filled band's text color. CSS can't tell that a
site made a card transparent itself, so such a card keeps the page's text color; use `.clear` instead. The
stylesheets now start with Peak's version and license, before Blades' and Pico's notices.

## Open

Nothing from the review. What only you can check is below.

## Check by hand

1. **Your own sites with a filled band, a backdrop or a banner**, above all with cards made transparent by your own CSS (use `.peak-card.clear`) and buttons.
2. **Safari and Firefox.** Everything here ran in Chromium only. Look at cards on a filled band, the float label and meters.
3. **Windows High Contrast** on a real machine: segmented control, switches, checkboxes, tabs, progress bars. Chromium's emulation has only one palette.
4. **Print preview** of a page with a filled band and one with a backdrop, with and without background graphics.
5. **The Stacks theme** with this build, scoped and global. Change the names listed on the upgrade page first.
6. **Order of release:** the docs' examples load `@instacks/peak@2` from the CDN, which exists only once 2.0.0 is on npm. Merging to `main` publishes the docs, so publish the package first or right after.

## Public API

Sources: `classes.json`, `tokens.json`, `exports` in `package.json`.

### Files

`dist/peak(.min).css`, `dist/peak.scoped(.min).css`, `tokens.json`, `classes.json`, and as `.js`, `.min.js` and
`.mjs` with source maps: `peak`, `peak-commands`, `peak-copy`, `peak-countdown`, `peak-csv`, `peak-filter`,
`peak-form`, `peak-scheme`, `peak-scrollspy`, `peak-slider`, `peak-toast`. Types: `peak.d.ts`, `peak-slider.d.ts`,
`peak-toast.d.ts`.

### Classes (modifiers in brackets)

- **Page chrome:** `.site-header`, `.site-nav`, `.site-title`, `.site-subtitle`, `.site-menu`, `.site-menu-toggle`, `.site-menu-popover`, `.site-menu-close`, `.site-dropdown-toggle`, `.site-mega`, `.site-scheme`, `.site-main`, `.site-breadcrumb`, `.site-sidebar`, `.site-sidebar-toggle`, `.site-footer`, `.site-footer-nav` (`stacked`), `.site-footer-text`, `.site-back-to-top`, `.peak-skip-link`, `.peak-scheme`
- **Navigation:** `.peak-sidebar-nav` (`icons`), `.peak-toc`, `.peak-pagination`, `.peak-tab-nav` (`sticky`)
- **Layout:** `.peak-section`, `.peak-band` (`surface`, `primary`, `contrast`), `.peak-backdrop` (`light`, `fade`), `.peak-full-width` (`contained`), `.peak-cover` (`align-start`, `align-end`), `.peak-seam-slant`, `.peak-seam-curve`, `.peak-seam-wave`, `.peak-hero` (`center`)
- **Grids and patterns:** `.peak-grid` (`align-start`, `align-center`, `align-end`, `reverse-stacked`), `.peak-grid-auto` (`fill`, `align-start`, `align-center`, `align-end`), `.peak-span-2`, `.peak-span-3`, `.peak-span-full`, `.peak-row-span-2`, `.peak-masonry`, `.peak-logos` (`muted`, `boxed`), `.peak-cluster` (`justify-center`, `justify-end`, `justify-between`, `align-start`, `align-end`, `align-baseline`, `reverse-stacked`), `.peak-switcher`, `.peak-with-sidebar` (`sticky`, `shell`, `end`, `reverse-stacked`), `.peak-sidebar`, `.peak-media` (`center`, `end`, `reverse-stacked`)
- **Typography:** `.peak-display`, `.peak-lead`, `.peak-eyebrow` (`secondary`, `contrast`), `.peak-prose` (`center`), `.peak-breakout`, `.peak-meta`, `.peak-anchor`, `.peak-copy`, `.peak-tabular`
- **Content elements:** `.peak-table` (`compact`, `striped`, `numeric`, `sticky-header`, `align-start`, `sticky-column`, `stacked`), `.peak-numeric`, `.peak-divider` (`short`, `start`, `end`, `vertical`, `thick`, `dashed`, `dotted`, `strong`, `primary`, `secondary`, `accent`, `contrast`), `.peak-embed`, `.peak-embed-cover`, `.peak-compare`, `.peak-only-light`, `.peak-only-dark`
- **Forms:** `.peak-input`, `.peak-count`, `.peak-segmented`, `.peak-choice`
- **Components:** `.peak-card` (`outline`, `flat`, `clear`, `featured`, `horizontal`, `unavailable`, `raised`), `.peak-card-link`, `.peak-badge` (`secondary`, `contrast`, `accent`, `success`, `warning`, `danger`, `info`, `solid`, `outline`, `dot`), `.peak-date` (`secondary`, `accent`, `contrast`), `.peak-chip`, `.peak-counter` (`dot`), `.peak-avatar`, `.peak-avatar-group`, `.peak-rating`, `.peak-skeleton` (`text`, `circle`), `.peak-empty`, `.peak-callout` (`secondary`, `accent`, `success`, `warning`, `danger`, `info`), `.peak-banner` (`contrast`, `accent`, `surface`), `.peak-banner-close`, `.peak-toast` (`secondary`, `accent`, `success`, `warning`, `danger`, `info`), `.peak-accordion` (`flush`), `.peak-tabs` (`vertical`), `.peak-menu-label`, `.peak-drawer` (`start`), `.peak-dialog-wide`, `.peak-dialog-full`, `.peak-stats` (`facts`), `.peak-leaders`, `.peak-meters` (`thin`), `.peak-list` (`files`, `checks`), `.peak-steps` (`horizontal`), `.peak-icon` (`sm`, `lg`, `xl`, `menu`, `close`, `check`, `minus`)
- **Slider and lightbox:** `.peak-slider` (`below`, `cover`), `.peak-slider-track`, `.peak-slider-prev`, `.peak-slider-next`, `.peak-slider-play`, `.peak-slider-dots`, `.peak-slider-caption`, `.peak-lightbox`, `.peak-lightbox-thumb`
- **Utilities:** `.peak-text-primary`, `.peak-text-secondary`, `.peak-text-contrast`, `.peak-text-accent`, `.peak-text-muted`, `.peak-text-success`, `.peak-text-danger`, `.peak-text-info`, `.peak-h1`, `.peak-h2`, `.peak-h3`, `.peak-h4`, `.peak-h5`, `.peak-h6`, `.peak-text-start`, `.peak-text-center`, `.peak-text-end`, `.peak-mt-0`, `.peak-mb-0`, `.peak-truncate`, `.peak-clamp`, `.peak-shadow-none`, `.peak-shadow-sm`, `.peak-shadow-md`, `.peak-shadow-lg`, `.peak-lift`, `.peak-reveal` (`items`, `fade`, `scale`, `start`, `end`), `.peak-smooth-scroll`, `.peak-visually-hidden`, `.peak-fit-cover`, `.peak-fit-contain`, `.peak-hide-below-sm`, `.peak-hide-below-md`, `.peak-hide-below-lg`, `.peak-hide-below-xl`, `.peak-hide-from-sm`, `.peak-hide-from-md`, `.peak-hide-from-lg`, `.peak-hide-from-xl`, `.peak-hide-print`, `.peak-hide-screen`, `.peak-break-before`, `.peak-break-after`, `.peak-break-avoid`, `.peak-print-urls`

Blades' and Pico's own classes (`.container`, `.grid`, `.secondary`, `.contrast`, `.outline`, `.dropdown`, `.overflow-auto`, `.has-float-label`…) work too.

### CSS variables

- **Inputs (70):** `--peak-logo-size`, `--peak-hue`, `--peak-chroma`, `--peak-brand`, `--peak-neutral-chroma`, `--peak-neutral-hue`, `--peak-neutral-hue-dark`, `--peak-ink-hue`, `--peak-ink-chroma`, `--peak-secondary-hue`, `--peak-secondary-chroma`, `--peak-accent-hue`, `--peak-accent-chroma`, `--peak-accent-color`, `--peak-success-hue`, `--peak-warning-hue`, `--peak-danger-hue`, `--peak-info-hue`, `--peak-status-chroma`, `--peak-dark-fills`, `--peak-bg-light`, `--peak-bg-dark`, `--peak-surface-light`, `--peak-surface-dark`, `--peak-text-light`, `--peak-text-dark`, `--peak-heading-light`, `--peak-heading-dark`, `--peak-muted-light`, `--peak-muted-dark`, `--peak-border-light`, `--peak-border-dark`, `--peak-secondary-fill-light`, `--peak-secondary-fill-dark`, `--peak-font-family`, `--peak-font-family-heading`, `--peak-font-family-mono`, `--peak-font-size-min`, `--peak-font-size-max`, `--peak-type-ratio`, `--peak-line-height`, `--peak-heading-line-height`, `--peak-font-weight`, `--peak-heading-font-weight`, `--peak-display-weight`, `--peak-subheading-font-weight`, `--peak-heading-tracking`, `--peak-display-size-min`, `--peak-display-size-max`, `--peak-button-font-weight`, `--peak-font-smoothing`, `--peak-code-max-height`, `--peak-spacing`, `--peak-section-spacing`, `--peak-density`, `--peak-radius`, `--peak-border-width`, `--peak-outline-width`, `--peak-shadow-strength`, `--peak-container-sm`, `--peak-container-md`, `--peak-container-lg`, `--peak-container-xl`, `--peak-container-2xl`, `--peak-container-max`, `--peak-measure`, `--peak-grid-min`, `--peak-sidebar-width`, `--peak-duration`, `--peak-easing`
- **Derived tokens:** `--peak-bg`, `--peak-surface`, `--peak-surface-raised`, `--peak-surface-sunken`, `--peak-text`, `--peak-heading`, `--peak-muted`, `--peak-border`, `--peak-border-strong`, `--peak-shadow-sm`, `--peak-shadow-md`, `--peak-shadow-lg`, `--peak-shadow`, `--peak-z-raised`, `--peak-z-sticky`, `--peak-z-dropdown`, `--peak-z-skip-link`, `--peak-z-drawer`, `--peak-z-dialog`, `--peak-z-toast`, `--peak-primary`, `--peak-primary-hover`, `--peak-primary-fill`, `--peak-primary-hover-bg`, `--peak-primary-focus`, `--peak-primary-subtle`, `--peak-primary-underline`, `--peak-primary-tint`, `--peak-on-primary`, `--peak-secondary`, `--peak-secondary-hover`, `--peak-secondary-fill`, `--peak-secondary-hover-bg`, `--peak-secondary-focus`, `--peak-secondary-subtle`, `--peak-secondary-underline`, `--peak-secondary-tint`, `--peak-on-secondary`, `--peak-accent`, `--peak-accent-hover`, `--peak-accent-fill`, `--peak-accent-hover-bg`, `--peak-accent-subtle`, `--peak-on-accent`, `--peak-contrast`, `--peak-contrast-hover`, `--peak-contrast-hover-bg`, `--peak-contrast-focus`, `--peak-contrast-underline`, `--peak-on-contrast`, `--peak-success`, `--peak-success-hover`, `--peak-success-subtle`, `--peak-success-border`, `--peak-on-success`, `--peak-warning`, `--peak-warning-hover`, `--peak-warning-subtle`, `--peak-warning-border`, `--peak-on-warning`, `--peak-danger`, `--peak-danger-hover`, `--peak-danger-subtle`, `--peak-danger-border`, `--peak-on-danger`, `--peak-info`, `--peak-info-hover`, `--peak-info-subtle`, `--peak-info-border`, `--peak-on-info`, `--peak-h6`, `--peak-h5`, `--peak-h4`, `--peak-h3`, `--peak-h2`, `--peak-h1`, `--peak-space-3xs`, `--peak-space-2xs`, `--peak-space-xs`, `--peak-space-s`, `--peak-space-m`, `--peak-space-l`, `--peak-space-xl`, `--peak-space-2xl`, `--peak-space-3xl`
- **Component knobs:** `--peak-cover-offset`, `--peak-header-height`, `--peak-seam-size`, `--peak-gap`, `--peak-cols`, `--peak-cols-md`, `--peak-cols-sm`, `--peak-content-min`, `--peak-sticky-offset`, `--peak-media-min`, `--peak-switch-at`, `--peak-popover-offset`, `--peak-drawer-width`, `--peak-mega-offset`, `--peak-sidebar-collapsed-width`, `--peak-dialog-scale`, `--peak-scroll-offset`, `--peak-lines`, `--peak-ratio`, `--peak-reveal-distance`, `--peak-avatar-size`, `--peak-backdrop-overlay`, `--peak-backdrop-ratio`, `--peak-card-raise`, `--peak-date-size`, `--peak-divider-thickness`, `--peak-divider-style`, `--peak-divider-color`, `--peak-divider-size`, `--peak-icon-size`, `--peak-icon`, `--peak-leader-style`, `--peak-list-icon`, `--peak-logos-min`, `--peak-logos-height`, `--peak-meters-min`, `--peak-rating`, `--peak-slider-gap`, `--peak-slider-ratio`, `--peak-slider-min`, `--peak-slider-per-view`, `--peak-slider-fit`, `--peak-lightbox-thumb-ratio`, `--peak-table-max-height`, `--peak-table-sticky-background`, `--peak-tabs-width`, `--peak-toast-offset`

### Data attributes and commands

- **Attributes:** `data-theme`, `data-peak-scope`, `data-peak-anchor`, `data-tooltip`, `data-compact`, `data-peak-dismiss`, `data-peak-choice`, `data-peak-collapse`, `data-peak-collapsed`, `data-peak-load`, `data-peak-remember`, `data-peak-copy`, `data-peak-copy-label`, `data-peak-copy-done`, `data-peak-copy-failed`, `data-peak-copied`, `data-peak-scrollspy`, `data-peak-filter`, `data-peak-filter-value`, `data-peak-tags`, `data-peak-filter-empty`, `data-peak-filter-group`, `data-peak-filter-status`, `data-peak-filter-url`, `data-peak-filtered`, `data-peak-countdown`, `data-peak-countdown-unit`, `data-peak-countdown-after`, `data-peak-countdown-before`, `data-peak-countdown-done`, `data-peak-validate`, `data-peak-error`, `data-peak-summary`, `data-peak-label`, `data-peak-count`, `data-peak-submit-once`, `data-peak-toast`, `data-peak-toast-duration`, `data-peak-toast-open`, `data-peak-csv`, `data-peak-labels`, `data-peak-slider`, `data-peak-gallery`, `data-peak-lightbox`; on the site chrome `data-peak-nav-style`, `data-peak-nav-align`, `data-peak-link-style`, `data-peak-menu`, `data-peak-menu-kind`; on table cells `data-peak-label`; on a slider `data-peak-autoplay`, `data-peak-interval`, `data-peak-loop`, `data-peak-thumbnails`, `data-peak-caption` and its labels (`data-peak-label-next` and so on).
- **Commands (`command="…"`):** `--peak-dismiss`, `--peak-collapse`, `--peak-copy`, `--peak-load`, `--peak-print`; on a slider `--peak-next`, `--peak-prev`, `--peak-first`, `--peak-last`, `--peak-go-to`, `--peak-play`, `--peak-pause`, `--peak-toggle`
