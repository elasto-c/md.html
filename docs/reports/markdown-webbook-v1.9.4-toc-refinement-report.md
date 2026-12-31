# Markdown Webbook v1.9.4 — TOC Refinement Report

## Summary

This refinement round (still v1.9.4) delivers three things on top of the v1.9.4 baseline:

1. **A clean-room reimplementation of the contents sidebar** from the attached reference design, per the requested specification — sheet structure, disclosure mechanics, active-heading treatment, resize affordance, and the mobile/desktop split all rebuilt.
2. **Markdown-out metadata parity**: **Copy Markdown** now embeds the same effective-metadata front-matter block that **Download .md** already wrote, through one shared code path.
3. **The PDF findings, resolved honestly**: the Title metadata already travels with every export (verified), and the exported print output is proven *outline-ready* — the missing bookmarks in Chromium-saved PDFs are an engine limitation (verified from Chromium's own print pipeline and empirically), now locked in with regression checks and documented precisely.

All 8 required verification stages pass; the optional Chromium smoke is **87/87** (six new checks). The version stays 1.9.4 (a refinement, not a release).

## 1. Clean-room TOC reimplementation

The old drawer (v1.9.1–v1.9.3) was replaced component by component from the reference implementation, using the app's own tokens and conventions. Nothing was copied verbatim; every behaviour was re-derived and re-verified.

**Sheet structure** (`src/index.html`, `chrome.css`): the sidebar is now a fixed sheet below the toolbar holding a non-scrolling header — title plus a **fold/unfold-all control** whose label and icon flip with the outline's state — above an independently scrolling body (`#toc-content.toc-body`), with the resize grip attached to the sheet's own right edge as a child (no more fixed-sibling slide-sync).

**Desktop (per spec)**:
- Width is drag-adjustable from the right edge, clamped to **the viewport's centre** (min 240px). The visible affordance is a **static 4px strip** (the sheet's own border made grabbable, with an invisible 8px catch area either side). It has **no visual feedback whatsoever** — no hover colour, no focus ring, no drag highlight — verified live; the pointer is still locked (`col-resize` + no selection) while dragging. Keyboard parity: ←/→ (16px steps, Shift = 64px), Home/End (limits); the grip is a `role="separator"` whose `aria-valuenow`/`aria-valuemax` track every change; the preferred width persists (`mdwb:tocWidth`).
- The body scrolls **vertically only**; long labels ellipsize (the 600-character defensive clamp stays).

**Mobile/tablet (per spec)**:
- The sheet opens to the **full viewport span** and is not resizable (grip removed).
- The body pans **both ways** when content overflows; the horizontal scrollbar is hidden on both engines, and long labels stop truncating — the outline uses its natural width so headings **swipe into view**, with a trailing fade that shows only while off-screen content remains (synced from scroll, resize, ResizeObserver and media-change events).

**Heading rows (per spec)**:
- Block rows that fill the horizontal space, one line each, **truncating on overflow** (desktop).
- **Explicit hierarchy vocabulary**: parents carry a filled chevron plate; leaves carry a dot marker in the same 18px slot; a 1px guide rail indents one `--toc-indent` (16px) per level; role-weighted label colours (top level 600, parents 500, leaves secondary).
- **The active heading is indicated by its leading icon and label turning the accent colour** — the chevron or leaf-dot goes accent too; there is no background pill. The link carries `aria-current="location"`.

**Selection and scroll sync (per spec)**:
- Selecting a row **scrolls to the target heading** and updates the active styling and `aria-current`.
- The active heading **syncs with the document scroll position** (the existing scrollspy), and — the deliberate behavioural change — **without auto-expanding folded branches**: a branch the reader folded stays folded forever; a folded parent that currently hides the active heading is flagged with a small accent dot at the row's end instead. (The old never-collapse-over-the-active guard is gone: folding over the active heading is allowed and simply shows the dot.)

**Disclosure mechanics** (from the reference): branches animate via the measured grid (`grid-template-rows: 1fr ↔ 0fr` + opacity), and a folded subtree is `inert` + `aria-hidden` so focus and the accessibility tree never enter it; collapsing moves focus back to its disclosure if it was inside. The outline **starts fully expanded**, with the header control folding/unfolding everything at once. The drawer itself is `inert`/`aria-hidden` while dismissed. Coarse-pointer handling widens the icon slot to the 24px WCAG target floor and the rows to 44px.

