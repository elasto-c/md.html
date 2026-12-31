# Markdown Webbook v1.9.4 — Implementation Report

## Summary

v1.9.4 — **Reliability, output and finishing quality** (stage 4 of 4, per the v1.9.1–v1.9.4 implementation reference) — is implemented on top of the v1.9.3 toc-refinement baseline, exactly within the reference's scope boundaries:

- **R1 (Must)** — the reported URL-import case is investigated with recorded evidence; the generic network message now honestly names the cross-origin possibility. No safeguard weakened; no proxy, backend or bypass claimed.
- **R2 (Must)** — a bespoke, conservative, build-time minifier (no new package) compacts the shell, CSS and boot/app JavaScript; original Markdown and vendored scripts stay byte-identical; builds are deterministic; both export paths inherit the compact shell.
- **R3 (Must)** — sticky table headers as a single active visual mirror, after establishing that native `position: sticky` cannot pin to the viewport inside the existing horizontal scroller.
- **R4 (Should)** — a selective polish pass: branch-expansion motion joins the app's existing 0.15s vocabulary; the Find-focus and proportions audits confirm the existing behaviour already meets the contract.

## R1 — URL import investigation and honest error handling

**Investigation of the reported case (`https://blood-lang.org/bawk.md`)**, performed from this environment on 2026-12-16:

- HTTP/2 **200**, `content-type: text/markdown; charset=utf-8`, `content-length: 1266`, via Cloudflare.
- The body is genuine UTF-8 Markdown (verified full body: headings, install block, benchmarks).
- **No `Access-Control-Allow-Origin` header is present — with or without an `Origin` request header** (`Origin: null` and `Origin: https://example.com` both probed).
- Conclusion: a top-level browser *navigation* opens the file, but any cross-origin JavaScript `fetch()`/XHR from the application's origin is blocked by the same-origin policy. Fetch collapses CORS, DNS, TLS and offline failures into one indistinguishable `TypeError`, so the app's generic "Couldn't reach that url" toast was truthful but incomplete. This is a **server-side permission** the client cannot and must not bypass; the environment cannot test a fetch from the app's actual origin, so no fix is claimed — the improvement is the copy.

**Changes**: the generic message now reads *"Couldn't reach that url — check it, your connection, or whether that site allows cross-origin requests"* (shared `OpenUrl.UNREACHABLE` constant used by the XHR `onerror` path and the fetch-normalisation path), and the two timeout copies are unified (`OpenUrl.TIMEOUT`). The investigation findings are recorded as a source comment at the message's definition, in the user guide, and in this report. Every other classification (empty/invalid URL, unsupported scheme, unsupported extension, HTTP status, size limit, empty body, HTML-instead-of-Markdown, binary response, decode failure) was already distinct and is regression-tested. All limits remain: HTTP(S)-only, user-initiated-only, 10 MiB, bounded streams, 30s timeout, cancellation, context ownership, guarded commit.

## R2 — Bespoke build and export minification

**Design** (`build/minifier.js`, Node built-ins only, never injected into the runtime IIFE):

- **CSS** — a scanner that tracks strings, `url(...)` regions and comments; removes comments (keeps `/*!` banners), collapses whitespace runs, trims around structural punctuation while never removing the space *before* a colon (`a :hover` is not `a:hover`), and drops a `;` immediately before `}`.
- **JavaScript** — a lexer that removes line and block comments while tracking strings, template literals with nested `${}` interpolation and regular-expression literals (the regex-vs-division heuristic treats `)` as division — verified against the real sources, e.g. `Math.round((x) / 2)`); then strips per-line indentation, trailing spaces and blank lines. **Lines are never joined**, so every automatic-semicolon-insertion break survives (a removed multi-line comment emits a newline in its place). `/*!` banners are kept.
- **Shell** — per-line indentation/trailing-space and blank-line removal plus HTML-comment stripping in markup regions only; script/style/pre/textarea content is skipped verbatim, and every kept line retains its newline, so inline text-node spacing semantics cannot change.
- **Never touched**: the Markdown payloads (default document and every embedded payload) and the already-minified vendored scripts (marked, DOMPurify) pass through byte-for-byte.

**Build integrity** — every existing build.js check is preserved; the minifying build *adds* two: each region's transformation must be a fixed point, and every minified script is compiled with `new vm.Script()` before the artifact is written. A retained-suites note: assertions that regexed the built CSS/markup as literal source text (I13/UI2/TB1/DRG1/PUB3/PR2, the v1.9.3 media-scope check and one smoke check) were rewritten to be formatting-agnostic with equivalent or stronger guarantees, per the reference's instruction to adjust only the relevant structural assertions.

