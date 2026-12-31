# Markdown Webbook v1.9.3 — Menu Component and No-Media-Query Refinement Report

## Summary

This refinement stays on version **1.9.3** and implements the requested interface refinements faithfully:

1. **Media queries removed completely.** The seven stylesheets now contain zero `@media` rules; adaptivity is expressed with modern, state-driven CSS instead.
2. **Reading progress survives the auto-hiding toolbar.** The read-progress line is a fixed viewport-top element that docks to `top: 0` when the toolbar collapses.
3. **Toolbar and Find bar share one 48px chrome-row height.**
4. **Every single-line form input is a 32px measure**, and `mfu-url` has real padding between its field surface and its text. Textareas are unchanged.
5. **One menu component serves More, File, View and Edit**, built from the specified content-type vocabulary at 264px width with 14px padding, with menus and the Find bar mutually dismissive in both directions.

## Design decisions and how each requirement is met

### 1. No media queries — modern CSS instead

| Former `@media` rule | Replacement |
|---|---|
| `(hover: none)`, `(pointer: coarse)` — 44px touch targets, no sticky hover, always-visible permalinks | `boot.js` resolves hover/pointer/reduced-motion capabilities **before first paint** and writes `data-hover`, `data-pointer` and `data-reduced-motion` on the root element. `watchCapabilityQueries()` (new, in `core/utilities.js`, called once from `App.boot`) keeps them in sync via `matchMedia` change listeners. CSS selects these attributes (`html[data-pointer="coarse"] .btn { … }`). This is the same JS-state → root-attribute → CSS pattern the app already uses for theme, size, align and toolbar-hidden. |
| `prefers-reduced-motion: reduce` | The `data-reduced-motion` attribute drives both the global motion-suppression rule and the URL-import spinner rule. |
| `print` | Print became an **application state**: `event-bindings.js` toggles `data-printing` on the root from the app's existing `beforeprint`/`afterprint` hooks (which every print path fires — the menu item, Ctrl/Cmd+P and the browser's own command). All paged rules are scoped under `html[data-printing="true"]`; `@page { margin: 0 }` remains a top-level paged-media rule. The publication replica inherits the same stylesheet, so paper follows the theme there too. |
| `max-width: 720px` compact tier | Fluid modern values: toolbar inline padding is `clamp(8px, 2.222vw, 16px)`; reading gutters are one shared `--gutter: clamp(16px, calc(2.222vw + 8px), 24px)` token used by both the container's `max-width` and its padding (they can no longer drift apart); the TOC drawer is `min(300px, 85vw)`; the Find row is one intrinsic 48px layout at every width (see below). |
| `max-width: 480px` modal compaction | Modal head/body/foot padding is fluid `clamp()`; metadata label/hint rows wrap intrinsically (`flex-wrap`) instead of stacking at a breakpoint. |

The regression suite now guards the invariant: `T1-NO-MEDIA-QUERIES` fails the build if the artifact contains the string `@media` at all, and the legacy UI2 check asserts the same plus the presence of the four state hooks.

**Deliberate omissions** (documented here as the chosen defaults): the old compact tier also moved the toast above the on-screen keyboard on phones and shrank table cells; both are covered by the intrinsic single layout (bottom toasts remain dismissible and auto-expiring; wide tables already pan inside their scroll affordance).

### 2. Read progress remains visible at the top of the viewport

