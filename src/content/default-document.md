---
title: Welcome to md.html
author: md.html
lang: en
---

# Welcome to md.html

This file is a **portable Markdown reader and publisher**. It is one HTML
file with no application server, account or installation step. Reading,
rendering and publishing happen locally in your browser. **Open from url…**
makes an application network request only when you submit an address.
Separately, when media in a document is left intact, your browser may load
that media from its original host during normal page rendering. The
**Remove media urls** setting (Import Settings) controls whether supported
embedded media constructs are removed from an imported working copy before
it is rendered. This welcome book is embedded in this HTML file as the
compiled *default document* — it doubles as the manual.

## Get a document in

There are a few ways to load a document:

1. Choose **More → File → Open markdown file…** (or press
   <kbd>Ctrl</kbd>+<kbd>O</kbd>) and pick a `.md`, `.markdown`, `.mdown`,
   `.mdx` or `.txt` file.
2. Drag a supported Markdown/text file anywhere onto this page.
3. Choose **Open from url…** in the File menu to fetch an HTTP(S)
   Markdown address. `.md`, `.markdown` and `.mdx` suffixes are accepted;
   extensionless URL paths are accepted too.
4. Choose **Paste from clipboard** — or press
   <kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+<kbd>Shift</kbd>+<kbd>V</kbd> — to render
   whatever Markdown text you last copied, with a toast confirming the
   outcome; no file needed.
5. Pass one through the **Web Boot API** — a namespaced URL fragment such
   as `#mdhtml?url=…&v-theme=dark` — which never conflicts with ordinary
   document-anchor links. An imported `url` overrides this default
   document; an *authored* compiled document (a Full-version export) keeps
   its own book and ignores an incoming `url` with a warning.

## What md.html remembers

Nothing — by design. The application does not persist documents or
preferences in your browser: no local storage, session storage, cookies,
IndexedDB, cache storage or service workers. Documents, reading positions,
task ticks, metadata edits and view changes exist in memory for the
current session only. Reloading or reopening starts from the applicable
compiled configuration, document source and defaults — for this file, that
means this welcome book. It is not a document library or recent-history
list. Use the export operations whenever you want a durable copy.

### Media on import

The File menu's **Import Settings** hold the **Remove media urls** switch,
which is off by default. When off, supported media constructs remain in
the working copy; the browser may load image, audio or video resources
from their original URLs or relative paths while rendering. When on,
supported embedded media constructs are removed from the imported working
copy before it is rendered. The rule is based on Markdown/HTML syntax, not
the destination host, so supported relative/local media paths are removed
too. Ordinary links, prose and protected code examples remain. The choice
applies to subsequent imports and never modifies the original source.

## What the reader supports

The engine targets **CommonMark with GitHub Flavored Markdown extensions**:
tables (with alignment), task lists, strikethrough, autolinks and reference
links all render the way your readers expect.

### Text and structure

> Blockquotes can contain **formatted** text.
> > They can even nest.

- Nested lists work
  - like this
    - at any depth
- with `inline code`, *emphasis*, **strong**, and ~~strikethrough~~
- and entities such as © — no more raw `&copy;` text

1. Ordered lists
2. keep their numbers
   - and can nest

### Task lists

- [x] Render task lists correctly
- [ ] Try opening your own `.md` file
- [ ] Adjust the reading settings in **More → View**
- [ ] Search the page with <kbd>/</kbd>
- [ ] Export or print it once you are done

These checkboxes are **live**: tick one and its state is kept per document
for the current session. The Markdown source itself is never modified.

### Tables

| Feature | Supported | Notes |
|:------- |:---------:|------:|
| Alignment | yes | colons in the delimiter row are honoured |
| Empty cells | yes | |
| Wide tables | yes | an overflow cue appears when needed; the scroll region is keyboard-focusable, and supports touch, keyboard scrolling and mouse drag |

### Code

