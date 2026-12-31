# Markdown Webbook v1.9.3 — Interface Refinement Report (drawer, menu header, focus, auto-hide)

## Summary

This refinement stays on version **1.9.3** and implements the requested modifications on top of the previous menu-refinement build:

1. **Menu header collapsed** — `menu-back` and `menu-title` merged into one `menu-title` row (left chevron for back, centred ALL-CAPS `menu-title-text`); menu padding reduced to **10px**; `pop-row`/`pop-row-stacked` margins **6px 9px**; `section-label` margin **4px 0 4px 8px**; a second View separation line added between *Raw HTML* and *Header accent*.
2. **One subtle focus treatment** for every form input in the app.
3. **Toolbar auto-hide flicker fixed at the root** — continuous downward scroll no longer switches the toolbar hidden → visible → hidden.
4. **Contents drawer rebuilt** — a deliberate media query splits device classes at 1024px: phones/tablets get a full-width panning sheet (no visible scrollbar); larger screens get a drag-resizable drawer with clipped overflow, quiet right-edge grip, one-line ellipsized links clamped at 600 characters, expand icons centred on their branch guide lines, and 12px-radius row plates.

## 1. Menu refinements

- `--menu-pad` is now **10px** (tokens), applied through the unchanged `padding: var(--menu-pad)` on `.menu`. The 264px width stays.
- The former full-span `.menu-back` row and the separate `.menu-title` heading are **one row**: `.menu-title` is a relatively positioned flex row with `justify-content: center`; the subview's back control (`.menu-title-back`, carrying the same `data-menu-back` hook and "Back to More" label, so all existing routing/focus behaviour is unchanged) is absolutely positioned at the left, its icon column aligned with the menu items below; the centred `.menu-title-text` keeps the muted-accent ALL-CAPS voice via `text-transform`. The More home view renders the same centred title without a back control. Measured in Chromium: the title's optical centre is within 0.01px of the menu's centre.
- `.pop-row` and `.pop-row-stacked` both use `margin: 6px 9px` (verified computed style `6px 9px`).
- `.section-label` uses `margin: 4px 0 4px 8px`; the previous text-column indentation and the first-child special case are gone.
- The View panel now carries **two** `menu-separation-line`s: after *Auto-hide Toolbar* (before Size) as before, and a new one after *Raw HTML*, before the stacked *Header accent* strip. The verifier asserts both placements.

## 2. One focus treatment for every form input

Every text-entry surface in the application — dialog inputs (`.form-control`), the recessed URL field (`.openurl-row:focus-within`), the Find field (`.search-field:focus-within`) and the command-palette input — now shows the same subtle indication: **the accent border plus a soft 3px accent ring** (`border-color: var(--accent-color); box-shadow: 0 0 0 3px var(--btn-active)`), with no outline. The palette input gained a transparent 1px border and radius at rest so the focus ring does not shift layout. Verified in Chromium: all four surfaces resolve the identical border colour and ring when focused.

## 3. Toolbar auto-hide: the flicker, reproduced and fixed

The report was precise: with auto-hide on and the toolbar visible, continuous downward scrolling briefly switched the toolbar hidden → visible → hidden. Instrumented reproduction (Chromium, real `mouse.wheel` events) showed the mechanism:

1. The hidden state collapsed the sticky header's `height` (48px → 0) **mid-scroll**, changing the document's layout.
2. Scroll anchoring compensated by walking `scrollY` backwards (~23px over the animation) so the content stayed visually stable.
3. The direction state machine (`updateToolbarAutoHide`) read those anchor corrections as an upward gesture, crossed its 20px reveal threshold, and **revealed** the toolbar — whose expansion then pushed `scrollY` forward again, re-crossing the 42px hide threshold. Oscillation until the deltas decayed.

