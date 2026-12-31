# md.html

**A self-contained Markdown reader and publisher in one standalone HTML file.**

md.html opens Markdown documents for comfortable reading, then exports full-version or publish-version HTML artifacts. The application has no account, installation step, runtime framework or external script dependency. Reading, rendering and publishing are performed locally in the browser, and the downloadable file can be opened directly from `file://`.

**Current version: 1.9.6**

## Try it or download it

- **[Try the live demo](https://elasto-c.github.io/md.html/dist/new.app.md.html)** — open the hosted reader in your browser.
- **[Download the latest standalone release](https://github.com/elasto-c/md.html/releases)** — tagged releases provide a versioned `.app.md.html` file and its SHA-256 checksum. If no release is published yet, the [committed standalone build](https://raw.githubusercontent.com/elasto-c/md.html/main/dist/new.app.md.html) is available directly from the repository.
- **[Browse the source repository](https://github.com/elasto-c/md.html)** — source, build instructions and project history.

To use a downloaded file, open `md.html-v1.9.6.app.md.html` in a modern browser. Use **Open markdown file…**, drag a supported file onto the page, **Paste from clipboard**, or **Open from url…** to begin reading — or pass a document through the [Web Boot API](#web-boot-api).

> **Project domain (planned).** `https://mdhtml.online` is the planned canonical project URL. The domain has not been purchased yet; it is referenced here in advance and is not registered or active.

## Two artifact profiles

The compiled artifact fixes the maximum capabilities available — no configuration source can elevate it:

- **Full version — `.app.md.html`** has the `app` artifact profile and can operate in `full` or `publish` mode. It carries the complete menus: File (import and export groups), View, Edit, Command and Shortcuts.
- **Publish version — `.md.html`** has the `publish` artifact profile and is permanently restricted to `publish` mode. It respects the author's authorship: no editing, no importing, no mode switching, no full-version export — only reading preferences, copying, exporting and printing, none of which alter the document. Its File menu (when the author includes one) is a restricted, export-only menu; **Document properties** opens a read-only popup.

## What it does

**Reading:** CommonMark and GitHub Flavoured Markdown rendering; frontmatter; a hierarchical table of contents with independently collapsible branches; heading navigation, scrollspy and reading progress; in-document search; a unified TOC/title/Search/More toolbar; File, View and Edit subviews plus Import Settings and Export Settings; the command palette and keyboard help; theme, typography, width and three-state text alignment controls; code-block controls and syntax highlighting; interactive task lists; accessible horizontally scrollable tables with sticky column headers on long tables; and a media viewer for images, GIFs and videos — every media item in the document is one navigable collection with a counter, an information panel, native-size and download tools, and Gallery-Mode-exact zoom, pan and swipe gestures.

**Raw HTML policy:** under **More → View → Raw HTML** there are exactly two options — **Sanitise** (the default: supported author-supplied raw HTML is permitted after sanitisation) and **Remove** (author-supplied raw HTML is removed before rendering). There is no unsanitised option, and the same rules apply to locally imported and remotely sourced Markdown.

**Importing:** Local Markdown/text files, drag and drop, user-initiated HTTP(S) Markdown URL import, and clipboard text import — full version only. Imports have a 10 MiB source limit; URL requests also have a 30-second timeout and cancellation. **Import Settings → Remove media urls** (off by default) removes media references — never ordinary hyperlinks — from the imported working copy; the original source is never modified.

**Publishing and export:** Copy as markdown, copy as rendered text, Raw markdown (.md), Full version (.app.md.html), Publish version (.md.html) and Print / save as PDF. **Export Settings** control whether Markdown-bearing exports include the document's YAML frontmatter (including the Markdown source embedded in HTML exports) and whether a published `.md.html` includes its restricted File menu. Export options affect exported copies only; they never modify the current document.

## Web Boot API

The Web Boot API uses namespaced URL fragments, so it never conflicts with ordinary document-anchor navigation:

```text
https://mdhtml.online/#mdhtml?url=https%3A%2F%2Fexample.com%2Fdocument.md&mode=full&v-theme=dark
```

Parameters may appear in any order; the imported URL must be URL-encoded. Unknown or invalid parameters never interrupt document loading, and duplicate singleton parameters are rejected with a warning. The full version supports document import by URL and application-mode selection (subject to the artifact profile); both full and publish versions support initial view preferences (`v-theme`, `v-auto-hide-toolbar`, `v-size`, `v-line-height`, `v-width`, `v-text-align`, `v-typeface`, `v-raw-html`, `v-header-accent`) and one-shot printing (`print=1` triggers printing once, when the document is ready). Configuration and document sources resolve through one documented precedence system — see the user guide — and a document's frontmatter may define metadata, `mode`, view parameters, export configuration and print behaviour, but never the artifact profile, capabilities or security restrictions.

## Session-only by design

The application does not persist document content or GUI preferences in the browser — no localStorage, sessionStorage, IndexedDB, cookies, Cache API or service workers. Documents and temporary GUI changes exist in memory for the current session only; reloading starts from the applicable compiled configuration, document source and defaults. Explicit user-initiated exports, downloads and clipboard operations remain available. Boot API URLs may remain in browser history; document text is never placed in URL fragments.

## Local-first, with a clear network boundary

Markdown parsing, rendering, sanitisation, configuration, export and publication generation run in the browser. The application does not use an account, application backend, analytics or telemetry. Network access for Markdown is limited to an explicitly requested Markdown URL import (a user action or a Boot API `url` parameter). Separately, the browser may load image, audio or video resources referenced by an imported document when those media constructs are retained.

## Distribution and verification

The canonical build is [`dist/new.app.md.html`](dist/new.app.md.html). It contains the HTML shell, styles, application code, vendored Markdown/sanitisation libraries and the embedded default document. The build is reproducible and the CI workflow checks the committed distribution against its sources. Pushing a version tag runs the release workflow, which verifies the source and packages a byte-identical, versioned file with its SHA-256 sidecar — and then opens the release as a **draft**: every automated release stays a draft until a maintainer reviews it and publishes it by hand. The workflow itself never publishes a release.

Optional Playwright compatibility checks are retained for Chromium, Firefox and WebKit and can be run manually. They report direct `file://` and local HTTP results separately; an in-memory diagnostic is not counted as either. Playwright WebKit is an engine-level signal, not a claim that branded Safari has been tested. These browser checks are not mandatory CI or release gates.

## Documentation

- [User guide](docs/USER_GUIDE.md) — importing, reading, configuration and precedence, privacy/media behaviour and publishing.
- [Architecture](docs/ARCHITECTURE.md) — source modules, runtime pipeline and distribution design.
- [Development](docs/DEVELOPMENT.md) — prerequisites, build, verification, browser matrix and release process.
- [Changelog](CHANGELOG.md) — historical release notes.
- [Contributing](CONTRIBUTING.md) — practical contributor guidance.
- [MIT License](LICENSE).

The project is distributed under the MIT License. md.html was previously known as Markdown Webbook; earlier releases were published under that name.