`#read-progress` moved **out of** `<header class="toolbar">` and is now a `position: fixed` element: `top: var(--header-height)` (the toolbar's bottom edge) while the toolbar is shown, transitioning in lock-step with the toolbar's own 0.18s height animation, and `top: 0` under `html[data-toolbar-hidden="true"]`. The loading bar stays as toolbar chrome; only the reading line is viewport-pinned. Verified live in Chromium: with auto-hide on and the toolbar hidden, the line measures `top: 0`, `display: block`, `position: fixed`.

### 3. Toolbar and Find bar: 48px

The toolbar already used `--header-height: 48px`. The Find layer is now a flex row of exactly `height: var(--header-height)` with a 32px field, 32px icon buttons and a content-sized match count — one intrinsic layout at every width, replacing both the old 42px-field desktop layout and the 720px compaction tier.

### 4. Form inputs: 32px, and `mfu-url` padding

- `.form-control:not(.form-control--multiline) { height: 32px; padding: 0 10px; }` — one measure for text, url and date inputs across both dialogs; textareas keep their own multiline padding and 76px minimum.
- The command-palette input and the Find input share the same 32px measure.
- The URL importer's recessed field surface (`.openurl-row`) is now itself 32px, and the input inside it carries `padding: 0 12px`, so there is real breathing room between the visible border and the text. Focus-within, hover and theme-aware shadows are unchanged.

### 5. One menu component, shared by More / File / View / Edit

A single fixed `.menu` surface (`width: var(--menu-width)` = **264px**, `padding: var(--menu-pad)` = **14px**, `--menu-heading` = the muted accent, a `color-mix` of the theme accent and the muted text tone) hosts four `.menu-panel` views. The content types are exactly the specified vocabulary:

| Type | Implementation |
|---|---|
| `menu-title` | `ALL CAPS` (CSS `text-transform`), muted accent, left edge aligned with the item-icon column |
| `section-label` | Capitalised, muted accent, left edge aligned with the item-text column (`margin-left: 36px` = icon + gap + item padding) |
| `menu-item` | `.menu-item-icon` + `.menu-item-text` left; `.menu-item-hint` (shortcut) or `.menu-switch` (state toggle) right |
| `menu-menu-item` | icon + text left, right-chevron SVG (routes to a subview) |
| `menu-back` | full-span row, left-chevron SVG + label |
| `menu-separation-line` | full-width hairline |
| `pop-row` | label (`.menu-item-text`) left, segmented control right |
| `pop-row-stacked` | label above the full-width swatch strip |

Menu content matches the specified lists: More shows File… / View… / Edit… (routes) and Command / Shortcuts (items with `Ctrl K` and `?` hints); File has Import and Export section labels and one separation line before the two toggles (no trailing label); View orders theme, auto-hide, one separation line, size, line height, width, text align, typeface, Raw HTML, then the stacked header-accent strip; Edit holds `Edit HTML metadata`. Items are 36px (44px on coarse pointers), segments 30px (36px coarse), with a single focus/hover/press language.

Menus and the Find bar are mutually exclusive in both directions: `App.openPopover()` now closes an open Find bar, and `Find.show()` closes popovers (existing behaviour), mirroring the contents-drawer rule.

**Label note:** the More item is `Command` (no ellipsis), per the menu-content specification; `File...`, `View...` and `Edit...` keep their ellipses as subview routes, and `Open from url…` matches the guide's existing wording.

## Files changed

- `src/index.html` — new menu markup; `#read-progress` moved out of the header
- `src/styles/tokens.css` — `--menu-width`, `--menu-pad`, `--menu-heading`, fluid `--gutter`
- `src/styles/chrome.css` — menu component (replaces the popover/Aa/overflow sections), fluid toolbar padding, touch rules via capability attributes, viewport-pinned read progress, `min(300px, 85vw)` TOC drawer
- `src/styles/panels.css` — 48px Find row with 32px intrinsic controls, 32px form inputs, padded 32px URL field, fluid modal padding, attribute-driven spinner rule
- `src/styles/content.css` — container uses the shared `--gutter`
- `src/styles/responsive-print.css` — rewritten: capability-state rules, reduced-motion rule, `data-printing` print block, top-level `@page`
- `src/styles/states.css` — permalink rule via `data-hover`
- `src/js/boot.js` — pre-paint capability attributes
- `src/js/app/core/utilities.js` — `watchCapabilityQueries()`
- `src/js/app/application/controller.js` — Find/menu mutual exclusion, `syncDownloadLabel` targets the label span
- `src/js/app/ui/event-bindings.js` — `data-printing` toggles
- `src/js/app/documents/publication.js` — stripper follows `section-label` / `menu-separation-line`
- `tools/verify_v193_toolbar.js`, `tools/verify_refactor.js`, `tools/verify_v192_metadata.js` — updated for the new structure plus new regressions (menu geometry, mutual dismissal, findbar height, progress visibility, zero media queries)
- `tools/smoke_v193.py` — 53 Chromium checks including the new behaviours
- `docs/USER_GUIDE.md`, `docs/ARCHITECTURE.md`, `docs/DEVELOPMENT.md`, `CHANGELOG.md` — consistent with the implementation
- This report

## Verification performed in this environment (Node 24.23.0)

| Check | Result |
|---|---:|
| `node build.js` | Passed; 5/5 self-checks |
| `npm run verify` (all 7 required stages) | **All passed** |
| v1.8.8 source preprocessing | 27/27 |
| Legacy integration and refactor | all checks passed |
| v1.8.9 UI regressions | 19/19 |
| v1.9.1 navigation and print contents | 25/25 |
| v1.9.2 document metadata | 25/25 |
| v1.9.3 toolbar and reading controls | 46/46 |
| Documentation and product claims | 24/24 |
| Chromium smoke (`tools/smoke_v193.py`) | **53/53** |
| Zero `@media` occurrences in the artifact | Confirmed |
| Numeric geometry audit (264px/14px menu, title↔icon and label↔text alignment, 36px rows, full-span back, flush-right controls, 48px findbar at top 48, 32px field/buttons, 32px + 12px-padding URL field, 32px metadata inputs, textarea measure, progress docking to `top: 0` with the toolbar hidden) | 14/14 |

## Build identity

- Application/package version: `1.9.3` (unchanged — this is a refinement of v1.9.3)
- Artifact: `dist/markdown_webbook.html`, 548,543 bytes
- SHA-256: `70b778ac69c4baaca36eba35eb6f2d4cc0af39dbd6922e701ac569e7c0d5a829`
- Runtime dependencies: none added; dev dependencies and lockfile unchanged
