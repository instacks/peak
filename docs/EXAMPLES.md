# Example page layouts: plan

Status: **done** (steps 1–7) (23 Nov 2026): the builder, the gallery page
(`site/pages/examples.html`), the tests and all six examples (landing page, admin dashboard,
blog index and post, shop listing and product page), each checked at 390px and 1280px in light
and dark in Chromium (Safari wasn't available). They found B24–B36 (`docs/PLAN.md` §5; all fixed
in `src/` with tests except the B33 note) and added a few small APIs (`--peak-media-min`,
`.peak-site-footer-nav.stacked`, `.peak-hide-below-*`/`-from-*`, sidebar-nav group labels, the
current link chip), so the next release is a minor one. Follow-up (1.3.0): `article.peak-prose`,
fields in clusters, `.peak-card.featured` and `.peak-rating` were built and the examples use
them; an icon button and a scroll-snap row are deferred, charts and a +/− stepper won't be
built (PLAN §7.3).

Revisited for 1.9 (18 Dec 2026, Peak 1.9.2): every example loads `peak.min.js` and uses the 1.9
features where a real page would: the landing page a remembered banner, a drawer menu, a wavy
hero, lifting cards, horizontal steps and a masonry wall; the blog a backdrop hero, tab
navigation, meta lines and clamped teasers (drawer-start menu); the post a table of contents, a
timeline, a numeric table, a short divider and smooth scrolling (full-screen menu); the dashboard
an app shell with a collapsible sidebar, a counter, grouped menus, a skeleton card and an empty
state; the shop a banner, a mega menu, a counter and price fields with a currency; the product
page a gallery lightbox and a bottom sheet menu. They found B53 and B54 (PLAN §5).

Restaurant (18 Dec 2026): a café and restaurant on three pages, `restaurant.html` (a full-height
hero over a backdrop, story, highlights, opening hours, a gallery with a lightbox, guest quotes, a
map placeholder that loads on request, a call to action), `restaurant-menu.html` (the menu by
course with prices at the end, dietary badges with a legend, chips as anchors, two A4 pages in
print) and `restaurant-booking.html` (a booking form with two fields per row, time chips, opening
hours and a callout, a confirmation dialog). A warm, editorial theme: a serif heading font, warm
hues, a softer radius. It added `.peak-leaders` (§7.3) and found B56 and B57.

Documentation site (18 Dec 2026): the docs of an invented app with plugins on four pages,
`docs-home.html` (a hero with a search field and a keyboard hint, section cards, popular
articles, what's new, help links), `docs-article.html` (three columns: a collapsible sidebar tree
with sections that open and a drawer on phones, the article in prose with heading anchors,
highlighted code with a filename, key combinations, callouts, an options table and a figure, an
"On this page" list that stays in view, previous and next, "Was this helpful?"),
`docs-changelog.html` (a timeline of versions with kind badges) and `docs-api.html` (an endpoint
table with a sticky header row, method badges, parameter tables, request examples in two
languages as tabs). Neutral and dense: the density input at 0.8, low chroma, a code font. It added
sections that open in `.peak-sidebar-nav` and colors for highlighted code (§7.3), and found
B58–B62. The table of contents doesn't mark the section in view: that needs a script.