Fenced code is syntax-highlighted for common languages, keeps its language
label, and counts its lines in a slim gutter. Long lines **wrap by default**,
and each block carries its own **Collapse** and **Wrap** controls beside
Copy — fold a long block down to a one-glance window, or flip one block to
horizontal scrolling without touching the others:

```js
// fenced blocks are safe and copyable
const greeting = "hello md.html";
console.log(greeting);
```

```c++
// even languages with a plus sign
#include <iostream>
int main() { return 0; }
```

```bash
# and shell sessions
git log --oneline | head -5
```

### Images, GIFs and videos

Click any image or video (never one inside a link) to open the media
viewer. Every image, GIF and video in the document is one collection in
reading order: <kbd>←</kbd>/<kbd>→</kbd>, the side pills or a
horizontal swipe step through it, and the padded counter shows where you
are. The glass-pill chrome — close, counter, **Find on page** (it
scrolls the document back to the original with a golden highlight), the
information panel, 1:1 native size and download — hides on a single tap
or <kbd>H</kbd>. A double-tap zooms at the tapped point, a pinch or a
trackpad wheel zooms between 1× and 4×, a zoomed image pans by mouse
drag or with the arrow keys, and a vertical swipe dismisses. Videos play
in their native player, which owns every gesture while active;
<kbd>Home</kbd>/<kbd>End</kbd> jump to the ends of the collection,
<kbd>+</kbd>/<kbd>−</kbd>/<kbd>0</kbd> zoom, <kbd>D</kbd> downloads, and
<kbd>Esc</kbd> closes the information panel before the viewer. The
information panel lists type, format, dimensions, duration, alt text,
title, host and filename. Image syntax with a video destination (an
`.mp4` or `.webm` file, or a video data URI) renders as a native video
player. Linked badge images are left alone so their links keep working.

## Navigating long documents

- The **table of contents** (outline button, top left) is a nested outline
  that tracks your position as you scroll — or press <kbd>T</kbd> to toggle it.
  Each branch folds on its own, a header control folds them all at once, and
  long labels ellipsize on one line — the outline renders identically on a
  phone, a tablet and a desktop. On a large screen you can also drag the
  drawer's right edge to widen it, or nudge it with the arrow keys once
  focused.
- A thin **progress bar** tagged to the toolbar's bottom edge shows how far
  through the book you are, and a **back-to-top** button appears once you
  have scrolled deep.
- The **command palette** (<kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+<kbd>K</kbd>) jumps
  to any section or runs any action from the keyboard.
- Every heading offers a ¶ permalink on hover, so deep links are one click
  away.
- The browser **back button** follows normal browser history. Reading
  position lives in the current session's memory; reloading starts fresh by
  design, and it is not a durable bookmark or a new-tab reading-history
  feature.
