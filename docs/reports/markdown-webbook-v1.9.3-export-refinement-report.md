# Markdown Webbook v1.9.3 — Export & Auto-Hide Refinement Report

## Summary

This refinement stays on version **1.9.3** and implements the requested changes on top of the interface-refinement build:

1. **Auto-hide with Find open** — the toolbar now hides even while the Find bar is active; the Find row docks to the reading-progress line and returns below the toolbar on reveal.
2. **Exporting document properties** — `Download .md` embeds the metadata from *Edit HTML metadata* as YAML front matter; `Print / save as PDF` carries the document title as PDF Title metadata.
3. **PDF contents page → reader bookmarks** — the page-rendered print TOC is completely removed; PDFs get a reader-side outline/bookmarks derived from the document's semantic headings, with none for headingless documents.
4. **Publication File menu** — its Export section is now exactly: Copy Markdown, Copy rendered text, Download .md, Export publishable HTML, Print / save as PDF.
5. **`palette-input`** — restored to its original bare focus styling, as a documented exception to the shared input focus treatment.

## 1. Auto-hide with Find open

`toolbarMustStayVisible()` no longer treats `Find.isOpen` as a pin. With auto-hide on, sustained downward scrolling hides the toolbar while Find stays open and usable — and the Find row is never left floating over the page: it slides up with the header (`html[data-toolbar-hidden="true"] .search-layer { top: 0 }`, a `top` transition matching the toolbar's 0.18s slide), staying visually appended to the reading-progress line exactly as it sits appended to the toolbar's bottom edge otherwise. Upward scrolling reveals the toolbar and the row returns below it; opening Find still reveals the toolbar. Find's match scroll-margin shrinks while docked (128px → 80px) so jumped matches stay clear of the bar. All other pins (menus, dialogs, overlays, drawer, focused toolbar controls) are unchanged.

Verified live: with auto-hide on and Find open, four real wheel ticks hide the toolbar (row top ≈ 0px measured), an upward wheel reveals it again (row top ≈ 48px), and Find remains open throughout.

## 2. Metadata embedded in saved files

**Download .md** now prepends the effective document properties — title, author, description, date, modified, canonical URL — as a YAML front-matter block, written in JSON form (a YAML double-quoted scalar / flow sequence) so quoting and escaping can never break the block. Decisions worth noting:

- Only a **user-provided title** travels with the file (saved in the editor or read from the file's own front matter); the heading-derived fallback is document content, not a property, so a document without metadata downloads **byte-for-byte untouched** (verified).
- Multiple authors emit as `author: ["A","B"]`; re-importing resolves quotes/arrays back to the same properties through a small `frontmatterValue` upgrade to the existing front-matter parser (no quote characters leak into properties).
- `resolveMeta` now also recognises `description`, `modified` and `canonical`, and `Meta.effectiveMeta` falls back to the document's front matter for them — so a downloaded file re-opens with the identical properties (round-trip verified in Chromium, including a description containing escaped quotes, a two-author list, both dates and the canonical URL; the download is named from the title, `export-metadata.md`).
- Unmanaged front-matter keys the app does not understand (e.g. `lang`, which sets the document language) are carried over verbatim, never dropped.

**Print / save as PDF**: the PDF's Title metadata comes from `document.title`, which `applyDoc` keeps in sync with the effective (metadata) title — the only metadata channel a browser print pipeline exposes.

## 3. PDF outline instead of a contents page

The former feature — a temporary "Contents" page rendered ahead of the document during the print lifecycle — is removed entirely: the `print-toc` markup, its screen and paged CSS, `preparePrintContents`/`clearPrintContents`, and their print-hook calls. In its place, the printed document **is** its own outline source: the semantic h1–h6 heading DOM (the same elements the TOC records) is what the browser's print pipeline turns into the PDF outline/bookmarks readers show in their navigation panel. Verified end-to-end in Chromium via Playwright's `page.pdf(outline: true)` — the identical heading→bookmarks chain the browser's Save-as-PDF uses: the produced PDF contains `/Outlines` and the document title in `/Title`; a headingless document produces none. The regression suites assert the contents page is gone everywhere (markup, CSS, JS, artifact string) and that the heading DOM stays ordered, identified and untouched across print cycles.

## 4. Publication File menu

A publication's Export section is now exactly the five reader actions — **Copy Markdown, Copy rendered text, Download .md, Export publishable HTML, Print / save as PDF** — in that order with those labels (asserted verbatim in the jsdom suite and the smoke). The standalone-reader export (`mi-export`, "Export standalone HTML") no longer travels with publications: a published page re-publishes itself through the publication renderer rather than re-attaching the full authoring reader. This surfaced a latent crash — `mi-export`'s click binding was not null-safe, so booting a publication that lacks it threw; the binding now uses the same guarded `bindMenuItem` helper as the other excludable items (the re-export regression test caught it).

## 5. Palette input restored

`#palette-input` returns to its pre-unification styling: no border, transparent background, and `:focus { outline: none }` — no accent border, no ring. It sits framed inside the palette shell, where the shared treatment reads as noise; the exception is documented in DEVELOPMENT.md and the code, and asserted by a computed-style check in the smoke.

## Files changed

- `src/js/app/application/controller.js` — `Find.isOpen` dropped from `toolbarMustStayVisible`; `resolveMeta` recognises description/modified/canonical
- `src/js/app/documents/exporter.js` — `frontmatter()` emitter (managed + carried-over keys, user-title gate), download composition, print path reworked
- `src/js/app/markdown/parser.js` — `frontmatterValue` (quoted scalars / flow arrays), `splitFrontmatter` returns `raw`/`hasFrontmatter`
- `src/js/app/documents/metadata.js` — `effectiveMeta` front-matter fallbacks for description/modified/canonical
- `src/js/app/documents/publication.js` — `mi-export` excluded (was `mi-publish`)
- `src/js/app/ui/event-bindings.js` — null-safe `mi-export` binding; print hooks simplified
- `src/index.html`, `src/styles/responsive-print.css` — print-TOC markup/CSS removed
- `src/styles/panels.css` — docked Find row, reduced match scroll-margin, palette focus restored
- `tools/verify_v191_navigation.js` (print checks rewritten around the outline source), `tools/verify_v193_toolbar.js` (T5-FIND-AUTOHIDE, publication Export section), `tools/verify_refactor.js` (M07/PUB2 swap), `tools/verify_docs.js`, `tools/browser_compat.py`, `tools/smoke_v193.py` (8 new/changed live checks)
- `docs/USER_GUIDE.md`, `docs/ARCHITECTURE.md`, `docs/DEVELOPMENT.md`, `CHANGELOG.md`
- This report

## Verification performed in this environment (Node 24.23.0, Chromium via Playwright)

| Check | Result |
|---:|---|
| `node build.js` | Passed; 5/5 self-checks |
| `npm run verify` (all 7 required stages) | **All passed** |
| v1.8.8 source preprocessing | 27/27 |
| Legacy integration and refactor | 190/190 |
| v1.8.9 UI regressions | 19/19 |
| v1.9.1 navigation and print | 25/25 (print checks rewritten for the outline path) |
| v1.9.2 document metadata | 25/25 |
| v1.9.3 toolbar and reading controls | 47/47 |
| Documentation and product claims | 24/24 |
| Chromium smoke (`tools/smoke_v193.py`) | **70/70** |
| Toolbar hides with Find open; docked row top ≈ 0px; reveal returns it below the toolbar | Measured passing |
| Front matter embedded on download (title/description/authors/dates/canonical, escaped quotes), round-trip restoration, byte-for-byte export of a metadata-less document | All passing |
| PDF bookmarks: `page.pdf(outline: true)` produces `/Outlines` + Title; headingless document produces none | Passing |
| Publication Export section labels/order asserted verbatim | Passing |

## Build identity

- Application/package version: `1.9.3` (unchanged — still refining v1.9.3)
- Artifact: `dist/markdown_webbook.html`, 563,540 bytes
- SHA-256: `767e2daa7e13bee5de65631ae8d153d043aae08fad945e4dc52e388994f0d7c3`
- Runtime dependencies: none added; dev dependencies and lockfile unchanged