**Fix:** the hidden state is now `transform: translateY(-100%)` over the kept 48px layout box (the toolbar's transition list gains `transform 0.18s ease`). No layout change → no anchoring → the state machine only ever sees the user's own scroll deltas; as a bonus, page content no longer shifts at all when the toolbar hides. The unreachable-45px-gap concern is void: upward movement reveals the toolbar long before the top, and `y < 24` always shows it near the document head.

Verified empirically — the same instrumented wheel sequence that previously oscillated (scrollY retreating 1200 → 1177, `SETHID false` mid-scroll) now shows a perfectly monotonic scrollY with the toolbar hidden throughout, and a genuine upward wheel still reveals it. Both are now regression checks.

## 4. Contents drawer

**Device branch (the one deliberate media query).** `@media (max-width: 1024px)`: the sheet spans the full viewport, pans horizontally if the outline overflows, and hides the scrollbar (`scrollbar-width: none` + `::-webkit-scrollbar { display: none }`); the resize grip is removed. Above 1024px: the drawer keeps `width: var(--toc-width, 300px)` with `overflow-x: hidden`. The block is placed after the base drawer rules so the cascade applies. The JS device-class boundary (`MOBILE_QUERY` — scrim, drawer auto-close, scrollspy suppression) follows the same 1024px line so behaviour and presentation agree. The `T1-MEDIA-QUERY-SCOPE` regression (successor of `T1-NO-MEDIA-QUERIES`) fails the build if any other `@media` appears.

**Desktop resizing.** A quiet 3×28px grip (`.toc-resize`) sits just inside the right edge, vertically centred — faint at rest, clearer on hover/focus. Pointer-drag (with pointer capture) resizes live; ←/→ nudge it from the keyboard in 16px steps; the width clamps to 240–480px and persists as `mdwb:tocWidth` (`Nav` applies it as `--toc-width` on the root, so CSS remains the single layout source). While dragging, the page shows a `col-resize` cursor and suspends text selection. Verified live: a 40px drag yields exactly 260px and the store reads `260`.

**Rows and links.** `.toc-row` uses `--radius-lg`. The expand/collapse icon moved to the row's **left** with the link appended after it (`addBranchControls` now appends toggle-then-link; leaf rows reserve the same 24px icon column via `.toc-toggle-spacer` so sibling labels align). Geometry: each branch's guide line sits 24px right of its parent row, and child rows pull back 25px (border 1 + padding 12 + half the 24px icon column), so **every expand icon centres exactly on its branch's `border-left`** — measured delta 0.0px in Chromium; net indent 12px per level. `.toc-link` lost its left border; links are one line (`white-space: nowrap; text-overflow: ellipsis`), with a defensive 600-character clamp in `buildHeadingList` that keeps the full title in the `title` attribute (the print contents keep full labels).

## Files changed

- `src/index.html` — collapsed menu titles (4 panels), second View separation line, TOC resize grip
- `src/styles/tokens.css` — `--menu-pad: 10px`, `--toc-width: 300px`
- `src/styles/chrome.css` — toolbar slide-out; merged `menu-title`/`menu-title-back`; `pop-row`/`section-label` margins; drawer rewrite (media branch, grip, spacer, guide-line geometry, one-line links)
- `src/styles/panels.css` — unified focus ring (`.form-control`, `.search-field`, `#palette-input`)
- `src/styles/responsive-print.css` — touch rule keeps the TOC toggle's alignment width (height-only bump)
- `src/js/app/index.js` — `MOBILE_QUERY` = 1024px
- `src/js/app/reader/navigation.js` — label clamp + `title`, width apply/persist/restore, drag + keyboard resize, toggle-before-link row order, leaf spacer
- `tools/verify_v193_toolbar.js`, `tools/verify_refactor.js` — updated structure/geometry assertions; new `T1-MEDIA-QUERY-SCOPE` and `T1-TOOLBAR-SLIDE` regressions
- `tools/smoke_v193.py` — real-wheel stability + up-reveal checks, drawer geometry/resize/persistence/tablet checks, focus-consistency environment; the main page now loads the artifact over `file://` so storage-backed persistence is actually exercised
- `docs/USER_GUIDE.md`, `docs/ARCHITECTURE.md`, `docs/DEVELOPMENT.md`, `CHANGELOG.md` — consistent with the implementation
- This report

## Verification performed in this environment (Node 24.23.0, Chromium via Playwright)

| Check | Result |
|---|---:|
| `node build.js` | Passed; 5/5 self-checks |
| `npm run verify` (all 7 required stages) | **All passed** |
| v1.8.8 source preprocessing | 27/27 |
| Legacy integration and refactor | 190/190 |
| v1.8.9 UI regressions | 19/19 |
| v1.9.1 navigation and print contents | 25/25 |
| v1.9.2 document metadata | 25/25 |
| v1.9.3 toolbar and reading controls | 47/47 |
| Documentation and product claims | 24/24 |
| Chromium smoke (`tools/smoke_v193.py`) | **62/62** |
| Toolbar wheel-scroll stability (reproduced failing before the fix, passing after) | Passed — zero reveal transitions after hiding; genuine upward wheel still reveals |
| Numeric geometry audit (menu pad/centring, back chevron, margins, two View separations, focus-ring parity across all four input surfaces) | 6/6 |
| Drawer: icon-on-guide delta, one-line clamp (600 chars + `title`), drag → 260px persisted, tablet full-span/no-scrollbar/grip-hidden | All measured passing |

## Build identity

- Application/package version: `1.9.3` (unchanged — still refining v1.9.3)
- Artifact: `dist/markdown_webbook.html`, 559,524 bytes
- SHA-256: `d8169085abe29bbf54615737746d93313d3614d90379f661366de3cd0660d5d9`
- Runtime dependencies: none added; dev dependencies and lockfile unchanged