**Live verification (Chromium)**: 4px grip geometry with stable background across hover/drag; drag → 300→440px with persistence; keyboard → 300→364 (4×16)→End 640 (=viewport centre)→Home 240; expanded start; collapse/expand-all label+icon flips; chevron rotate; `inert` wrap; dot appears on the folded parent of an active deep heading and survives scroll frames while the branch stays folded; `aria-current="location"` + accent colour + transparent row background; click-to-scroll activates; mobile full-span, hidden scrollbar, natural-width pan (`scrollWidth` 1824 > 375 at `scrollLeft` 60) with the fade mask active; light/dark/mobile screenshots sanity-checked pixel-wise.

## 2. Markdown-out metadata parity (fix)

**Finding**: **Download .md** has embedded the effective metadata (title, description, author(s), date, modified, canonical URL — editor values overriding, source front-matter and heading-derived fallbacks) since v1.9.3 — verified end-to-end through the real dialog→download flow. The gap was **Copy Markdown**, which placed the raw source on the clipboard without the block. **Fix**: one shared `Exporter.markdownExport()` builds the Markdown-out bytes (front-matter merge with unmanaged keys carried over; a document with no properties keeps its original bytes); both Download .md and Copy Markdown call it, and it is exposed on the public API for harnesses. A smoke check asserts the exported text embeds the block set through the real metadata dialog.

## 3. PDF metadata and bookmarks (fix, honestly bounded)

**Verified empirically (Chromium 143 + pypdf) and from Chromium's own source**:
- **Title**: every PDF export carries the effective document title (`/Title`) — `applyTitle` keeps `document.title` in sync, and the saved PDFs confirm it. Author/subject are not written by Chromium's PDF engine at all.
- **Bookmarks**: the print output is **outline-ready** — when the engine is asked for an outline (`outline` + `tagged` together), the app's print state produces the complete bookmark tree from its headings (`[Head One, Section A, Deep A1, Section B]`, correct nesting, in both screen and print states). The reason users see no bookmarks: **Chromium's print-preview "Save as PDF" requests neither outline generation nor a tagged PDF** — visible in the preview's own settings model (no outline option exists in the ticket) — and this is equally true for any plain page (verified with a control document). No page-side change can force those flags through `window.print()`; an in-app PDF writer would be a new product, not a fix.
- **What changed**: two new smoke regression checks (PDF `/Title` = effective title; outline = heading list under outline-generating settings) so an app-side regression is caught; the user guide now states the engine facts precisely (which engines produce bookmarks, what the app guarantees) instead of implying bookmarks always appear.

## Verification

| Stage | Result |
|---|---|
| `node build.js` (self-checks, minified, deterministic) | Passed |
| v1.8.8 / refactor / v1.8.9 / v1.9.1 / v1.9.2 / v1.9.3 / v1.9.4 / docs | All 8 stages passed |
| v1.9.1 suite (rewritten disclosure contract: expanded start, inert grid wrappers, no-auto-expand + dot assertions, fold-over-active allowed) | 25/25 |
| Chromium smoke (optional diagnostic) | **87/87** (6 new: 3 TOC behaviour, 2 PDF, 1 Markdown-out parity) |

Artifact: `dist/markdown_webbook.html` — 348,658 B, SHA-256 `05d5bcd478fa812d3ca50fc6537c88dfa91b1c002f4081e6ac2490ef11517119`; the versioned release asset is byte-identical (`release-assets/markdown-webbook-v1.9.4.html` + checksum sidecar). No new dependency; no new network request; version stays 1.9.4.

## Files changed

- `src/index.html` — the drawer: header + collapse-all + scroll body + in-sheet grip (`role="separator"`)
- `src/js/app/reader/navigation.js` — clean-room outline construction and interactions (grid wrappers, `setItemCollapsed`, toggle/collapse-all, `syncActiveIndicators` with the dot, `syncTocOverflow`, keyboard resize, no auto-expansion)
- `src/styles/chrome.css` — the full contents-drawer CSS block (sheet, header, body, rows, chevrons, leaf dots, guide rail, active treatment, grip, mobile media query with natural-width panning and the fade mask); `src/styles/responsive-print.css` — coarse-pointer slot/row sizing
- `src/js/app/application/controller.js` — drawer open/close carries `inert`/`aria-hidden`
- `src/js/app/documents/exporter.js` — shared `markdownExport()`; `src/js/app/ui/event-bindings.js` — Copy Markdown parity; `src/js/app/entry.js` — public `markdownExport`
- `tools/verify_v191_navigation.js` (new disclosure contract), `tools/verify_v193_toolbar.js` (media-scope sub-assertions), `tools/smoke_v193.py` (new checks, updated geometry, obsolete pre-amble removed)
- Docs: `docs/USER_GUIDE.md`, `docs/ARCHITECTURE.md`, `docs/DEVELOPMENT.md`, `CHANGELOG.md` (1.9.4 row amended)