Design studio (18 Dec 2026): an invented studio on four pages, `studio.html` (a full-height hero
in display type with a slanted seam, selected work as a masonry grid of cards with discipline
badges, services in three columns, numbers on a band, client logos, a team teaser with avatars,
a call to action on a contrast band), `studio-work.html` (a slider of featured projects, filter
chips as links, every project in masonry), `studio-case.html` (a cover image under the title,
the project facts, the case in prose with images that break out of the column, a before/after
comparison, a gallery with a lightbox, the client's quote, the next project) and `studio-contact.html`
(details beside a project form, a map that loads on request, the team). High contrast and
distinctive through inputs only: exact page colors for both schemes, a heavy grotesque with tight
tracking, display type up to 7rem, a small radius, no shadows, a strong red that turns coral in
dark mode. It added `.peak-breakout` and `.peak-stats.facts` (§7.3), and found B63–B65. Not
built then: scroll-in animations and filtering by the chips, both added since (`.peak-reveal`,
`peak-filter.js`, with B66; the work page's chips filter now and the home page reveals its
cards), and a before/after slider, added in 1.11.0 (`.peak-compare`, CSS only: the case page
drags between the old directory and the new sign).

Conference (19 Dec 2026): an invented two-day conference on four pages, `event.html` (a hero on
a primary band with the dates, the place, "Get tickets" and a countdown to the opening,
speakers as a grid of avatar cards, a teaser of both days with leaders, the venue with a map that
loads on request, sponsors by tier, the FAQ as vertical tabs of accordions, an early-bird
banner), `event-schedule.html` (a section navigation that stays in the sticky header, with the
section being read marked; a tab per day; time slots with three rooms side by side as a table
that becomes one block per slot on phones, sessions with track badges and speaker avatars, breaks
as muted rows; workshops with a booked-out one; the evenings as a timeline; the rooms),
`event-speaker.html` (a photo beside the bio, links, the talk and the workshop with day, time
and room, more speakers) and `event-tickets.html` (ticket types as pricing cards, the early-bird
price struck through and a sold-out ticket that can't be chosen, a comparison table whose first
column stays while it scrolls sideways, the order form with a summary beside it). Vivid: a
saturated violet, a lime accent, a heavy heading font and a large radius. It added the table
options `.stacked`, `.sticky-column` and `.align-start` with `tr.muted`, `.peak-tabs.vertical` and
`.peak-card.unavailable` (§7.3), and found B67–B70. Not built then: a live countdown (needs a script), added since
(`peak-countdown.js`; the home page counts down to the opening).

Club (19 Dec 2026): an invented community sports club on four pages, `club.html` (a remembered
banner with the next event, a hero with a call to join, news cards, the next events as a list
with date badges beside a "Try a sport" card with leaders, the club in numbers, partners' logos,
a donate band with a progress bar), `club-events.html` (filter chips by sport that hide the
months left empty, events by month with date badges, place and audience badges, each event's
details in a dialog, past events as a table that stacks on phones with pagination),
`club-team.html` (the board and the head coaches as cards with initials avatars, roles and
contact links, a volunteering band, the history since 1921 as a timeline) and `club-join.html`
(membership types as pricing cards, a long membership form in sections with two fields to a row,
shown after a first try with an error summary, an invalid IBAN with its hint and an invalid
consent checkbox; downloads with file type and size; a contact card). Friendly and accessible
through inputs only: a calm blue, a green accent, a humanist font, a medium radius and a wider
focus ring (`--peak-outline-width`). It added `.peak-date`, `.peak-list` with `.files`, form
sections (a legend with a heading size) and `data-peak-filter-group` (§7.3), and found B71–B74.

SaaS (19 Dec 2026): the marketing site of an invented product analytics tool on four pages, the
parts the landing page doesn't cover: `saas-pricing.html` (a monthly and yearly switch without a
script that changes every price on the page, three plans with the recommended one raised,
check-mark feature lists, an enterprise card, a full comparison grouped by category whose plan
header stays at the top and whose first column stays at the start, check and minus marks, a
money-back callout, FAQ), `saas-features.html` (features as image and text rows that alternate on
wide screens and always start with the image when stacked, an integrations grid of logo cards
filtered by category chips, security and compliance badges on a band, a call to action),
`saas-changelog.html` (releases with version, date, category badges, a screenshot with a caption
and the changes as a list, a subscribe form and the list of releases beside them that marks the
one being read, pagination) and `saas-customers.html` (a wall of customer logos in gray that take
their colors on hover, a featured story with a quote and its results as big numbers on a band,
the other stories as cards with logos, industry badges and a result each, quotes with
figcaptions). A crisp product look through inputs only: the default hue, a teal accent, low
neutral chroma, a medium radius, light shadows, tight heading tracking, antialiased text. It added
`.peak-segmented` with `.peak-choice`, `.peak-card.raised`, the `.check` and `.minus` icons,
`.peak-list.checks` and `.peak-logos` (§7.3), and found B75–B78.

