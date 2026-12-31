# Markdown Webbook v1.9.3 — Implementation Report

## Release summary

**Release:** 1.9.3 (Stage 3 of 4)  
**Implementation baseline:** `markdown-webbook-v1.9.2-verification-fix.zip`  
**Verified baseline SHA-256:** `3f073accaf1dc841b9cb291957496a5ca96ca2fd9c82f30d17feb28a8fd2c021`

Implemented the v1.9.3 toolbar, More-menu and reading-control scope from the four-stage implementation reference. The existing single-file build, source-fragment manifest, settings store, metadata editor, import/export paths, command palette, shortcuts panel and publication renderer were extended rather than replaced. No framework, bundler, runtime dependency, service or new infrastructure was added.

## Implemented scope

### Unified toolbar

- Replaced the previous competing toolbar arrangements with one responsive toolbar.
- Left group: TOC button and truncating current-document title.
- Right group: Search and More buttons.
- Icon buttons share a 40px control size, rounded-square/squircle visual treatment, visible focus, theme-aware hover/active surfaces and accessible names/tooltips.
- The toolbar row uses the shared 48px header-height contract. The title truncates without displacing Search or More at narrow widths.
- Removed the old desktop/compact toolbar switch while retaining unrelated responsive, pointer, reduced-motion and print rules.

### More menu and subviews

- More owns one popover and one coherent view state, reusing the existing `App.activePopover` lifecycle.
- The primary view exposes File, View, Edit, Command and Shortcuts.
- File, View and Edit open internal subviews with a common back control, `More` back label, aligned title and consistent separators/rows.
- Existing import/export action IDs and handlers are reused. Command and Shortcuts continue to delegate to their existing implementations.
- View uses grouped/stacked setting rows for segmented controls rather than treating those controls as ARIA menu items. Native buttons and links retain their expected keyboard/touch behaviour.
- The Edit view opens the existing v1.9.2 metadata dialog; no second editor or persistence path was introduced.

### Reader settings and toolbar auto-hide

- Added validated `autoHide` and `align` keys to the existing `Settings` store.
- Auto-hide defaults to **Off** to preserve existing behaviour for users without the new preference.
- When enabled, the existing animation-frame-batched navigation scroll path applies sustained downward/upward thresholds; deliberate top-edge pointer and touch interactions reveal the toolbar.
- Auto-hide is suspended while Find, More subviews, the command palette, shortcuts/help, metadata/URL dialogs, lightbox, TOC or a focused toolbar control is active.
- Existing settings persistence is retained. The boot-time preference application recognises the new data attributes before the UI is painted.

### Find integration

- Search toolbar action, keyboard shortcut and command-palette route use `Find.show()`.
- Opening Find reveals the toolbar, closes incompatible overlays, focuses/selects the same input and keeps the Find bar fixed immediately beneath the toolbar.
- Find suspends auto-hide until closed; closing restores focus to Search when available and allows normal auto-hide behaviour to resume.
- Shared header height/position variables are used rather than introducing competing hardcoded offsets.

### Text alignment and width presets

- Added one persisted three-state Text align setting: Left, Centre and Justify. Left is the default.
- Icon controls expose `aria-pressed` state.
- Alignment applies to prose, headings, lists, blockquotes, captions and definition descriptions. Code blocks, code toolbars and table layout remain left-aligned.
- Alignment changes are applied through root data attributes without rebuilding the rendered document.
- Replaced font-dependent `ch` presets with font-independent inner measures: Small 40rem, Medium 48rem and Large 60rem. The default remains Medium; container gutters are accounted for separately.

### Publishable HTML policy

- Publishable replicas retain More, Search, View, Command and Shortcuts.
- Edit and the metadata editor remain authoring-only.
- Import actions, publishable export, Strip media on import and the publication-menu preference are removed from the publication.
- The existing per-document publication-menu preference now controls only the File submenu; it does not hide More, Search, View, Command or Shortcuts.
- Reader-useful File actions remain available when the File submenu is included.
- Publication state uses an updated versioned flag, preserves legacy flag handling, removes stale flags on re-export and keeps re-export idempotent.

### Small integration correction

The supplied v1.9.2 verification-fix baseline still had a URL-import busy state whose spinner markup was not visually styled. Added the matching loading treatment (hide resting label, reveal animated spinner, update accessible name and keep a static spinner for reduced-motion users) so the preserved U09/U07 checks and the user-visible state agree. Existing import validation, cancellation, timeout, response limits and commit-ownership paths were not redesigned.

## Verification and measurements

### Checks executed successfully in this environment

