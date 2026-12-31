# Markdown Webbook v1.9.3 — Contents-Drawer Refinement Report

## Summary

This refinement stays on version **1.9.3** and implements the requested contents-drawer changes on top of the export-refinement build:

1. **Auto-hide with Find open** — already delivered in the export-refinement build (toolbar hides while Find is active; the Find row docks to the reading-progress line and returns below the toolbar on reveal). Confirmed present and re-verified: both live checks pass in this round's smoke run.
2. **No auto-scroll to the active row** — the drawer keeps the reader's own scroll position; the active row stays visually distinctive.
3. **Resize affordance** — the small centred grip is replaced by a 5px, full-height, radius-free, subtle-grey bar attached directly to the drawer's outside right edge.
4. **Half-viewport ceiling** — the drawer is now draggable up to half the viewport's width.
5. **Nesting refinements** — rows round at the shared medium radius; child rows sit right of their branch's guide rail with the requested branch margin/padding, forming the classic tree outline.

## 1. Auto-hide with Find open (carried over)

No code change was needed: the export-refinement build already hides the toolbar while Find is active and docks the Find row to the reading-progress line. The Chromium smoke re-verified both behaviours this round — the toolbar hides with Find open (docked row top ≈ 0px measured) and an upward scroll reveals it (row back at ≈ 48px).

## 2. Active row without auto-scroll

`Nav.setActive()` no longer calls `scrollIntoView` on the active row. It still expands ancestor branches (so the active entry remains *present* in an expanded outline) and toggles the row's `is-active` / `aria-current` state — the distinctive highlight is the whole signal now, and the drawer keeps whatever scroll position the reader left it at. Verified live: with the drawer at a known scroll offset and a deeply nested heading active, the drawer's `scrollTop` is untouched, while the active row shows its highlight.

## 3. The resize rail

The old grip — a 3×28px pill vertically centred just inside the drawer — is replaced by a rail that is the drawer's outside right edge itself:

- **5px wide, full span of the drawer's height, border-radius: none, subtle grey** (`--border-color`, the same grey as the drawer's border), darkening on hover and keyboard focus.
- **Directly attached to the outside right edge**: the rail sits flush at `left: var(--toc-width)`, exactly where the drawer's border ends.
- Because the drawer is a scroll container (`overflow-x: hidden` would clip an outside-hanging child, and an inside child would scroll with the content), the button moved in the DOM from a child of the drawer to a **fixed sibling** — it neither scrolls nor gets clipped, and it slides in and out with the drawer (same 0.25s slide and visibility timing as the drawer itself).
- The thin bar stays easy to grab: an invisible `::before` extends the hit area ±4px without changing the visible 5px. Pointer-capture drag and ←/→ keyboard parity are unchanged; the ≤1024px media query still removes the rail on phones/tablets, and the tablet sheet check re-passes.

Verified both numerically and by rendered pixels: computed geometry (fixed; flush at `rail.left == drawer.right`, ±0.5px of 5px wide; top and bottom equal to the drawer's; `border-radius: 0px`) and a pixel sweep showing one uniform grey column running the drawer's full height exactly at its outside edge.

## 4. Half-viewport ceiling

The width clamp's fixed 480px ceiling is replaced by a measured one: `Nav.tocMaxWidth()` returns half of `window.innerWidth` (never below the 240px minimum, so narrow windows keep a usable drawer). A new window-resize listener re-clamps the live width when the viewport shrinks below twice the drawer's width — without overwriting the stored preference, so a later larger window restores the user's dragged width. Dragging still persists via `mdwb:tocWidth` as before.

Verified live at a 1280px viewport: dragging left shrinks to 260px and persists `"260"`; dragging far right clamps at exactly 640px (half the viewport) and persists `"640"`.

## 5. Nesting refinements

Exactly the requested geometry, integrated with the existing guide-line vocabulary:

- `.toc-row { border-radius: var(--radius-md) }` — the active pill (and any row surface) rounds at the shared 8px medium radius.
- `.toc-branch .toc-row { margin-left: 0 }` — the old −25px pull-back is gone.
- `.toc-branch { list-style: none; margin: 2px 0 3px 10px !important; padding: 2px 0 2px 8px !important }` — with the kept 1px `border-left` guide line this becomes the classic tree rail: every nesting level steps 19px (10px margin + 1px border + 8px padding), and child rows sit fully to the right of their branch's rail instead of straddling it with a centred icon.
- The now-obsolete `padding-left` compensation rule for pulled-back rows was removed; the `.toc-list`/`.toc-toggle-spacer` column alignment (24px icon column so sibling labels align) is untouched.

Verified live: nested rows measure 19px right of their parent row, sit ≥9px right of their branch rail, and rows compute an 8px corner radius.

## Files changed

- `src/js/app/reader/navigation.js` — `setActive` drops the active-row `scrollIntoView`; `tocMaxWidth()` measured half-viewport ceiling (replacing the fixed `TOC_WIDTH_MAX`); resize re-clamp listener
- `src/index.html` — `#toc-resize` moved out of the drawer to a fixed sibling (the drawer's scroll/overflow can no longer affect the rail); the `.toc-resize-grip` span is gone (the bar *is* the button)
- `src/styles/chrome.css` — the new rail (5px, full height, radius-free, subtle grey, invisible grab margin, slides with the drawer); the nesting values; removal of the pull-back and its compensation rule
- `tools/smoke_v193.py` — rail-geometry, nesting-indent and half-viewport checks replace the grip and icon-centring checks (+2 net checks)
- `docs/USER_GUIDE.md`, `docs/ARCHITECTURE.md`, `docs/DEVELOPMENT.md`, `CHANGELOG.md` — drawer description, rail, ceiling, geometry numbers and the no-auto-scroll behaviour
- This report

No changes to the drawer's open/close behaviour, the sheet layout on phones/tablets, scrollspy, branch disclosure, or any other reader surface.

## Verification performed in this environment (Node 24.23.0, Chromium via Playwright)

| Check | Result |
|---:|---|
| `node build.js` | Passed; 5/5 self-checks |
| `npm run verify` (all 7 required stages) | **All passed** |
| v1.8.8 source preprocessing | 27/27 |
| Legacy integration and refactor | 190/190 |
| v1.8.9 UI regressions | 19/19 |
| v1.9.1 navigation and print | 25/25 |
| v1.9.2 document metadata | 25/25 |
| v1.9.3 toolbar and reading controls | 47/47 |
| Documentation and product claims | 24/24 |
| Chromium smoke (`tools/smoke_v193.py`) | **72/72** |
| Rail geometry (fixed, flush, 5px, full height, no radius) — computed + pixel sweep | Passing |
| No auto-scroll to the active row (drawer `scrollTop` unchanged with a deep row active) | Passing |
| Drag clamps 240px–half-viewport; 640px ceiling at 1280px; persistence `mdwb:tocWidth` | Passing |
| Nesting: 19px step per level, children right of the rail, 8px row radius | Passing |
| Auto-hide with Find open + docked row (carried over) | Passing |

Environment note: `node_modules` had been reclaimed between turns (the jsdom suites could not even load). It was restored exactly from the committed lockfile with `npm ci` (jsdom 30.1.0, 0 vulnerabilities) before the verification run above; no dependency or lockfile changes were needed.

## Build identity

- Application/package version: `1.9.3` (unchanged — still refining v1.9.3)
- Artifact: `dist/markdown_webbook.html`, 565,177 bytes
- SHA-256: `6659c91ff44b2e8100591e995b46edb1ddeddabef3249b0a6251aac9294dfeab`
- Runtime dependencies: none added; dev dependencies and lockfile unchanged
