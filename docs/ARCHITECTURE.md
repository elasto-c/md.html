# Architecture

## Overview

md.html is maintained as readable HTML, CSS, JavaScript and Markdown source, then assembled into one self-contained HTML document. The modular source tree is a development-time organisation; the browser does not load these individual files at runtime.

The application source fragments share one private IIFE scope. `src/js/app/index.js` opens that scope and defines the small set of shared constants. The ordered source manifest in `build.js` concatenates the fragments into one inline application script. `src/js/app/entry.js` exposes the existing deliberate interfaces and closes the scope. This preserves encapsulation without introducing ES-module fetches, a service container, a global namespace or a bundler.

## Repository layout

```text
md.html/
├── AGENTS.md                     # AI-agent operating manual
├── README.md
├── CHANGELOG.md
├── CONTRIBUTING.md
├── LICENSE
├── build.js
├── package.json
├── package-lock.json
├── .github/workflows/ci.yml
├── .github/workflows/release.yml
├── dist/
│   └── index.html                # committed canonical artifact
├── docs/                         # the one prose tree
│   ├── ARCHITECTURE.md
│   ├── DEVELOPMENT.md
│   ├── USER_GUIDE.md
│   ├── api/                      # boot-api.md, config-precedence.md, cli.md
│   ├── reports/                  # per-version implementation reports
│   └── spec/                     # normative version specs
├── tests/
│   └── golden/                   # cross-transport parity fixtures (CLI contract)
├── cli/                          # the mdhtml CLI (Go; scaffolded)
│   ├── go.mod
│   ├── cmd/mdhtml/main.go
│   └── internal/{frontmatter,config,compile,strip,artifact,watch,serve,cli}/
├── mcp/                          # MCP server (JavaScript ESM; scaffolded)
├── skills/                       # agent skill bundles (mdhtml-author)
├── worker/                       # mdhtml.online Cloudflare Worker
│   ├── wrangler.toml
│   ├── src/index.js              # thin router: /mcp + 404s
│   └── public/                   # llms.txt, robots.txt, favicon.ico
├── src/
│   ├── index.html
│   ├── content/default-document.md
│   ├── js/
│   │   ├── boot.js
│   │   └── app/
│   │       ├── index.js
│   │       ├── entry.js
│   │       ├── core/
│   │       │   ├── utilities.js
│   │       │   ├── slugger.js
│   │       │   ├── config.js
│   │       │   ├── session.js
│   │       │   └── settings.js
│   │       ├── markdown/
│   │       │   ├── engine.js
│   │       │   ├── source-scanner.js
│   │       │   ├── parser.js
│   │       │   ├── sanitizer.js
│   │       │   ├── highlighter.js
│   │       │   └── enhancer.js
│   │       ├── documents/
│   │       │   ├── source.js
│   │       │   ├── exporter.js
│   │       │   ├── publication.js
│   │       │   ├── media-tools.js
│   │       │   ├── metadata.js
│   │       │   └── url-import.js
│   │       ├── reader/
│   │       │   ├── navigation.js
│   │       │   ├── find.js
│   │       │   ├── tables.js
│   │       │   ├── command-palette.js
│   │       │   ├── help.js
│   │       │   └── lightbox.js
│   │       ├── application/controller.js
│   │       └── ui/
│   │           ├── modal.js
│   │           ├── ui.js
│   │           └── event-bindings.js
│   ├── styles/
│   └── vendor/
├── tools/
│   ├── verify_refactor.js
│   ├── verify_v*.js
│   ├── browser_compat.js         # Node Playwright cross-engine diagnostic
│   ├── browser_smoke.js          # Chromium interaction/viewport suite
│   ├── assemble_site.js
│   └── package_release.js
```

The application stays rooted at the repository top level — the committed artifact path, the Pages mirror and every verification pin depend on it. The newer subsystems arrive as self-contained satellites: `cli/` (own `go.mod`), `mcp/` (own `package.json`), `worker/` (own `wrangler.toml`) and `tests/golden/` — the parity fixtures shared by the application's export path and the CLI, deliberately owned by neither. All prose — guides, API references, specs and reports — lives under the one `docs/` tree, and `dist/` is the single output root: `dist/index.html` is committed; `dist/site/` (the assembled mdhtml.online payload, from `tools/assemble_site.js`) and `dist/cli/` (release binaries) are generated and gitignored.

