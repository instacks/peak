# Peak — Implementation Plan

Status: steps 1–7 implemented; step 3 resolved as both builds (§8.5), step 7 in §8.6. See §8 for where the
implementation departs from this plan. · Scope: `src/tokens.css`, `src/popover-anchor.css`, `src/starting-style.css`, build config.
Upstream baseline: `@sveti/blades@3.1.6`, `lightningcss-cli@1.33.0`.

Every claim marked **(verified)** below was reproduced against this repository: either by building
with the installed Lightning CSS and grepping `dist/`, or by loading the output in headless Chromium
and reading `getComputedStyle()`. Browser-version numbers not marked verified are from memory and
must be re-checked before they are written into docs.

---

## 0. What Blades already does (don't duplicate it)

Blades 3.1 already ships several features this plan could otherwise reimplement:

| Feature | Upstream location | What it does |
|---|---|---|
| Popover dropdowns | `src/blades/components/_dropdown-popover.css` | Styles `:is(ul, menu)[popover]`. Fades with `overlay`/`display` `allow-discrete`. Has an `@starting-style` entry. Anchors to the **implicit** invoker anchor under `@supports (position-area: bottom)` with `position-try-fallbacks: flip-block, flip-inline`. Falls back to a centered popover. |
| Dialog entry transition | `src/blades/components/_modal-modern.css` | `dialog:modal` opacity fade plus `> article` `transform: scale(.96)` entry. **No exit**: `close()` is instant. |
| `closedby` dialogs | same file | Transparent dialog box. Overlay on `::backdrop` with an `@starting-style` fade-in and its own reduced-motion rule. |
| Legacy dropdown | `src/pico/components/_dropdown.css` | `details.dropdown > summary + ul`, absolutely positioned, `z-index: 99`. |
| Tooltips | `src/pico/components/_tooltip.css` | `[data-tooltip]::before/::after` from `attr(data-tooltip)`. Physical `left/bottom` plus `transform`, and `tooltip-slide` keyframes on hover-capable devices. |
| One palette | `src/pico/_variables.css` | Every `--pico-*` color is a `light-dark()`, declared on `:scope, :host, [data-theme="light"], [data-theme="dark"]`. Dark mode only flips `color-scheme`. |
| Reduced motion | `src/pico/_utilities.css` | `transition-duration: 0s !important` (and 1ms animations) on `*:not([aria-busy=true]):not(.unreduce-motion)` and `::before/::after`. |

Peak's job is to theme, extend, and fix the gaps in these. It should not fork them.

---

## 1. Public token API (`src/tokens.css`)

### 1.1 Design rules

1. **Three tiers.**
   - **Inputs** are scalars a slider or picker sets. They are declared only on `:root` and inherit.
   - **Semantic tokens** are colors and sizes derived from the inputs. Authors may override them; consumers read them.
   - **Bridge** declarations assign `--pico-*`. They are private and never documented as API.
2. **Every input is one value with one unit.** That gives a 1:1 mapping to a slider (`min/max/step`) or color well in any editor. No shorthands, no lists, except font stacks.
3. **Register numeric inputs with `@property`** (`syntax`, `inherits: true`, `initial-value`). A bad slider value then falls back to the initial value instead of invalidating every derived color, and the inputs become animatable. Lightning CSS passes `@property` through untouched **(verified)**. **Only `<number>` and `<time>` inputs are registered; lengths are not (§8.1).**
4. **Redeclare semantic and bridge tokens on every theme root:**
   ```css
   :where(:root, :host, [data-theme], [data-peak-scope]) { /* semantic + bridge */ }
   ```
   This is required, not optional. It fixes current bug B3 (see §5). Blades redeclares every `--pico-*` on each `[data-theme]` element, so Peak must redeclare there too or nested themes revert to Pico blue. It also makes per-section inputs work: `<div data-peak-scope style="--peak-hue: 30">`. A token declared on an element is resolved on that element, so derived tokens are only recomputed where they are redeclared. `:where()` keeps specificity at 0, so unlayered Stacks or user CSS still wins, and `@layer peak` still beats `@layer blades` because layer order is compared before specificity.
5. **Naming:** `--peak-<group>-<name>[-<variant>]`. Variants are `hover`, `focus`, `subtle`, `border`, and `on` (the foreground color for text on that color). Private helpers use `--_peak-*` and are never documented.

### 1.2 Inputs (slider / picker surface)

| Token | Type (`@property`) | Default | Suggested UI range | Notes |
|---|---|---|---|---|
| `--peak-hue` | `<number>` | `250` | 0–360, step 1 | Brand hue |
| `--peak-chroma` | `<number>` | `0.16` | 0–0.30, step 0.005 | Brand chroma; above ~0.3 is out of gamut for most hues |
| `--peak-neutral-chroma` | `<number>` | `0.012` | 0–0.04 | Tints surfaces, text and borders toward the brand hue |
| `--peak-brand` | unregistered | `oklch(60% var(--peak-chroma) var(--peak-hue))` | color well | **Picker path.** Takes any color (hex from a picker). Hue and chroma are read from it; lightness is re-imposed per scheme, see 1.3. When set, the hue and chroma sliders stop having an effect (document this). |
| `--peak-success-hue` | `<number>` | `150` | 0–360 | |
| `--peak-warning-hue` | `<number>` | `80` | 0–360 | |
| `--peak-danger-hue` | `<number>` | `27` | 0–360 | |
| `--peak-info-hue` | `<number>` | `235` | 0–360 | |
| `--peak-status-chroma` | `<number>` | `0.15` | 0–0.25 | Shared chroma for all statuses |
| `--peak-neutral-hue` | unregistered | unset (brand hue) | 0–360 | Hue of the neutral tint, when it shouldn't follow the brand |
| `--peak-secondary-hue` | unregistered | unset (neutral ramp ×4) | 0–360 | Makes secondary a color of its own |
| `--peak-secondary-chroma` | `<number>` | `0.05` | 0–0.3 | Only with `--peak-secondary-hue` |
| `--peak-dark-fills` | `<number>` | `0` | 0 or 1 | 1: deep primary/secondary button fills with white text in dark mode |
| `--peak-font-family` | unregistered | Blades sans stack | font menu | → `--pico-font-family` |
| `--peak-font-family-heading` | unregistered | `var(--peak-font-family)` | font menu | |
| `--peak-font-family-mono` | unregistered | Blades monospace stack | font menu | → `pre, code, kbd, samp` |
| `--peak-font-size-min` | `<length>` | `1rem` | 0.875–1.125rem | Root size at 320px |
| `--peak-font-size-max` | `<length>` | `1.3125rem` | 1–1.5rem | Root size cap |
| `--peak-type-ratio` | `<number>` | `1.15` | 1.067–1.5 | Modular heading scale. 1.15 reproduces Pico's h1–h6 sizes to within 0.03rem. |
| `--peak-line-height` | `<number>` | `1.5` | 1.2–1.9 | |
| `--peak-heading-line-height` | `<number>` | `1.2` | 1–1.5 | |
| `--peak-font-weight` | `<number>` | `400` | 300–500 | |
| `--peak-heading-font-weight` | `<number>` | `700` | 400–900 | |
| `--peak-spacing` | `<length>` | `1rem` | 0.5–2rem | Base rhythm |
| `--peak-density` | `<number>` | `1` | 0.75–1.25 | Multiplier for form, nav and typography spacing |
| `--peak-radius` | `<length>` | `0.375rem` | 0–1.5rem | |
| `--peak-border-width` | `<length>` | `0.0625rem` | 0–0.25rem | |
| `--peak-outline-width` | `<length>` | `0.125rem` | 0.0625–0.25rem | Focus ring width |
| `--peak-container-sm` … `--peak-container-2xl` | `<length>` | `510px 700px 950px 1200px 1450px` | px sliders | Widths at Pico's fixed 576/768/1024/1280/1536 breakpoints |
| `--peak-container-max` | `<length>` | `1450px` | 600–2000px | Single "max content width" slider that caps all breakpoints |
| `--peak-duration` | `<time>` | `200ms` | 0–600ms | |
| `--peak-easing` | unregistered | `ease-in-out` | menu | |

> `@property` caveat: `initial-value` must be computationally independent. `250` and `200ms` are
> fine; `var()` **and `rem`/`em` are not**, so the length inputs stay unregistered (§8.1). That is
> also why `--peak-brand` and the font stacks stay unregistered. The optional hues
> (`--peak-neutral-hue`, `--peak-secondary-hue`) are unregistered for a different reason: unset,
> they make `--_peak-neutral-origin` / `--_peak-secondary-origin` invalid, so the `var()` fallback
> (brand hue, tinted neutral ramp) applies. A registered input would always have a value.

### 1.3 Semantic tokens

Derived colors use relative color syntax. Relative color from a `light-dark()` origin resolves per
scheme in Chromium **(verified: `oklch(from light-dark(red, blue) l c h)` gives red in light and
blue in dark)**. Re-check this in Safari 18+ and Firefox 128+ before publishing the browser floor.

```css
/* Brand: picker hue/chroma, lightness pinned per scheme for predictable contrast */
--peak-primary: light-dark(
  oklch(from var(--peak-brand) 0.54 c h),
  oklch(from var(--peak-brand) 0.70 c h)
);
--peak-primary-hover: light-dark(                     /* TEXT hover: away from the background */
  oklch(from var(--peak-primary) calc(l - 0.07) c h),
  oklch(from var(--peak-primary) calc(l + 0.07) c h)
);
--peak-primary-hover-bg: oklch(from var(--peak-primary) calc(l - 0.06) c h);   /* button hover */
--peak-primary-focus: var(--peak-primary);            /* OPAQUE: keep Blades' WCAG 1.4.11 fix */
--peak-primary-subtle: oklch(from var(--peak-primary) l c h / 0.2);   /* selection, tints */
--peak-primary-underline: oklch(from var(--peak-primary) l c h / 0.5);
--peak-on-primary: light-dark(oklch(0.99 0 0), oklch(0.15 0 0));
```

Renames from the current `tokens.css`: `--peak-card-bg` → `--peak-surface` and
`--peak-primary-inverse` → `--peak-on-primary`. The old names were aliases until 1.11 and are gone since 2.0.0.

Neutrals keep today's formulas: `oklch(L var(--peak-neutral-chroma) var(--peak-hue))` inside
`light-dark()`. Add:

| Token | Light L | Dark L |
|---|---|---|
| `--peak-bg` | 99% | 17% |
| `--peak-surface` (card) | 100% | 21% |
| `--peak-surface-raised` (dropdown, popover) | 100% | 23% |
| `--peak-surface-sunken` (code, inputs) | 97.5% | 19% |
| `--peak-text` | 24% | 91% |
| `--peak-heading` | 20% | 95% |
| `--peak-muted` | 48% | 68% |
| `--peak-border` | 88% | 30% |
| `--peak-border-strong` (form borders) | 82% | 36% |
| `--peak-secondary` | 50% / 4× neutral chroma | 72% |
| `--peak-contrast` | 18% | 94% |

**Status colors.** For each `s` in `success | warning | danger | info`:

```css
--peak-danger: light-dark(
  oklch(0.52 var(--peak-status-chroma) var(--peak-danger-hue)),
  oklch(0.72 var(--peak-status-chroma) var(--peak-danger-hue))
);
--peak-danger-hover:  light-dark(oklch(from var(--peak-danger) calc(l - 0.06) c h),
                                 oklch(from var(--peak-danger) calc(l + 0.06) c h));
--peak-danger-subtle: light-dark(oklch(from var(--peak-danger) 0.96 calc(c * 0.25) h),
                                 oklch(from var(--peak-danger) 0.26 calc(c * 0.35) h));
--peak-danger-border: oklch(from var(--peak-danger) l c h / 0.55);
--peak-on-danger:     light-dark(oklch(0.99 0 0), oklch(0.15 0 0));
```

Warning is the exception. Amber at L≈0.52 reads as brown, so use L≈0.75 / 0.80 and a **dark**
`--peak-on-warning` in both schemes.

**Typography scale** (read-only, derived from the ratio):
`--peak-h6: 1rem; --peak-h5: calc(1rem * var(--peak-type-ratio)); … --peak-h1: calc(1rem * pow(var(--peak-type-ratio), 5))`.
With ratio 1.15 this gives h1 2.01, h2 1.75, h3 1.52, h4 1.32, h5 1.15 and h6 1rem, close to
Pico's 2 / 1.75 / 1.5 / 1.25 / 1.125 / 1. Lightning CSS leaves `pow(var(…))` alone **(verified)**.

**Spacing scale** (read-only): `--peak-space-3xs … --peak-space-3xl` as
`calc(var(--peak-spacing) * {0.25, 0.5, 0.75, 1, 1.5, 2, 3})`.

**Root font size.** `clamp(var(--peak-font-size-min), 0.875rem + 0.5vw, var(--peak-font-size-max))`
reproduces Blades' stepped ramp (17 / 18 / 19 / 20 / 21px at 576 / 768 / 1024 / 1280 / 1536px).
Because it has a `rem` term it still scales with the user's font-size preference (WCAG 1.4.4).

### 1.4 Bridge: `--pico-*` mapping

Everything goes in `@layer peak`. Rows marked *(element)* must be written on that element's
selector, because Blades sets them per element and a `:root` value would be overridden there.

| Pico variable(s) | ← Peak |
|---|---|
| `--pico-background-color` | `--peak-bg` |
| `--pico-color` | `--peak-text` |
| `--pico-muted-color` | `--peak-muted` |
| `--pico-muted-border-color`, `--pico-table-border-color`, `--pico-blockquote-border-color` | `--peak-border` |
| `--pico-text-selection-color` | `--peak-primary-subtle` |
| `--pico-primary` | `--peak-primary` |
| `--pico-primary-background`, `--pico-primary-border` | `--peak-primary` |
| `--pico-primary-underline` | `--peak-primary-underline` |
| `--pico-primary-hover`, `--pico-primary-hover-underline` | `--peak-primary-hover` |
| `--pico-primary-hover-background`, `--pico-primary-hover-border` | `--peak-primary-hover-bg` |
| `--pico-primary-focus` | `--peak-primary-focus` (opaque) |
| `--pico-primary-inverse` | `--peak-on-primary` |
| `--pico-secondary*` (same 9 keys) | `--peak-secondary` family (same derivations as primary) |
| `--pico-contrast*` (same 9 keys) | `--peak-contrast` family |
| `--pico-h1-color` … `--pico-h6-color` | `--peak-heading` for h1–h2, then `color-mix(in oklch, var(--peak-heading), var(--peak-muted) {15,30,45,60}%)` for h3–h6 |
| `--pico-card-background-color`, `--pico-card-sectioning-background-color` | `--peak-surface`, `--peak-surface-sunken` |
| `--pico-card-border-color` | `--peak-border` |
| `--pico-dropdown-background-color` / `-border-color` / `-hover-background-color` / `-color` | `--peak-surface-raised` / `--peak-border` / `--peak-primary-subtle` / `--peak-text` |
| `--pico-code-background-color`, `--pico-code-color` | `--peak-surface-sunken`, `--peak-muted` |
| `--pico-form-element-background-color`, `-active-background-color` | `--peak-surface-sunken`, `--peak-surface` |
| `--pico-form-element-border-color` | `--peak-border-strong` |
| `--pico-form-element-color`, `-placeholder-color` | `--peak-text`, `--peak-muted` |
| `--pico-form-element-selected-background-color` | `--peak-primary-subtle` |
| `--pico-form-element-invalid-border-color` / `-invalid-active-border-color` / `-invalid-focus-color` | `--peak-danger` / `--peak-danger-hover` / `--peak-danger` |
| `--pico-form-element-valid-*` (same 3) | `--peak-success` family |
| `--pico-del-color`, `--pico-ins-color` | `--peak-danger`, `--peak-success` |
| `--pico-mark-background-color`, `--pico-mark-color` | `--peak-warning-subtle`, `--peak-text` |
| `--pico-switch-checked-background-color`, `--pico-range-thumb-active-color`, `--pico-progress-color` | `--peak-primary` |
| `--pico-tooltip-background-color`, `--pico-tooltip-color` | `--peak-contrast`, `--peak-bg` |
| `--pico-modal-overlay-background-color` | `oklch(from var(--peak-bg) l c h / 0.75)` |
| `--pico-border-radius` / `--pico-border-width` / `--pico-outline-width` | `--peak-radius` / `--peak-border-width` / `--peak-outline-width` |
| `--pico-spacing` (also drives block spacing and grid gaps) | `--peak-spacing` |
| `--pico-typography-spacing-vertical` | `calc(1rem * var(--peak-density))` |
| `--pico-form-element-spacing-vertical` / `-horizontal` | `calc(0.75rem * d)` / `calc(1rem * d)` |
| `--pico-nav-element-spacing-*`, `--pico-nav-link-spacing-*` | ×`--peak-density` |
| `--pico-font-family` | `--peak-font-family` |
| `--pico-font-size` (`:root`) | the clamp() above. This replaces Blades' media-query steps, which is intended. |
| `--pico-line-height`, `--pico-font-weight` (`:root`) | `--peak-line-height`, `--peak-font-weight` |
| *(element)* `h1…h6 { --pico-font-size; --pico-line-height; --pico-font-weight; --pico-font-family }` | `--peak-h1…h6`, `--peak-heading-line-height`, `--peak-heading-font-weight`, `--peak-font-family-heading` |
| `--pico-transition` | `var(--peak-duration) var(--peak-easing)` |

**Containers.** Blades hard-codes `.container { max-width: 510px … }` per breakpoint; there is no
variable. Peak redeclares the same five media queries:
`.container { max-width: min(var(--peak-container-md), var(--peak-container-max)); }`.
Breakpoints themselves can't come from `var()`, because media queries don't accept it. Either
document them as fixed or centralize them with `@custom-media` and the CLI's `--custom-media` flag,
which exists in this Lightning CSS version.

**Not mappable:** `--pico-icon-valid`, `--pico-icon-invalid` and `--pico-icon-chevron` are SVG
data URIs with hard-coded strokes, and `var()` can't reach inside `url()`. Either keep Blades'
contrast-checked defaults, or replace them with `mask-image` + `background-color: var(--peak-…)`
in a later phase.

### 1.5 Theme switching

Delete Peak's `color-scheme` declarations and its duplicated `[data-theme]` rules. Blades already
sets `color-scheme: light` on the root, `dark` under `@media only screen and (prefers-color-scheme: dark)`,
and handles `[data-theme]`. Peak's `:root { color-scheme: light dark }` overrides Blades' `only screen`
gate, so print can follow a dark preference (see bug B7). A theme switch emits
`data-theme="light|dark"` on `<html>`, or on a wrapper for per-section themes. That works
once §1.1 rule 4 is in place.

---

## 2. `src/popover-anchor.css`

### 2.1 Gating strategy

- **Use positive `@supports` for enhancements**, and `@supports not` only for fallback-specific fixes.
  The fallback should be "Blades as-is" wherever possible.
- **Gate on the exact properties you use.** `anchor-name` alone isn't enough: Chrome 125–128 shipped
  `anchor-name` with the old `inset-area` / `position-try-options` names. A browser there passes
  `@supports (anchor-name: --a)` but ignores `position-area`. Use:
  ```css
  @supports (anchor-name: --a) and (position-area: block-end) and (position-try-fallbacks: flip-block) { … }
  @supports not ((anchor-name: --a) and (position-area: block-end)) { /* fallback */ }
  ```
- **Gate anything that reuses one anchor name on `anchor-scope`**:
  `@supports (anchor-scope: --a)`. Without `anchor-scope`, every element with
  `anchor-name: --peak-trigger` competes, and **every popover anchors to the last one in the
  document**. That is the most likely real-world bug.
- Lightning CSS keeps `@supports not (anchor-name: --a)`, `anchor()`, `anchor-size()`,
  `anchor-scope`, `position-anchor`, `position-area` and `position-try-fallbacks` intact
  **(verified)**.

### 2.2 Dropdown menus: `:is(ul, menu)[popover]`

Markup contract (unchanged from Blades):
```html
<button popovertarget="m1">Actions</button>
<ul id="m1" popover>…</ul>
```

Peak layers these on top of Blades:

1. **Logical placement.** Use `position-area: block-end span-inline-end` instead of Blades'
   `bottom span-right` plus a `:dir(rtl)` override. Logical keywords follow direction by themselves,
   which also removes the `:dir()` downlevel problem (bug B1).
2. **Better fallbacks.** `position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline`.
   The comma list is three separate tries; the last one is the diagonal corner case Blades misses.
3. **Size to the trigger and the viewport.** `min-inline-size: anchor-size(inline)`,
   `max-block-size: calc(100dvh - 2 * var(--peak-spacing))`, `overflow-y: auto`.
