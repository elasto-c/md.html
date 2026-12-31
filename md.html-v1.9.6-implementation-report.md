# md.html v1.9.6 — Implementation Report

## Summary

v1.9.6 is the **configuration, document-source and artifact-modes** release. The application gains a complete configuration model (five named sources resolved per property on five explicit precedence chains), a namespaced **Web Boot API** (`#mdhtml?…`), **two artifact profiles** — the Full version (`.app.md.html`) and the permanently-read-only Publish version (`.md.html`) — the spec's menu vocabulary with **Import/Export settings menus**, the **Sanitise/Remove** raw-HTML policy, the **retirement of browser persistence**, and the project rename to **md.html**. Verification is fully green: **all 10 jsdom stages pass** (including the new 33-check `verify_v196_config.js` stage) and the **Chromium smoke passes 100/100**.

Per the specification's section 8, the compiled application output is now `dist/new.app.md.html` (taken literally from the spec), release assets are `md.html-vX.Y.Z.app.md.html`, and `https://mdhtml.online` is referenced as the planned canonical project URL with an explicit "not yet purchased" disclaimer.

## 1. Configuration and document-source precedence (spec §1–2)

New module `src/js/app/core/config.js` is the single resolution engine. Five sources are defined — **CLI/Web Boot API** (URL fragments; CLI reserved and transport-independent), **graphical interface** (explicit session choices), **compiled** (`window.MDHTML_COMPILED`, embedded in the artifact), **frontmatter** and **application defaults** — and every property resolves through its own chain, exactly as specified:

- **mode**: Boot API < Compiled < Frontmatter < GUI
- **document source**: Boot API < Compiled < GUI, with the **compiled-document exception**: a compiled document is explicitly designated *authored* or *default* in the artifact (never inferred from its filename); an authored compilation beats an incoming Boot API `url`, a default document is only a fallback the `url` overrides, and a GUI selection beats both.
- **view parameters**: Compiled < Frontmatter < Boot API < GUI
- **export configuration** and **print configuration**: Frontmatter < Compiled < Boot API < GUI

An undefined value never overrides; explicit `false`/`0` are defined values (a Boot API `print=0` beats a frontmatter `print: true`); invalid values are ignored with a **non-blocking warning** and resolution continues down the chain. The **artifact capability boundary** is absolute: `.app.md.html` carries the app profile (full or publish mode), `.md.html` carries the publish profile and is permanently publish mode — booting a published artifact with `#mdhtml?mode=full&url=…` rejects both parameters with warnings and keeps its document.

**Web Boot API.** Fragments are namespaced (`#mdhtml?url=…&mode=full&v-theme=dark`), so ordinary anchor navigation is untouched. Parameters parse with standard URLSearchParams in any order; the imported url must be URL-encoded; unknown, invalid and duplicate singleton parameters warn without interrupting loading; `v-size`/`v-line-height`/`v-width` are case-insensitive; view/print parameters work in both profiles, url/mode only in the app profile. A failed boot fetch falls back to the compiled default document with a toast. `print=1` (or frontmatter `print: true`) fires `window.print()` exactly once when a carrying document becomes ready — never on view updates (in-place re-renders carry the `reloaded` origin and are skipped).

**Frontmatter** may define metadata, `mode`, the nine `v-*` view parameters, `export-frontmatter`, `export-file-menu` and `print`; it cannot define the artifact profile, capabilities, Boot API permissions or security restrictions (the intake ignores those keys). Malformed frontmatter values warn rather than corrupting the document.

**View defaults** follow the spec's parameter table exactly — theme `auto`, auto-hide-toolbar `0`, **size `s`** (per the table; the pre-1.9.6 default was `m`), line-height `m`, width `m`, text-align `left`, typeface `sans`, raw-html `sanitise`, header-accent `none`. HTML exports compile the exporter's current view and export snapshots into the artifact's Compiled layer, so a publication opens with the author's presentation and re-exports start from the author's choices.

## 2. Full version menus and the settings icons (spec §3)