**Measured results** (exact bytes):

| Artifact | Bytes |
|---|---:|
| v1.9.4 sources built **without** minification | 584,007 B |
| v1.9.4 canonical artifact (`dist/markdown_webbook.html`) | **343,050 B** |
| Saved by minification | **240,957 B (−41.3%)** |
| v1.9.0 canonical baseline (reference figure) | 473,126 B |
| v1.9.4 vs v1.9.0 baseline | **−130,076 B (−27.5%)** |
| v1.9.4 vs shipped v1.9.3 (565,177 B) | **−222,127 B (−39.3%)** |

Region detail from the build log: CSS 123,821→51,033 B (−58.8%), boot 4,271→1,647 B (−61.4%), app scripts 326,036→173,051 B (−46.9%), plus the shell's structural whitespace and comments.

**Verification**: the default Markdown payload is byte-identical to `src/content/default-document.md`; both vendored payloads are embedded with only the containment escapes; standalone and publication exports of a whitespace-rich document round-trip its source byte-exactly; two fresh builds are byte-identical to each other and to the committed artifact (a deterministic double-build check runs in the required suite); the standalone export of a sample document is 340,909 B and its publication 336,534 B — both inheriting the compact boot snapshot (`App.bootHTML`), so **no runtime minifier exists**.

During verification two real bugs were found and fixed: a transcription error in the `<!--` containment replacement (my own, caught by the retained source fixtures) and a skip-tag slicing bug in the shell pass that left the body unprocessed (caught by the smoke's raw-`<!--` check, fixed, and locked in by a hardened suite fixture).

## R3 — Sticky table headers

**Feasibility finding (recorded as required)**: `.table-scroll` uses `overflow-x: auto; overflow-y: hidden` — it is a horizontal scroll container, which makes it the nearest scroll container for any `position: sticky` cell: a sticky `<th>` would pin to a scrollport that never scrolls vertically and could never leave the scroller's clipped box. Removing that container would break horizontal panning, drag-to-scroll and the measured edge affordances. Native sticky therefore cannot satisfy viewport pinning; the bounded **single active overlay** route (the reference's option 2) is used.

**Implementation** (`src/js/app/reader/tables.js`): one fixed, `inert`, `aria-hidden`, id-stripped mirror cloned from the header cells of the single table crossing the sticky line. Only **explicit headers** qualify — a real `<thead>`, or a first row built entirely of `<th>` cells; a table of ordinary `<td>` cells never has a header invented. Cell widths are copied from the live cells; the mirror table is fixed-layout and carries the scroller's full scroll width with a `translateX(−scrollLeft)` that tracks the scroller's own scroll listener (element scroll events do not bubble to the window tick). A geometry signature (scroller width + every cell width) rebuilds the mirror after any off-screen layout change (fonts, theme, viewport).

**Offset contract (§7.4)** — one live measurement, no hardcoded copies: `Tables.chromeTop()` reads the actual bottoms of the toolbar and Find bar, so all four chrome states and their 0.18s transitions are followed, including a `transitionend` settle hook for the final position. Verified live in Chromium at each state: **48px** (toolbar visible), **96px** (Find open), **0px** (auto-hidden).

**Measured live** (Chromium, real pixels): the mirror pins with column alignment **exactly matching the original table** (left/width deltas 0.00px on 8 columns), tracks horizontal panning at `scrollLeft: 90` with 0.00px drift, leaves when the table passes, never appears for a headerless table, appears for an all-`<th>` first row without a `<thead>`, is removed on document replacement and cleared on `beforeprint`, hides in the print state, and renders opaque backgrounds in both themes at `z-index: 700` (above content, below the scrim/drawer/toolbar/Find/menus). Wide-table affordances (touch, drag-to-scroll, keyboard focus, edge indicators, `.td-cap`) are untouched — the underlying table remains the semantic and interactive source of truth.

## R4 — Selective UI/UX polish