4. **Hide when the trigger scrolls away.** `position-visibility: anchor-visible` (renamed from `anchors-visible`, B33).
5. **Explicit scoped anchor as a backup to the implicit one**, inside `@supports (anchor-scope: --a)`:
   ```css
   :where(li, [data-peak-anchor]):has(> [popovertarget]) { anchor-scope: --peak-trigger; }
   :where(li, [data-peak-anchor]) > [popovertarget]      { anchor-name: --peak-trigger; }
   :where(li, [data-peak-anchor]) > [popover]            { position-anchor: --peak-trigger; }
   ```
   This covers popovers opened by `showPopover()` without `{ source }`, and engines that don't
   create an implicit anchor from `popovertarget`. Verify implicit-anchor support per engine; don't
   assume it.
6. **Open-state affordance on the trigger:**
   `[popovertarget]:has(+ :popover-open)` rotates a chevron and sets `--pico-…-background`.
7. **Specificity inside the layer.** Blades' `nav :is(ul,menu)[popover]:not(.does-not-exist)` hack
   doesn't matter to Peak, because the later layer wins. Inside `@layer peak`, though, source order
   matters: keep the base rule, then `@supports` blocks, then `@starting-style`.

Fallback (`@supports not …`): keep Blades' centered popover, and add
`max-inline-size: min(24rem, 100vw - 2 * var(--peak-spacing))` and a light `::backdrop`, so a
centered menu reads as modal-ish rather than lost. On `(pointer: coarse)`, optionally show it as a
bottom sheet (`inset: auto 0 0; margin-inline: auto`).

### 2.3 Legacy `<details class="dropdown">`, backward compatible

- **The default is untouched.** Peak must not set `anchor-name` on bare `summary`. Peak's
  `[popover]` selectors can't match it, because there's no `popover` attribute. It still gets
  Peak's colors through the `--pico-dropdown-*` bridge.
- **Opt-in enhancement** with `details.dropdown[data-peak-anchor]`, inside
  `@supports (anchor-scope: --a) and (position-area: block-end)`:
  ```css
  details.dropdown[data-peak-anchor]                  { anchor-scope: --peak-dd; }
  details.dropdown[data-peak-anchor] > summary        { anchor-name: --peak-dd; }
  details.dropdown[data-peak-anchor] > summary + ul   {
    position: fixed;            /* see below */
    position-anchor: --peak-dd;
    inset: auto; margin: 0;
    position-area: block-end span-inline-end;
    position-try-fallbacks: flip-block, flip-inline;
  }
  ```
  `position: fixed` is needed. With Pico's `position: absolute`, the containing block is the tiny
  `details` box, so position-area and the flip overflow test are measured against it instead of the
  viewport.
- **Known limit:** any ancestor with `transform`, `filter`, `backdrop-filter`, `contain` or
  `will-change: transform` becomes the containing block for `fixed`. Stacks stacks often have one,
  for animations or parallax. That's why this is opt-in. The real fix is to migrate the markup to
  `popover`.

### 2.4 Tooltips: `[data-tooltip]`

**Constraint:** tooltip content is `::before` / `::after` generated from `attr(data-tooltip)`.
CSS can't give a pseudo-element the `popover` attribute, so `[data-tooltip]` can't enter the top
layer. Its upgrade is anchor positioning, not popover. Native popover tooltips need new markup.

**A. Anchored pseudo-element tooltips** (default-on inside `@supports (anchor-scope: --a) and (position-area: block-start)`):
```css
[data-tooltip] { anchor-scope: --peak-tip; anchor-name: --peak-tip; }
[data-tooltip]::before {
  position: fixed;                       /* viewport CB: flip against the viewport, escape overflow clipping */
  position-anchor: --peak-tip;
  inset: auto; left: auto; bottom: auto; transform: none;   /* neutralize Pico's physical offsets */
  margin: 0.25rem;
  position-area: block-start;            /* data-placement=bottom/left/right → block-end/inline-start/inline-end */
  position-try-fallbacks: flip-block;    /* flip-inline for left/right */
  max-inline-size: min(20rem, 100vw - 2rem);
  white-space: normal;
}
[data-tooltip]::after { content: none; } /* caret: see below */
```
Notes for implementing this:
- Pico's hover animation (`tooltip-slide`, `tooltip-caret-slide`) animates `transform` with
  `translate(-50%, …)`. That fights `position-area`. In the anchored block, replace it with a
  Peak keyframe that animates `opacity` and `translate` only.
- **Caret:** `::after` is a second positioned box that flips independently of the bubble, so it
  can point the wrong way. Drop it in anchored mode, or style it only when
  `@container anchored(fallback: flip-block)` is supported. Spike that query before relying on it.
- Spike first: confirm that `::before` can anchor to its originating element in Chromium and
  Safari 26. It should work, because the host is not the containing block once the pseudo is
  `position: fixed`. Add a Playwright fixture that checks the rect.
- Without `anchor-scope`, leave Blades' tooltips completely alone.

**B. Native popover tooltips** (new, opt-in, Chromium-first):
```html
<button interestfor="tip-1">Save</button>
<span id="tip-1" popover="hint" role="tooltip">Saves the draft</span>
```
Style `[popover="hint"], [role="tooltip"][popover]` with the tooltip tokens. Anchor with the
implicit anchor plus `position-area: block-start; position-try-fallbacks: flip-block`. Be honest
in the docs: hover-to-open with zero JS needs `interestfor`, which is Chromium-only as of writing.
Elsewhere the popover only opens via `popovertarget`, which means click. An unknown `popover`
value is treated as `manual`.

### 2.5 Generic `[popover]`

`<div popover>` (as in `index.html`) gets no Blades styling. Peak themes
`[popover]:not(:is(ul, menu, [popover="hint"]))` as a raised surface: `--peak-surface-raised`,
`--peak-border`, `--peak-radius`, padding `--peak-space-s`. It is **not** anchored by default,
because generic popovers are often meant to be centered. Opt in with `[data-peak-anchor]` on the
popover.

### 2.6 Test fixtures (add to `index.html` or `test/fixtures/`)

- Menu near the right edge (flip-inline), near the bottom (flip-block), and in the corner (both).
- Menu inside `nav`, inside `overflow: hidden`, inside a `transform`ed parent, and under `dir="rtl"`.
- Two menus side by side, which catches anchor-name collisions.
- Legacy `details.dropdown`, with and without `data-peak-anchor`.
- Tooltips in all four placements, at the viewport edges, with long text.

---

## 3. `src/starting-style.css`

### 3.1 Rules that apply to the whole file

1. **Write `allow-discrete` per item inside the `transition` shorthand. Never use the
   `transition-behavior` longhand.** Lightning CSS reorders `transition-behavior` *before* the
   shorthand, and the shorthand then resets it **(verified: the source computes
   `allow-discrete`; the Lightning CSS output computes `normal, normal` in Chromium)**. This happens
   with and without `--minify` and targets, and exit transitions silently stop working. Blades'
   style (`display var(--pico-transition) allow-discrete`) survives intact **(verified)**.
2. Put **`@starting-style` blocks after** the rules they modify. They add no specificity, so
   source order decides.
3. **Layer trap.** `@starting-style` rules cascade like normal rules. A Peak rule in the later layer,
   such as `:is(ul,menu)[popover]:popover-open { opacity: 1 }`, beats Blades' `@starting-style`
   in the earlier layer, and Blades menus stop fading in. **Any property Peak sets on an open state
   needs its own Peak `@starting-style` for that property.**
4. Prefer top-level `@starting-style { selector {…} }` over nesting `@starting-style` inside rules.
   That avoids depending on how Lightning CSS flattens nesting if targets ever broaden.
5. Reuse the **same properties Blades animates**: `opacity`, and `transform` on `dialog > article`.
   Overriding them is then clean. Using `scale` while Blades uses `transform: scale()` would
   compound to 0.96 × 0.96.

### 3.2 `<dialog>`: entry and exit

```css
dialog {
  opacity: 0;                                     /* closed state */
  transition:
    opacity var(--pico-transition),
    overlay var(--pico-transition) allow-discrete,
    display var(--pico-transition) allow-discrete;
}
dialog[open] { opacity: 1; }
dialog > article { transform: scale(var(--peak-dialog-scale, 0.96)); transition: transform var(--pico-transition); }
dialog[open] > article { transform: none; }
@starting-style {
  dialog:modal { opacity: 0; }                    /* entry for showModal() only */
  dialog:modal > article { transform: scale(var(--peak-dialog-scale, 0.96)); }
}

dialog::backdrop {
  background-color: transparent;
  transition:
    background-color var(--pico-transition),
    backdrop-filter var(--pico-transition),
    overlay var(--pico-transition) allow-discrete,
    display var(--pico-transition) allow-discrete;
}
dialog:modal::backdrop { background-color: var(--pico-modal-overlay-background-color); }
@starting-style { dialog:modal::backdrop { background-color: transparent; } }
```

Things to handle:
- **Why the transition lives on `dialog`, not `dialog:modal`:** `:modal` stops matching the moment
  `close()` runs. If transitions are only declared there, the exit has none. Blades' entry-only
  behavior comes from exactly this.
- **Why entry uses `:modal` and not `[open]`:** `@starting-style` also applies on the first style
  pass at page load, so `dialog[open]` in the markup would fade in on load. Blades deliberately
  doesn't animate those dialogs either.
- **Pico paints the overlay on the dialog element itself.** It is full-viewport with
  `--pico-modal-overlay-background-color`. So for classic dialogs, fading the dialog fades the
  overlay. Only Blades' `dialog:modal[closedby]` uses `::backdrop`; the backdrop rules above give it
  an exit as well.
- **`overlay` is Chromium-only.** In Safari and Firefox, the exit runs outside the top layer. Pico's
  `position: fixed; z-index: 999` keeps it on top in practice. Document it as "exit may be instant
  or unlayered in non-Chromium browsers".
- **Pico modal JS compatibility:** the `.modal-is-opening` / `.modal-is-closing` keyframes would
  double-animate with these transitions. Add
  `:root:is(.modal-is-opening, .modal-is-closing) :is(dialog, dialog > article, dialog::backdrop) { transition: none; }`.

### 3.3 `[popover]`: entry and exit

```css
[popover] {
  opacity: 0;
  transition:
    opacity var(--pico-transition),
    overlay var(--pico-transition) allow-discrete,
    display var(--pico-transition) allow-discrete;
}
[popover]:popover-open { opacity: 1; }
@starting-style { [popover]:popover-open { opacity: 0; } }   /* covers Blades' ul/menu too (rule 3.1.3) */

@media (prefers-reduced-motion: no-preference) {
  [popover]           { translate: 0 calc(var(--peak-popover-offset, 0.25rem) * -1); }
  [popover]:popover-open { translate: none; }
  @starting-style { [popover]:popover-open { translate: 0 calc(var(--peak-popover-offset, 0.25rem) * -1); } }
}
[popover="hint"] { --pico-transition: calc(var(--peak-duration) * 0.6) var(--peak-easing); }
```

- Slide direction: after a `flip-block`, a downward slide looks wrong. Keep the slide subtle, or
  make it opacity-only. Make it direction-aware only where `@container anchored(fallback: flip-block)`
  is supported.

### 3.4 Reduced motion

- **Blades already wins this, and Peak can't override it.** Blades' reduced-motion rule is
  `!important`. For `!important` declarations, **earlier layers beat later layers**, so nothing in
  `@layer peak` can soften it, not even `!important`. All Peak transitions are already 0s under
  `reduce`. Discrete `display` / `overlay` flips still work at 0s. The only escape hatch is Blades'
  `.unreduce-motion` class.
- **Gap Peak must fill:** Blades' selector is `*`, `::before` and `::after`. It does **not** match
  `::backdrop`. Add
  `@media (prefers-reduced-motion: reduce) { dialog::backdrop, [popover]::backdrop { transition: none; } }`.
- Put movement (translate and scale) under `prefers-reduced-motion: no-preference` so the start
  frame is never a transformed state, and set `--peak-duration: 0s` under `reduce` so any JS that
  reads it agrees.

### 3.5 Out of scope / later

`details::details-content` with `interpolate-size: allow-keywords` for animated accordions
(Chromium-only at the time of writing).

---

## 4. Lightning CSS: configuration and caveats

### 4.1 The current targets break modern behavior (verified)

`--targets '>= 0.5%'` pulls in browsers without `light-dark()`, so Lightning CSS rewrites **every**
`light-dark()` into its `--lightningcss-light` / `--lightningcss-dark` space-toggle polyfill.
`dist/peak.css` has 0 native `light-dark(` and 182 toggle variables.

Consequences, all reproduced in Chromium:

| Symptom | Current build | Modern-targets build |
|---|---|---|
| `color: var(--peak-text)` inside `<section data-theme="dark">` on a light page | `oklch(0.24 …)`: **dark text on dark** | `oklch(0.91 …)` ✓ |
| `color: var(--peak-text)` inside a user's `.x { color-scheme: dark }` (e.g. a Stacks section) | `oklch(0.24 …)` ✗ | `oklch(0.91 …)` ✓ |
| `:dir(rtl)` in Blades' popover rule | rewritten to a 19-language `:lang()` list, which breaks `dir="rtl"` pages without one of those `lang`s | kept as `:dir(rtl)` ✓ |
| Output size | 153 KB | ~99 KB |

The cause is that the polyfill resolves the light/dark choice where a custom property is
**declared** (`:root`), not where it's used. It also only toggles on `color-scheme` declarations
that Lightning CSS itself compiled, so it never sees CSS written by Stacks or by users.

### 4.2 Recommended configuration

```jsonc
// package.json
"browserslist": ["chrome >= 123", "edge >= 123", "firefox >= 128", "safari >= 18", "ios_saf >= 18"],
"scripts": {
  "build:css": "lightningcss --bundle --browserslist src/peak.css -o dist/peak.css",
  "build:min": "lightningcss --bundle --minify --browserslist src/peak.css -o dist/peak.min.css",
  "build": "npm run build:css && npm run build:min",
  "prepublishOnly": "npm run build"
}
```
- `--browserslist` reads the `browserslist` field **(verified: with that field, the output keeps
  `light-dark()` and `:dir()`)**.
- The floor is set by `light-dark()` (Chrome 123, Firefox 120, Safari 17.5) and by relative color
  channel math (Firefox 128, Safari 18). Anchor positioning, `@starting-style` and `overlay` are
  progressive enhancements behind `@supports`, so they don't raise the floor.
