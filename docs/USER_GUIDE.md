# User Guide

md.html is a standalone Markdown reader and publisher. Its HTML file contains the reader, styles, application code, vendored libraries and an embedded default document. Reading, parsing, sanitisation, configuration and export run locally in the browser; no application server or account is required.

## Getting started

1. Download the standalone HTML from the [project's Releases page](https://github.com/elasto-c/md.html/releases), or use the repository's committed [`dist/index.html`](https://github.com/elasto-c/md.html/blob/main/dist/index.html) build when a tagged release is not yet available. The application is also served at the project domain, [mdhtml.online](https://mdhtml.online/).
2. Open the file in a modern browser. A web server is not required; direct `file://` use is supported, although clipboard permissions vary by engine and origin.
3. Open **More → File** to open a file, paste Markdown or import a Markdown URL, or pass a document through the [Web Boot API](#web-boot-api). The welcome screen also exposes the same three entry actions.

## Two artifact profiles

The compiled artifact you open fixes the maximum capabilities available — no configuration source can elevate it:

- **Full version (`.app.md.html`)** — the `app` profile. It can operate in `full` or `publish` mode and carries the complete menus: File (with Import and Export groups), View, Edit, Command and Shortcuts.
- **Publish version (`.md.html`)** — the `publish` profile. It is permanently restricted to `publish` mode: a published document respects the author's authorship. There is no application-supported way to edit the Markdown source or its properties, import replacement content, switch to full mode, or generate a Full version artifact. Reader operations — view preferences, copying, exporting and printing — remain permitted and never modify the document.

When you export from the app you choose which artifact to produce: **File → Export → Full version (.app.md.html)** or **Publish version (.md.html)**. Exporting the compiled *default document* — this app's embedded welcome book — produces the canonical fresh-artifact names, `new.app.md.html` and `new.md.html`; every other document exports under its title-derived name. The same rule will apply to the `mdhtml render new` CLI command ([CLI reference](api/cli.md)).

## Importing documents (full version)

**Local files.** The file picker and drag-and-drop accept `.md`, `.markdown`, `.mdown`, `.mdx` and `.txt` filenames, as well as supported text/Markdown MIME types. The original filename and extension are retained for download naming. Files larger than **10 MiB** are rejected before the complete source is read.

**Markdown URLs.** **Open from url…** makes an explicit HTTP(S) request to the address you enter. When the URL path ends in a filename extension, only `.md`, `.markdown` and `.mdx` are accepted. A path with no final extension is also accepted; when a filename can be inferred from the final path segment, the download name is given a `.md` extension. Query strings and fragments do not change the path-extension check. Other explicit extensions are rejected. Responses are limited to **10 MiB** while consumed and requests time out after 30 seconds. During a request, use **Cancel import**, the close control, the backdrop or <kbd>Esc</kbd> to cancel. A failure, timeout or cancellation leaves the current document unchanged and keeps the URL available for retry. Error copy distinguishes what the browser can actually report — an unsupported address or file type, an HTTP error status, a timeout, a response over the size limit, an empty file, an HTML page instead of Markdown, and a binary response — while network-level failures stay honestly general: browsers deliberately do not tell a page whether a request failed because of DNS, TLS, being offline, or the remote site not permitting cross-origin reads, so the generic message names the cross-origin possibility as a cause to check instead of claiming to know it.

**Clipboard and pasted text.** **Paste from clipboard** uses `navigator.clipboard.readText()`. The read is invoked directly within the click or keyboard gesture so the browser's permission flow can run. Clipboard and dropped/pasted text are limited to **10 MiB of UTF-8 source**. Denied, empty, unsupported and non-text clipboard contents produce a recoverable message rather than a partial import.

All import routes use the same media-preparation policy before rendering. See [Import Settings](#import-settings).

## Configuration and precedence

Configuration values and the document source come from named sources, resolved per property. This section is the summary; the normative reference — including the full parameter/default tables — is [Configuration precedence](api/config-precedence.md).

- **CLI / Web Boot API** — values supplied through URL fragments (`#mdhtml?…`; CLI support is reserved for a later version).
- **Graphical interface** — values you explicitly select or change during the current session.
- **Compiled** — values and document content embedded in the compiled `.app.md.html` / `.md.html` artifact.
- **Frontmatter** — configuration and metadata in the document's own YAML frontmatter.
- **Application defaults** — apply only when no source defines a value.

On conflict the higher-precedence source overrides the lower, per property. An undefined value never overrides a lower source; explicit `false` and `0` are defined values; invalid values are ignored with a non-blocking warning and resolution continues down the chain.

| Chain (low to high) | Order |
|---|---|
| `mode` | Boot API → Compiled → Frontmatter → GUI |
| Document source | Boot API → Compiled → GUI |
| View parameters | Compiled → Frontmatter → Boot API → GUI |
| Export configuration | Frontmatter → Compiled → Boot API → GUI |
| Print configuration | Frontmatter → Compiled → Boot API → GUI |

**Document-source exception.** A compiled document is either an **authored document** or a **default document**, designated explicitly inside the artifact — never inferred from its filename. An authored compiled document takes precedence over an incoming Boot API `url`; a compiled default document (like this app's welcome book) is only a fallback, so a Boot API `url` overrides it. An explicit GUI selection (opening a file during the session) takes precedence over both.

**Frontmatter** may define document metadata (title, author, description, dates, canonical URL, language), `mode`, view parameters (`v-theme`, `v-auto-hide-toolbar`, `v-size`, `v-line-height`, `v-width`, `v-text-align`, `v-typeface`, `v-raw-html`, `v-header-accent`), export configuration (`export-frontmatter`, `export-file-menu`) and `print`. It must not — and cannot —define the artifact profile, application capabilities, Boot API permissions or security restrictions. Malformed frontmatter produces a warning rather than corrupting the document; unsupported properties are ignored.

## Web Boot API

The Web Boot API uses namespaced URL fragments so it never conflicts with ordinary document-anchor navigation:

```text
https://mdhtml.online/#mdhtml?url=https%3A%2F%2Fexample.com%2Fdocument.md&mode=full&v-theme=dark
```

The application itself is served as `index.html` at the domain root (`new.app.md.html` in spirit). Parameters may appear in any order and use standard URL parameter parsing; the imported URL must be URL-encoded as a parameter value. Unknown or invalid parameters never interrupt document loading, and duplicate singleton parameters are rejected with a warning. The full parameter reference and per-profile capability table live in [the Web Boot API reference](api/boot-api.md).

| Capability | Full version | Publish version |
|---|---|---|
| Import a document by URL | Yes | No |
| Select application mode | Yes, subject to the artifact profile | No |
| Set initial view preferences | Yes | Yes |
| Trigger printing | Yes | Yes |

Parameters: `url` (a Markdown/text resource), `mode` (`full`/`publish`, default `full`), `print` (`1`/`0`, default `0` — printing fires once when the document is ready, never on later view updates) and the nine `v-*` view parameters, which mirror the View menu. Size values are case-insensitive and normalised internally.

## Reading workflow

md.html uses `marked` with GitHub Flavoured Markdown enabled, followed by DOMPurify sanitisation and reader enhancements. It supports headings, paragraphs, emphasis, strikethrough, lists, blockquotes, links, images, tables, task lists, autolinks, fenced code and frontmatter metadata. **Footnotes are not currently implemented.**

| Action | How |
|---|---|
| Open a local file | **More → File → Open markdown file…**, <kbd>Ctrl</kbd>+<kbd>O</kbd>, or drag a supported text/Markdown file onto the page |
| Open from a URL | **More → File → Open from url…** — HTTP(S); `.md`, `.markdown` and `.mdx` suffixes are accepted, and extensionless paths are allowed |
| Paste from clipboard | **More → File → Paste from clipboard** or <kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+<kbd>Shift</kbd>+<kbd>V</kbd> |
| Table of contents | Toolbar contents button or <kbd>T</kbd> — nested headings with independently collapsible branches (the outline starts fully expanded; a header control folds or unfolds every branch at once). On phones and tablets the sheet spans the whole viewport and renders the outline exactly like the desktop drawer — same column, same alignment, and long headings ellipsize identically. On larger screens its width is dragged from the plain 2px strip at its right edge — anywhere up to the centre of the screen — (or nudged with ←/→, Shift for bigger steps, Home/End for the limits, once focused). The current heading is marked by its leading icon and label turning the accent colour and by `aria-current="location"`; the outline never scrolls itself to follow it, and the reading position never re-opens a branch you folded — a folded branch that hides the current heading shows a small accent dot instead |
| Search | Toolbar Search button, <kbd>/</kbd> or <kbd>Ctrl</kbd>+<kbd>F</kbd> — next/previous match navigation; a `+` after 2,000 means additional results exist beyond the display limit |
| Favicon | **More → Edit → Edit HTML metadata → Favicon** — add, replace or remove the document's icon (PNG, JPEG, WebP or ICO up to 64 KiB, embedded locally); the reader's tab icon follows the document, and both HTML exports carry it |
| Menus and dialogs | Popups, dialogs and the command palette reveal and dismiss with short eased animations (none under reduced motion); moving between **More** and its File/View/Edit panels slides the incoming panel from the direction of travel; the Import/Export settings menus open from the adjust icons beside the File-menu group labels and return to File |
| Command palette | **More → Command** or <kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+<kbd>K</kbd> — jump to headings and run actions |
| Shortcut map | **More → Shortcuts** or <kbd>?</kbd> — keyboard reference |
| Reader settings | **More → View** — theme, auto-hide toolbar, then text size, line height, reading width, text alignment, typeface, Raw HTML policy and header accent, grouped behind one separation line |
| Document metadata | **More → Edit → Edit HTML metadata** (full mode) — opens the Document properties dialog |
| Document properties (publish mode) | **More → Document properties** — the same dialog in a read-only form: no editing form, no Edit button |
| Code blocks | Per-block **COLLAPSE** and **WRAP** controls, line numbers and copy |
| Tables | Wide tables expose a named keyboard-scroll region and a subtle overflow cue. Touch swipe, keyboard scrolling and mouse drag are supported. Tables that fit do not add an extra keyboard stop. Long tables with an explicit header — a real `<thead>`, or a first row made entirely of header cells — keep their column headings pinned below the toolbar (below the Find row while search is open, or at the viewport top with auto-hide) while the table body scrolls underneath; the pinned header tracks horizontal panning, and tables without an explicit header never get one invented. |
| Task lists | Checkboxes are interactive; their state is kept per document for the current session |
| Panels | The contents drawer, the Find layer and the More menu are mutually exclusive: opening one dismisses the other. Find remains a 48px row directly below the toolbar; when the toolbar auto-hides, the Find row docks to the top of the viewport, staying visually appended to the reading-progress line. The reading-progress line stays pinned to the top of the viewport even while the toolbar is auto-hidden. |
| Images, GIFs & videos | Click any media item (never one inside a link) to open the media viewer — a 1:1 port of Gallery Mode 1.3.8's Lightroom. Every image, GIF and video of the document is one collection in reading order: <kbd>←</kbd>/<kbd>→</kbd>, the side pills or a horizontal swipe step through it, the counter shows the position, and a screen-reader status announces it. The glass-pill chrome (back, counter, Find on page, media information, 1:1 native size, download) hides on a single tap or <kbd>H</kbd>; a double-tap zooms at the tapped point. Trackpad/pinch zooms and pans (a mouse drag pans a zoomed image); a vertical swipe dismisses; videos play in their native player, which owns every gesture while active; <kbd>Home</kbd>/<kbd>End</kbd> jump, <kbd>+</kbd>/<kbd>−</kbd>/<kbd>0</kbd> zoom, <kbd>D</kbd> downloads, <kbd>Esc</kbd> closes the information panel before the viewer. Image syntax with a video destination (an .mp4 or .webm file, or a video data uri) renders as a native video player. |

**Toolbar auto-hide.** The **More → View → Auto-hide Toolbar** setting is off by default. When enabled, sustained downward reading scroll hides the toolbar; upward movement reveals it after a smaller threshold. A pointer movement or touch press at the top edge also reveals it. The toolbar remains visible while More, the command palette, a dialog, the shortcut panel or the contents drawer is active, and while a toolbar control has focus. An open Find bar does not pin the toolbar: when auto-hide kicks in, the toolbar slides away and the Find row docks to the reading-progress line at the top of the viewport, staying usable; it returns below the toolbar once the toolbar is revealed again.

**Text alignment and width.** **More → View → Text align** has three states: Left, Centre and Justify. Alignment applies to document prose and does not change code-block or table layout. Width S/M/L presets use fixed layout measures rather than font-dependent `ch` units, so a preset keeps the same physical reading measure when switching between Sans and Serif. The default width remains Medium.

**Raw HTML policy.** **More → View → Raw HTML** provides exactly two options. **Sanitise** (the default) permits supported author-supplied raw HTML after sanitisation. **Remove** removes author-supplied raw HTML before rendering, while HTML generated by the Markdown renderer and the application's own interface is never touched. There is no unsanitised option, and the same rules apply to locally imported and remotely sourced Markdown.

**Contents navigation.** Open the Contents drawer to see the document outline. Entries with nested headings have their own independently collapsible disclosure control: use the heading text to navigate, or the chevron button to expand/collapse that branch. The outline starts fully expanded, and the header's fold control collapses or re-opens every branch at once. The active heading follows the reading position: its row is marked by the leading icon and label turning the accent colour, and selecting a row scrolls the document to that heading. A branch you folded stays folded — the reading position never re-opens it; instead, a folded branch that currently hides the active heading is flagged with a small accent dot at the end of its row.

**Printing.** Use **More → File → Print / save as PDF**, or <kbd>Ctrl</kbd>+<kbd>P</kbd>. The print output is the document itself — no contents page is rendered, and what a saved PDF contains beyond the printed pages (bookmarks/outline, further metadata) is decided by the browser's print pipeline rather than the page. The PDF's Title metadata carries the document's effective title in engines that embed it. Browser pagination depends on the browser's print implementation. Print styling carries the reader's supported typography and theme settings into the browser's print flow. A Boot API or frontmatter print request triggers the same print pipeline exactly once, when the document becomes ready.

## Import Settings

**More → File → Import** carries an adjust icon that opens **Import Settings**:

- **Remove media urls** (default `false`) removes media references — never ordinary hyperlinks — from the imported working copy. The rule is structural, not host-based: supported Markdown images (including reference forms and linked badges) and supported raw HTML image/audio/video/picture/source/track constructs are removed, including relative/local-path media. Ordinary links, prose and protected code examples remain. The original source is never modified, and the setting affects subsequent imports; it does not retroactively rewrite the currently open document.

## Session-only by design

The application does not persist configuration preferences or Markdown documents in the browser — no `localStorage`, `sessionStorage`, IndexedDB, cookies, the Cache API or service workers. Document content, reading positions, task ticks, metadata edits and view changes exist in memory for the current session only. Reloading or reopening starts from the applicable compiled configuration, document source and defaults; a one-time best-effort sweep at boot also removes records left behind by earlier versions of the application. Explicit user-initiated exports, downloads and clipboard operations remain available and are the only way content leaves durably. Boot API URLs may remain in browser history; the application never places document text or sensitive information in URL fragments.

## Publishing and export

**More → File → Export** groups the export operations, and its adjust icon opens **Export Settings**:

1. **Copy as markdown** — the Markdown source with the effective metadata embedded as a YAML front-matter block (title, author, description, dates, canonical URL), so properties travel with the text; a document without properties keeps its original bytes.
2. **Copy as rendered text** — the rendered document as plain text.
3. **Raw markdown (.md)** — downloads the same Markdown-out bytes; the label follows an imported extension such as `.mdx`, and an imported `.mdx` keeps its original filename.
4. **Full version (.app.md.html)** — the entire reader plus the current document as one app-profile artifact: the document is compiled in as an *authored* document (so a Boot API `url` will not replace it), together with your current view and export snapshots as its Compiled configuration layer.
5. **Publish version (.md.html)** — a publish-profile artifact, permanently in publish mode. The File menu it carries (when included — see below) is restricted to the export operations: **Copy as markdown**, **Copy as rendered text**, **Raw markdown (.md)**, **Publish version (.md.html)** and **Print / save as PDF**. **Document properties** opens a read-only popup — the editing form, its Edit button and the dialog description are removed from the published file, not hidden. Authoring-only Edit and metadata controls, import actions, and full-version export do not exist in a published artifact. Exporting the welcome book downloads the two HTML exports as `new.app.md.html` and `new.md.html`; every other document uses its title-derived name.
6. **Print / save as PDF** — see [Printing](#reading-workflow).

**Export Settings:**

- **Include markdown frontmatter** (default on) controls whether the document's YAML frontmatter is retained in Markdown-bearing exports — including the Markdown source embedded in HTML exports. With it off, Markdown exports are the body only; metadata already represented in rendered HTML is not removed. The switch governs the embedded default document exactly as it does any other document.
- **Include FILE Menu in .md.html** (default on) controls whether the published artifact includes its restricted, export-only File menu. It does not grant import, editing, full-mode or additional Boot API capabilities.

Changing export options affects the exported copy only; it never modifies the current document.

**Edit HTML metadata** (full version) opens Document properties in a readable state. Choose **Edit properties** to change the title, author(s), description, publication date, modified date, canonical URL, preview image or favicon. Authors are entered one per line. Publication date and modified date use the browser's native date picker (stored as `YYYY-MM-DD`); the publication date falls back to frontmatter `date` when no explicit value is stored. A modified date is never generated automatically. **Save changes** commits the values and returns to the readable properties view; **Cancel** discards the current edit and also returns to that view. Neither action closes the properties dialog. Empty stored values clear their corresponding properties; an explicitly cleared title is presented as *Untitled*.

A preview image embedded as a data URL makes the HTML self-contained, but external social crawlers and link-preview services may require a publicly retrievable HTTP(S) image and may ignore the embedded image. The exported tags do not guarantee a social preview. When no article description is set, the generic shell description is removed rather than reused as the document description.

If the document retains external media references because **Remove media urls** was off at import, a browser opening an export may still load those media resources. The application's code and styles themselves do not require runtime CDN requests.

## Feedback

Routine confirmations disappear after a short interval. Recoverable errors and configuration warnings remain visible longer. Notifications do not move keyboard focus when they appear.

## Compatibility and network behaviour

Optional browser compatibility diagnostics are available for Chromium, Firefox and Playwright WebKit. Playwright WebKit is an engine-level test and is not proof of testing branded Safari. Real Safari and Edge versions require separate manual validation before making a version-specific compatibility claim. The optional diagnostic tests the standalone artifact separately from `file://` and local HTTP; clipboard permissions may differ by origin.

The application makes an application-initiated network request only when the user submits an HTTP(S) Markdown URL (through the dialog or the Boot API `url` parameter). Independently, the browser may load media resources retained in a document when **Remove media urls** is off. No account, application backend, analytics or telemetry is used. Clipboard import depends on the browser's Async Clipboard API and its permission/security-context rules; where unavailable or denied, the user receives an error rather than an automatic fallback that bypasses the browser's permission model.