Photographer (19 Dec 2026): an invented landscape and portrait photographer on three pages, dark
by default (`data-theme="dark"` on `<html>`, the switch's dark option selected; a saved choice
wins), `photo.html` (a full-screen slider of recent photographs with captions under a header that
lies over it, each slide a `<picture>` with a portrait crop for phones and a `srcset`; the series
as large image cards with their titles over the photographs; a short about with a portrait; a
contact link), `photo-series.html` (a cover image under the header with the series title over
it, the series text beside its facts, the photographs as a masonry gallery of `<picture>`s that
opens a lightbox with captions and the large files, the next series as an image card) and
`photo-about.html` (a portrait beside the story, services and prices with leaders, clients as a
grey logo wall with light logos on the dark page, a booking form with the kind of shoot as a
segmented control). Image first: a thin heading font (weight 300, 200 for display type), square
corners, no shadows, near-black pages, set only through inputs. It added
`data-peak-nav-style="overlay"`, `.peak-slider.cover`, a `.peak-backdrop` from an image element with
`.fade` and `--peak-backdrop-ratio`, and the wider heading-weight range (§7.3), documented the dark
default, and found B79–B82. Since 2.0.4 the header of `photo.html` and `photo-series.html` is sticky too: it stays, solid below the first picture (PLAN §7.7).

CV (19 Dec 2026): a one-page personal site with a CV for an invented freelance product designer
and front-end developer, `cv.html` (name, role and a round portrait with a line of facts and an
availability badge; an about text; skills as a list of labelled meters beside methods, tools and
languages as badges; experience and education as timelines; three projects as cards;
testimonials; contact on a band with leaders; a Download CV button that opens the printable
page), and `cv-print.html` (the same CV laid out for A4: a screen-only button that opens the
print dialog, the contact line, two columns with skills, tools, languages and education beside
the profile and experience, compact timelines, then on a page of its own the selected projects
with their addresses printed after the links, and references; prints on two pages without
backgrounds, with no navigation). Personal and quiet: one warm accent, an old-style serif for
headings, a light paper background, generous spacing, set only through inputs. It added
`.peak-meters`, `dl.timeline.compact`, `--peak-content-min`, the page-break classes,
`.peak-print-urls` and the `--peak-print` command (§7.3), and found B83–B89.

What the eight sites left out (2 Jan 2027, Peak 2.2.0): a remembered banner first in the restaurant's home page (it found
B163); "Add to calendar" as a menu on the conference's; the studio's headings in a font file of its own (Archivo, OFL,
`site/assets/archivo.woff2`); a mega menu that folds with the phone menu in the documentation, and `docs-guides.html`,
an overview of the guides; in the SaaS site a navigation with a panel of icons, grouped links and a search field,
`saas-search.html`, where that field leads without a search service, a video that loads only when played (drawn for it, 12 s)
and a popover beside the plans; in the photographer's a shop, `photo-prints.html` (cards with prices, filter chips, a
sold-out print) and `photo-print.html` (an order form, size chips, a drawer, tabs), and pages that fade into each other.
The theme block may hold `@font-face` and `@view-transition` besides the inputs: only the page itself can declare them.

Review of the eight sites (19 Dec 2026, Peak 1.9.5): the same chrome everywhere, checked page by
page. Gallery titles read "Kind: page" ("Club: events"; a site's first page just "Club") and
`<title>`s "Page · Name · Kind example" (a first page "Name · Kind example"); the menu button shows
"Menu" next to its icon on every page; every footer ends with the invented-name notice, "More Peak
examples" and "Back to top" (the documentation pages had none); the restaurant's menu and booking pages
got the home page's footer; pages that start with a breadcrumb or text use `main.peak-site-main` (only
pages that open with a full-width band or slider leave its padding out); a speaker page marks
"Speakers" as its section (`aria-current="true"`); the conference's announcement banner sits above the header, as on the club and landing pages and in the docs. It found B90.

Forms and toasts (24 Dec 2026, Peak 1.11.0): the sites' forms use `peak-form.js` and
`peak-toast.js`. The restaurant's booking, the conference's tickets, the studio's contact form and
the photographer's request form check themselves on sending (`data-peak-validate`: messages under
the fields; the tickets add an error summary at the top), count the characters of their message
fields (`data-peak-count` with a `maxlength`), and on a valid send show a thank-you toast that
closes by itself (`data-peak-toast` on the form, which takes the place of the confirmation dialogs
of the booking and the tickets); the blog's and SaaS changelog's newsletter forms and the landing
page's sign-up do the same. They send nothing (`method="dialog"`, with a comment saying how a real
site posts the form and shows the toast after it with `data-peak-toast-open`). The dashboard's
export button and new-customer dialog and the product page's "Add to cart" show their toasts with
`data-peak-toast`, and the toasts without an action of their own close by themselves. The club's
membership form stays as it was: it shows the errors a server sent back after a first try, which
the script would reuse but can't produce (the IBAN's length). They found B96 (a message on a filled
band) and two additions: a form's `data-peak-toast` shows the toast when it is sent, and a message
goes after a field joined with its button (`role="group"`), not between them.