- **TOC branch expansion** now fades in at the app's standard 0.15s (pure CSS animation on `.toc-branch:not([hidden])`); collapsing stays instant and the `[hidden]` attribute remains the single disclosure mechanism, so no interaction is delayed and the v1.9.1 disclosure assertions still hold. The root reduced-motion capability state disables it globally, as with all motion.
- **Motion audit**: menu reveal (`pop-in 0.12s`), toolbar auto-hide (0.18s slide), Find reveal/dismissal (0.18s slide/fade with delayed visibility), and the TOC drawer (0.25s) are already a consistent family; the new sticky mirror is deliberately motionless. No hidden control remains interactive (menus dismiss via `hidden`; the mirror is `inert`).
- **Proportions**: both chrome rows are the target 48px (`--header-height`); controls are 40px plates with a 44px touch floor and 44px minimum menu rows — no change needed.
- **Find focus**: every entry route (Ctrl/Cmd+F, toolbar button, command palette, public API) routes through `Find.show()`, which focuses and selects the input; close-time focus restoration returns to the search button — verified by the retained suites and re-exercised live.

## Documentation and verification

Docs updated: README (features, current version), USER_GUIDE (sticky headers; honest URL-import limitations), ARCHITECTURE (module map, sticky-header design and offset contract, build-time minifier, investigation record), DEVELOPMENT (minifier description and measurement, the eighth verification stage), CHANGELOG (the 1.9.4 entry with exact byte figures). `verify_docs.js` updated for the new stage and current-version guards.

**Verification performed** (Node 24.23.0; Chromium via Playwright as the optional live diagnostic):

| Stage | Result |
|---|---|
| `node build.js` (self-checks, minified, deterministic) | Passed |
| v1.8.8 source preprocessing | 27/27 |
| Legacy integration and refactor | 190/190 |
| v1.8.9 UI regressions | 19/19 |
| v1.9.1 navigation and print contents | 25/25 |
| v1.9.2 document metadata | 25/25 |
| v1.9.3 toolbar and reading controls | 47/47 |
| **v1.9.4 reliability/output/finishing (new)** | **12/12** |
| Documentation and product claims | 24/24 |
| `npm run verify` (8 required stages) | **All passed** |
| Chromium smoke (optional diagnostic) | **81/81** (9 new: 6 sticky-geometry/offset, 2 lifecycle, 1 minified-artifact) |

Honest limits: jsdom cannot measure real sticky geometry (the v1.9.4 suite therefore mocks `getBoundingClientRect` for lifecycle state only, and the Chromium smoke measures the real positioning); the URL investigation tested the server's headers, not a fetch from the app's origin, so no origin-specific fix is claimed.

## Versioning and release

- Version **1.9.4** agrees across `package.json`, `package-lock.json`, runtime `APP_VERSION`, README, CHANGELOG, the built artifact and the release tag input.
- Release packaging: `tools/package_release.js --tag v1.9.4` produced `release-assets/markdown-webbook-v1.9.4.html` (343,050 B) byte-identical to `dist/markdown_webbook.html`, plus the SHA-256 sidecar.
- **Artifact SHA-256: `c9bb2be52fd6a5e7ef1bc2946601793d8d1c15311b5d2336d7dec82038e75854`**
- No new runtime or build dependency; no new network request of any kind.

## Files changed (new in bold)

- **`build/minifier.js`** — the bespoke minifier (CSS scanner, JS lexer, shell pass)
- **`src/js/app/reader/tables.js`** — the sticky-header module
- **`tools/verify_v194_quality.js`** — the focused v1.9.4 suite (required chain stage 8)
- `build.js` — minifier integration, fixed-point + `vm.Script` self-checks, size reporting
- `src/index.html` — (unchanged this round; the minified shell is derived by the build)
- `src/js/app/documents/url-import.js` — honest cross-origin message, shared constants, investigation comment
- `src/js/app/application/controller.js`, `reader/navigation.js`, `reader/find.js`, `ui/event-bindings.js`, `app/entry.js` — Tables lifecycle wiring (boot/reset/settle, scroll tick, chrome-state hooks), testing surface
- `src/styles/content.css`, `tokens.css` (`--z-table-sticky: 700`), `chrome.css` (branch reveal), `responsive-print.css` (print-off rule)
- `tools/verify_v189_ui.js`, `verify_v191_navigation.js`, `verify_v192_metadata.js`, `verify_v193_toolbar.js` (version guards; formatting-agnostic assertions in `verify_refactor.js`), `verify_docs.js`, `verify_all.js`, `smoke_v193.py`
- Docs: `README.md`, `docs/USER_GUIDE.md`, `docs/ARCHITECTURE.md`, `docs/DEVELOPMENT.md`, `CHANGELOG.md`
- **`release-assets/`** — versioned release HTML + SHA-256 sidecar