- If you arrive via a deep link such as
  [jump to the top](#welcome-to-md-html), the reader lands you
  in the right place.
- Press <kbd>Esc</kbd> to close the table of contents.

## Reading comfortably

Press **More → View** for the reading settings:

- **Theme** — Light, Dark, or Auto (follows your system setting).
- **Auto-hide Toolbar** — off by default; when on, the toolbar slides away
  while you read down and returns on the way up.
- **Size** — three text sizes.
- **Line height** — three spacing options: S, M and L.
- **Width** — the reading column defaults to a comfortable measure.
- **Text align** — Left, Centre or Justify, applied to prose only.
- **Typeface** — sans-serif or a classic serif for book-like reading.
- **Raw HTML** — exactly two options: **Sanitise** (the default: supported
  author-supplied HTML is permitted after sanitisation) or **Remove**
  (author-supplied HTML is removed before rendering). There is no
  unsanitised option, and the same rule applies to every import route.
- **Header accent** — an optional pastel tint for every heading: none, blue,
  orange, yellow or green.

View choices resolve per setting through one precedence chain — compiled
artifact, then the document's frontmatter, then the Boot API fragment,
then your own clicks during this session — and apply without re-rendering
the page. A document's frontmatter can carry these same `v-*` settings,
plus `mode`, export configuration and `print`, but never the artifact
profile or capabilities. Code blocks wrap long lines by default — each
block's own **Wrap** toggle switches it to horizontal scrolling — and
every block has a copy button with a visible confirmation. Tables keep to
the reading column: long cell content wraps instead of stretching the page.

## Finding things

Press <kbd>/</kbd> (or the search button) and a focused search layer opens
right beneath the toolbar: every match is highlighted, the counter shows
where you are, and a `+` after 2,000 indicates that additional matches exist
beyond the safety limit. <kbd>Enter</kbd> / <kbd>Shift+Enter</kbd> step through
available matches. <kbd>Esc</kbd> closes it and restores the text.

For everything else there is the **command palette**
(<kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+<kbd>K</kbd>): jump to any section or run any
action — open, export, theme, settings — without touching the mouse. Press
<kbd>?</kbd> for the full keyboard map.

## Getting work out

The **File menu** (More → File) groups the export suite, and each group's
adjust icon opens its settings. Copying, export generation and publication
assembly happen locally. A document that retains embedded remote-media
references may still cause the browser to load those resources when the
exported HTML is opened:

- **Copy as markdown** — the source with its document properties embedded
  as frontmatter, ready to paste anywhere.
- **Copy as rendered text** — the formatted document as plain text.
- **Raw markdown (.md)** — the source as a file. The label follows the
  imported file's extension: a `.mdx` import reads **Raw markdown (.mdx)**
  and downloads exactly the file you brought in.
- **Full version (.app.md.html)** — this entire reader, with the current
  document baked in as an *authored* compilation, as one portable app file
  you can share or archive. Its readers can still switch it to publish
  mode through the Boot API or a document's frontmatter. Exporting this
  welcome book — the compiled *default document* — downloads it as
  **`new.app.md.html`**, the same artifact a fresh copy of the application
  ships as (`new.app.md.html` in spirit: the application's own build is
  served as `index.html`).
- **Publish version (.md.html)** — a published artifact: permanently in
  publish mode, respecting your authorship. Its File menu (when you
  include it) offers exactly the export operations — Copy as markdown,
  Copy as rendered text, Raw markdown (.md), Publish version (.md.html)
  and Print / save as PDF — and **Document properties** opens a read-only
  popup. No editing, importing, mode switching or full-version export
  exists in a published artifact; reading preferences, copying, exporting
  and printing remain and never alter your document. Published from this
  welcome book, it downloads as **`new.md.html`**.
- **Print / save as PDF** — paper follows your reading settings (theme,
  size, width, typeface, header accent), right down to the page margins,
  with external links expanded so URLs survive on paper.

**Export Settings** (the adjust icon beside the Export group) hold two
switches: **Include markdown frontmatter** — whether Markdown-bearing
exports, including the source embedded in HTML exports, keep the document's
YAML frontmatter — and **Include FILE Menu in .md.html** — whether the
published artifact carries its restricted, export-only File menu. Both
affect exported copies only, and the frontmatter switch governs this
welcome book exactly as it does any other document.

**Edit HTML metadata** (More → Edit) fills in the page title, author,
description, publication and modified dates, canonical URL, social preview
image and a document favicon (PNG, JPEG, WebP or ICO up to 64 KiB, stored
locally) written into the exported head — the reader's tab icon follows the
document, and both HTML exports carry it. Saving captures the form exactly
as shown: an empty field clears its entry, an emptied title reads as
*Untitled*, and a captured title is applied everywhere the document is
named — the toolbar, the footer, the browser tab, the form's own
placeholder and the downloads. Edits live in the current session.

## Under the hood

Everything you paste or open is treated as **untrusted input**: rendered
HTML is sanitised, dangerous URL schemes are stripped, and external links
open safely — the same rules for locally imported and remotely sourced
Markdown. The whole application — parser, reader, and this sample book —
lives in this single file, so you can email it, archive it, or open it
from removable storage without installing an app.

*Happy reading.*