The File menu is regrouped to the spec: **Import** (Open markdown file…, Open from url…, Paste from clipboard) and **Export** (Copy as markdown, Copy as rendered text, Raw markdown (.md), Full version (.app.md.html), Publish version (.md.html), Print / save as PDF). Each group label carries a clickable **adjust icon** — the minimalist horizontal-sliders glyph (two stacked rounded lines, thick hollow-circle knobs, top knob left, bottom knob right) — routing to the new **Import Settings** panel (**Remove media urls**, default false, session-only; removes media references from the imported working copy, never ordinary hyperlinks; the original source is never modified) and **Export Settings** panel (**Include markdown frontmatter**, **Include FILE Menu in .md.html**). The icon and the menu back chevrons now share one class, `.menu-clickable-icon`, at **26px × 26px** (`menu-title-back` is renamed and gone). The settings panels are children of the File panel: their back control returns to File and focuses the icon that opened them. The conditional Share action from v1.9.4 is retired (it is not in the spec's menu listings).

**Export settings semantics.** *Include markdown frontmatter* governs Markdown-bearing exports — off, "Copy as markdown"/"Raw markdown (.md)" carry the body only and the Markdown source embedded in both HTML exports drops the frontmatter block; metadata already represented in rendered HTML is unaffected. *Include FILE Menu in .md.html* controls whether the published artifact includes its restricted, export-only File menu; it grants no import, editing, full-mode or additional Boot API capabilities. Changing export options affects exported copies only.

## 3. Publish version (spec §4)

The publish export builds a publish-profile artifact, **permanently restricted to publish mode**, whose ethos is enforced twice: statically (the authoring surfaces are removed from the file) and at runtime (mode resolution clamps the profile). Its More menu is File..., View..., **Document properties**, Command, Shortcuts; its File menu (when included) is restricted to Copy as markdown, Copy as rendered text, Raw markdown (.md), Publish version (.md.html) and Print / save as PDF. **Document properties** is a direct More item opening the read-only popup — `#meta-description`, `#meta-edit` and the whole `#meta-form` are removed from the published file (and hidden in runtime publish mode), exactly as the spec requires. Also removed from the artifact: the Edit route and panel, the Import group with its settings route and panel, the Full-version export item, the file-menu export setting, and the empty-state import actions. An excluded File menu is removed entirely (route and panels), not hidden. Reader operations — view preferences, copying, exporting, printing — remain and never alter the document. The runtime import guards are total in publish mode: file picker, URL dialog, clipboard, drag-and-drop and the Ctrl+O / Ctrl+Shift+V shortcuts all refuse with a notice, and the command palette and shortcut map drop their authoring rows.

## 4. Raw HTML (spec §5)

More → View → Raw HTML offers exactly two options: **Sanitise** (default — supported author-supplied raw HTML after sanitisation) and **Remove** (author-supplied HTML removed before rendering). There is no unsanitised option. The Remove pass runs on the Markdown source before parsing, protecting code contexts, so HTML generated by the Markdown renderer and the application's own interface is never touched; the identical rules apply to locally imported and remotely sourced Markdown (verified end-to-end through the boot-url fetch).

## 5. Browser persistence retired (spec §6)

The application no longer persists documents or GUI preferences — no localStorage, sessionStorage, IndexedDB, cookies, Cache API or service workers. The `persistence/` module folder is deleted; `core/session.js` is the in-memory replacement (per-document records for metadata edits, task ticks; scroll memory and drawer width are session state). `Settings` resolves through the view chain instead of loading stored values; `Source` keeps only the export payload helpers; the pre-paint boot script resolves the theme from the compiled snapshot and the Boot API fragment (no storage reads); and a one-time best-effort sweep at boot deletes the `mdwb:*` records and the legacy `md-v-t` key earlier versions left behind, writing nothing back. Reloading starts from the compiled configuration, document source and defaults. The unsaved-document confirmation dialog, persistence-warning toasts and the beforeunload recovery guard are gone with their cause. A new static scan (V16-PT1) fails the build if any application source touches browser storage outside the sweep, and V16-PT2 proves the sweep removes seeded legacy records.

## 6. Project identity, output and domain (spec §7–8)

The project is **md.html** everywhere current: package name, runtime header, README, guides, architecture, development notes, contributor guide, sample book, generator meta (`md.html 1.9.6`), the public test interface (**`window.MDHtml`**, replacing `MDWebbook`) and the compiled payload contract (**`window.MDHTML_COMPILED`**, replacing `MDWB_EMBED`/`MDWB_PUB`). The canonical build is **`dist/new.app.md.html`** (the spec's literal path) with six inline script blocks; release assets are `md.html-v1.9.6.app.md.html` + SHA-256 sidecar; the live-demo check follows the renamed repository and artifact (`elasto-c.github.io/md.html/dist/new.app.md.html`). `https://mdhtml.online` is documented as the **planned canonical project URL** with an explicit note that the domain has not been purchased — including in the user guide's Boot API example. Historical CHANGELOG rows keep the old name (marked as history; the final README sentence notes the rename). The release workflow keeps its verify-and-package job and the human draft gate (`gh release create --draft`).

## 7. Documentation alignment

README (rewritten: two artifact profiles, Boot API reference, session-only section, new dist/demo/release URLs, planned-domain note), USER_GUIDE (new "Configuration and precedence", "Web Boot API", "Two artifact profiles", "Import Settings", "Session-only by design" and rewritten export sections), ARCHITECTURE (module tree with core/config.js, core/session.js, core/settings.js and no persistence folder; new responsibilities and boot sequence), DEVELOPMENT (tenth verification stage, new packaging names, session-state checklist wording), CHANGELOG (full 1.9.6 row), CONTRIBUTING (new contracts) and the default document (rewritten as the md.html manual: Boot API, session-only model, new menu names, publish version). `verify_docs.js` pins all of it — including the md.html identity, the disclaimed domain, the draft-release policy and a drift guard against retired controls returning.

## Verification

| Stage | Result |
|---|---|
| `node build.js` | 415,336 B (SHA-256 `2934abffad9bea5c3e6b16da85e69f971cb075529ffad6768761ab6531789ad7`), version 1.9.6 (package/lockfile/runtime match), deterministic double build |
| `npm ci` + `npm run verify` | **All 10 stages pass** |
| v1.8.8 source preprocessing | 27/27 |
| legacy integration and refactor | **190/190** (session-store reworks, new menu structure, publish-artifact export paths) |
| v1.8.9 UI corpus | 19/19 |
| v1.9.1 navigation and print | 25/25 |
| v1.9.2 document metadata | 25/25 (session store, read-only publish dialog) |
| v1.9.3 toolbar and reading controls | 47/47 (new File groups, 26px icons, settings routing, publish artifact) |
| v1.9.4 reliability/output/finishing | 12/12 |
| v1.9.5 viewer, motion and finishing | 16/16 |
| **v1.9.6 configuration, modes and artifacts (new)** | **33/33** |
| documentation and product claims | **27/27** |
| Chromium smoke (`smoke_v193.py`) | **100/100** |

The new stage covers: fragment parsing and normalisation (namespace, duplicates, invalid values, case folding, url decoding); all five precedence chains including explicit-false-wins and GUI-override; the compiled-document exception (booted end-to-end with fetch stubs); the artifact capability boundary (a published artifact rejecting `mode=full` + `url` with warnings); print-once (Boot API and frontmatter paths, no reprint on later imports); publish-mode menus, import refusal (file/clipboard/drop/shortcut) and the reader-only command palette; the 26px `.menu-clickable-icon` with the sliders glyph; File → settings → back routing with live toggles; the Raw HTML policy; the persistence retirement (static scan + boot sweep); export filenames (`.app.md.html`/`.md.html` via real download interception), frontmatter and file-menu export settings, and the compiled view snapshot; and the md.html identity. The smoke suite gained real-origin probes (storage stays empty on `file://`, compiled designation, publish-mode surface, export settings) and all retained checks were reworked for the new vocabulary.

## Notable implementation decisions (flagged for review)

- **`dist/new.app.md.html`** and the release asset stem **`md.html-vX.Y.Z.app.md.html`** follow the spec's section 8 literally; if "new" in the spec was meant as a placeholder, both are one-line changes in `build.js`/`tools/package_release.js`.
- **Default reading Size is `s`** (Small), per the spec's view-parameter default table — the only table row that differed from the app's pre-1.9.6 defaults; all other defaults matched exactly.
- **View/export snapshots are compiled into HTML exports** as the artifact's Compiled layer, giving the spec's "Compiled" source real values and letting a publication open with its author's presentation.
- The legacy `markdown-content`/`markdown-title` embed path (pre-v1.9 hand-baking) is removed; the documented hand-baking workflow now uses the `markdown-source` slot plus a `docRole` flip, as the shell's embedding comment explains.

## Files changed (overview)

- **New**: `src/js/app/core/config.js` (Boot API + precedence + profiles), `src/js/app/core/session.js`, `tools/verify_v196_config.js`
- **Removed**: `src/js/app/persistence/` (storage.js, settings.js — replaced by core/session.js + core/settings.js)
- **Shell/CSS**: `src/index.html` (compile-config script, spec menus, settings panels, sliders icons, no Share), `src/styles/chrome.css` (`.menu-clickable-icon` 26px, group heads)
- **Runtime**: `boot.js` (pre-paint resolution + legacy sweep), `application/controller.js` (config-first boot, document plan, boot-url fetch, applyMode, print-once, warnings, router), `core/settings.js`, `documents/{source,exporter,publication,metadata,media-tools,url-import}.js`, `markdown/parser.js`, `reader/{navigation,command-palette}.js`, `ui/event-bindings.js`, `entry.js` (`window.MDHtml`)
- **Build/tooling**: `build.js` (new output, 6 blocks, 29 modules), `package.json` (md.html 1.9.6), `tools/package_release.js`, `tools/check_live_demo.py`, `tools/smoke_v193.py`, `tools/browser_compat.py`, `.github/workflows/*`, all verify stages reworked
- **Docs**: README, USER_GUIDE, ARCHITECTURE, DEVELOPMENT, CONTRIBUTING, CHANGELOG, `src/content/default-document.md`, `tools/verify_docs.js`