- Drop `--nesting`. It's a hidden no-op in this CLI version (it isn't in `--help`).
- The **CLI has no `--watch`** **(verified: `npm run watch` exits 2, "Found argument '--watch'
  which wasn't expected")**. Use `node --watch-path=src` with a build script, `chokidar-cli`, or
  the JS API.
- If a broad-compat build is ever needed, publish it as a **separate** `peak.compat.css`, and
  document that nested themes and author `color-scheme` don't work in it. The CLI can't exclude
  single features. The JS API (`lightningcss` package: `bundle({ targets, exclude: Features.LightDark })`)
  can; check the exact `Features` flag names against the installed version.

### 4.3 Feature-by-feature behavior (verified with this CLI)

| Syntax | Behavior | Guidance |
|---|---|---|
| `light-dark()` | Polyfilled when any target lacks support | Modern targets only (4.2) |
| `oklch(from var(--x) …)` | Passed through untouched; it can't be resolved at build time | Fine. No fallback is generated, so engines without relative color get an invalid value, so keep those engines out of the targets. |
| `oklch(from #hex …)` (static origin) | **Computed to a static color at build time** | Harmless, but don't expect it to stay dynamic. Always use a `var()` origin for themeable tokens. |
| `oklch()` literals | With broad targets, rewritten to hex plus a `@supports (color: lab())` override (with float noise such as `lab(98.84% .0000298 …)`) | Modern targets keep `oklch` |
| `anchor-name`, `position-anchor`, `position-area`, `position-try-fallbacks`, `anchor-scope`, `anchor()`, `anchor-size()` | Passed through. Declarations may be **reordered** (`inset`, `position` moved). | Don't mix `inset` shorthands with `top: anchor()` longhands in one rule where order matters; split them into separate rules. |
| `@supports not (anchor-name: --a)` | Preserved | — |
| `transition-behavior: allow-discrete` | **Reordered before the `transition` shorthand, so it's lost** | Write `allow-discrete` inside the shorthand (§3.1) |
| `@starting-style`, `overlay`, `:popover-open` | Preserved | — |
| `:dir()` | Rewritten to `:lang()` lists with broad targets | Modern targets, or logical `position-area` keywords |
| `@property`, `pow()` with `var()` | Preserved | — |
| `@layer blades, peak;` statement | **Dropped** from the output. Order still holds because `@layer blades {…}` appears first. | Keep `blades` imported first. Don't add a layered import above it. |

### 4.4 Bundling

- The CLI bundler only resolves relative paths, which is why `../node_modules/@sveti/blades/css/blades.css`
  is used. That path breaks under pnpm or hoisted workspaces. If that ever matters, switch to the
  JS API with a `resolver`.
- `css/blades.css` is the full bundle, including float-label and the standalone kit. If size
  matters, import the modular files Blades exports (each wrapped in `@layer blades`). Upstream
  files stay untouched either way.

---

## 5. Current repository: issues found

| # | Severity | Issue | Evidence | Fix (section) |
|---|---|---|---|---|
| B1 | **High** | Broad targets polyfill `light-dark()`. Nested `[data-theme="dark"]` and author `color-scheme: dark` show dark-on-dark text for Peak tokens. `:dir(rtl)` becomes a `:lang()` list. Output is +55% bigger. | Chromium probe and grep counts (§4.1) | §4.2 |
| B2 | **High** | `npm run watch` is broken: `--watch` isn't a CLI flag. It also had no targets, so dev output would differ from prod. | exit 2 | §4.2 |
| B3 | **High** | Peak bridges `--pico-*` only on `:root`, but Blades redeclares them on every `[data-theme]` element, so nested themed sections revert to Pico blue. Setting `--peak-hue` on a descendant has no effect. | Nested text = `rgb(194,199,208)` (Pico `#c2c7d0`). The button inside the `--peak-hue: 30` section is unchanged. | §1.1 rule 4 |
| B4 | Medium | The bridge is incomplete, so Pico colors leak: link underline, text selection, h1–h6 colors, secondary, contrast, form, dropdown, code, mark, valid/invalid. | Link underline `rgba(1,114,173,.5)`, h1 `rgb(45,49,56)` with a hue-250 theme | §1.4 |
| B5 | Medium | Accessibility regression: `--peak-primary-focus` is 25% alpha. Blades made focus rings opaque on purpose for WCAG 1.4.11 (comment in `_variables.css`). | `tokens.css:39` | §1.3 |
| B6 | Medium | One `--peak-primary-hover` is used for both text and background hover. In dark mode it makes link text darker, which lowers contrast on the dark background. | `tokens.css:38,49-51` | §1.3 |
| B7 | Low | `:root { color-scheme: light dark }` overrides Blades' `@media only screen` dark gate, so print may use the dark palette. The `[data-theme]` rules duplicate Blades. | `tokens.css:2,58-65` | §1.5 (needs a print check to confirm) |
| B8 | Low | `files: ["dist"]`, but `dist/` is gitignored and there is no `prepublishOnly`, so `npm publish` from a clean checkout ships no CSS. | `package.json`, `.gitignore:83` | §4.2 |
| B9 | Low | `--nesting` is a hidden no-op flag. | Not in `--help` | §4.2 |
| B10 | Low | `allowScripts` pins `lightningcss-cli@1.33.0` while the range is `^1.29.0`, so it will drift silently on update. npm 10 ignores it anyway (install scripts ran). | `package.json:29` | Remove, or match whatever tool consumes it |
| B11 | Low | `@layer blades, peak;` is dropped from the output; it's harmless today but fragile. | grep `dist/peak.css` | §4.3 |
| B12 | Info | `index.html` uses the absolute `/dist/peak.css`, so it only works via `npm run serve`. There are no fixtures for dropdowns, tooltips or dialogs, and the sample `<div popover>` is unstyled. | — | §2.5, §2.6 |
| B13 | Info | `src/popover-anchor.css` and `src/starting-style.css` are empty. `README.md` is a single heading. | — | This plan |
| B17 | High | With `closedby` on a dialog, Blades' modern modal makes the dialog itself a centered, fit-content box (at most 700px wide), so `.peak-drawer` opened as a small centered card and `.peak-wide`/`.peak-full` kept the narrow box. The tests opened dialogs without `closedby`. | Found while building the docs (22 Nov 2026) | **Fixed:** `src/components/dialog.css` gives those dialogs their box back under `:modal[closedby]`; `test/patterns.test.mjs` covers both forms |
| B18 | Medium | An `<img>` with `width`/`height` attributes at the top of a card kept the attribute's height while Peak widened it to the card edges: letterboxed, with empty bands. Pico only sets `height: auto` on images without the attribute. | Found while building the docs (22 Nov 2026) | **Fixed:** `block-size: auto` on the bleeding image; `test/layout.test.mjs` checks the aspect ratio |
| B19 | Medium | The header's `surface` and `bordered` nav styles never drew their bottom rule: the background's spread shadow covered the rule's shadow on every side. The test only checked that a shadow was set. | Found while building the docs (22 Nov 2026) | **Fixed:** both shadows are shifted up by their spread, so the rule shows below the header; `test/stacks.test.mjs` samples the pixels |
| B20 | Medium | A site title with a logo was out of line: the logo made the title an inline-flex box whose baseline is the image's bottom edge, so the subtitle and links sat low. On phones Pico's `img { max-width: 100% }` let the logo shrink to nothing in the flex row, and the title text slid under the subtitle (the Stacks theme writes the same markup). | Found on the published docs (22 Nov 2026) | **Fixed:** `src/site.css` centers the title's item and keeps the logo and title from shrinking; `test/patterns.test.mjs` checks alignment at 1280px and 360px |
| B21 | Medium | A long badge label ran out of a narrow card: `.peak-badge` had `white-space: nowrap` and a 999px radius. | Found in a Stacks 6 preview by the theme's stack probe (23 Nov 2026) | **Fixed:** the label wraps inside its container (`max-inline-size: 100%`, `overflow-wrap: anywhere`), with a radius of half a line plus the padding: a pill on one line, round corners when wrapped. `test/layout.test.mjs` checks a badge in a 12rem card |
| B22 | Medium | Cards in `.peak-grid` and `.peak-switcher` didn't line up: the equal-height and pinned-footer rules covered only `.peak-grid-auto` and `.grid`, so a card kept its bottom margin inside the cell and its footer floated. | Found while building the Stacks theme's Grid stack (23 Nov 2026) | **Fixed:** the card rules cover every Peak grid; in a switcher without `flex: 1`, which would reset the switcher's flex-basis. `test/layout.test.mjs` checks both |
| B23 | Low | A `<div class="peak-cluster">` had no space below it, unlike a `<p class="peak-cluster">`: the next block touched the row of buttons (a Stacks Row stack writes a `div`). | Seen in a Stacks 6 preview (23 Nov 2026) | **Fixed:** `:where(.peak-cluster)` gets the typography spacing below; zero specificity, so grid and cluster children still reset it |
| B24 | Medium | An `<img width height>` (the markup that reserves an image's space while it loads) kept its full width and ran off a phone screen. Blades makes only images without a `height` attribute fluid. | Found while building the example pages (23 Nov 2026) | **Fixed:** `src/typography.css` makes `img[width][height]` fluid with `:where()` (a height alone stays a fixed icon); `test/typography.test.mjs` |
| B25 | Medium | A stacked `.peak-switcher` item was as wide as its widest content (a code line, an image), so the page scrolled sideways on phones. | Example pages (23 Nov 2026) | **Fixed:** `min-inline-size: 0` on switcher items; `test/layout.test.mjs` |
| B26 | Medium | On a `.peak-band.primary` or `.contrast`, headings, `.peak-lead`, eyebrows and links kept the page's colors: dark or primary on the fill. The docs worked around it with an inline style. | Example pages (23 Nov 2026) | **Fixed:** the filled band sets the heading, muted, primary and focus colors to its text color; `test/layout.test.mjs` checks colors and contrast in both schemes |
| B27 | Medium | The full-width backgrounds of `.peak-band` and the header's `surface`/`bordered` styles were spread shadows trimmed by `clip-path`, which also clipped every descendant: a `<details>` dropdown in the header was cut off at its bottom edge. | Example pages (23 Nov 2026) | **Fixed:** a `border-image` with an outset (ink overflow: no scrollbar, no clipping); off in forced colors and print. Lightning CSS compiles `border-image: none` to an empty declaration, so the overrides use `border-image-source`. `test/patterns.test.mjs` samples the header pixels again (the B19 test was gone) and both tests click a dropdown below the edge |
| B28 | Low | Below the mobile menu's breakpoint, the menu toggle sat at the top of the bar, not centered with the title: Blades' nav row doesn't center its items. | Example pages; open point of step 1 (23 Nov 2026) | **Fixed:** `align-self: center` on `.site-menu`; `test/patterns.test.mjs` adds the first mobile menu test |
| B29 | Low | A `<button>` beside a field in `role="group"` wrapped its label onto two lines: Pico lets the 100%-wide field and the button shrink together (its own examples use `<input type="submit">`). | Example pages (23 Nov 2026) | **Fixed:** `src/forms.css` (new, `peak.base`): with a field in the group, buttons don't shrink; `test/patterns.test.mjs` |
| B30 | Medium | `.peak-visually-hidden` (absolute) at the end of a scrolling table, such as an "Actions" column header, sat at its own place far to the right, outside the scroll box, and the whole page scrolled sideways on phones. | Example pages: dashboard (23 Nov 2026) | **Fixed:** pinned to the inline start; `test/typography.test.mjs` |
| B31 | Low | A form's submit button in a dialog footer (`form="…"`) took a full line below the other buttons: Pico makes every `button[type="submit"]` full width. | Example pages: dashboard (23 Nov 2026) | **Fixed:** `src/components/dialog.css`; `test/patterns.test.mjs`. Documented with the pattern on the dialogs page |
| B32 | Medium | Since B21, a squeezed table column broke a one-word badge mid-word ("Pendi/ng"): `overflow-wrap: anywhere` also lowers the minimum width that table layout uses. | Example pages: dashboard (23 Nov 2026) | **Fixed:** `overflow-wrap: break-word`, which breaks only what can't fit; the B21 test still passes, `test/layout.test.mjs` adds the table case |
| B33 | Low | Chromium 158 logs a deprecation warning for `position-visibility: anchors-visible` (renamed `anchor-visible`). It's a warning, not an error, so the docs tests pass. | Console while testing the examples (23 Nov 2026) | **Fixed (1.3.0):** the singular only. Chromium warns wherever the plural appears, even inside an `@supports` block that doesn't apply, so the plural can't be a quiet fallback; engines that only know the plural (reportedly Safari before 27 and Firefox) keep an open menu shown when its trigger scrolls out of view, nothing worse. `test/anchor.test.mjs` checks the hiding and that no deprecation warning is logged |
| B34 | Medium | The footer was meant to be muted, but Pico gives `p` and `ul` their own `color: var(--pico-color)`, so the copyright line and the footer links were in the full text color. The current footer link took the link color: on an `<a>`, `--pico-color` is the primary color. | Example pages: blog (23 Nov 2026) | **Fixed:** `.site-footer` sets `--pico-color` to the muted color; the current link uses `--peak-text`. `test/patterns.test.mjs` |
| B35 | Medium | A `.peak-with-sidebar.sticky` aside stayed sticky after wrapping above the content on a phone, and slid over the text the whole way down. | Example pages: blog post (23 Nov 2026) | **Fixed:** the layout is a query container and the aside is sticky from 45rem, where the default aside stops wrapping (a container query can't read `--peak-sidebar-width`, as with the grid spans). `test/patterns.test.mjs` |
| B36 | Low | A grid of cards had no space below it (the cards drop their margins inside it), so pagination or the next heading touched the last row; the blog post needed `.peak-section` as a workaround. | Example pages: shop (23 Nov 2026) | **Fixed:** zero-specificity block spacing below `.peak-grid-auto`, `.peak-grid` and `.peak-switcher` unless they are the last child; `test/layout.test.mjs` |
| B37 | Medium | Tab labels never wrapped (`max-content` columns, `white-space: nowrap`), so labels too long for one line widened the tab grid and the panel that spans it past the page. The product example scrolled sideways by 28px at 390px on CI, where the font stack falls through to the wider DejaVu Sans (no Carlito for `Calibri`); locally it fit. | CI docs test, Chrome 159 on ubuntu-latest (24 Nov 2026) | **Fixed:** `auto` columns and `text-wrap: balance`, so labels wrap between words only when they must; no mid-word breaks, so tabs whose longest words don't fit side by side still overflow (accordion page notes the limit). `test/patterns.test.mjs` |
| B38 | Medium | Stacks 6 (beta 77) writes a Text stack's first paragraph as bare text and only the following ones as `<p>` (with a stray `,=""` attribute), and its CSS has `.stacks_in > p { margin-top: 0 }`: a one-paragraph Text stack had no space below it, and the second paragraph sat right under the first. | Seen in the Stacks theme's previews (24 Nov 2026) | **Worked around** in `src/stacks.css`: a Text stack that doesn't end in a block gets a paragraph's space below its `.out` (zero specificity, so layout resets win; not when last), and the first `<p>` carrying the stray `[\,]` attribute gets space above, so a real first `<p>` (Stacks 5, a fixed Stacks) is left alone. `test/layout.test.mjs` checks both. A Stacks bug: report it to YourHead |
| B39 | Low | A Text stack at the end of a callout or an accordion panel had a paragraph's margin added to the box's padding below it: those components trim their last child's margin, but under Stacks the last child is the stack's `.out` wrapper, and `.stacks_in`'s `overflow: hidden` keeps the inner `<p>`'s margin from collapsing through. | Building the Callout stack (26 Nov 2026) | **Fixed** in `src/stacks.css`: the trim reaches through the wrapper for the components that trim (callout, accordion panel, popover, site footer); `test/patterns.test.mjs` |
| B40 | Medium | An avatar group with `role="group"` (the docs' own example) was as wide as its container, which put the text beside it in a row onto the next line: Pico styles every `[role="group"]` as a field group (`width: 100%`, a margin). | Building the Stacks theme's M3 gate page (1 Dec 2026) | **Fixed:** `.peak-avatar-group` sets `inline-size: auto` and no margin; `test/patterns.test.mjs` |
| B41 | Low | 1.6.1's space below a `<div>` avatar group stayed inside a row: the margin had zero specificity to lose to the row's reset on its items, but that reset is in `peak.layout`, an earlier layer than the group's `peak.components`, and a later layer wins whatever the specificity. | Same | **Fixed:** the group's own rule resets the margin inside Peak's layouts; `test/patterns.test.mjs` |
| B42 | Low | In a grid row with a `figure` that has a caption (as peak-slider's gallery writes it), the other `.peak-lightbox-thumb` buttons were stretched to the row's height, and a button centres its content, so their images sat lower than the captioned one. | Building the Stacks theme's Gallery stack (9 Dec 2026) | **Fixed** in 1.8.1: `.peak-lightbox-thumb` has `align-self: start`; `test/slider.test.mjs` |
| B43 | Low | `.peak-visually-hidden` on an element with padding, a border or a margin (a button, card or band) left a visible, clickable box around its 1px: the class set the size but kept the box model. | Building the Stacks theme's *Show* select (Wave 5.2, 11 Dec 2026), which offers "Only for screen readers" on every stack | **Fixed** in 1.9.0-beta.2: no padding, border or margin; `test/visibility.test.mjs` |
| B44 | Medium | A table in a Stacks built-in stack (Markdown, HTML) inside `.peak-table` didn't scroll sideways and its `.sticky-header` didn't stick: Stacks' `.stacks_in` between them has `overflow: hidden`, which clipped the table and became the scroller the header stuck to. The table's margin also stayed inside the wrapper. | Building the Stacks theme's Table stack (Wave 5.7, 14 Dec 2026), which wraps a Markdown or HTML stack | **Fixed** in 1.9.0-beta.3: `src/stacks.css` lets that wrapper overflow and removes the table's margin; `test/tables.test.mjs` |
| B45 | Medium | A `.peak-counter` on a `.peak-icon` didn't show: the icon is a mask over its own box, and the mask clipped the counter with everything else outside the shape (the docs' bell had no counter). | Building the Stacks theme's Counter on the Icon stack (Wave 5.8, 15 Dec 2026) | **Fixed** in 1.9.0-beta.6: an icon with a counter draws its shape in `::before`; `test/content.test.mjs` |
| B46 | Low | A counter dot with a visually hidden label (as the docs showed it) wasn't `:empty`, so it was a full-size circle, not the small dot. | The same | **Fixed** in 1.9.0-beta.6: `.peak-counter.dot`; the docs' example uses it |
| B47 | Medium | `.peak-clamp` and `.peak-truncate` on an element around a Stacks 6 built-in Text stack did nothing: `.stacks_in`'s `overflow: hidden` made it a formatting context the line clamp doesn't reach into, and `text-overflow` applies only to a box's own lines. | The same (the Element stack's clamp option) | **Fixed** in 1.9.0-beta.6: `src/stacks.css`; `test/content.test.mjs` |
| B48 | Low | A banner's content in a block of its own (a `<div>` around the text, or Stacks' `.out > .stacks_in` wrappers around a Text stack) kept its last paragraph's margin, which pushed the text above the bar's middle and made the bar taller. | Building the Stacks theme's Banner stack (Wave 5.9, 16 Dec 2026) | **Fixed** in 1.9.0-beta.7: `banner.css` and `src/stacks.css`; `test/components19.test.mjs` |
| B49 | Low | The current step's description was bold with its title: `li[aria-current="step"]` set the weight on the whole item, and the description inherited it (the docs' `<small>` too). | Checking the Stacks theme's horizontal Steps in an export (Wave 5.9, 17 Dec 2026) | **Fixed** in 1.9.0-beta.8: the item's children other than `strong`/`b` take `--peak-font-weight`; `test/patterns.test.mjs` |
| B50 | Low | An `<i>` icon in a link of a popover menu (`ul[popover]`) or a mega menu (`.site-mega`) in the site nav had no space before the text: Pico makes those links `display: block`, which drops Blades' gap and floats the `<i>`; only `details` dropdowns had the margin. | Building the Stacks theme's mega menu (Wave 5.10, 17 Dec 2026) | **Fixed** in 1.9.0-beta.9: `src/site.css`; `test/navshell.test.mjs` |
| B51 | Medium | The sidebar toggle (`.site-sidebar-toggle`) and the menu's close button (`.site-menu-close`) turned white while hovered or focused: Peak gave them `color: var(--pico-color)`, which Pico sets to the primary inverse on every button, so the glyph vanished; a mouse click also left Pico's focus ring on the toggle. | Checking the Stacks theme's collapsible sidebar in an export (Wave 5.10, 17 Dec 2026) | **Fixed** in 1.9.0-beta.10: `--peak-text`, no ring outside `:focus-visible`; `test/navshell.test.mjs` |
| B52 | Medium | In the open mobile menu, an open `details` dropdown (opened in place) kept Pico's click-outside layer (`summary::before`, fixed over the screen), so the next tap on the menu's close button or on another link only closed the dropdown. In every mobile menu since 1.x, not only the menu kinds. | Checking the Stacks theme's drawer menu in an export (Wave 5.10, 17 Dec 2026) | **Fixed** in 1.9.0-beta.11: no layer inside the open menu; `test/navshell.test.mjs` |
| B53 | Low | A region marked `aria-busy="true"` around skeletons also showed Pico's spinner (its `::before`), a stray glyph above the placeholders; the docs' skeleton card had it too. | Revisiting the examples for 1.9 (dashboard, 18 Dec 2026) | **Fixed** in 1.9.2: no spinner in a busy region that holds a `.peak-skeleton` (`src/components/skeleton.css`); `test/content.test.mjs` |
| B54 | Low | In a collapsed sidebar (or `.peak-sidebar-nav.icons`), a `.peak-badge` after a link's text (a count) was left as a colored sliver beside the icon: the link's `font-size: 0` emptied it but kept its rem padding. | The same | **Fixed** in 1.9.2: the badge is visually hidden there and still read with the link (`src/nav.css`); `test/navshell.test.mjs` |
| B55 | Medium | On a filled band (`.peak-band.primary`/`.contrast`), over a backdrop or in a banner, outline buttons kept their own color: a `.secondary.outline` one was dim on the fill (about 2.6:1 on a contrast band) and a `.contrast.outline` one disappeared on a contrast band. Found by the docs home page. | Chromium | **Fixed** in 1.9.2: every outline button there takes the band's text color, with a tint of it on hover (`src/layout.css`); `test/layout.test.mjs` |
| B56 | Low | On a phone, a long site title alone in its item (no subtitle, with or without a logo) kept its full width and ran under the menu button and the scheme switch. Found by the restaurant example. | Chromium | **Fixed** in 1.9.5: the title wraps its words instead (`src/site.css`); `test/patterns.test.mjs` |
| B57 | Medium | A hint in a label before its field (`<label>Phone <span>(optional)</span> <input></label>`) was taken for a Blades float label, which matches any `span` in a label that holds a field: the hint was lifted onto the field's top corner, over the label's text, and the field's placeholder was hidden. Found by the restaurant example's booking form. | Chromium | **Fixed** in 1.9.5: the float label is the span after the field, as the docs show it; a label whose spans all come first keeps them in its text, with Pico's field spacing (`src/forms.css`); `test/components19.test.mjs` |
| B58 | Low | A key combination written as HTML specifies it (`<kbd><kbd>Ctrl</kbd>+<kbd>K</kbd></kbd>`) drew a box around the keys: Pico styles every `kbd`, so the combination was a dark box holding smaller dark keys. Found by the docs example. | Chromium | **Fixed** in 1.9.5: the outer `kbd` draws nothing and the keys keep the combination's size (`src/typography.css`); `test/docsite.test.mjs` |
| B59 | Low | A search field inside `.peak-input` showed Pico's magnifier under its text: Pico draws it as the field's background, and the field has no padding there. Found by the docs example. | Chromium | **Fixed** in 1.9.5: no background image on a search field in the wrapper; its prefix is the place for an icon (`src/forms.css`); `test/docsite.test.mjs` |
| B60 | Low | Code in a cell of a `.peak-table` broke mid-word (`billabl`/`e`, `"today`/`"`) while a description beside it had room: `overflow-wrap: anywhere` lets the table shrink a column below its words. Found by the docs example's option tables. | Chromium | **Fixed** in 1.9.5: in the wrapper, which scrolls sideways, code keeps its words whole (`break-word`); outside one it still wraps anywhere (`src/components/table.css`); `test/docsite.test.mjs` |
| B61 | Low | A `.peak-meta` line that wrapped started its next line with the separator dot. Found by the docs example on a phone. | Chromium | **Fixed** in 1.9.5: the dot sits in the gap before an item, outside it, and the line clips its inline edges (`src/components/meta.css`); `test/docsite.test.mjs` |
| B62 | Low | A `.peak-toc` had no space below it: a callout after it in an aside touched its last link. Found by the docs example's changelog. | Chromium | **Fixed** in 1.9.5: the spacing below a block (`src/nav.css`); `test/docsite.test.mjs` |
| B63 | Low | A layout class on a list (`<ul class="peak-cluster">` of client logos, a grid of cards in an `<ol>`) kept Blades' square markers and indent, and the indent pushed every item sideways; on a phone the logos fell to one per row. Found by the design studio example. | Chromium | **Fixed** in 1.9.5: `.peak-cluster`, the grids, the switcher and masonry on a `ul`/`ol` drop the markers and the indent (`src/layout.css`); `test/studio.test.mjs` |
| B64 | Low | `.peak-display` grew by `1rem + 4vw`, so a larger `--peak-display-size-max` was reached only on very wide screens (5rem at about 1600px), and 5rem was the most the input allowed: no large display type for a studio's first screen. Found by the design studio example. | Chromium | **Fixed** in 1.9.5: where `progress()` is supported the size runs from the minimum to the maximum over the same range the defaults used (31.25rem to 62.5rem of viewport), so the defaults come out as before; the input goes up to 8rem (`src/typography.css`, `tokens.json`); `test/studio.test.mjs` |
| B65 | Low | A `.peak-cluster` on a `<nav>` (filter chips as links) spread its items across the row: Blades gives `nav` `justify-content: space-between`. Found by the design studio example. | Chromium | **Fixed** in 1.9.5: a cluster starts at the start unless a modifier says otherwise (`src/layout.css`); `test/studio.test.mjs` |
| B66 | Low | A `.peak-cluster` with `role="group"` (an `aria-label` naming a row of filter chips or buttons) became Pico's joined field group: its items stretched to fill the row, buttons got wider padding and were pulled together, and a focus ring went around the whole row. Found by the studio example's filter chips. | Chromium | **Fixed** in 1.9.5: a cluster with `role="group"` keeps its items separate (no `flex: auto`, no ring, Pico's padding taken back); a joined group is `role="group"` without `.peak-cluster`, as the Row stack writes it (`src/layout.css`); `test/filter.test.mjs` |
| B67 | Low | A `<button>` in a card's footer kept Blades' bottom margin, which a link button doesn't have: in a row of pricing cards, the card with a (disabled) button had a taller footer, and its button sat higher than the others. Found by the conference example's sold-out ticket. | Chromium | **Fixed** in 1.9.5: the last item in a card's footer (`.peak-card` or `article`) has no bottom margin; the band ends with its padding (`src/components/card.css`); `test/event.test.mjs` |
| B68 | Low | `.peak-badge.accent.outline` and `.contrast.outline` kept the text color made for their own fill (dark on the lime accent, light on the contrast fill): without the fill, the words sat on the page and disappeared, dark on a dark page or light on a light one. Found by the conference example's track badges in dark mode. | Chromium | **Fixed** in 1.9.5: outlined, they take the colors made for the page, `--peak-accent` and `--peak-contrast` (`src/components/badge.css`); `test/event.test.mjs` |
| B69 | Low | A target jumped to under a sticky header kept a fixed 5rem `scroll-margin`: a header with a second row (a `.peak-tab-nav` of the page's sections) is taller, so the section's heading landed under it, and the scrollspy's line with it. Found by the conference programme's section navigation. | Chromium | **Fixed** in 1.9.5: under a sticky header that holds a tab nav, targets keep 8.5rem; the new knob `--peak-scroll-offset` sets it for a header of another height (`src/typography.css`; `accordion.html#tab-navigation`); `test/event.test.mjs` |
| B70 | Low | In a card in a grid, which is a flex column so the footers line up, inline items became blocks at the card's start: a `.peak-card.peak-text-center` of speakers had its text centered and its avatar at the start. Found by the conference example's speaker cards. | Chromium | **Fixed** in 1.9.5: in a card with `.peak-text-center` or `.peak-text-end`, an avatar, an avatar group, an icon, a badge, a rating or a button moves with the text (`align-self`; `src/components/card.css`); `test/event.test.mjs` |
| B71 | Low | A `<progress>` resolved its colors at the theme root: on a primary band the bar was the band's own fill, so a donation band showed only the empty part of "€38,400 of €60,000". Found by the club example's donate band. | Chromium | **Fixed** in 1.9.5: on a primary or contrast band, over a backdrop or in a banner, a progress bar takes the band's text color on a track of a tint of it (`src/layout.css`; `elements.html#progress-and-meter`); `test/club.test.mjs` |
| B72 | Low | A field with an error and a hint: Pico spaced only the first `<small>` after a field, so a second one (the hint, after the error) hung a line below it, as far from the error as the next field. Found by the club example's IBAN field. | Chromium | **Fixed** in 1.9.5: a second `<small>` after a field follows the first closely, muted; the first keeps the danger or success color (`src/forms.css`; `forms.html#validation`); `test/club.test.mjs` |
| B73 | Low | A checkbox or a radio sits inside its label, so its message follows the label, not the field: Pico's rule for a field's `<small>` missed it, and an invalid checkbox's message ("Accept the statutes") was neither colored nor spaced, stuck to the next checkbox. Found by the club example's consent checkboxes. | Chromium | **Fixed** in 1.9.5: a `<small>` after a checkbox's or radio's label goes under the label's text, spaced, muted, or in the danger or success color when the input is `aria-invalid` (`src/forms.css`; `forms.html#validation`); `test/club.test.mjs` |
| B74 | Low | A meta line above a heading (a news card's category and date over its title) took a paragraph's margin, and the heading a new section's space on top of it: the title stood 4rem below its date. Found by the club example's news cards. | Chromium | **Fixed** in 1.9.5: like an eyebrow, a `.peak-meta` followed by a heading keeps 0.5rem to it (`src/components/meta.css`); `test/club.test.mjs` |
| B75 | Low | A group label in a table whose first column stays (`th[scope="rowgroup"]` spanning the row in a `.sticky-column` table) was sticky and drew the column's line at its inline end: a stray stroke at the table's far edge on every group row. Found by the SaaS example's plan comparison. | Chromium | **Fixed** in 1.9.5: a group label that spans the row scrolls with the table, without the line (`src/components/table.css`; `elements.html#comparison`); `test/saas.test.mjs` |
| B76 | Low | An accordion question that wraps (a long FAQ entry on a phone): Blades sets a summary's line height to 1rem, so its lines touched, and its chevron floated after the last line instead of the first. Found by the SaaS example's pricing FAQ. | Chromium | **Fixed** in 1.9.5: a details' summary has the text's line height and its chevron at the end of the first line, room kept for it (`src/components/accordion.css`; dropdowns, tabs and the sidebar's sections keep their own); `test/saas.test.mjs` |
| B77 | Low | `.peak-grid.reverse-stacked` reversed its items only below 31rem of width: an image and text pair stacked by `--peak-cols-md: 1` on a tablet (700–1000px) kept its wide-screen order, the text first in every other row. Found by the SaaS example's feature rows. | Chromium | **Fixed** in 1.9.5: the grid also reverses where `--peak-cols-md: 1` or `--peak-cols-sm: 1` stacks it, read with style queries (`src/layout.css`; `grids.html#reversed-when-stacked`); `test/saas.test.mjs` |
| B78 | Low | A quote with its source in a `<figcaption>` (the markup the HTML specification suggests): the quote's margin put a paragraph of space before the caption, which started left of the quote's text, so in a row of quotes the names read as belonging to nothing; and a quote's last paragraph kept its margin inside the padding, more space below the text than above. Found by the SaaS example's customer quotes. | Chromium | **Fixed** in 1.9.5: the caption follows the quote, lined up with its text; a quote's last child has no bottom margin (`src/typography.css`; `elements.html#blockquote`); `test/saas.test.mjs` |
| B79 | Low | A lightbox thumbnail whose image is in a `<picture>` (responsive sources; `peak-slider.js` keeps a gallery item's picture inside its thumbnail): only `.peak-lightbox-thumb > img` was styled, so a picture's image kept its own height and the page's rounded corners, and didn't zoom on hover. Found by the photographer example's gallery. | Chromium | **Fixed** in 1.9.5: the image inside a picture is styled like a direct one (`src/components/slider.css`; `slider.html#gallery`); `test/photo.test.mjs` |
| B80 | Low | A gallery's lightbox (`peak-slider.js`) copied each image with its `sizes`, which describe a column of the grid (`33vw`): the browser picked the same small file from `srcset` for the full-screen slide, a blurry photo. Found by the photographer example. | Chromium | **Fixed** in 1.9.5: the copies get `sizes="100vw"`, the thumbnails keep theirs (`src/js/peak-slider.js`; `slider.html#gallery`); `test/photo.test.mjs` |
| B81 | Low | A `<section>` that is a grid, a cluster or a masonry wall (`<section class="peak-grid">`) lost the section's space below it (`--peak-section-spacing`): layout.css spaces a grid like a card in a later layer than the base `section` rule, so the next section touched it. Found by the photographer example's about block. | Chromium | **Fixed** in 1.9.5: those rules skip a `section` (`src/layout.css`); `test/photo.test.mjs` |
| B82 | Low | Lightbox thumbnails in a masonry wall (`.peak-masonry` with `data-peak-gallery`) touched vertically in CSS columns: the thumbnail's margin reset, a later layer, took away the wall's gap under each item. Found by the photographer example's gallery. | Chromium | **Fixed** in 1.9.5: a thumbnail in a masonry wall keeps the gap below it, none where `grid-lanes` spaces the items (`src/components/slider.css`); `test/photo.test.mjs` |
| B83 | Low | Printed sections kept their screen spacing (`--peak-section-spacing`, a band's padding): a section with 6rem below it left a sixth of an A4 page empty, and a CV of two pages printed on three. Found by the CV example. | Chromium | **Fixed** in 1.9.5: on paper a section's space and a band's padding are at most twice the block spacing (`src/typography.css`, `src/layout.css`; `utilities.html#print`); `test/cv.test.mjs` |
| B84 | Low | Timeline dots and the bars of progress and meter vanished on paper: they are backgrounds, which browsers leave out of a print by default. Found by the CV example. | Chromium | **Fixed** in 1.9.5: they print with `print-color-adjust: exact`, as marks that carry meaning (`src/media.css`); `test/cv.test.mjs` |
| B85 | Low | A `<meter>` kept the browser's own drawing (a small green, yellow or red bar), next to Peak's progress bar in the theme's colors. Found by the CV example's skills. | Chromium, Firefox | **Fixed** in 1.9.5: a meter is a full-width bar like a progress bar of the same height: the value in the progress color (the primary), a suboptimal value in warning, a bad one in danger (`src/forms.css`; `elements.html#meter`); `test/cv.test.mjs` |
| B86 | Low | A timeline's date could stay at the bottom of a printed page while its entry went to the next. Found by the CV example's printable page. | Chromium | **Fixed** in 1.9.5: `break-after: avoid` on a timeline's `dt` (`src/components/meta.css`); `test/cv.test.mjs` |
| B87 | Low | Lists in an `<aside>` (clusters of badges, `.peak-list`, `.peak-logos`, meters) were indented: Blades styles `aside li` like a sidebar navigation's items, with padding. Found by the CV example's printable sidebar. | Chromium | **Fixed** in 1.9.5: Peak's lists drop that padding in an aside (`src/layout.css`); `test/cv.test.mjs` |
| B88 | Low | A sidebar layout's columns kept their last block's space below inside them (a blank page after a full printed page), and the layout itself had none, so what followed touched its taller column. Found by the CV example's printable page. | Chromium | **Fixed** in 1.9.5: a column's last child has no margin below it; the layout is spaced like a grid (`src/layout.css`); `test/cv.test.mjs` |
| B89 | Low | The dot before a link in a `.peak-meta` line was the link's: underlined and in the link color. Found by the CV example's contact line. | Chromium | **Fixed** in 1.9.5: the dot is the line's muted color, not underlined (`src/components/meta.css`); `test/cv.test.mjs` |
| B90 | Low | A `.peak-tab-nav` as the last row of a site header (a one-page section nav under the main nav) kept its margin below, so the page started a line lower under that header than under any other. Found by the consistency review of the example sites (the conference programme). | Chromium | **Fixed** in 1.9.5: a tab nav that is the last child of its parent has no margin below (`src/components/tabs.css`); `test/review.test.mjs` |
| B91 | Low | Vertical tabs (`.peak-tabs.vertical`) became a row of tabs below 768px, and a row can't be narrower than its longest words: the conference FAQ's four topics ("Talks and recordings", "Code of conduct"…) were 8px wider than a 390px phone in a wider system font (DejaVu Sans on Linux, which CI has; Inter, the cloud sessions' `system-ui`, fitted). Found by CI. | Chromium | **Fixed** in 1.9.5: below 768px vertical tabs are a list above the open panel, one per line, the open one marked at its start (`src/components/tabs.css`; `accordion.html#vertical-tabs`); `test/event.test.mjs` |
| B92 | Low | Under an overlay header (`data-nav-style="overlay"`) the picture that starts the page began below `.site-main`'s top padding: a strip of page background between the top of the screen and the cover or slider the header lies over. Found by planning a theme's overlay setting (its pages start in `.site-main`; the photographer example has no padded main). | all | **Fixed** in 1.10.0: `:scope:has(.site-header[data-nav-style="overlay"]) .site-main` has no top padding (`src/site.css`; `navigation.html#overlay`); `test/header.test.mjs` |
| B93 | Medium | Under a sticky header a `.peak-cover` and a `.peak-slider.cover` were a screen tall plus the header (`--peak-cover-offset` was 0 unless set), and a sticky aside (`.peak-with-sidebar.sticky`, `.shell`) stuck at the spacing, under the header. Every theme with a sticky header had to set both knobs by hand. Found by the example sites (conference, club) rebuilt in a page builder theme. | all | **Fixed** in 1.10.0: a new knob `--peak-header-height` (4rem by default under a `.nav-sticky` header, 7rem with a tab nav in it, nothing under an overlay header) is what the cover takes off and what the sticky aside adds; the scroll margins follow it too (`src/site.css`, `layout.css`, `slider.css`, `typography.css`; `navigation.html#header-height`); `test/header.test.mjs` |
| B94 | Low | `.peak-full-width` on a component that sets its own width stayed that width: on a `.peak-embed` video or iframe, `inline-size: 100%` (components layer) won over the full width (layout layer), so the video stayed as wide as the container and was pulled out to one side. Found by a page builder theme's Video stack. | all | **Fixed** in 1.10.1: `.peak-full-width` and `.contained` moved to the utilities layer (`src/utilities.css`), so they win over any component; the page root's size container stays in `layout.css`; `test/fullwidth.test.mjs` (a video and an iframe) |
| B95 | Low | The screen-reader status message of `peak-copy.js` and `peak-filter.js` (a `span` appended to `<body>`) was hidden with `.peak-visually-hidden`. In the scoped build with the class `peak` only on parts of the page (a page builder's "only stacks" mode), `<body>` is outside the scope: the message showed at the bottom of the page. Found while writing `peak-form.js`. | scoped | **Fixed** in 1.11.0: the message hides itself with its own style; `peak-form.js` and `peak-toast.js` do the same; `test/filter.test.mjs`, `test/form.test.mjs`, `test/toast.test.mjs` (`.peak` on `main` only) |
| B96 | Low | A field's error message on a filled band (`.peak-band.primary` or `.contrast`, a backdrop, a banner) was in the danger color: red on blue, unreadable. Found in the landing example's sign-up band with `peak-form.js`. | both | **Fixed** in 1.11.0: messages, hints and counters after a field take the band's text color; the field keeps its red border and icon; `test/form.test.mjs` |
| B97 | Medium | The copy button on a code block (`peak-copy.js`) had almost no contrast on hover, on keyboard focus and in its "Copied" state (1.04:1 light, 1.06:1 dark): Blades sets a button's text to the inverse of the primary color, and Peak's hover rule changed only the background. Found in the 1.12.0 review (`REVIEW.md`), as B98 to B103. | both | **Fixed** in 2.0.0: the page's text color (`copy.css`). `test/review112.test.mjs`. |
| B98 | Low | With reduced motion, accordions still opened with a transition once a site set `--peak-duration`: the rule for `::details-content` that turns it off was less specific than the one that sets it. Lightbox thumbnails still zoomed, at once. | both | **Fixed** in 2.0.0 (`accordion.css`, `slider.css`). |
| B99 | High | On a filled band (`.peak-band.primary`/`.contrast`, `.peak-backdrop`, `.peak-banner`) a surface with its own background kept the band's text color: cards, callouts, table cells, segmented controls, dates and popovers were white on white (1.0 to 1.2:1). `.secondary`/`.contrast` links and eyebrows, summaries, `ins`/`del` and pagination links were 1.0 to 3.3:1, and the focus rings of fields and of `.secondary`/`.contrast` buttons invisible. | both | **Fixed** in 2.0.0 (`layout.css`): on the band all of them take its text color; a surface goes back to the page's colors, kept under private names the band doesn't change (`--_peak-page-*`, `tokens.css`). A component that draws on the band itself reads `--_peak-fill-fg`/`-bg` with a fallback. Replaces the separate rules of B55, B71 and B96. |
| B100 | Medium | In forced colors nothing showed the chosen option of a segmented control, a pressed button or chip, or the current link in `.peak-tab-nav` and `.peak-toc`; a checked checkbox was an empty box, switches had no thumb, ranges and progress bars no track, and list icons, timeline dots and the slider's CSS-only dots were missing. | both | **Fixed** in 2.0.0 (`media.css`, `slider.css`). |
| B101 | Low | The icons of `.peak-list.files`/`.checks` weren't printed where the browser leaves backgrounds out, its default. | both | **Fixed** in 2.0.0 (`media.css`). |
| B102 | Medium | A float label at rest was Blades' text at half opacity, 3.2:1 on the field; on a filled band it was the band's color, white on a light field. | both | **Fixed** in 2.0.0: the placeholder's color, 4.5:1 or more (`forms.css`). |
| B103 | Low | In a `.striped` table a `tr.muted` on an odd row had the stripe instead of its own surface. | both | **Fixed** in 2.0.0 (`table.css`). |
| B104 | Medium | Printed, a filled band lost its background but kept its light text: invisible with background graphics on, pale gray with them off. A banner and a backdrop had pale text on their fill with background graphics off. | both | **Fixed** in 2.0.0 (`media.css`): text on a filled band or a banner prints dark, without a fill; a backdrop prints as it looks. |
| B105 | Medium | On a filled band the `.peak-text-*` colors and outline badges kept the color they name, with little contrast on the fill. | both | **Fixed** in 2.0.0: they take the band's text color; in a card on the band they keep their own (`utilities.css`, `badge.css`). |
| B106 | Medium | A plain button on a primary band, and a `.contrast` one on a contrast band, had the band's own color: a label without a shape. | both | **Fixed** in 2.0.0: inverted, filled with the band's text color (`layout.css`). |
| B107 | Low | On a phone the figures of a `.peak-table.numeric.stacked` stayed at the end, away from their label. | both | **Fixed** in 2.0.0 (`table.css`). |
| B108 | Medium | Text directly in a section with `data-theme` of the other scheme (not in a paragraph or a heading) kept the page's text color, dark on dark: Blades sets it on the root only. So did a label, and the frame of a `.peak-card.clear.outline`. | both | **Fixed** in 2.0.1: containers with `data-theme` set the text color (`typography.css`). |
| B109 | Medium | A `.peak-card.clear.unavailable` had the sunken background, and on a filled band the band's text color on it: white on near white. | both | **Fixed** in 2.0.1: it stays clear (`card.css`). |
| B110 | Low | A `.peak-card.clear.outline.featured` showed the frame instead of the ring in the primary color. | both | **Fixed** in 2.0.1 (`card.css`). |
| B111 | High | Status messages of the copy, filter, form and toast scripts were in `<body>`, which is inert while a modal dialog is open: screen readers never said them. | both | **Fixed** in 2.0.2: they go into the dialog on top (`src/js/lib/announce.js`, shared). |
| B112 | High | A toast shown while a modal dialog was open couldn't be closed or clicked, nor could one that was open before. | both | **Fixed** in 2.0.2: an open toast moves into the dialog on top and out of one that closes. |
| B113 | Medium | `data-peak-submit-once` held a `method="dialog"` form: after its dialog was opened again, sending did nothing for 10 seconds. | both | **Fixed** in 2.0.2: never held; `formmethod="dialog"` neither. |
| B114 | Medium | Of two toasts with the same `data-peak-toast-open="sent"` only the first opened. Of toasts opening together, screen readers said only the last. | both | **Fixed** in 2.0.2: the parameter goes once all had their look; said together. |
| B115 | Medium | Content added after the page had loaded was started only in part: no copy buttons, CSV tables, countdowns, filters, counters, sliders, galleries. | both | **Fixed** in 2.0.2: one shared observer starts it (`src/js/lib/each.js`). |
| B116 | Medium | Two groups of chips on one list undid each other's choice. | both | **Fixed** in 2.0.2: an item needs a chosen tag of each. |
| B117 | Low | A `data-peak-filter-group` without tagged items was hidden from the start. | both | **Fixed** in 2.0.2: stays. |
| B118 | Medium | A reset button left the error messages, the summary and the counters. | both | **Fixed** in 2.0.2: cleared. |
| B119 | Medium | A form with a field named `id` never showed a summary outside it (`form.id` is the field then). | both | **Fixed** in 2.0.2: found by the attribute. |
| B120 | Medium | Sending with an invalid field in closed `<details>` did nothing visible. | both | **Fixed** in 2.0.2: they open, the field takes the focus. |
| B121 | Low | `data-peak-submit-once` left image buttons out. | both | **Fixed** in 2.0.2: held like the others. |
| B122 | Low | A form that a later handler on `document` sends itself was held. | both | **Fixed** in 2.0.2: Peak looks last, on the window. |
| B123 | Medium | Closing a toast from the keyboard lost the focus. | both | **Fixed** in 2.0.2: it goes back to where it was. |
| B124 | Low | An `aria-disabled` button (a form being sent) still showed its toast. | both | **Fixed** in 2.0.2: it shows none. |
| B125 | Medium | Scoped build, only a part of the page `.peak`: a toast from `PeakToast.show()` was unstyled. | both | **Fixed** in 2.0.2: appended to the first `.peak`. |
| B126 | Medium | A `[data-peak-slider]` without a track threw, and the sliders after it never started. | both | **Fixed** in 2.0.2: left alone. |
| B127 | Medium | A slider in a closed dialog forgot its start slide, and its autoplay ran out of sight. | both | **Fixed** in 2.0.2: waits for a layout. |
| B128 | Medium | Keyboard: at the last slide without loop, or as a slide with the focus left, the focus was lost. | both | **Fixed** in 2.0.2: on to the other button, or the track. |
| B129 | Medium | Moving a range input in a slide dragged the slider; a drag without a click swallowed the next one. | both | **Fixed** in 2.0.2: controls keep their own dragging. |
| B130 | Low | A lightbox copied the id of an image in a `<picture>`; its close button needed `peak-commands.js` in browsers without Invoker Commands. | both | **Fixed** in 2.0.2: no id twice; works on its own. |
| B131 | Low | Slides added to a started slider had no dots and couldn't be reached by the buttons. | both | **Fixed** in 2.0.2: counted as they come and go. |
| B132 | Medium | The stand-in for `command`/`commandfor` and `closedby` in older browsers threw for a wrong target, ran for a cancelled click, sent forms and closed a dialog when text was selected out of it. | both | **Fixed** in 2.0.2: acts as the browser does. |
| B133 | Low | “Always load” applied from the next page on only; scripts of an embed code ran in any order. | both | **Fixed** in 2.0.2: the page's other embeds of that host load too; in order. |
| B134 | Low | CSV with an empty first line, or a line break in the header, landed in one column. | both | **Fixed** in 2.0.2: the delimiter is guessed from the first real line. |
| B135 | Medium | A hidden section counted as read, so its link was marked. In a dialog the wrong thing was watched. | both | **Fixed** in 2.0.2: hidden ones don't count; what scrolls is looked up as it changes. |
| B136 | Low | The marked tab of a tab nav that scrolls sideways was out of view on a phone. | both | **Fixed** in 2.0.2: scrolled to, right to left too. |
| B137 | Low | After the back button a page could show the scheme from before. | both | **Fixed** in 2.0.2: read again. |
| B138 | Low | Without https, a copy button in a modal dialog failed; one without a type could send its form. | both | **Fixed** in 2.0.2: both work. |
| B139 | Low | A list inside a menu item (a second level, in a popover menu or a details dropdown) left a gap before the next item. | `popover-anchor.css` | **Fixed** in 2.0.2: no margin after it. Found by the Stacks theme's third-level pages. |
| B140 | High | Scoped build in Firefox: `.peak-tabs` showed every panel at once. Firefox ignores `::details-content` rules inside `@scope` when it lays out the page (155). | `build-scoped.mjs` | **Fixed** in 2.0.2: those rules stay outside `@scope`, as `.peak-tabs:where(.peak *)`. |
| B141 | Low | Scoped build in Safari: a dot after the avatar of `.peak-meta`. WebKit doesn't match a sibling combinator in `:not()` inside `@scope` (26.6). | `meta.css` | **Fixed** in 2.0.2: written without one; a test keeps the pattern out. |
| B142 | Medium | `.peak-compare` in Firefox: the range and the handle were there and moved nothing (no anchor on `::-moz-range-thumb`, 155). | `compare.css` | **Fixed** in 2.0.2: both hidden, split in the middle, as without anchors. |
| B143 | Medium | A `.peak-band` with a seam in Safari is only as wide as its box: WebKit accepts `mask-clip: no-clip` but clips anyway (26.6). | `layout.css` | **Open.** With `.peak-full-width.contained` it is right in every browser (docs). `clip-path: shape()` could draw the slant and the curve, not the repeated wave. |
| B144 | High | Slider in Safari: with the script ready before the stylesheet, the second slide passed for the current one: wrong dot, and the first Next skipped a slide. | `peak-slider.js` | **Fixed** in 2.0.2: it waits until the track is laid out, as in a closed dialog (B127). |
| B145 | Medium | Masonry with cards, callouts and other components: twice the space between them in Safari (grid-lanes: the gap and the component's own margin), and no effect of `--peak-gap` between rows elsewhere. | `layout.css`, `utilities.css` | **Fixed** in 2.0.2: the margin is set in `peak.utilities`, as for full width (B94); replaces the thumbnails' own rule (B82). |
| B146 | Low | A visible `<legend>` in a `<fieldset class="peak-cluster">` touched the choices below it: the row takes the block margins of everything in it. Found by the Stacks theme's documentation. | `layout.css` | **Fixed** in 2.0.3: the legend keeps its own, as above a list of choices. |
| B147 | Low | A link drawn as a button (`a[role="button"]`) in a nav sat about 4px higher than the links: Pico pulls links out of their item on both sides, but gives buttons no bottom margin. In a folded menu it had no space above it. Found by the Stacks theme's Navigation stack. | `nav.css` | **Fixed** in 2.0.5: the same margin on both sides in a row, none in a column (a folded menu, a sidebar). |
| B148 | Low | The label of a `details.dropdown` in a nav, drawn as a field, was 3px taller than its words and padding, all of it below them: the words sat above its middle, and the box hung below the buttons beside it. | `nav.css` | **Fixed** in 2.0.5: as high as its content, like a button or a select. |
| B149 | Medium | A breadcrumb had its look only with the English name: Pico styles `nav[aria-label="breadcrumb"]`, so on a page in another language either the name or the look was wrong. Its divider was read aloud ("greater than"). Found while reviewing the Stacks theme's ARIA. | `site.css` | **Fixed** in 2.0.6: `.site-breadcrumb` has all of the look, whatever the name; the dividers have an empty alternative text, in both forms. |
| B150 | Medium | A `data-tooltip` couldn't be closed without moving the pointer or the focus, and vanished when the pointer moved onto it (WCAG 1.4.13). Its text, a CSS pseudo-element, doesn't reach screen readers. | `popover-anchor.css`, `peak-commands.js` | **Fixed** in 2.0.6: Escape closes it (`data-peak-tooltip-closed`), and it stays under the pointer (where anchors are supported). The text can't be exposed from CSS: the docs say to repeat it with `aria-describedby`. |
| B151 | Low | The rule between groups of a menu, `<li role="separator">`, isn't allowed in a list: it may only hold list items (axe `list`, WCAG 1.3.1). | docs | **Fixed** in 2.0.6 in the docs and examples: `aria-hidden="true"` on it. The CSS is the same, with and without. |
| B152 | Medium | A `.peak-table` inside `.peak-prose` had two scroll boxes: the wrapper and the table itself (`.peak-prose table`). On a narrow screen the table scrolled, which the keyboard couldn't reach (the wrapper takes the focus), and `.sticky-header` didn't stick at any width. | `typography.css` | **Fixed** in 2.0.8: the prose rule leaves tables inside `.peak-table` alone (`test/tables.test.mjs`). |
| B153 | Medium | A stacked table listed its empty cells, too: in a Markdown schedule, which can't join cells, a coffee break was followed by the bare labels of the other rooms. Found in an export of the Stacks theme. | `components/table.css` | **Fixed** in 2.0.11: an empty cell is left out while the table is stacked. |
| B154 | Low | A word in a built-in Stacks text block inside a `.peak-cluster` kept its paragraph's margin, about 20px below it: it sat above the middle of the row, and the next block too far away. | `stacks.css` | **Fixed** in 2.0.11: the block's last element has no margin there, as on a plain page. |
| B155 | Medium | A dialog with `closedby`, or a popover without an anchor, directly in a row, a grid, a switcher or masonry cards opened at the top of the screen instead of its middle, and a dialog at the end of a callout at the bottom: the layout resets its items' margins, which center it. | `layout.css`, `utilities.css`, `components/dialog.css` | **Fixed** in 2.0.12: a modal dialog keeps its own margins anywhere, and a popover isn't treated as an item of the layout. |
| B156 | Low | A built-in Stacks text block in a `.peak-list` item kept its paragraph's margin: about a line too much space below each item's text, above the line between the items. | `stacks.css` | **Fixed** in 2.0.13. |
| B157 | Low | `.peak-lead`, the `.peak-text-*` colors and a muted item of a check list didn't reach a built-in Stacks text block inside them: its paragraphs have a color of their own. | `stacks.css` | **Fixed** in 2.0.13: such a block takes the color of the element around it. |
| B158 | Low | A centered `.peak-lead` was left of the middle where its container is wider than the measure (the pricing page of the SaaS example): the text was centered in its box, but not the box. | `typography.css` | **Fixed** in 2.0.13. |
| B159 | Medium | A `.peak-masonry` with `role="group"` (a labelled gallery) lost its columns: Blades makes every group an `inline-flex` row, so all items stood in one row, wider than a phone. | `layout.css` | **Fixed** in 2.1.0. |
| B160 | Medium | On paper with margins (A4 with 10 mm: 718px) `.container` took its width for small screens, 510px: a third of the paper stayed empty, and a sidebar layout (the printable CV) wrapped into one column. | `media.css` | **Fixed** in 2.1.0: in print only `--peak-container-max` limits it. |
| B161 | Low | The sidebar's collapse button jumped 11px to the side when clicked: collapsed it was centered above the icons, open it stood at the start. | `nav.css` | **Fixed** in 2.1.0: the button stays, the icons line up under it. |
| B162 | Medium | Safari prints a CSS pixel as a point, other browsers as 1/96 inch: text came out a third larger, and on A4 (about 560px wide there) a sidebar layout wrapped. A CV of two pages took four. Seen in Safari 26, measured with WebKitGTK's print. | `media.css` | **Fixed** in 2.1.1: in print the page's text size is three quarters in Safari. |
| B163 | Low | A banner at the top of a page's content didn't meet the header, and a band or a picture after it didn't meet the banner: strips of page background between them. Found in the restaurant template. | `site.css` | **Fixed** in 2.2.0, tested in `test/landmarks.test.mjs`. |
| B164 | Low | A search form in the bar kept a form's space below it: the header grew by about 20px and the field sat above the links' line. Found in the SaaS and documentation examples. | `site.css` | **Fixed** in 2.2.0, tested in `test/navshell.test.mjs`. |
| B165 | Low | `.peak-span-2` in a grid with `--peak-cols-md: 1` added an empty column between 768 and 1023px: the page was a gap wider than the window. Found in the photographer's example. | `layout.css` | **Fixed** in 2.2.0, tested in `test/grids.test.mjs`. |

---

## 6. Suggested order of work

1. **Build fixes** (B1, B2, B8, B9): the `browserslist` field, a watch script, `prepublishOnly`.
   Re-run the Chromium probe (Appendix A).
2. **Tokens** (B3–B7): inputs with `@property`, semantic tokens, the full bridge, the theme-root
   redeclaration, and containers. Add the **contrast sweep** test at the same time (§7.4), so slider
   ranges are validated before they're published.
3. **Scoping decision for page builders** (§7.2, risk R2): pick global, scoped or both before building
   more components on top of global element styles.
4. **`starting-style.css`**: dialogs, then popovers, then the reduced-motion `::backdrop` gap.
5. **`popover-anchor.css`**: menu enhancements, the opt-in legacy-dropdown anchor, then tooltips
   (spike A first).
6. **Fixtures and a Playwright smoke test** (`npm test`) that asserts computed colors in nested
   themes, `transitionBehavior === "allow-discrete"`, and the popover rect against the anchor rect.
7. **Editor controls**: one control per §1.2 input, using the ranges in that table, generated
   from `tokens.json` (§7.5).
8. Later: the gaps in §7.3, by the priorities given there.

---

## 7. Strategy and gaps

### 7.1 Is Peak worth building?

Yes, if Peak's identity is **a thin, themeable token layer** on top of Blades. If it becomes a
showcase of modern CSS features on top of Blades, it mostly duplicates upstream: Blades 3.1
already ships popover dropdowns, dialog entry transitions, `closedby` backdrops and a
`light-dark()` palette (§0). What makes it worth doing: a sound, maintained base that moves toward
native HTML features; layering that never forks upstream and lets site authors win; and a token
API (a few hue, chroma and lightness inputs producing a full palette with predictable contrast)
that neither Pico nor Blades offers, and that suits slider-driven editors.

### 7.2 Strategic risks

| # | Risk | Mitigation |
|---|---|---|
| R1 | **Blades is young and moves fast.** Its own `_variables-blades.css` says "NAMING NOT FINALIZED", and it's a small-team fork. | Pin it to `~3.1` instead of `^3.1.3`. Re-check the files listed in §0 at every upgrade (`npm run update:upstream`). Map only to the `--pico-*` contract, which comes from Pico and is stable, never to `--blades-*`. That keeps the option of swapping back to plain Pico open. |
| R2 | **Third-party stacks get restyled.** This is the biggest Stacks-specific risk. Blades styles bare `button`, `input`, `select`, `nav ul`, `article`, `section`, `table` and more globally. Stacks pages contain stacks from other developers, mostly `div` markup with their own buttons and inputs, and Peak's global element styles will restyle them. | Decide before building further. Options: (a) global build plus a documented opt-out wrapper; (b) a **scoped build** like Blades' own `pico.conditional.css` (`@scope (.pico) { … }`), e.g. `@scope (.peak) to (.peak-ignore)`; (c) ship both. Recommended: (c). The scoped build for pages shared with third-party code, the global build otherwise. Check that `@scope` survives Lightning CSS and that `:root` and `[data-theme]` token roots still work inside it. |
| R3 | **A public framework needs stability; themes built on it need fast iteration.** | Semver on the npm package: the `--peak-*` inputs, classes and shipped files are the API, and every rename is a breaking change (§1.3). Themes pin a version range and move up deliberately. |
| R4 | **Size.** The full Blades bundle is about 99 KB with modern targets (153 KB today). | Optionally import only the Blades modules Peak uses (each comes wrapped in `@layer blades`; see §4.4). Add a size budget to CI. |

### 7.3 What is still missing for a modern CSS framework

Priority: **P1** = needed before a public 1.0, **P2** = strong value,
**P3** = nice to have. Browser support notes are from memory; verify them before relying on them.

**Next: Peak 1.9.0, for the Stacks theme's Wave 5** (decided 10 Dec 2026; the stacks side is
jrondorf/peak-stack `docs/STACKS-PLAN.md` §9.10–§9.11, whose item numbers are in brackets)

**1.9.1 (18 Dec 2026):** every script built the same way and all of them in one file, `peak.js` (§8.9).

**1.9.2 (18 Dec 2026):** the docs and examples revisited for 1.9: two built-in icon shapes, `.peak-icon.menu` and `.close` (a ☰ or ✕ character took its size and position from a fallback font: small and low on iOS); B53 and B54, found by the examples; the docs' phone header and Copy button fixed (docs only). For tools and AI assistants: `classes.json` (every class, modifier, data attribute and command; in the npm package, checked against `src/` by `test/classes.test.mjs`) and the class reference page built from it; the docs site serves `llms.txt`, `llms-full.txt` (every page as Markdown), `tokens.json` and `classes.json`, and the home page carries JSON-LD (SoftwareSourceCode). The docs home page is now a landing page (front matter `layout: home`: hero, numbers counted at build time, an HTML-without-classes demo, features, a hue demo, live thumbnails of the examples, a footer with link columns); it found B55.

**1.9.5 (19 Dec 2026):** eight example sites (restaurant, documentation, design studio, conference, club, SaaS, photographer, CV) and what they found: new components and options (`.peak-leaders`, sidebar sections, highlight colors, `.peak-breakout`, `.peak-stats.facts`, `.peak-reveal`, table options `.stacked`/`.sticky-column`/`.align-start`/`tr.muted`, `.peak-tabs.vertical`, `.peak-card.unavailable`, `.peak-date`, `.peak-list`, form sections, `.peak-segmented` with `.peak-choice`, `.peak-card.raised`, the `.check`/`.minus` icons, `.peak-logos`, `data-nav-style="overlay"`, `.peak-slider.cover`, a `.peak-backdrop` from an image element with `.fade`, heading weights from 100, `.peak-meters`, `dl.timeline.compact`, `--peak-content-min`, page-break classes, `.peak-print-urls`), four new scripts (`peak-copy.js`, `peak-scrollspy.js`, `peak-filter.js`, `peak-countdown.js`) and the `--peak-print` command, the docs' playground, CDN line, Why Peak and comparison pages, the fixes B56–B91 (§6, §7.3), and a consistency review of the eight sites (the same page titles, menu button, footers and spacing under the header). No input or class was renamed. Versions 1.9.3 and 1.9.4 were skipped.

**1.10.0 (20 Dec 2026):** what the example sites still need when a page builder theme rebuilds them: `--peak-header-height` for everything that stays clear of a sticky header (B93) and no top padding in `.site-main` under an overlay header (B92); `.peak-tab-nav.sticky`, a tab navigation in the page that sticks below the header (`accordion.html#sticky-tab-nav`); in `peak-csv.js`, `data-label` on body cells from the header row (for `.peak-table.stacked`), `data-peak-labels` for a table already in the page, `data-peak-csv-groups` (group label rows) and `data-peak-csv-marks` (yes/no as `.check`/`.minus` marks, `data-peak-csv-yes`/`-no`) (`elements.html#csv`); `.peak-full-width` (`.contained`), an element as wide as the page out of a centered container, without `100vw` (`layout.html#full-width`; the photographer's full-screen slider in a theme whose body is the container). A new knob, new classes and data attributes, nothing renamed: a minor release.

**1.10.1 (24 Dec 2026):** B94: `.peak-full-width` wins over a component's own width (a `.peak-embed` video or iframe stayed as wide as the container). A bug fix, nothing renamed: a patch release.

**1.11.0 (24 Dec 2026):** two scripts the project templates need: `peak-form.js`, error messages under the fields and an error summary in place of the browser's bubbles, character counters and a form sent only once (`forms.html#validation-script`); `peak-toast.js`, toasts that close by themselves, shown by a button, the address or `window.PeakToast`, several stacked (`callouts.html#toast-script`). `.peak-compare`: a before/after comparison with a line to drag, CSS only (`elements.html#compare`). B95: the scripts' screen-reader messages stay hidden in the scoped build when only parts of the page have the class `peak`. B96: a field's message on a filled band takes the band's text color. A form's `data-peak-toast` shows the toast when the form is sent. `peak-form.js` puts a message after a field joined with its button (`role="group"`). The example sites use both scripts in their forms. New scripts, classes (`.peak-count`, `.peak-compare`) and a knob (`--peak-toast-offset`), nothing renamed: a minor release.

**2.0.0 (25 Dec 2026):** a review of the whole stylesheet (`REVIEW.md`), consistent names and Blades 3.1.6. 1.12.0 was merged but never tagged or published; everything in it is here. The inputs and the default sizes, spacing and colors are unchanged. For sites on 1.x: `site/pages/upgrading.html`.

**Breaking:**

- **Removed:** `--peak-card-bg` (use `--peak-surface`) and `--peak-primary-inverse` (use `--peak-on-primary`), the aliases kept from before 1.0.
- **Buttons on a filled band** (B106): a plain button on `.peak-band.primary` or the default `.peak-banner`, and a `.contrast` one on `.peak-band.contrast` or `.peak-banner.contrast`, is inverted, filled with the band's text color. For the old look: `.outline`, or `.contrast`/`.secondary` for another fill.
- **`.peak-text-*` and outline badges on a filled band** (B105) take the band's text color.
- **`.peak-table.numeric.stacked`** (B107): once stacked, figures start under their label.

- **Data attributes** all start with `data-peak-`: `data-nav-style`, `data-nav-align`, `data-link-style`, `data-collapsed`, `data-copied`, `data-label` (cells of a stacked table), and the slider's options, labels, `data-caption` and `data-playing`. Blades' own keep their names (`data-theme`, `data-tooltip`, `data-placement`, `data-compact`, `data-caption` on code). Issues in §6 and entries below name them as they were.
- **The slider's commands** start with `--peak-`, as all others do: `--peak-next`, `--peak-prev`, `--peak-first`, `--peak-last`, `--peak-go-to`, `--peak-play`, `--peak-pause`, `--peak-toggle`.
- **Renamed:** `.peak-wide` and `.peak-full` to `.peak-dialog-wide` and `.peak-dialog-full` (too close to `.peak-full-width`); `--peak-logo-height` to `--peak-logos-height` (it belongs to `.peak-logos`, not to the site's logo).
- **Removed:** the slider's `startAutoplay()` and `stopAutoplay()`; `play()` and `pause()` do the same.
- **Blades 3.1.6** pads a header, a main and a footer directly in the body. Peak takes that for elements without its classes, except where a main starts or ends with a band or a cover slider: a strip of page background would part it from the header or the footer. `.site-header` sets its padding to 0: `--peak-header-height` counts on its height (`site.css`).

**New:** `.peak-card.clear`, a card without a background, which takes a filled band's text color (with `.outline`, a frame). A card made transparent with a site's own CSS keeps the page's color (B99), so use this instead.

What else a visitor can see:

- **On a filled band, a backdrop or a banner** (B99): cards, callouts, tables, segmented controls, dates, popovers, dialogs, dropdown menus and code keep the page's text colors instead of the band's (white on white before); table cells lose their page-colored background; `.secondary` and `.contrast` links, outline buttons and eyebrows, accordion summaries, blockquote footers, `ins`/`del`, pagination links, step numbers and muted table rows take the band's text color; the focus rings of fields, groups and `.secondary`/`.contrast` buttons are visible.
- **Copy button** (B97): its label stays dark (light in the dark scheme) on hover, on focus and once copied.
- **Float label** (B102): at rest in the placeholder's color instead of half-transparent text, so a little darker.
- **Striped table** (B103): a `tr.muted` keeps its surface on odd rows too.
- **Reduced motion** (B98): accordions open at once also with a `--peak-duration` of the site's own; lightbox thumbnails don't zoom.
- **Forced colors** (B100): the chosen segment, pressed buttons and chips, current tabs and table of contents links, checkboxes, switches, ranges, progress bars, meters, list icons, timeline dots, counters and the slider's CSS-only dots are visible.
- **Print** (B101, B104): text on filled bands and banners prints dark, without a fill; a backdrop prints as it looks; the icons of `.peak-list.files`/`.checks` print.
- **Focus ring** of a scrolling `pre`, `.peak-table` or `.overflow-auto`: Peak's, inside the box, instead of the browser's.
- **The stylesheets** start with Peak's version and license, before Blades' and Pico's notices (`scripts/banner.mjs`).
- **Docs:** the CDN examples name `@2`, a page on upgrading from 1.x, the comparison pages give its size (37.2 KB, minified and gzipped); layout, accessibility and print notes match the code; scrolling tables and code take the keyboard focus in Safari too (`tabindex`).

**2.0.1 (25 Dec 2026):** three bug fixes around `.peak-card.clear`, found while the Stacks theme moved to 2.0.0; nothing renamed: a patch release. B108: containers with `data-theme` set the text color, so text directly in a dark section of a light page is readable, and a clear card's frame shows there. B109: a clear card that is `.unavailable` stays clear. B110: a clear card with a frame shows the `.featured` ring.

**2.0.4 (26 Dec 2026):** a sticky overlay header (§7.7): `.nav-sticky` on a header with `data-peak-nav-style="overlay"` keeps it in view, transparent over the picture the page starts with and solid, in the page's background and colors, once that picture has passed under it (CSS only, a scroll-driven animation on the picture's view timeline; `navigation.html#overlay-sticky`). Where that isn't supported (older browsers, print, a header that is a scope root of its own in the scoped build) it scrolls away as before. **Note:** a site that put `.nav-sticky` on an overlay header, where it had no effect, now gets a header that stays. The photographer example's home and series pages use it. No new class or input: a patch release. 2.0.3 (B146, the inputs' docs) was merged but not published; everything in it is here.

**2.0.5 (28 Dec 2026):** what a header needs that a page builder builds (§7.8), all opt-in: a `.site-header` first in `.site-main`; `peak-current.js` (`data-peak-current`), which marks the links to this page in a menu shared by all pages; `data-peak-link-style` on the whole `.site-nav`; `.site-dropdown-toggle` on a `summary`, and a `.site-mega` in a `details.dropdown`, which opens in place in a folded menu; `.site-search` for a search field in the bar, with Siteweiser's widget in Peak's colors. Two bug fixes: a link drawn as a button is in line with the links of a nav (B147), and a dropdown's boxed label has its words in the middle (B148). **Note:** a bar whose tallest item was such a button is about 7px lower, as high as one without it. Nothing renamed: a patch release.

**2.0.6 (28 Dec 2026):** accessibility: `.site-breadcrumb` with a name in any language and silent dividers (B149), tooltips that close with Escape and stay under the pointer (B150), and an axe check of every docs page and example (`test/a11y.test.mjs`, WCAG 2.2 A and AA). Nothing renamed: a patch release.

**2.0.7 (29 Dec 2026):** a `.site-main` that starts or ends with a band, a cover slider or a full-width `.peak-backdrop` meets the header or the footer, as a plain `<main>` already did for the first two; beside a sidebar it keeps its padding (`src/site.css`, `layout.html`; `test/landmarks.test.mjs`). Found by rebuilding the restaurant example in a page builder. **Note:** such a page has no strip of page background there any more. Nothing renamed: a patch release.

**2.0.8 (31 Dec 2026):** a `.peak-table` inside `.peak-prose` scrolls as one box: the keyboard reaches it and `.sticky-header` sticks (B152). Found by an axe check of a page with wide tables at 390px. Nothing renamed: a patch release.

**2.0.9 (31 Dec 2026):** the light/dark switch as one icon: `button.peak-scheme`, a sun or a moon (`src/components/scheme.css`, `peak-scheme.js`; `test/scheme.test.mjs`). One click, no third state: a click back to the scheme the page has anyway (its own `data-theme`, else the system's) removes the saved choice, so the page follows the system again. `--peak-scheme-light` and `--peak-scheme-dark` take other icons. The select stays for pages that want Auto as a choice or no script. The documentation and the examples use the button. Nothing renamed; a new element for an existing class, released as a patch.

**2.0.10 (31 Dec 2026):** the light/dark icon is flush with the edge in a nav whose links fold into a `.site-menu`, too: with the bar's end, and with the links in the open menu (`src/components/scheme.css`, `test/scheme.test.mjs`). 2.0.9 did this only for a list directly in the `.site-nav`. Nothing renamed: a patch release.

**2.0.11 (1 Jan 2027):** two fixes: a stacked table leaves out its empty cells (B153), and a word in a Stacks text block sits in the middle of a `.peak-cluster` (B154). CSS only, nothing renamed: a patch release.

**2.0.12 (1 Jan 2027):** a dialog or a popover written inside a row or a grid opens in the middle of the screen again (B155, `test/grids.test.mjs`). CSS only, nothing renamed: a patch release.

**2.0.13 (1 Jan 2027):** three fixes: text blocks from Stacks in lists and in colored elements (B156, B157), and a centered lead text (B158). New: a sidebar's collapse button can hold two icons, one for the open sidebar and one for the collapsed (`src/nav.css`, `test/navshell.test.mjs`). Nothing renamed: a patch release.

**2.2.0 (2 Jan 2027):** the bar may fold below 1280px, too (`data-peak-menu="1280"`): a bar with two dropdowns, a search
field and a button doesn't fit beside a brand from 1024px on. Three fixes: a banner that starts a page meets the header and
the band or picture after it (B163), a form in the
bar doesn't make it taller (B164), and a span takes no more columns than its grid has (B165). The eight example sites show
what they left out so far (docs/EXAMPLES.md). Nothing renamed.

**2.1.1 (1 Jan 2027):** one fix: Safari prints text as large as the other browsers do (B162).

**2.1.0 (1 Jan 2027):** every class of Peak's own starts with `peak-`: the 20 `site-*` classes are `peak-site-*`, `nav-sticky` is `peak-nav-sticky` (earlier entries here keep the old names). A breaking change in a minor release, decided by the owner: 2.0 is days old and has no users outside inStacks, so the old names are gone without aliases. And three fixes: a masonry wall with `role="group"` keeps its columns (B159), a printed page uses the paper between its margins (B160), and the sidebar's collapse button stays in its place (B161).

**2.0.2 (25 Dec 2026):** a review of every script in `src/js`: 29 bug fixes (B111 to B138 and B144 in §6), no new or renamed API: a patch release. In the CSS five fixes: a gap in two-level menus (B139), and what the first run of the suite in Firefox and WebKit found (B140 to B142 and B145: the scoped build's tabs in Firefox showed every panel; masonry cards had twice the space in Safari). Known: seams in Safari (B143). In short: messages and toasts work while a modal dialog is open; content added after the page has loaded is started; forms, filters, sliders, the lightbox, the section nav and the stand-in for older browsers handle the cases their tests now list (`test/live.test.mjs`). What a site may notice: two groups of chips on one list now narrow it down together, and an embed host that is remembered loads its other embeds on the same page. Two shared modules in `src/js/lib/` are bundled into each script, not published on their own.

**Status: 1.9.0 (18 Dec 2026).** Every step, 5.1 to 5.10, built in eleven betas (`1.9.0-beta.1` …
`beta.11`) and checked in Stacks 6 by the theme's exports; the betas' fixes are B43–B52 in §6.
Nothing was renamed after beta.1, so the names below are the released ones.

All of it is built first, then the stacks, and 1.9.0 is released only after the stacks have
been checked in Stacks 6. Building stacks is what finds Peak's Stacks bugs (B38–B42), and a
released class or input can't be renamed without a major release; a beta can.

- **One branch** for 1.9.0. Each item gets its tests and its docs page there, as always
  (`test/docs.test.mjs`). `main` and the docs site stayed on 1.8.x until 1.9.0 was merged.
- **Betas:** `1.9.0-beta.N`, published from the branch on npm's `next` tag, never `latest`
  (`npm publish --tag next` while the publish job in `release.yml` is off). The Stacks theme
  installs `@instacks/peak@next`.
- **While the stacks are built:** a fix is the next beta. Until 1.9.0, a name or a knob may still
  change; note each change in the beta's commit so the theme follows it.
- **1.9.0:** once the theme's last Wave 5 step has passed its check in Stacks 6. Fixes to 1.8.x
  features found on the way go into 1.8.x patch releases too if the theme needs them before.

| Step | Peak work | Notes |
|---|---|---|
| 5.1 Foundations | A shadow scale (sm/md/lg) and z-index tokens (dropdown, sticky, drawer, dialog, toast) [52]; an audit of states: hover, active, disabled, loading, ARIA first (`aria-disabled`, `aria-busy`) [53] | New inputs go into `tokens.json` (minor release); the theme turns them into controls |
| 5.2 Visibility | `.peak-only-light` / `.peak-only-dark`, following `prefers-color-scheme` and `data-theme` (also nested); print classes: hide when printed, print only [1, 2] | `.peak-visually-hidden` exists; the theme puts all of them in one *Show* select |
| 5.3 Small things | Divider variants and a divider with text [7]; smooth scrolling to anchors, off under reduced motion [8]; a hover lift class [11] | Smooth scrolling opt-in (a class on the root), not a default |
| 5.4 Layout | `.peak-grid`: columns on tablets and phones, item alignment, items spanning two rows [12–14]; reverse order on phones for grid, cluster, sidebar, media [15]; masonry [16] | Masonry: native where supported, a column fallback; reverse must keep reading order sensible (note the a11y cost in the docs) |
| 5.5 Section | A background image with an overlay (text over a photo, contrast-safe scrim) [19]; cover, a full-height hero [20]; seams: slanted, curved, wavy edges [21] | `svh` units; seams with `clip-path` or `mask` |
| 5.6 Media | Video and embed at a ratio (`iframe`, `video`) [23, 24]; an image for dark mode in a figure [25] | The dark image builds on 5.2's classes or `<picture>` |
| 5.7 Menu and table | Menu separators and group labels; table: horizontal scroll, compact, sticky header, numeric columns | From the theme's §9.2 |
| 5.8 Text and states | Truncate and line clamp [31]; skeletons for text, card, avatar (no animation under reduced motion) [32]; a notification counter on buttons and icons [34]; an author/article meta pattern [35]; a table-of-contents list style [38]; a timeline from Blades' `dl.timeline` [40] | An empty state [33] is built from existing classes unless a gap shows |
| 5.9 Components | A banner: a site-wide announcement bar that can be closed [44]; horizontal steps [45]; tab navigation, links styled as tabs with `aria-current` [46]; input prefix, suffix and icon [48] | Closing the banner: `peak-commands.js` or a small opt-in script, CSS works without it |
| 5.10 Theme | Overlay navigation: drawer, full screen, top/bottom sheet, an optional mega menu [54]; a collapsible sidebar and app shell, a sidebar nav that collapses to icons [18, 55]; a font token if the theme's custom fonts need one [56] | `site-*` classes for the theme |

**As built in 1.9.0-beta.1** (the names the theme's stacks use; each is documented on the docs
site and tested in both builds):

- **5.1** Inputs `--peak-shadow-strength`; tokens `--peak-shadow-sm/-md/-lg` and
  `--peak-z-raised/-sticky/-dropdown/-skip-link/-drawer/-dialog/-toast`; `.peak-shadow-none/-sm/-md/-lg`;
  `[aria-disabled="true"]` and `[aria-pressed="true"]` on buttons. The focus-ring audit found no gaps.
- **5.2** `.peak-only-light`, `.peak-only-dark` (nearest `data-theme` up to four levels, the
  `select.peak-scheme`, then the system); `.peak-hide-print`, `.peak-hide-screen`.
- **5.3** `hr.peak-divider` (`.short`, `.start`, `.end`, `.thick`, `.dashed`, `.dotted`, colors,
  `.vertical`) and a text divider on other elements; `html.peak-smooth-scroll`; `.peak-lift`.
- **5.4** `--peak-cols-md`, `--peak-cols-sm` (0 = unset); `.align-start/-center/-end`;
  `.peak-row-span-2`; `.reverse-stacked`; `.peak-masonry` (columns, `grid-lanes` where supported).
- **5.5** `.peak-backdrop` (the element's own `background-image`, an inset-shadow scrim,
  `--peak-backdrop-overlay`, `.light`); `.peak-cover` (`--peak-cover-offset`);
  `.peak-seam-slant/-curve/-wave` (`--peak-seam-size`). A custom property can't carry the image:
  Chromium resolves a relative `url()` in it against the stylesheet.
- **5.6** `.peak-embed` (`--peak-ratio`, iframe, video, audio); the dark-mode figure is 5.2's classes
  or `<picture>`, documented, no new CSS.
- **5.7** `li[role="separator"]` and `li.peak-menu-label` in menus; `.peak-table` (`.compact`,
  `.striped`, `.numeric`, `.sticky-header` with `--peak-table-max-height`; `.peak-numeric` cells).
  From beta.4, `peak-csv.js` (new): a table from CSV pasted in a `<pre>` or a file
  (`data-peak-csv`, `-delimiter`, `-header`, `-row-headers`).
- **5.6, from beta.4**: embeds that load on request (privacy, GDPR): `data-peak-load`, the frame in
  a `<template>`, `.peak-embed-cover` with a `--peak-load` button (`peak-commands.js`), and
  `data-peak-remember` (`localStorage` `peak-loaded-hosts`).
- **From beta.5**: the slider's script is part of Peak (§8.8), `@instacks/peak/slider`;
  `@instacks/peak-slider` is retired. The docs' slider page shows each part with CSS only and with
  the script.
- **5.8** `.peak-truncate`, `.peak-clamp` (`--peak-lines`); `.peak-skeleton` (`.text`, `.circle`);
  `.peak-counter` (from beta.6 `.dot`, and on an icon: B45, B46); `.peak-meta`; `.peak-toc`; the `dl.timeline` dots and line. From beta.6 the empty
  state is `.peak-empty` (the hero-based example needed an inline padding).
- **5.9** `.peak-banner` (+ `.peak-banner-close`; `--peak-dismiss` in `peak-commands.js`,
  `data-peak-dismiss="remember"`); `.peak-steps.horizontal`; `.peak-tab-nav`; `.peak-input`. From
  beta.7 a banner's content block drops its last margin (B48). From beta.8 a current step's description isn't bold (B49).
- **5.10** `data-peak-menu-kind` (`drawer`, `drawer-start`, `fullscreen`, `sheet-top`,
  `sheet-bottom`) with `.site-menu-close`; `.site-mega` (`--peak-mega-offset` without anchor
  positioning); `.peak-with-sidebar.shell`; `data-collapsed` on `.site-sidebar`
  (`--peak-sidebar-collapsed-width`, `.site-sidebar-toggle`, `--peak-collapse` in
  `peak-commands.js`, `data-peak-collapse="remember"`) and `.peak-sidebar-nav.icons`. No font token
  was missing [56]: body, heading and monospace stacks are inputs already; font files,
  `font-display` and preloading stay in the theme. From beta.9 an icon in a popover or mega menu link keeps its space (B50). From beta.10 the sidebar toggle and the menu's close button keep the text color when hovered or clicked (B51). From beta.11 an open dropdown in the mobile menu no longer takes the next tap (B52).

**Layout**

| Gap | Why | Priority |
|---|---|---|
| Container queries (`container-type: inline-size`, `cqi` units) on landmark and card wrappers | In Stacks the same stack can land in any column width, so components must adapt to their container, not the viewport | P1 |
| Intrinsic layout patterns: auto-fit grid (`repeat(auto-fit, minmax(min(var(--peak-grid-min), 100%), 1fr))`), stack, cluster, sidebar | Pico's `.grid` is minimal | P1 |
| `subgrid` for aligned card headers and footers in grids | Clean card rows without JS | P2 |
| Fluid spacing (`clamp()`), matching the fluid type in §1.3 | Consistent scaling | P2 |

**Accessibility and user preferences**

| Gap | Why | Priority |
|---|---|---|
| `@media (forced-colors: active)`: system colors for borders, focus rings, popovers and the dialog backdrop | Windows High Contrast users; Blades does almost nothing here | P1 |
| Automated contrast sweep across all slider values (§7.4) | Users can choose any hue and chroma. Pinning lightness helps, but yellow and cyan hues will fail somewhere. | P1 |
| 24px minimum touch targets (WCAG 2.2, criterion 2.5.8) for icon buttons, close buttons, checkboxes and small nav links | Compliance | P1 |
| `prefers-contrast: more` (stronger borders, no subtle tints) | Low-vision users | P2 |
| `prefers-reduced-transparency` (removes the dialog backdrop blur and alpha surfaces) | Users who turned off transparency | P2 |
| Logical properties throughout Peak (`margin-inline`, `inset-inline`, logical `position-area`) | Full right-to-left support; Pico is mostly physical | P2 |
| Print stylesheet (force the light scheme, show link URLs, avoid breaks inside cards) | Confirms or fixes B7 | P3 |

**Native HTML and CSS features worth adopting** (all zero-JS)

| Gap | Notes | Priority |
|---|---|---|
| Cross-page view transitions: `@view-transition { navigation: auto; }` | A large win for multi-page Stacks sites. Must respect reduced motion. | P2 |
| Customizable `<select>` (`appearance: base-select`, `::picker(select)`) | Chromium-first; progressive enhancement | P2 |
| `field-sizing: content` for textareas | Auto-growing textareas | P2 |
| `:user-invalid` / `:user-valid` styling | Pico relies on `aria-invalid`; native validation states need no JS | P2 |
| Exclusive accordions (`<details name>`) and animated ones (`::details-content` with `interpolate-size: allow-keywords`) | See also §3.5 | P2 |
| `text-wrap: balance` (headings) and `text-wrap: pretty` (body text) | Cheap typographic win | P2 |
| `scrollbar-gutter: stable` on the root | Avoids layout shift when dialogs lock scrolling | P3 |
| Scroll-driven animations (`animation-timeline: view()`) as opt-in effects | Must be off under reduced motion | P3 |
| Wide-gamut accents: `@media (color-gamut: p3)` raises chroma caps | OKLCH makes this easy | P3 |

**Architecture**

| Gap | Notes | Priority |
|---|---|---|
| ~~Sub-layers: `@layer peak.tokens, peak.base, peak.components, peak.utilities`~~ Done, with `peak.layout` (§8.5, `test/layers.test.mjs`) | Lets users insert their own layer in between | P1 |
| `@scope` for components, and an optional scoped build | See R2 | P1 |
| A small utility set: visually hidden, layout helpers, spacing | Only what a site builder needs | P2 |
| Found by the example pages (docs/EXAMPLES.md), added: `--peak-media-min` on `.peak-media` (a byline in a card), `.site-footer-nav.stacked` and headings in footer navs (link columns), `.peak-hide-below-*` / `.peak-hide-from-*` at sm/md/lg/xl (a sidebar that is a drawer on phones), group labels in `.peak-sidebar-nav` (a paragraph or heading between the lists), `<meter>` as wide as `<progress>`, `a.peak-chip[aria-current]` (the current tag in a tag list); in 1.3.0 also `article.peak-prose` (an article of running text, not a card), fields in a `.peak-cluster` at their own width (`field-sizing: content`), `.peak-card.featured`, `.peak-rating` | — | Done |
| Found by the restaurant example (`docs/EXAMPLES.md`), added in 1.9.5: `.peak-leaders`, names and values joined by a dotted line with the values at the end (a menu with prices, opening hours, a price list; a long name wraps beside its value, a further `dd` is a description below, an entry isn't split in print), and the knob `--peak-leader-style`. Not Peak's job: a gap set on a layout reaching the layouts inside it (knobs inherit by design, and the media object relies on it; documented on grids.html) | — | Done |
| Found by the docs example (`docs/EXAMPLES.md`), added in 1.9.5: sections that open in `.peak-sidebar-nav` (a `details` with a `summary`, lined up with the links, hidden like a group label in a collapsed sidebar); colors for highlighted code, from Peak's palette, for the classes highlight.js and Prism write (`src/components/highlight.css`; Peak doesn't highlight). Not built then, they need a script: the table of contents marking the section in view and a copy button on code blocks (both added since: `peak-scrollspy.js`, `peak-copy.js`, next row), search. Not Peak's job: the search itself | — | Done |
| Found by the design studio example (`docs/EXAMPLES.md`), added in 1.9.5: `.peak-breakout`, a child of `.peak-prose` as wide as the prose's parent (the parent becomes a named size container, no `100vw`); `.peak-stats.facts`, short facts with the label above and the value in body text; display type up to 8rem (B64). Not built then: scroll-in animations (scroll-driven animations would hide content in print and full-page captures until scrolled; needed a decision) and filtering a grid by the chips (needs a script, or a rule per value), both added since (`.peak-reveal`, `peak-filter.js`, two rows down); a before/after comparison slider (two figures side by side instead), an image to the window's edges inside prose (a band with a backdrop between two blocks of prose does it) | — | Done |
| Requested after the examples (1.9.5, §8.9): `peak-copy.js`, copy buttons in code blocks (`data-peak-copy` on a `<pre>` or on an element with code blocks inside; the button in `span.peak-copy`, first in the `<pre>`: a sticky float of no size at its inline end, so it stays in the corner while the code scrolls, takes no room from the lines and hides with the block; on hover and focus with a mouse, always without hover, the code then starting below it; not in print), the command `--peak-copy` (a button's `value`, or its target's text or a field's value), the words from `data-peak-copy-label`/`-done`/`-failed` on any ancestor, a status message for screen readers, the older copy command where the Clipboard API is missing and the text selected where both fail. `peak-scrollspy.js`, `data-peak-scrollspy` on any nav of links to the page's sections: `aria-current="true"` on the link of the section being read (its heading past a line a quarter down, below the sticky header's scroll-margin; the last at the end of the page; a clicked link or opened `#hash` kept while in view; a scrolling table of contents keeps the mark in view; content in a box of its own followed), styled now in the sidebar nav and the site nav too. The docs site uses both in place of its own helpers. `test/copy.test.mjs`, `test/scrollspy.test.mjs`, `test/scripts.test.mjs` | — | Done |
| Requested after the examples (1.9.5): `peak-filter.js` (`@instacks/peak/filter`), chips that filter a list, a grid or a masonry: `data-peak-filter="<id>"` on the chips, `data-peak-tags` (comma-separated, any case, spaces allowed) on the items; button chips one at a time (`aria-pressed`, now styled like a checked chip, Blades' button shadow taken off), radio chips one, checkbox chips several (the Chip stack's filter mode as it is); `""` is All; items get `hidden` (an item its author hid stays out and isn't counted; untagged items aren't filtered); `data-peak-filter-empty`, a status message (`data-peak-filter-status`, `{shown}`/`{total}`), and opt-in `data-peak-filter-url` (`?id=tag`, read on load). A CSS-only filter was considered: CSS can't compare a checked value with an item's tags, so only numbered slots would be generic; the script was chosen. `.peak-reveal`, a scroll-driven fade and rise in CSS only (`animation-timeline: view()`), done at `entry min(100%, 8rem)` so a tall section isn't faded while read and the last item on a page finishes; `.items` (each child), `.fade`, `.scale`, `.start`, `.end` (flipped in RTL), `--peak-reveal-distance`; only on screen, with view timelines and motion allowed, else shown as it is; `translate`/`scale` so `.peak-lift` still works. The studio example uses both. `test/filter.test.mjs`, `test/reveal.test.mjs`, `test/scripts.test.mjs` | — | Done |
| Found by the conference example (`docs/EXAMPLES.md`), added in 1.9.5: table options `.stacked` (below 40rem of the wrapper's width, a container query, each row becomes a block, its row header on top and each cell labelled by `data-label`; the header row visually hidden, kept for screen readers; for a schedule with rooms side by side), `.sticky-column` (the row headers stay while the table scrolls sideways, on a solid background, `--peak-table-sticky-background` inside a card; stripes and muted rows laid over it; the corner above the sticky header row), `.align-start` (cells at the top), and `tr.muted` (a break, a note, a subtotal); `.peak-tabs.vertical` (the tabs in a column beside the panel from 768px, `--peak-tabs-width`, a row below); `.peak-card.unavailable` (sold out, booked out: flat and muted, a card link takes no clicks, badges keep their colors); a tab nav in the sticky header as a section navigation (B69, `--peak-scroll-offset`). A countdown to the event needed a script: built since as `peak-countdown.js` (next row; the example uses it) | — | Done |
| Requested after the conference example (1.9.5, §8.9): `peak-countdown.js` (`@instacks/peak/countdown`), a countdown to a date and time: `data-peak-countdown="<ISO date and time, with an offset>"`, and inside it `data-peak-countdown-unit` (days, hours, minutes, seconds) on the elements that get the number left. The largest unit shown takes the rest, those below get two digits in the page's language, the smallest is rounded up (0 at the moment itself); it changes only when the smallest unit does, stops in a hidden tab and catches up. At the moment: `data-peak-countdown-done`, and elements with `data-peak-countdown-after` show and `-before` hide (on or inside the countdown, or anywhere with its id). No live announcements; no CSS. Documented on `data.html#countdown`; `test/countdown.test.mjs` (Playwright's clock, both builds) | — | Done |
| Requested after the project templates (1.11.0, §8.9): `peak-form.js` (`@instacks/peak/form`). `data-peak-validate` on a form: the browser's validation (constraints, `setCustomValidity()`) with Peak's markup in place of its bubbles: `aria-invalid` and a `<small>` message named first in `aria-describedby` (after the field, its `.peak-input`, a checkbox's label or a radio group's fieldset; a hint stays second; a server's `<small data-peak-error>` reused), the browser's words (a `pattern`'s `title` after them, as in the browser's bubble) or `data-peak-error-<state>` on the field or an ancestor, the focus on the first invalid field or on the `data-peak-summary` (links to the fields, a title by plural rules); checked again as a field changes; `formnovalidate` respected; an invalid form stops before the form's own submit handlers. `data-peak-count`: a counter (`small.peak-count`, tabular, red at the limit; read out at a pause near it). `data-peak-submit-once`: `aria-disabled`/`aria-busy` until the visitor returns or 10 s. `peak-toast.js` (`@instacks/peak/toast`, `window.PeakToast`, types): `data-peak-toast-duration` (at least 2 s; held on hover, focus and in a background tab; never for a toast with an action of its own, WCAG 2.2.1), `data-peak-toast` on a button (or on a form: shown when it's sent, so only once valid), `data-peak-toast-open` (by an address parameter, taken out), every opening read out in a status or an alert region of its own (the role taken off the toast), toasts stacked in their corner (`--peak-toast-offset`), `PeakToast.show({ message, variant, duration, close })` and `hide()`. Documented on `forms.html#validation-script`, `#counter`, `callouts.html#toast-script`; `test/form.test.mjs`, `test/toast.test.mjs` (Playwright's clock), `test/scripts.test.mjs` | — | Done |
| Requested by the studio example (1.11.0): a before/after comparison, `.peak-compare`, without a script. The first image sets the size; the second, in a `<picture>`, lies over it from the line to the end (its image as wide as the compare, `100cqi`, so it keeps the first one's scale). The line is a native range input over the whole image (drag, click anywhere, arrow keys, touch, screen readers); CSS can't read its value, so the `<picture>` and the handle (the compare's `::after`) are anchored to the range's thumb (`anchor-name` on `::-webkit-slider-thumb`/`::-moz-range-thumb`, `anchor-scope` per compare). The anchor must come before what it positions, which is why the range precedes the `<picture>` and the handle is an `::after`. Without anchor positioning the line stays in the middle and the range is hidden. Right to left, the first image is on the right. Measured in Chromium; checked by hand on an iPhone (WebKit, 24 Dec 2026): anchor positioning, the line following the thumb, several compares, right to left, and dragging with the 2px thumb all work. Firefox not checked yet. `elements.html#compare`, the studio case page; `test/compare.test.mjs` | — | Done |
| Found by the club example (`docs/EXAMPLES.md`), added in 1.9.5: `.peak-date` (a calendar leaf on a `<time>`: the month on a filled band, the day large, an optional weekday or time muted; `.secondary`, `.accent`, `.contrast`; `--peak-date-size` so dates line up; `badges.html#date`); `.peak-list` (items separated by lines, without bullets or indent, a media item without its margin) with `.files` (downloads: a document icon in the link color, the type and size on the line below; `--peak-list-icon`; `elements.html#list`); long forms in sections (a `<legend>` with a heading size is the section's title, in the heading font, weight and color, with more space after the section; `forms.html#long-forms`, with two fields to a row and an error summary in a danger callout); `data-peak-filter-group` in `peak-filter.js` (a month's heading and its events hide while none of them shows; `badges.html#filter`); and B71–B74. `test/club.test.mjs`, `test/filter.test.mjs` | — | Done |
| Found by the SaaS example (`docs/EXAMPLES.md`), added in 1.9.5: `.peak-segmented` (radio buttons as one row of joined buttons, the chosen one raised on a sunken track, the radios hidden but focusable) with `.peak-choice` and `data-peak-choice` (content that shows only while its radio is checked: monthly or yearly prices on every plan without a script; `forms.html#segmented`); `.peak-card.raised` (the recommended plan taller than the cards beside it, `--peak-card-raise`; `cards.html#raised`); the built-in icons `.check` and `.minus` (`icons.html#check-and-minus`); `.peak-list.checks` (features with check marks, a dash for a muted item; `elements.html#list`); `.peak-logos` (a logo wall: even cells, logos the same height, centered, two to a row on a phone; `.muted`, `.boxed`; `--peak-logo-height`, `--peak-logos-min`; `grids.html#logos`); and B75–B78. A test that every example's theme sets only inputs from `tokens.json` (the club example had set `--peak-font-family-sans-serif`, no input, so its font never applied; fixed). `test/saas.test.mjs`, `test/docs.test.mjs` | — | Done |
| Found by the photographer example (`docs/EXAMPLES.md`), added in 1.9.5: `data-nav-style="overlay"` (a header that lies over the picture that starts the page, in the dark scheme's colors on a dark fade; `navigation.html#overlay`); `.peak-slider.cover` (a slider that fills the screen, square corners, the autoplay toggle at the bottom; `slider.html#cover`); a `.peak-backdrop` whose image is an `<img>` or `<picture>` first child (responsive sources, a portrait crop, lazy loading, alt text), with `.fade` (the scrim fades out toward the top, the content at the bottom) and `--peak-backdrop-ratio` (`layout.html#backdrop-picture`); the heading weights' range from 100 (was 400, and 300 for h1 and h4–h6) for a thin heading font (`tokens.json`, `typography.html`); a page that is dark by default, documented (`data-theme="dark"` on `<html>`, the dark option selected: Peak and `peak-scheme.js` already did it; `theming.html#dark-default`); and B79–B82. `test/photo.test.mjs` | — | Done |
| Found by the CV example (`docs/EXAMPLES.md`), added in 1.9.5: `.peak-meters` (a list of labelled meters or progress bars: the label and its value on one line, the bar below at full width; `.thin`; `--peak-meters-min` for columns; `elements.html#meters`); `dl.timeline.compact` (a denser timeline for a CV or a sidebar; `elements.html#timeline-compact`); `--peak-content-min` (the narrowest share of a sidebar layout's content column, 60% by default, before the sidebar wraps; 55% keeps two columns on A4; `grids.html`); `.peak-break-before`, `.peak-break-after`, `.peak-break-avoid` (page breaks) and `.peak-print-urls` (link addresses printed outside `.peak-prose`; `utilities.html#page-breaks`); the `--peak-print` command (`peak-commands.js`: a button that opens the print dialog; `utilities.html#print`); and B83–B89. `test/cv.test.mjs` | — | Done |
| Found by the example pages, deferred: an icon button for table rows and toolbars (`⋯`, close; Pico has one button size on purpose, so a square icon button rather than a size scale) | Decide the names first | P3 |
| ~~A horizontal scroll-snap row (carousels, logo strips, card rows on phones, a product image gallery)~~ Done in 1.8.0: `.peak-slider` (§8.8), with `.below`, five knobs and `dialog.peak-lightbox` | — | Done |
| Found by the example pages, not planned: charts (a component of its own, and anything beyond bars needs SVG or script: the docs point to inline SVG or a CSS-only chart library instead); a quantity stepper's +/− buttons (need script; number inputs have arrows) | — | Won't do |
| Components Pico lacks but a site theme needs: callout/alert (status tokens from §1.3), badge, toast (a `popover="manual"`), tabs (exclusive `details`) | Keep them classless or attribute-driven where possible | P2 |

**Tooling and quality**

| Gap | Notes | Priority |
|---|---|---|
| Single source of truth: `tokens.json` → generated `tokens.css`, docs and editor controls | Otherwise the CSS and an editor's sliders drift apart | P1 |
| Playwright smoke tests (computed styles, see Appendix A) plus visual-regression screenshots in light, dark, nested-theme and RTL modes | No test suite exists yet | P1 |
| Stylelint with a browser-compatibility check against the `browserslist` field | Catches syntax above the browser floor | P2 |
| Size budget in CI | See R4 | P2 |
| Changelog, semver policy for tokens, CDN builds (jsDelivr from npm), documentation page | Needed for a public framework | P2 |

### 7.4 Contrast sweep test (spec)

- Render a fixture with every semantic pair: text on bg, text on surface, muted on bg, primary as
  link text on bg, on-primary on primary, each status text on its subtle background, and each
  on-status color on its status color.
- Sweep `--peak-hue` from 0 to 360 in steps of 10, `--peak-chroma` over {0.05, 0.16, 0.30}, the
  status hues over their defaults ±30, and both light and dark schemes.
- Read computed colors in Chromium, convert them to sRGB, and assert WCAG 2 ratios: 4.5:1 for
  body text, 3:1 for large text, UI components and focus rings. Optionally also report APCA Lc.
- Failures show which slider ranges to clamp, or which lightness anchors to adjust in §1.3.

### 7.5 Single-source tokens (sketch)

```jsonc
// tokens.json (sketch)
{
  "hue":    { "type": "number", "default": 250, "min": 0, "max": 360, "step": 1, "label": "Brand hue" },
  "chroma": { "type": "number", "default": 0.16, "min": 0, "max": 0.3, "step": 0.005, "label": "Brand saturation" },
  "radius": { "type": "length", "unit": "rem", "default": 0.375, "min": 0, "max": 1.5, "step": 0.0625, "label": "Corner radius" }
}
```

A small Node script generates three things from this file: the `@property` rules and `:root`
defaults in `tokens.css`, the token reference table in the docs, and (in downstream editors)
their controls.

### 7.6 Review of the original prompt

The starting prompt for this plan came from another AI tool. It was a good starting point, but it
was written without looking at Blades. Keep this in mind when reusing it:

| The prompt said | Reality | Where it's handled |
|---|---|---|
| Keep upstream untouched; a `--peak-*` API; worry about Lightning CSS | Right instincts | §1, §4, CLAUDE.md |
| Upgrade dropdowns to native popover + anchor positioning | Blades already has this; Peak can only extend it | §0, §2.2 |
| Add `@starting-style` transitions for dialogs and popovers | Blades already has entry transitions; the real gaps are exit transitions and `::backdrop` | §0, §3 |
| Upgrade `[data-tooltip]` to native popover | Not possible in CSS: the tooltip text is a pseudo-element, and `popover` must be an HTML attribute | §2.4 (anchored pseudo-elements, plus an opt-in `popover="hint"` pattern) |
| Use `@supports not (anchor-name: --a)` fallbacks | Not enough: some browsers support `anchor-name` with older property names, and shared names need `anchor-scope` | §2.1 |
| Make sure Lightning CSS doesn't strip `light-dark()` or `oklch(from …)` | Nothing is stripped. The real problems are the build targets polyfilling `light-dark()` and the reordered `transition-behavior`. | §4.1, §4.3, §3.1 |
| Respect `prefers-reduced-motion` | Blades' `!important` rule already enforces it and Peak can't override it; only `::backdrop` is uncovered | §3.4 |

### 7.7 A sticky overlay header (done in 2.0.4)

**Asked for:** `data-peak-nav-style="overlay"` with `.nav-sticky` keeps the header in view. Today
the overlay header is `position: absolute` and scrolls away, and `.nav-sticky` doesn't apply to it
(`site.css`): its light text on a dark fade would lie over the light content further down. A
sticky one needs two looks: transparent over the picture the page starts with, solid once that
picture has passed under it.

**How, CSS only:** a scroll-driven animation on the header, driven by the view timeline of the
picture (the first child of `.site-main`), not by the page's scroll position, so it switches where
the picture ends, whatever its height.

```css
@property --_peak-nav-solid { syntax: "<number>"; inherits: true; initial-value: 0; }

:scope:has(.site-header[data-peak-nav-style="overlay"].nav-sticky):has(.site-main > :first-child) {
  timeline-scope: --peak-nav-picture;
  & .site-main > :first-child { view-timeline: --peak-nav-picture block; --peak-cover-offset: 0px; }
  @media screen {
    @supports (animation-timeline: view()) {
      & .site-header[data-peak-nav-style="overlay"].nav-sticky {
        position: fixed;
        background: linear-gradient(oklch(0.12 0 0 / calc(0.6 - 0.6 * var(--_peak-nav-solid))), oklch(0.12 0 0 / 0));
        background-color: color-mix(in oklab, var(--pico-background-color) calc(100% * var(--_peak-nav-solid)), transparent);
        animation: peak-nav-solid linear both;
        animation-timeline: --peak-nav-picture;
        animation-range: cover calc(100% - var(--peak-header-height, 4rem) - 2rem) cover calc(100% - var(--peak-header-height, 4rem));
      }
    }
  }
}
@keyframes peak-nav-solid { to { --_peak-nav-solid: 1; color-scheme: inherit; } }
```

**Measured in a spike** (Chromium 158, Peak 2.0.2's global build, 26 Dec 2026):

- `position: fixed` keeps it out of the flow, as `absolute` does now: the picture still starts at
  the top of the window and fills it (`--peak-cover-offset: 0px` on it).
- The switch lands where the picture's end edge meets the header's bottom: an 800px cover under a
  4rem header was solid at 736px scrolled, faded in over the 2rem before.
- **Only a number may be animated.** Animating `background-color: var(--pico-background-color)`
  kept the dark scheme's value after `color-scheme` had flipped: the keyframe's value is computed
  with the header's own scheme. Animating `--_peak-nav-solid` and mixing the colors in the
  header's rule resolves them in the scheme the header has at that moment: on a light page the
  header turns light with dark text, on a dark page it stays dark. `color-scheme: inherit` works in
  the keyframe (it flips at half way, with the fade at half).
- **Reduced motion:** Blades sets `animation-duration: 1ms !important` and `animation-delay: -1ms`.
  The animation then ends where its range starts, so the header switches at once, 2rem early. That
  is acceptable (no fade, no movement), and no extra rule is needed.
- **Print:** `@media screen` keeps it absolute in print (a fixed header would repeat on every
  page).

**Support** (MDN browser-compat-data 8.1.14): `animation-timeline`, `view-timeline`,
`timeline-scope`, `animation-range`: Chrome 115/116, Safari 26, Firefox 159 (27 Oct 2026). An
older browser gets today's behaviour: the header scrolls away (the rules sit in `@supports`).

**To build** (each with a test):

1. The rules above in `site.css`, replacing "`.nav-sticky` doesn't apply" in the overlay's
   comment. Both builds: the global one, and the scoped one with the page as scope root.
2. **Guards.** Only when the picture exists (`:has(.site-main > :first-child)`): without a
   timeline the animation does nothing and a fixed, transparent header would lie over the text.
   Only on screen, with view timelines.
3. **What stays clear of the header:** `--_peak-header` (jump targets, a sticky aside, a sticky
   tab navigation, covers further down) counts an overlay header too once it is sticky and
   supported; the first child keeps the whole window (`--peak-cover-offset: 0px`).
4. **The scoped build with parts of the page as roots** (the header a root of its own, the
   picture another): `timeline-scope` must be on a common ancestor, outside every root. Measure
   whether an unscoped rule like `html:has(.site-header[data-peak-nav-style="overlay"].nav-sticky)
   { timeline-scope: --peak-nav-picture }`, plus the view timeline on `.site-main > .peak:first-child`,
   works (as the rules kept outside `@scope` for B140). If not, the header scrolls away there, as
   now, and the docs say so.
5. **Checks:** light and dark, the scheme switch, reduced motion, print, forced colors (Canvas
   behind the header once solid), right to left, the open mobile menu and a dropdown while
   solid, a page whose first child is short (a heading: the header turns solid almost at once), a
   page that is shorter than the window. Firefox and WebKit by hand (iPhone), as for `.peak-compare`.
6. **Lightning CSS:** check the minified output keeps `animation-timeline` after the `animation`
   shorthand (the shorthand resets it; §4.3 found a similar reordering for `transition-behavior`).
7. **Docs:** `navigation.html#overlay`, a sticky example; the photographer example's home page
   with `.nav-sticky`. `classes.json`: the combination on `data-peak-nav-style`. No new input or
   class.

**Release:** 2.0.4 (decided 26 Dec 2026: a patch release, although it is new behaviour).
`.nav-sticky` on an overlay header had no effect; now it keeps the header in view. A site that set
both by accident changes, so the release notes say so.

**Decided** (26 Dec 2026): the solid look is the page background, as a plain sticky header (no line
below); it fades over 2rem of scrolling; the photographer example's home and series pages are
sticky.

**As built** (`site.css`, `test/overlay-sticky.test.mjs`, `navigation.html#overlay-sticky`):

- **The page's color is read on the scope root**, not in the header: mixing
  `var(--pico-background-color)` in the header's rule resolved it in the header's own scheme, dark
  until the switch half way, so on a light page a dark background faded in and jumped to light at
  half way. `--_peak-page-bg` is a registered `<color>` set on the scope root, so it is computed
  there, in the page's scheme, and inherited as a color.
- **A header that is a scope root of its own** (scoped build, item 4) can't see the picture and
  scrolls away, as before (tested). Measured, not built: the timeline could be named on `<html>`
  outside `@scope`, but the page's color can't be read there (the bridge exists only inside the
  scope roots), and in the header's own root it is computed in the dark scheme.
- The links take their color transition (Blades) after the switch; the test waits for it.
- A page that doesn't scroll has no active timeline: the header stays transparent at the top, as a
  plain overlay header does.
- Forced colors: the solid header's background is opaque (Canvas). Lightning CSS keeps
  `animation-timeline` after the shorthand (it reorders the shorthand's values only).

---

### 7.8 A header a page builder builds (2.0.5)

For the Navigation stack of the Stacks theme, all opt-in, useful for any shared menu:

- `.site-header` as the first child of `.site-main`: the main's top padding goes below it. In the scoped build
  with the header as a scope root of its own the rule can't match (nor does it stick there, as before).
- `peak-current.js` (`data-peak-current`, §8.9): marks the links to this page, for a menu that is the same on every
  page. `aria-current` written in the page always wins.
- `data-peak-link-style` on `.site-nav`: one link color for the bar's links and toggles.
- `.site-mega` in a `details.dropdown`: a popover is always `position: absolute` or `fixed` (the top layer),
  so it can't open in place in a folded menu; a `details` can. `summary.site-dropdown-toggle` is drawn as a link.
- `.site-search`: a search field, a form or Siteweiser's widget, is 14rem wide in the bar and as wide as a folded
  menu. The widget takes Peak's colors through its `--sw-*` properties. Its results open below the field; a folded
  menu scrolls and would cut them off, so the menu makes room for them while the field has the focus.
- Headings of a card or an article in a `.site-mega` keep their size (they were drawn as column labels).

## 8. Implementation notes

What was built, where it departs from §1–§3, and why. Everything here is covered by `npm test`
(Chromium only).

### 8.1 Tokens

- **Lengths are not registered.** An `@property` `initial-value` of `1rem` is invalid (not
  computationally independent), which drops the whole rule. Registering with a `px` initial value
  would also compute `rem` to px where the property is declared: on `:root` that is the browser
  default, so spacing would stop following the fluid root size. Unregistered lengths stay token
  streams and resolve where they are used, like `--pico-spacing`.
- **`--peak-brand` and `--peak-font-family-heading` have no default.** They are read as
  `var(--peak-brand, oklch(0.6 var(--peak-chroma) var(--peak-hue)))`. A default declared on
  `:root` would be substituted there, so `--peak-hue` on a `[data-peak-scope]` would not reach the
  brand color, and a redeclaration on theme roots would override a user's picker value.
- **`light-dark()` is always outermost.** Each scheme is derived from a plain origin, never via
  `oklch(from light-dark(…) …)` or `color-mix()` over a `light-dark()` value, so no engine has to
  support those combinations (the plan's Chromium-only verification is no longer load-bearing).
  The cost: overriding `--peak-primary` doesn't recompute its hover, subtle or underline
  variants. Use the inputs to theme. h3–h6 colors are direct lightness steps (15/30/45/60% from
  heading to muted) instead of `color-mix()`.
- **Neutrals follow the brand hue**, including a picked `--peak-brand`
  (`oklch(from var(--_peak-brand) L var(--peak-neutral-chroma) h)`), so the picker tints surfaces
  like the hue slider does.
- **Contrast sweep (§7.4) results.** With the §1.3 anchors, 67 light-scheme brand pairs and 21
  status pairs failed (worst 3.4:1, cyan and green at chroma 0.3: out of sRGB gamut, and clipping
  makes them lighter). Fixes, now passing for hue 0–360 × chroma {0.05, 0.16, 0.30} and status
  hue ±30 × chroma {0.15, 0.25}:
  - light scheme: L is lowered by `c × (0.08 + 0.3 × max(0, cos(h − 180°)))` (`--_peak-gamut-shift`,
    a token stream using the `c`/`h` channel keywords, so it is only valid inside relative color).
    Default hue 250 / chroma 0.16 lands at L ≈ 0.515 instead of 0.54;
  - dark scheme: chroma is capped at 0.26 (a clipped red can't get lighter), primary L 0.72, text
    hover 0.79, and **button hover goes lighter (0.80)** instead of darker, which keeps the dark
    on-primary text readable on violet hues.
- **Bridge scope.** Variables Blades derives from others on `:root` only (accordion, range,
  switch, card and dropdown shadows, code `kbd`, group focus rings, block spacing, grid gaps) are
  redeclared, so `[data-peak-scope]` sections recompute them. Size and spacing bridges skip
  Blades' `[data-compact]` areas (`:not([data-compact], [data-compact] *)`) so compact mode keeps
  working; Peak's size inputs don't apply there. Root typography (`--pico-font-family`,
  `-line-height`, `-font-weight`, `-font-size`) is bridged on `:root` only, because Blades sets
  those per element (`code`, `kbd`, `small`, `thead th`).
- **Extra bridge rows** beyond §1.4: `--pico-box-shadow` (new `--peak-shadow`), table stripes,
  switch track, range track and thumb, progress track. The test "no --pico-* color keeps Blades'
  default value" guards against leaks; only `--pico-switch-color` (white thumb) is kept on purpose.
- **Spacing scale values:** 3xs 0.25, 2xs 0.5, xs 0.75, s 1, m 1.5, l 2, xl 3, 2xl 4, 3xl 6 ×
  `--peak-spacing` (§1.3 listed seven factors for nine names).
- **B7 confirmed fixed:** with a dark preference, print media now computes `color-scheme: light`.

### 8.2 Transitions (`src/starting-style.css`)

- **`::backdrop` fades by `opacity`, not `background-color`.** A closing `[closedby]` dialog stops
  matching Blades' `dialog:modal[closedby]::backdrop`, so a color transition would snap to the UA
  backdrop first. Peak keeps Blades' overlay color and blur on `dialog[closedby]::backdrop` and
  fades the box. Classic dialogs keep the UA backdrop and fade it too.
- **A closing `[closedby]` dialog would paint Pico's full-screen overlay on itself** (it falls back
  to the classic `dialog` rules). `dialog[closedby]:not([open])` clears that; the box geometry of
  both layouts matches, so nothing else jumps.
- `translate` was missing from the §3.3 `transition` list, so the slide never animated.
- `::backdrop` can't go inside `:is()`; the Pico-JS rule lists it as a separate selector.
- **Known limit with Pico's modal JS:** it calls `close()` after removing `.modal-is-closing`, so
  the exit transition runs once more after its own animation. There's no CSS hook for that
  moment; pages using the script can set `dialog { transition: none }`.

### 8.3 Popovers and anchoring (`src/popover-anchor.css`)

- Spike A confirmed in Chromium 157: a `position: fixed` `::before` anchors to its own element.
  Safari is not verified.
- **Anchored tooltips are only rendered while shown** (`display: none` otherwise). Anchor
  positioning remembers the last fallback that fit, so a hidden bubble that was below the fold at
  load flipped to the top and stayed there after scrolling.
- Tooltip placements use physical `position-area` keywords (`top`, `bottom`, `left`, `right`),
  matching the physical `data-placement` values the author wrote.
- A `[data-peak-anchor]` wrapper also opts its generic child popover into anchoring, not only the
  attribute on the popover itself.
- The explicit scoped anchor takes precedence over the implicit one, so a popover opened from a
  button elsewhere still sits by its sibling trigger.
- **Not done:** the open-state trigger affordance (§2.2 item 6; Pico's button state variables are
  per variant, so it can't be done without copying those selectors), the coarse-pointer bottom
  sheet fallback, and the direction-aware slide / caret via `@container anchored(…)` (supported
  in Chromium 157).

### 8.4 Tooling

- `npm test` builds `dist/peak.css` and runs `node --test "test/*.test.mjs"` against fixtures in
  `test/fixtures/`. Playwright is **not** a dependency: the tests use the copy installed in the
  environment (preinstalled in cloud sessions; locally `npm i -g playwright`, then
  `npx playwright install chromium`, with `NODE_PATH` pointing at global modules).
- `npm run watch` uses `node --watch-path=src` to drive the CLI.
- `lightningcss-cli` is pinned to `1.33.0` to match `allowScripts`; Blades to `~3.1.6` (R1).

### 8.5 Scoping (step 3, R2): both builds

Decision: option (c). `dist/peak.css` stays global for the public framework;
`dist/peak.scoped.css` (`@instacks/peak/scoped`) is for pages shared with third-party code.

- **Mechanism.** Lightning CSS can't wrap imports in `@scope`, so `scripts/build-scoped.mjs`
  bundles `src/peak.scoped.css` and wraps each layer's body in
  `@scope (.peak) to (.peak-ignore)`. `@keyframes`, `@property` and `@font-face` stay outside the
  wrapper (Chromium accepts them inside, other engines are unverified); the script fails on a
  nested one. It also restores the `@layer` order statement (B11; now `blades, peak.tokens, … peak.utilities`, read from `src/peak.css`) and keeps Blades first,
  because the minifier drops the statement again and merges the `peak` blocks.
- **Theme roots are `:scope`.** Blades already writes `:scope`, which is `:root` at the top level
  and the scope root inside `@scope`, so Peak switched from `:root` to `:scope`. Verified in
  Chromium: selectors inside `@scope` can't match ancestors outside the scope root (`.outer .x`
  fails), and `:where(:scope, …)` matches the root.
- **Inputs stay global.** `src/inputs.css` (`@property` and the `:root` defaults, only `--peak-*`
  names) is added unscoped, so `:root { --peak-hue: … }` works in both builds. Its defaults can't
  reference `--pico-*`, which only exist inside the scope; `--peak-font-family` is now read with a
  fallback like `--peak-brand`.
- **Root size.** `rem` refers to `<html>`. On a nested `.peak` the fluid size is turned off
  (`src/scoped.css`: `:scope:not(:root) { --pico-font-size: 100% }`), so text, rem-based headings
  and spacing stay in proportion; `.peak` on `<html>` keeps it.
- **Limits.** Inherited properties (color, font) flow into `.peak-ignore`. Pico's modal-JS classes
  live on `<html>`, so that rule only matches with `.peak` on `<html>` (Blades' own conditional
  build has the same limit). `@scope` needs Chrome 118, Safari 17.4 and **Firefox 146** (December
  2025), above the Firefox 128 floor of the global build; older browsers drop the whole scoped
  stylesheet.
- Covered by `test/scoped.test.mjs` for both the plain and the minified file.

### 8.6 Page builders

Peak keeps what any page builder needs: the scoped build (§8.5) and the `.stacks_in` overrides
for Stacks 6 in `src/stacks.css`. Theme-specific notes (and issues B14–B16) live with that theme.

### 8.7 Issue status (§5)

B1, B2, B3, B4, B5, B6, B7, B8, B9, B10 and B12 are fixed. B11 (`@layer` statement dropped from
the output) is unchanged; with sub-layers the order comes from first appearance, which
`test/layers.test.mjs` checks in all four dist files; the scoped build restores the statement. B13: both files are implemented and the README documents
the inputs and markup. B14, B15 and B16 concerned a theme built on Peak and are tracked there.
B17, B18 and B19 (found while building the documentation site), B20 (found on the published docs) B21 (found by the Stacks theme's stack probe), and B22 and B23 (found while building its stacks) are fixed.

### 8.8 Slider and lightbox (1.8.0, `src/components/slider.css`)

- **Scroll-snap, not transforms.** The track is the scroll container, so swiping, trackpads, Shift
  + wheel and the arrow keys work without script, and the optional script
  (`peak-slider.js`; the separate package `@instacks/peak-slider` until 1.9) only scrolls it. Names: `.peak-slider`,
  `.peak-slider-track`, and the script's parts `.peak-slider-prev/-next/-play/-caption/-dots`;
  `dialog.peak-lightbox` and `.peak-lightbox-thumb`.
- **CSS carousels are progressive.** `::scroll-button()` and `::scroll-marker` (Chromium 135+) give
  buttons and dots without script, behind `@supports selector(…)`, one rule per pseudo-element (a
  selector list with an unknown pseudo-element is void). Lightning CSS 1.33 passes them through
  unchanged (it writes `> *::scroll-marker` as `> ::scroll-marker`, which is equivalent).
  `getComputedStyle(track, "::scroll-button(inline-end)").content` reads `normal` once
  `content: none` turns one off. Playwright's aria snapshot doesn't list pseudo-elements; the test
  reads their names from CDP's accessibility tree. Alt text with a counter
  (`"" / "Slide " counter(peak-slide)`) names the markers.
- **Real parts win by `:has()`.** Where a slider has `.peak-slider-prev/-next` or `.peak-slider-dots`
  (script or markup), `content: none` and `scroll-marker-group: none` turn the CSS ones off.
- **Overlay colors don't follow the scheme.** Controls on photos are white on a dark translucent
  scrim in both schemes; icons are white SVG backgrounds, since `::scroll-button` can't hold a mask
  child. `.below` (controls under the track, on the page) uses mid grey `oklch(0.5 0 0)`: 3:1
  against both schemes' backgrounds and under the white icons.
- **No `role="group"` on slides.** The APG carousel pattern puts it on each slide, but Blades
  (from Pico) styles every `[role="group"]` as an input group: `inline-flex`, no card shadow, no
  bottom margin on its children, and group styling on any button, input or select inside. The
  script leaves slides without a role and makes off-screen ones `inert`.
- **The script joined Peak in 1.9.0-beta.5** (`src/js/peak-slider.js`, from `instacks/peak-slider`
  1.2.0, unchanged but for its header; its tests are `test/slider-script.test.mjs`). It is Peak's
  only script built by rollup (`rollup.config.mjs`): UMD (`dist/peak-slider.js`, `.min.js`) for a
  `<script>` tag and an ES module (`.mjs`, the `./slider` export, types in
  `dist/peak-slider.d.ts`), each with a source map. The docs load it on every page; it starts only
  `[data-peak-slider]` and `[data-peak-gallery]`, so the slider page's CSS-only examples (no
  attribute, thumbnails without `data-peak-slide`) stay CSS only next to the script's. From
  1.9.1 every script is built that way (§8.9).
- **Lightbox backdrop.** `starting-style.css`'s `dialog[closedby]::backdrop` comes later in the
  layer, so the lightbox's backdrop rule repeats with `[closedby]` to be a step more specific. The
  backdrop, not the dialog, is dark, because a closing `[closedby]` dialog loses its background.

### 8.9 Scripts (1.9.1)

Until 1.9.0 the scripts were built two ways: `peak-scheme.js`, `peak-commands.js` and
`peak-csv.js` were copied from `src/js/` as they were (no minified file), and only
`peak-slider.js` went through rollup. From 1.9.1, `rollup.config.mjs` builds every script in
`src/js/` the same way:

- **Three files and their source maps** in `dist/`: `<name>.js` (readable, with the script's
  header comment), `<name>.min.js` (minified; only a one-line banner survives: package, version,
  license, docs address) and `<name>.mjs` (an ES module, the `import` condition of each export).
  All three start with the banner. The paths of 1.9.0 are unchanged, so `<script>` tags, the
  `default`/`require` conditions and the Stacks theme's copies keep working.
- **IIFE or UMD.** A script without exports (scheme, commands, CSV) is an IIFE: rollup's UMD hands
  such a script to an AMD loader's `define()` (RequireJS on the page) and it would never run. A
  script with an export (the slider, and `peak.js`, which carries it) stays UMD and sets
  `window.PeakSlider`.
- **`peak.js`: all of them in one file** (`@instacks/peak/js`, `dist/peak.min.js`, types
  `dist/peak.d.ts`), in the order scheme, commands, CSV, slider. In `<head>` without `defer` it
  keeps the scheme's and the remembered banner's before-the-first-paint promise; the rest waits for
  the document. The docs site loads it on every page in place of the four tags.
- **Once per page.** With a combined file, a page can get a script twice (the Stacks theme links
  `peak-commands.js`; a user adds `peak.js`). Two copies of the commands script toggled a
  collapsible sidebar open and shut again on one click; two slider scripts drew every slider's
  buttons twice. Each script now sets a flag (`Symbol.for("@instacks/peak/<name>")` on
  `globalThis`) and a second copy does nothing; a second slider class still works when called.
- Tests: `test/scripts.test.mjs` (the files and banners, IIFE vs UMD, the exports, `peak.js` and
  `peak.min.js` in `<head>`, `peak.mjs` as a module, the minified scripts with an AMD loader on the
  page, and a script loaded twice: that test fails without the flags).
- **New scripts (1.9.5):** `peak-copy.js` (`@instacks/peak/copy`), `peak-scrollspy.js`
  (`@instacks/peak/scrollspy`), `peak-filter.js` (`@instacks/peak/filter`) and
  `peak-countdown.js` (`@instacks/peak/countdown`), built the same way and IIFEs (no exports);
  `peak.js` now carries scheme, commands, CSV, copy, scrollspy, filter, countdown and slider, in
  that order. A new script goes into
  `rollup.config.mjs`'s list, `package.json`'s exports, `peak.js`, `test/scripts.test.mjs` and the
  scripts table on getting-started.html.
- **`peak-current.js` (2.0.5, `@instacks/peak/current`):** it compares each link in a
  `[data-peak-current]` with the address: same origin, path (`/shop`, `/shop/` and `/shop/index.html` are one page)
  and, if the link has one, query; again when content is added. A link with a `#…`, or an `aria-current` of its own, is left alone.
- **New scripts (1.11.0):** `peak-form.js` (`@instacks/peak/form`, an IIFE) and `peak-toast.js`
  (`@instacks/peak/toast`). The toast script has an export (`PeakToast`, types in
  `dist/peak-toast.d.ts`) but is built as an IIFE that sets `window.PeakToast`, not as UMD: with an
  AMD loader on the page, UMD would hand it to `define()` and its toasts would never close (the
  scripts test loads it with one). Inside `peak.js` it sets the global itself, since `peak.js`'s
  export is the slider. `peak.js` now carries scheme, commands, CSV, copy, scrollspy, filter,
  countdown, form, toast and slider, in that order.

---

## Appendix A: How the findings were verified

Environment: Node 22, `lightningcss-cli@1.33.0`, `@sveti/blades@3.1.4`, and headless Chromium
via the globally installed Playwright.

**Build checks** (run after `npm run build`, or with alternative targets):
```bash
grep -c 'lightningcss-light' dist/peak.css      # light-dark() polyfill count: 182 today, must be 0
grep -c 'light-dark(' dist/peak.css             # native light-dark() count: 0 today
grep -c ':lang(ae)' dist/peak.css               # :dir() rewritten into :lang() lists
npx lightningcss --bundle --targets 'chrome 125, firefox 128, safari 18' src/peak.css -o /tmp/modern.css
```

**Computed-style probe.** This is a CommonJS script kept outside the repo, so it can use the global
Playwright. Load the page with `page.goto('file://…')`; `setContent()` runs on `about:blank`, which
can't load `file://` stylesheets.
```js
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const css = process.argv[2];
  const html = `<link rel="stylesheet" href="file://${css}">
    <section data-theme="dark"><p id="t" style="color: var(--peak-text)">x</p></section>
    <section style="color-scheme: dark"><p id="u" style="color: var(--peak-text)">x</p></section>`;
  fs.writeFileSync('/tmp/probe.html', html);
  const browser = await chromium.launch();
  for (const colorScheme of ['light', 'dark']) {
    const page = await browser.newPage({ colorScheme });
    await page.goto('file:///tmp/probe.html');
    console.log(colorScheme, await page.evaluate(() => ({
      nestedDataTheme: getComputedStyle(t).color,  // expect the dark-mode text (L ≈ 0.91)
      nestedColorScheme: getComputedStyle(u).color
    })));
  }
  await browser.close();
})();
```

The same pattern verified these other findings:
- link underline and h1 colors (B4);
- the `--peak-hue` override on a section having no effect (B3);
- relative color from a `light-dark()` origin resolving per scheme in Chromium;
- `fill="var(--peak-primary)"` working on an SVG `<rect>` in Chromium.

**`transition-behavior` reorder** (§3.1). Source:
`.c { transition: opacity .2s, display .2s; transition-behavior: allow-discrete; }`.
- The source CSS computes `transitionBehavior` as `allow-discrete`.
- After `npx lightningcss in.css -o out.css`, which emits the longhand first, it computes as
  `normal, normal`.

**CLI flags** (B2, B9). `npx lightningcss --help` lists neither `--watch` nor `--nesting`.
`--watch` exits with code 2. `--nesting` is accepted silently and does nothing. `--browserslist`
reads the `browserslist` field from `package.json`; tested in a scratch directory, the output kept
`light-dark()` and `:dir()`.

**Upstream facts** used in §0 and §2–3 were read from `node_modules/@sveti/blades/src/`:
`blades/components/_dropdown-popover.css`, `blades/components/_modal-modern.css`,
`pico/components/{_tooltip,_dropdown,_card}.css`, `pico/_variables.css`,
`pico/_utilities.css` (the reduced-motion rule) and `pico/layout/_container.css`.