| Check | Result | Notes |
|---|---:|---|
| Dependency-free `node build.js` | Passed | 5/5 build self-checks; 27 unique application fragments; package/runtime version agreement at 1.9.3. |
| Repeated build | Passed | Two consecutive builds produced identical SHA-256. |
| Canonical artifact | 540,523 bytes | Actual file byte count measured from `dist/markdown_webbook.html`. |
| Canonical artifact SHA-256 | `d3bc149fee2626341959e150fa699c3532eaea3d6bfa4cf268cc399f21685241` | Same as the versioned release HTML. |
| Source-preprocessing regression | 27/27 | `node tools/verify_v188_source.js`. |
| Documentation/product-claim verifier | 23/23 | `node tools/verify_docs.js`. |
| Chromium toolbar/reading-control smoke | 36/36 | `python tools/smoke_v193.py`; no uncaught page errors in authoring or published views. This is an optional in-memory Chromium diagnostic, not a cross-engine or `file://` compatibility claim. |
| Python diagnostic syntax | Passed | `tools/browser_compat.py` and `tools/smoke_v193.py` compile successfully. |
| JavaScript verifier syntax | Passed | All `tools/*.js` and `src/js/boot.js` pass `node --check`. The `src/js/app/` files are ordered fragments sharing one private IIFE; they are validated as an assembled application by `build.js` and browser execution, not as individually executable scripts. |
| Versioned release packaging | Passed | `tools/package_release.js --tag v1.9.3` generated the standalone release HTML and SHA-256 sidecar. |

The 36 Chromium checks cover application boot, toolbar composition, More routes, File/View/Edit actions, metadata entry, auto-hide defaults and thresholds, upward/top-edge reveal, touch reveal, interaction guards, Find focus/visibility, alignment persistence and exclusions for code/tables, Sans/Serif physical width consistency, a 320px layout, publication visibility with File preference both On and Off, re-export policy, and page errors.

### Required npm verification limitation

The environment used for this implementation reports **Node.js 22.16.0**. The project intentionally requires **Node 22.22.2 or newer in the 22.x line, Node 24.15.0 or newer in the 24.x line, or Node 26+** for its jsdom verification dependency graph.

`npm run verify` was attempted. The aggregate runner correctly invoked all seven stages and continued after failures. The source-preprocessing stage passed (27/27) and documentation stage passed (23/23). Five jsdom-backed stages stopped at their explicit Node engine gate. This is an environment incompatibility, not a passing functional test result. The full `npm run verify` therefore remains **unconfirmed** in this environment and must be run under Node 26.3.0 (or another supported version).

A previous `npm ci` attempt in this environment timed out while reaching the package registry. The v1.9.3 change does not add, remove or upgrade dependencies; `package-lock.json` changes only the root package version from 1.9.2 to 1.9.3. No current-environment `npm audit` result is claimed for this release. The v1.9.2 baseline's zero-vulnerability audit was reported by the user; it is not represented as a new v1.9.3 audit.

### Byte-count note

The existing build console's `artifact` diagnostic prints JavaScript string length (`html.length`), not UTF-8 file bytes. For the canonical release, that console value is 540,221 code units; the actual on-disk file size is **540,523 bytes**. The SHA-256 and reported release byte count use the actual file bytes.

## Source-change summary

- `src/index.html`: unified toolbar and the More primary/subview markup.
- `src/js/app/application/controller.js`, `ui/event-bindings.js`, `reader/navigation.js`: More state/routing, scroll-threshold auto-hide, top-edge reveal and shared interaction guards.
- `src/js/app/persistence/settings.js`, `src/js/boot.js`, `src/js/app/index.js`: validated settings, pre-paint preference application and v1.9.3 runtime version.
- `src/js/app/reader/find.js`, `command-palette.js`, `help.js`: central Find routing/focus, More/View integration and reuse of existing command/shortcut implementations.
- `src/js/app/documents/publication.js`: publication v2 policy, File-only preference visibility and re-export normalisation.
- `src/js/app/documents/metadata.js`, `url-import.js`: keep the toolbar visible while modal workflows are active; URL import spinner integration is preserved.
- `src/styles/tokens.css`, `chrome.css`, `content.css`, `panels.css`, `responsive-print.css`: shared toolbar geometry, More/subview styling, auto-hide transitions, Find alignment, text alignment and font-independent width presets.
- `tools/verify_v193_toolbar.js`: new v1.9.3 regression suite.
- `tools/verify_all.js`: adds the v1.9.3 suite to ordered aggregate verification while continuing through all stages and preserving a non-zero result on any required failure.
- Existing verification scripts and `tools/verify_docs.js`: update current-release labels, selectors and version/contract checks without removing retained regression coverage.
- `tools/smoke_v193.py`: optional 36-check Chromium diagnostic.
- `tools/browser_compat.py`: update optional manual diagnostic navigation to the unified More → File route; syntax-checked, not run across all engines.
- `package.json`, `package-lock.json`, `README.md`, `CHANGELOG.md`, `docs/USER_GUIDE.md`, `docs/ARCHITECTURE.md`, `docs/DEVELOPMENT.md`: v1.9.3 versioning, usage, architecture, verification and release documentation.

## Release status

The v1.9.3 implementation and standalone artifact build are complete. Browser smoke, source-processing, documentation, syntax and deterministic-build checks passed. The full jsdom-backed `npm run verify` is **not yet certified green** because this environment's Node 22.16.0 is below the project's explicit verifier runtime floor. Run `npm ci`, `npm audit`, `node build.js` and `npm run verify` from the extracted archive under Node 26.3.0 to complete that final environment-specific confirmation.