Decided in step 1: examples are not counted as documentation by the class/input coverage tests
(`all` in `test/docs.test.mjs` holds the docs pages only). Besides `<style data-peak-theme>`, the
builder allows inline `style` attributes that only set `--peak-*` knobs (e.g. `--peak-grid-min`)
and, since 1.9.2, a `background-image` (the picture of a `.peak-backdrop` is content), and fails on any other CSS, on `docs.css`/`docs.js`, and on a `uses` entry that is no docs page.

This file was the handoff for the session that built it. Read `CLAUDE.md` and the "Documentation site" part of it first; this plan follows its
rules.

## Goal

Full example pages for the documentation site (GitHub Pages) that show Peak used on whole pages,
not single components:

| # | Example | Pages |
|---|---|---|
| 1 | Landing page | `landing.html` |
| 2 | Admin dashboard | `dashboard.html` |
| 3 | Blog | `blog.html` (index), `blog-post.html` (article) |
| 4 | Shop | `shop.html` (listing), `product.html` (product detail) |
| 5 | Restaurant | `restaurant.html` (home), `restaurant-menu.html` (menu), `restaurant-booking.html` (booking) |
| 6 | Documentation | `docs-home.html`, `docs-article.html`, `docs-changelog.html`, `docs-api.html` |
| 7 | Design studio | `studio.html`, `studio-work.html`, `studio-case.html`, `studio-contact.html` |
| 8 | Conference | `event.html`, `event-schedule.html`, `event-speaker.html`, `event-tickets.html` |
| 9 | Club | `club.html`, `club-events.html`, `club-team.html`, `club-join.html` |
| 10 | SaaS | `saas-pricing.html`, `saas-features.html`, `saas-changelog.html`, `saas-customers.html` |
| 11 | Photographer | `photo.html`, `photo-series.html`, `photo-about.html` |
| 12 | CV | `cv.html`, `cv-print.html` (printable, A4) |

Decided with the maintainer: the landing page is in scope (Peak's downstream users build themes
for page builders, so a marketing page is the most common real use); blog and shop get two pages
each (the listing and the detail page are different layouts).

## Decisions

### 1. Separate full pages, not `<peak-example>` blocks

A docs page already has a site header, a sidebar, `<main>`, a table of contents and a footer
(`layout()` in `scripts/docs.mjs`). An example inside `<peak-example>` would nest a second
`.peak-site-header` and `<main>` in it, its `h2`s would go into the docs' table of contents (the heading
pass only skips `h2`/`h3` *inside* `<peak-example>`, but ids still have to be unique per page), and
it would be squeezed into the content column. The point of these examples is how the page chrome
(`.peak-site-header`, `.peak-site-main`, `.peak-with-sidebar`, drawer, `.peak-site-footer`) fits together, so each
example is a complete HTML document of its own.

### 2. Where the files go

```
site/examples/*.html          source: complete documents (doctype, head, body) + front matter
site/pages/examples.html      gallery page in the docs (new sidebar group "Examples")
_site/examples/*.html         build output, next to _site/assets/
```

- **Front matter** on each example, same `key: value` format as `site/pages/*`:
  `title`, `description`, `order`, `uses` (space-separated list of docs pages it demonstrates,
  e.g. `cards.html navigation.html data.html`). The gallery page is generated from it, so adding
  an example needs no edit to `examples.html` beyond what the builder generates.
- **Build** (`scripts/docs.mjs`): read `site/examples/*.html`, strip the front matter, write to
  `_site/examples/`. The source references the stylesheet as `../assets/peak.min.css` and the
  script as `../assets/peak-scheme.js` (since 1.9.2 `../assets/peak.min.js`) directly (no rewriting: the relative paths are right in
  `_site/examples/`). Inject the same one-line inline script the docs pages have in `<head>` (the
  `peak-docs-theme` localStorage reader in `layout()`), so a theme saved in the customizer applies
  to the examples too. Pull that script out into a constant shared by both. Do **not** load
  `docs.css` or `docs.js` on examples: they must be styled by Peak alone.