## Module responsibilities and dependencies

| Area | Module(s) | Responsibility and relationship |
|---|---|---|
| Runtime scope | `app/index.js`, `app/entry.js` | Open and close the private IIFE; define shared constants; preserve error guards, public test hooks and startup. |
| Core | `core/utilities.js`, `core/slugger.js`, `core/config.js`, `core/session.js`, `core/settings.js` | DOM lookup, media-query safety, hashing and animation-frame helpers; unique Unicode heading IDs; the 1.9.6 configuration model (Boot API fragment parsing, the five precedence chains, artifact profile and document-source resolution, with canonical view-parameter domains and defaults); the in-memory session store that replaces browser persistence; and the resolved reader-settings state. |
| Markdown | `markdown/engine.js`, `source-scanner.js`, `parser.js`, `sanitizer.js`, `highlighter.js`, `enhancer.js` | Configure vendored marked; protect CommonMark code contexts during source transformations; parse frontmatter and Markdown; apply raw-HTML policy; sanitise generated markup and URL schemes; highlight code; apply heading, figure, task-list and other post-render enhancements. |
| Session state | `core/session.js` | In-memory per-document records (metadata edits, task ticks, reading positions) for the current session — browser persistence is retired (1.9.6); nothing is written to or read from browser storage. |
| Document state | `documents/source.js` | Safely escaped embedded-document payloads for the export paths. |
| Export and publication | `documents/exporter.js`, `documents/publication.js` | Copy/download Markdown and rendered text; generate the Full version (`.app.md.html`, app profile, authored compiled document plus the exporter's view/export snapshots); and build the Publish version (`.md.html`, publish profile, permanently publish mode, authoring surfaces removed from the artifact). Both compile their payloads through `window.MDHTML_COMPILED`; export configuration resolves through the export chain (Frontmatter < Compiled < Boot API < GUI). |
| Import and metadata | `documents/media-tools.js`, `metadata.js`, `url-import.js` | Apply the shared import-time media policy (**Remove media urls**, Import Settings, session-only), provide readable/editable document properties with session-scoped storage and publishable-head metadata, and perform bounded/cancellable remote Markdown imports — the user dialog and the Web Boot API's headless boot fetch share one pipeline (`OpenUrl.fetchRemote`). Both modal workflows use the common `ui/modal.js` lifecycle component. The controller owns operation identity, provenance and commit eligibility. |
| Reader interactions | `reader/navigation.js`, `find.js`, `tables.js`, `command-palette.js`, `help.js`, `lightbox.js` | Hierarchical table of contents (`Nav.buildHeadingList()` provides the one heading-hierarchy builder; 1.9.4 refinement is a clean-room reimplementation of the drawer design) with independent branch disclosures — branches start expanded, a header control folds/unfolds everything at once, and a branch's children live in a measured grid wrapper that animates `grid-template-rows` between 1fr and 0fr and gains `inert` + `aria-hidden` while folded (child rows step right of their branch's guide rail, one `--toc-indent` level; rows are 31px min-height flex rows with filled chevron plates for parents and leaf-dot markers for leaves; one-line ellipsized labels clamped at 600 characters; a full-width sheet on phones/tablets that renders the outline exactly like the desktop drawer (1.9.5: the former sideways-panning model is gone — the column, its insets and its ellipsized labels are identical on every form factor), and a drag-resizable drawer on larger screens: up to the viewport's centre, from the static 2px strip at the sheet's own right edge that never changes appearance on hover, focus or drag, persisted as `mdwb:tocWidth` with ←/→/Shift/Home/End keyboard parity; a 3px gutter keeps the body's scrollbar clear of the strip; resize re-clamps adjust the screen width only — the user's chosen width is a separate preference that a window which grows back re-applies), an active row marked by its leading icon and label turning the accent colour plus `aria-current="location"` (never a background pill, and the outline never scrolls itself to follow it), a scrollspy that NEVER re-opens a folded branch — a folded parent hiding the active heading is flagged with `has-active-descendant` and a trailing accent dot instead —, a print path that renders no contents page, scrollspy/progress, non-destructive search with an explicit 2,000-match truncation state, command execution, shortcut help, and the media viewer — a 1:1 port of Gallery Mode 1.3.8's Lightroom (MIT, credited in the module header) replacing the old lightbox entirely: images, GIFs and videos (image syntax with a video destination is promoted to a native `<video controls playsinline>` by the enhancer; raw HTML video passes the sanitiser already) form one reading-order collection with prev/next pills, ←/→/Home/End navigation, a padded counter and a polite status region; the glass-pill chrome layer (back, counter, Find on page / locate-with-golden-highlight, media information panel, 1:1 native size, download) auto-hides on a single tap or H with `inert` + `aria-hidden` and focus discipline; Gallery Mode's exact gesture model (horizontal swipes navigate, vertical swipes dismiss, single tap toggles chrome, double-tap zooms 2.5x at the point, pinch zooms, mouse drags pan a zoomed image, the wheel zooms only on trackpad-like input through the conservative classifier, and a playing/fullscreen video's native player owns every gesture); load tokens drop late callbacks from superseded items; and the media information panel lists type, format, dimensions, duration, alt text, title, host and filename. Sticky table headers (1.9.4): a native `position: sticky` on `<th>` cannot pin to the viewport inside `.table-scroll` (an `overflow-x: auto` scroller is the nearest scroll container and clips vertically), so `reader/tables.js` maintains ONE active fixed mirror — inert, `aria-hidden`, id-stripped, cloned from the explicit header cells (`<thead>`, or an all-`<th>` first row; never inferred from position) of the single table crossing the sticky line — with cell widths copied from the live cells and a `translateX` that tracks the scroller's own `scrollLeft`. The sticky offset is a single live measurement (`Tables.chromeTop()` — the bottoms of the toolbar and Find bar), so the four chrome states (toolbar, toolbar+Find, bare viewport, Find holding the toolbar visible) and their 0.18s transitions are followed without scattered hardcodes; the mirror is removed on document replacement, `beforeprint`, and whenever the table leaves the interval. |
| Application orchestration | `application/controller.js` | Own app state, the boot sequence (configuration first: compiled payload, Boot API fragment, document-source plan, boot-url fetch with fallback), the document lifecycle, mode application (`App.applyMode` shapes the full/publish surfaces), print-once, non-blocking configuration warnings, render/update coordination, the unified More-menu router (home/File/View/Edit plus the Import/Export settings panels), toolbar auto-hide thresholds/guards, settings synchronisation, file import and error presentation. |
| UI components and wiring | `ui/modal.js`, `ui/ui.js`, `ui/event-bindings.js` | Provide shared modal/backdrop/focus-restoration behaviour, reusable `.form-field` / `.form-label` / `.form-control` primitives (single-line controls are one 32px measure), context-sensitive single-toast feedback, and unified toolbar/More routing, empty-state import, table-scroll, keyboard and drag/drop handlers. Metadata-specific controls compose shared form primitives; URL import uses the bare-input variant inside a recessed 32px field surface. The More surface is one shared menu component (fixed 264px surface, 10px padding, one collapsed title row per panel) whose File, View, Edit, Import Settings and Export Settings panels switch in place and route to the existing command palette and shortcuts panel; the File-menu Import/Export group labels each carry a 26px `.menu-clickable-icon` adjust control (the shared class of the back chevrons) that routes to its settings menu and back. |

### Composition order

`build.js` declares the exact application source order. The ordering establishes the shared-scope dependencies:

1. The runtime scope and core helpers are defined first.
2. The Markdown engine, sanitizer, highlighter and enhancer are defined before the parser's render entry point is used.
3. The configuration model, session store and settings state precede the export and publication modules.
4. Reader, import, media, shared modal and metadata modules are defined before the application controller starts.
5. The event-binding module extends `App` with `App.bindChrome` after the controller object exists. Startup only runs later, from `entry.js`, so the method is present before `App.boot()` executes.
6. The final entry module installs the error boundary, exposes `window.MDHtml`, starts the app after the DOM is ready, and closes the IIFE.

`Meta.effectiveMeta()` is the single precedence path for editor display, document title surfaces and publication output: explicitly stored keys (including empty strings) win; absent title/author/publication-date keys use the existing document title, author and frontmatter `date` fallbacks; description, modified date and canonical URL fall back to the document's own front matter (so a downloaded file re-opens with the same properties), and remain absent when neither editor values nor front matter supply them. Existing `title`, `author` and `description` fields stay in the same session record (`Session`, 1.9.6 — the `DocPref`/localStorage path is retired). Authors are one name per line in the existing text field. Preview images are signature-checked JPEG/PNG/WebP data URLs capped at 256 KiB and remain in the same document preference; no remote image service or new storage layer is used. Publication metadata is created through DOM APIs, and absent document descriptions remove the shell's generic description from the published head.

The `App` controller is intentionally retained as the orchestration point. Each import receives a monotonically identified operation context containing its origin, filename/extension provenance and cancellation signal where available. The context follows source reading, preparation and rendering; a commit is accepted only if its operation has not been cancelled and no later-started operation has already committed. Large-document deferred renders retain the same context. The controller does not keep shared pending filename state.

The large DOM event-binding method has been moved into its own UI module; this separates UI wiring from document/lifecycle logic without creating a generic event bus or replacing the existing state model. `MarkdownSource` is a narrow scanner shared by media stripping and strict raw-HTML stripping. It masks fenced blocks, indented code blocks and matched variable-length inline code spans while preserving LF, CRLF and standalone CR line boundaries, then restores protected source after transformations. Find similarly tracks and unwraps only its own `<mark>` nodes, leaving the rendered content subtree in place. Wide-table enhancement records real overflow on the scroll wrapper, makes only pannable regions keyboard-focusable, and updates a small start/middle/end state used by CSS edge cues when scroll-driven timelines are unavailable. `UI.toast()` retains the single-toast model: routine confirmations are brief, recoverable errors last longer, and action-required persistence warnings can remain until dismissed without stealing focus.


## Unified toolbar and reader controls

The shell contains one toolbar at every viewport width. Its left group contains the contents button and truncating current-document title; its right group contains Search and More. Icon controls use the same rounded-square plate, accessible name, title and focus treatment. The shared `--header-height` is 48px; toolbar buttons retain usable pointer/touch dimensions without swapping to a second mobile toolbar. The older `.desktop-only` / `.compact-only` control switch is not used.

More is one popover owned by `App.activePopover`. Its home view routes to File, View and Edit subviews, or delegates to the existing Command palette and Shortcuts panel. File keeps the existing import/export handlers and settings; View hosts the existing reader settings controls; Edit opens the v1.9.2 metadata dialog. Subview navigation updates the dialog label, route `aria-expanded` state and focus return target. Escape and outside-pointer dismissal use the existing popover lifecycle.

`Settings` owns `autoHide` and `align` alongside the earlier preferences. `autoHide` defaults to `off` for existing users. When on, the existing requestAnimationFrame-batched scroll path tracks direction and accumulated movement; a sustained downward threshold hides the toolbar, a smaller upward threshold reveals it, and pointer movement/touch press at the top edge provides deliberate reveal. Menus, Find, dialogs, palette, help, lightbox, TOC and focused toolbar controls hold it visible. Find remains fixed immediately below the 48px toolbar and calls the same `Find.show()` method from its button, keyboard shortcuts and command palette route.

`align` is one three-state preference (`left`, `center`, `justify`) and applies through the root `data-align` attribute without re-rendering. CSS targets document prose and explicitly keeps table and code layout left-aligned. Reading width is expressed in fixed `rem` measures (40/48/60rem); the content container adds one fluid gutter on each side — `--gutter`, clamped between 16px and 24px — so the inner column is exactly the preset measure and stays consistent between Sans and Serif at every width. The Settings boot script maps camelCase preference names to kebab-case HTML data attributes (for example `autoHide` → `data-auto-hide`).

## Markdown processing and security

The render path is:

1. Extract supported frontmatter from the Markdown source.
2. When the resolved raw-HTML policy is `remove` (the View menu's two options are exactly Sanitise/Remove), remove author-supplied raw HTML from source while protecting fenced, indented and inline code constructs — Markdown-renderer and application HTML are never touched by this pass.
3. Parse the remaining Markdown with the vendored `marked` runtime configured for GFM.
4. Pass generated HTML through DOMPurify using the application's URL-scheme allow-list.
5. Run string-space enhancement passes, including heading IDs, syntax highlighting and document-specific elements.

Imported Markdown is untrusted input. DOMPurify remains the HTML sanitisation boundary and `Sanitizer.SAFE_URI` remains the application's URL restriction. Do not bypass or weaken these controls when adding a renderer or HTML feature. The standalone/publication embed payload serialises the source as JSON and escapes every `<` as `\u003c`, preventing payload text from opening HTML tags or comments in its host document.

## Document state and the session store (1.9.6)

Browser persistence is retired: the application does not persist document content or GUI preferences through localStorage, sessionStorage, IndexedDB, cookies, the Cache API, service workers or any equivalent browser storage. `Session` (`core/session.js`) is the in-memory replacement — per-document records keyed by document id (metadata edits, task ticks), plus the reader's scroll memory and drawer width. Reloading or reopening starts from the applicable compiled configuration, document source and defaults; a one-time best-effort sweep in the boot script deletes `mdwb:*` records and the legacy `md-v-t` theme key left by earlier versions, and nothing is written back. Explicit exports, downloads and clipboard operations remain the only durable outputs.

## Import, export and publication

File picker, drag/drop, URL and clipboard imports all reach the document loading lifecycle. `MediaTools.prepare()` is the common pre-render source step; the **Remove media urls** setting (Import Settings, session-only, default off) is applied consistently before source is rendered. With it off, supported media references remain in the document and the browser may load those resources normally. With it on, supported Markdown and raw-HTML media constructs are removed before rendering while prose, links and protected code examples are retained. The rule is syntax-based rather than host-based, so supported relative/local-path media is removed as well.

`Exporter` handles Markdown/text copying and downloads, the Full-version export and print. Markdown-bearing exports embed the effective document properties as a YAML front-matter block (title only when the user actually provided it — editor-saved or read from the file — with unmanaged keys such as `lang` carried over, and a property-less document byte-for-byte) unless the **Include markdown frontmatter** export setting is off, in which case they carry the body only; re-importing strips and restores the block through the existing front-matter parser. Since 1.9.7 the setting — and frontmatter parsing itself — governs the compiled default document exactly like any other (its own front-matter block joins the metadata and configuration chains), and exporting the default document produces the canonical fresh-artifact names `new.app.md.html` / `new.md.html` (`Exporter.exportStem()`); every other document, including an authored compilation carrying the same book, keeps the title-derived name. The print path renders no contents page: the document itself prints, `document.title` (kept in sync with the effective metadata title) becomes the PDF's Title in engines that embed it, and no code or claim concerns itself with native PDF bookmarks/outline — what a saved PDF contains beyond its pages is the browser print pipeline's decision. A print request from the Boot API (`print=1`), the compiled payload or a document's frontmatter `print: true` fires exactly once when a carrying document becomes ready, never on view updates (the `reloaded` origin marks in-place re-renders). A document favicon (metadata editor, byte-sniffed PNG/JPEG/WebP/ICO data URL ≤ 64 KiB) swaps the live tab icon from the shell's own default and rides both exports (the full-version snapshot's `link[rel=icon]` href swap; the publication replica's head pass). Polished motion (1.9.5): popovers and dialog surfaces reveal through eased keyframes and dismiss through one `UI.hideAnimated` primitive — a Web-Animations exit that always ends in a synchronous hide where animations cannot run (the jsdom harness), under reduced motion, or when superseded by a fresh open; the menu router records its direction of travel so the entering panel slides in from the side it came from (File → Import/Export Settings and back included, 1.9.6).

`Publication` builds the Publish version from the app's boot-time HTML snapshot: the compiled payload (`window.MDHTML_COMPILED` — publish profile, permanently publish mode, authored document, the exporter's view snapshot and the frontmatter export setting) replaces both the canonical configuration script and the default-document slot; the authoring surfaces are removed from the artifact (Edit route and panel, the metadata editing form, Edit button and dialog description, the Import group with its settings route, the Full-version export, the file-menu export setting, the empty-state import actions); reader-facing More/Search/View/Command/Shortcuts remain, **Document properties** becomes a direct, visible More item opening the read-only dialog, and the File menu — when the **Include FILE Menu in .md.html** export setting includes it — offers exactly the five reader export actions (Copy as markdown, Copy as rendered text, Raw markdown (.md), Publish version (.md.html), Print / save as PDF). An excluded File menu is removed from the artifact together with its panels. The publish ethos is enforced twice: statically by these removals and at runtime by mode resolution, which clamps a publish-profile artifact to publish mode no configuration source can elevate.

## Runtime boot sequence

`src/index.html` contains the document shell and inline-token placeholders. A small compiled-configuration script in the head designates the artifact's profile and compiled-document role (`window.MDHTML_COMPILED`; exports replace it wholesale). `src/js/boot.js` executes next in the head to resolve the pre-paint presentation — the Boot API fragment's `v-theme` and the compiled view snapshot, falling back to the OS preference — and to run the one-time legacy-storage sweep. The CSS and the default sample document are inserted inline, followed by vendored `marked`, vendored DOMPurify and the assembled application script. The app entry module registers global error handling and the `window.MDHtml` test interface, then waits for `DOMContentLoaded` when required before calling `App.boot()`, which initialises the configuration model before the first document is chosen.

The browser therefore loads no application source modules, stylesheets or vendor scripts from separate paths. No runtime module loader is required.

## Single-file distribution architecture

| Source | Purpose | Build treatment |
|---|---|---|
| `src/index.html` | HTML shell, controls, dialogs and token locations | Read as the template. |
| `src/styles/*.css` | Seven ordered stylesheets | Concatenated into one inline `<style>` block. |
| `src/js/boot.js` | Pre-paint theme resolution and legacy-storage sweep | Inlined into the boot `<script>`. |
| `src/content/default-document.md` | Initial welcome/sample document | Inserted into the embedded-document block after script-breakout checks. |
| `src/vendor/marked.umd.js`, `purify.min.js` | Markdown parser and HTML sanitizer | Inlined as vendor script blocks. |
| `src/js/app/**/*.js` | Ordered application source fragments | Concatenated into the one inline application `<script>` block and passed through containment escaping. |
| `build.js` | Deterministic token assembler, minifier and validator | Writes `dist/index.html`; compacts the shell's structural whitespace, the CSS payload and the boot/app scripts through `build/minifier.js`. |
| `dist/index.html` | Committed distributable | Standalone Full-version HTML (app profile) with HTML, CSS, JS, vendor code and default document embedded — the application served at the mdhtml.online root (`new.app.md.html` in spirit). |

The build manifest is explicit: adding, moving or removing an application source file requires updating `APP_MODULES` in `build.js` and the related architecture description. Module files are not independent runtime modules; their declarations share the private IIFE scope after concatenation. This is a deliberate trade-off to retain local-file operation and a single distributed HTML file without a bundler.

**Build-time minification (1.9.4).** `build/minifier.js` is a Node-only, source-aware pass — it never enters the runtime IIFE. It removes comments and insignificant whitespace from the known compactable regions: the CSS payload (a scanner that respects strings, `url(...)` and `/*!` licence banners), the boot/application JavaScript (a lexer that tracks strings, template literals with nested interpolations and regular-expression literals; lines are never joined, so every automatic-semicolon-insertion break survives; `/*!` banners are kept), and the HTML shell's markup regions (per-line indentation, blank lines and HTML comments; script/style/pre/textarea content is skipped verbatim). Original Markdown payloads and the already-minified vendored scripts pass through byte-for-byte. The build additionally requires each transformation to be a fixed point and compiles every minified script with `new vm.Script()` before writing, and both export paths inherit the compact shell through `App.bootHTML`, so no runtime minifier exists. The generic network-failure copy of the URL importer records the investigated cross-origin case (`https://blood-lang.org/bawk.md` serves genuine Markdown with no `Access-Control-Allow-Origin`): a direct browser visit and a JavaScript fetch from another origin are different security contexts, and the app does not claim to bypass the second.