- **Sidebar**: add `"Examples"` to `GROUPS` in `scripts/docs.mjs`, between `"Components"` and
  `"Reference"`. One page in it, `site/pages/examples.html` (`title: Examples`, `group: Examples`,
  `order: 1`, probably `wide: true`).
- **Header**: add an "Examples" link to the docs header (`docs-header-link`, next to Docs and
  Customize in `layout()`).
- **Introduction** (`site/pages/index.html`): one link to the gallery, e.g. in "What Peak is" or as
  a fourth card under "At a glance".

### 3. The gallery page (`site/pages/examples.html`)

New custom element, expanded by `docs.mjs` like the others (document it in the header comment of
`docs.mjs`):

```
<peak-examples></peak-examples>
```

For each example (sorted by `order`): an `h2` with the title (so it lands in the table of
contents), the description, a live preview, and actions:

- Preview: `<iframe src="examples/x.html" loading="lazy" title="…">` in a docs-chrome wrapper
  (`.docs-frame` in `site/assets/docs.css`: full width of the main column, fixed height around
  32rem, border and radius like `.docs-preview`). The iframe is a real viewport, so a narrow
  column shows the example's narrow layout; that is fine and worth one sentence on the page.
- Actions (`.peak-cluster`): "Open full page" (`role="button"`, `href="examples/x.html"`) and
  "View source" (`https://github.com/instacks/peak/blob/main/site/examples/x.html`).
- "Built with": links to the pages in `uses`.
- The example's own inputs (see "Per-example theme" below) as a highlighted CSS code block: the
  builder copies the contents of the example's `<style data-peak-theme>` element verbatim (front
  matter can't hold multi-line CSS).

### 4. Rules for the example pages

- **Only Peak's classes, no custom CSS.** The single exception is one
  `<style data-peak-theme>` block in `<head>` that sets `--peak-*` inputs on `:root` (that is the
  example's theme, and it is what users would write). If an example looks wrong without extra
  CSS, that is a gap or a bug in Peak: fix it in `src/` (with a fixture and a test) or record it
  in `docs/PLAN.md` (§5 as B22… for bugs, §7.3 for missing features). This is how B17–B19 were
  found while building the docs.
- **No JavaScript of their own.** Peak's own scripts are allowed wherever a component needs them:
  the scheme switch, the commands shim (`--peak-dismiss`, `--peak-collapse`, `--peak-load`, `--peak-print`), the
  slider and its lightbox, the CSV table. They are loaded the way the docs load them: all in
  `peak.min.js` (`../assets/peak.min.js`, in `<head>` without `defer`, since 1.9.2; before,
  `peak-scheme.js` alone), which the builder copies to `_site/assets/` with its map. Anything else
  stays CSS: `popover`/`popovertarget`, `<dialog>` with `command`/`commandfor` and
  `closedby`, `<details name>` for accordions and tabs. A toast is shown by a button with
  `popovertarget` (toasts are `popover="manual"`, see `src/components/toast.css`).
- Every page: `lang`, `<meta name="viewport">`, `<meta name="color-scheme" content="light dark">`,
  a `.peak-skip-link` to `#content`, a `.peak-site-header` with `.peak-site-nav`, the mobile menu
  (`.peak-site-menu-toggle` / `.peak-site-menu-popover`, see `site/pages/navigation.html`), a
  `.peak-site-footer`. Navigation links between the example pages work (blog ↔ post, shop ↔ product,
  every page → back to the docs gallery `../examples.html`); other links go to `#`.
- Placeholder content is neutral and invented (no real brands, people or products). Images: reuse
  `site/assets/landscape.svg` and `product.svg` (`../assets/…`); add more SVG placeholders there if
  needed, keep them small. Give images `width`/`height` and `alt`.
- Must fit a 390px phone with no sideways scroll; wide tables go in `.overflow-auto`.
- Must work in both schemes and with any customizer theme (the iframes inherit the saved theme).
- **Per-example theme**: each example sets a few inputs in its `<style data-peak-theme>` to show
  the range of one set of inputs. A theme saved in the customizer is set as inline styles on
  `<html>` and wins over it, which is the intended behavior. Check the exact input names in
  `tokens.json` before writing them (font, radius, density, hue…).

## Content of each example

The lists are the components to show; adjust the details while building, keep the coverage.

### 1. Landing page (`landing.html`)

Theme: default hue, maybe a display font input.

- Header: logo + title, nav links, dropdown (`ul[popover]` menu), "Sign up" button, scheme switch,
  mobile menu.
- Hero: eyebrow (`hgroup`), `.peak-display`, `.peak-lead`, `.peak-cluster` of two buttons, in a
  `.peak-band`; an image beside it via `.peak-switcher` or `.peak-grid`.
- Logo strip / social proof: `.peak-cluster` of muted text or SVGs.
- Features: `.peak-grid-auto` of cards with icons, one `.peak-card-link`.
- Stats: `.peak-stats`.
- How it works: `.peak-steps`.
- Pricing: three cards in `.peak-grid-auto`, the middle one highlighted (`.peak-badge accent`
  "Popular", a variant card), price in `.peak-tabular`, feature lists, buttons.
- Testimonials: cards with `.peak-media` + `.peak-avatar`, `blockquote`.
- FAQ: `.peak-accordion` (`<details name>`).
- CTA: `.peak-band primary` with a short form (email input + button, `role="group"`).
- Footer: `.peak-site-footer-nav` columns, `.peak-site-footer-text`, `.peak-site-back-to-top`.

### 2. Admin dashboard (`dashboard.html`)

Theme: lower `--peak-density`, neutral/low chroma, smaller radius.

- Header: `.peak-site-header` (sticky, `.peak-nav-sticky`), search input, a user menu on a `.peak-avatar`
  button (`ul[popover]`).
- Layout: `.container-fluid` + `.peak-with-sidebar` with `.peak-sidebar-nav` (sections, current
  item `aria-current="page"`, counts as `.peak-badge`); on phones the nav also opens as a
  `.peak-drawer start` (same pattern as the docs' drawer in `layout()`).
- Main: `.peak-site-breadcrumb`; `h1` + `.peak-cluster` of actions; `.peak-tabs` for the period
  (Today / 7 days / 30 days).
- KPIs: `.peak-stats`.
- "Goals": native `<meter>` / `<progress>` rows. **No chart**: Peak has no chart component; note
  it in PLAN §7.3 as a candidate, don't invent one in the example.
- Recent orders: `<table class="striped">` in `.overflow-auto`, numbers `.peak-tabular` and
  `.peak-text-end`, status `.peak-badge` (success/warning/danger), a row-action menu per row
  (`ul[popover]` with `[data-peak-anchor]`, check `anchor-scope` works with many triggers),
  `.peak-pagination`.
- Side column (`.peak-grid` with `.peak-span-*`, or a second `.peak-with-sidebar`): activity list
  with `.peak-avatar` / `.peak-avatar-group`; onboarding `.peak-steps`; a `.peak-callout warning`.
- "New customer" button → `<dialog closedby="any">` with a form (`.peak-dialog-wide` maybe); its submit
  button shows a `.peak-toast success` (since 1.11.0 with `data-peak-toast` on the form).
- Filters above the table: `.peak-chip`s.

### 3a. Blog index (`blog.html`)

Theme: serif heading font (if there is an input for it), warmer hue.

- Header + mobile menu; hero in a `.peak-band` (`.peak-hero`, `.peak-lead`).
- Featured post: horizontal card (see `site/pages/cards.html`, "Horizontal card"), linked to
  `blog-post.html`.
- Tag filter: `.peak-chip` row (`.peak-cluster`).
- Post grid: `.peak-grid-auto` of image cards (bleeding image, `.peak-card-link`), tag
  `.peak-badge`, author line with `.peak-avatar` + date (`<time>`).
- `.peak-pagination`.
- Newsletter: `.peak-band` with an email form.
- Footer.

### 3b. Blog post (`blog-post.html`)

- `.peak-site-breadcrumb` (Blog › Category).
- Article header: eyebrow, `h1`, `.peak-lead`, author row (`.peak-media` + `.peak-avatar`, name,
  date, reading time).
- `.peak-with-sidebar sticky`: the article body in `.peak-prose` (paragraphs, `h2`/`h3` with
  `.peak-anchor` links, lists, `figure` + `figcaption`, `blockquote`, `pre><code`, inline `code`,
  `kbd`, a table, a `.peak-callout info`), and an aside with an "On this page" `.peak-sidebar-nav`
  (wraps above the article on phones).
- After the article: tags as `.peak-chip`s, author card, previous/next links (cards like the docs
  pager), related posts in `.peak-grid-auto`.
- `.peak-site-back-to-top`, footer.

### 4a. Shop listing (`shop.html`)

Theme: warm hue, larger `--peak-radius`.

- Header with a cart button (count `.peak-badge`) that opens the cart drawer.
- `.peak-site-breadcrumb`; `h1` + result count; sort `<select>`.
- `.peak-with-sidebar`: filters in the aside: `<details>` groups (category checkboxes, price range
  `input[type=range]`, color radios), "Apply"; active filters as removable `.peak-chip`s above the
  grid.
- Product grid: `.peak-grid-auto` of image cards linked to `product.html`: name, price
  (`.peak-tabular`, old price in `<s>` + `.peak-text-muted`), "Sale" / "New" `.peak-badge`.
- `.peak-pagination`.
- Cart: `<dialog class="peak-drawer end" closedby="any">`: line items (`.peak-media` with image),
  quantity input, a summary table (`.peak-tabular`), `.peak-steps` (Cart › Shipping › Payment),
  "Checkout" button.

### 4b. Product page (`product.html`)

- `.peak-site-breadcrumb`.
- `.peak-switcher` (or `.peak-grid`): image(s) on one side, details on the other: `h1`, price,
  rating as text for now, short description, variant choice (radios styled as `.peak-chip`s or a
  `<fieldset>`), size `<select>`, quantity `input[type=number]`, "Add to cart" button that shows a
  `.peak-toast success` with a link to the cart, shipping `.peak-callout`.
- `.peak-tabs`: Description (`.peak-prose`), Specifications (striped table), Reviews (cards with
  `.peak-avatar`).
- "You may also like": `.peak-grid-auto` of product cards.
- Same cart drawer as the listing.

## Likely gaps (to confirm while building, not to build up front)

Record each one that is real in `docs/PLAN.md` §7.3 (or §5 if it's a bug), and decide per item
whether it becomes a Peak component (new class → docs page section → test) or stays out of scope.

- Charts (dashboard).
- A full-height app shell: sticky full-height sidebar with only the main area scrolling.
- Star rating display (shop, reviews).
- Quantity stepper (shop).
- Product image gallery with thumbnails (product page).
- Price with old price / discount styling.

## Tests (`test/docs.test.mjs`)

The suite only reads `.html` files at the top level of `_site/` (`readdirSync(out)`), so
`_site/examples/` is not covered today. Change it to include `examples/*.html`:

- internal links and `src` resolve (paths relative to the example's folder; the current check
  uses `path.join(out, target)` and must resolve against the file's directory instead);
- no console errors, no sideways scroll at 390px and 1280px, Peak's stylesheet loaded;
- the gallery page has one iframe per example and every "Open full page" link resolves;
- a theme saved by the customizer applies inside an example (extend the customizer test:
  after setting `--peak-hue` to 30, open `examples/landing.html` and read it);
- the class/input coverage tests stay as they are (examples count as documentation only if they
  are in `all`; decide whether to add them, so a class documented only by an example doesn't
  pass).

Add a fixture + test in the relevant `test/*.test.mjs` for every Peak fix found on the way, as
`CLAUDE.md` requires.

## Order of work

1. Builder: `GROUPS` += "Examples", copy `site/examples/` → `_site/examples/` with front matter
   stripped and the theme script injected, `<peak-examples>`, `.docs-frame` in `docs.css`, header
   link. Gallery page + one minimal example to prove the pipeline. Extend `test/docs.test.mjs`.
   `npm test` green.
2. Landing page.
3. Admin dashboard.
4. Blog index + post.
5. Shop listing + product.
6. After each: `npm test`, a visual pass at 390px and 1280px in light and dark (Chromium via
   Playwright, screenshots in the scratchpad), Safari if available; log or fix gaps.
7. Link from `site/pages/index.html`; mention in `README.md` if it lists the docs sections; add a
   `CLAUDE.md` line under "Layout" (`site/examples/*.html`) and under "Documentation site" (the
   no-custom-CSS rule for examples).

No change to `src/`, `dist/` or `tokens.json` is needed for the pipeline itself, so steps 1–5 are a
docs-only change (no release) unless a Peak fix comes out of them; such fixes are a patch or minor
release under the usual rules.
