# Authoring details

Reference material for the `mdhtml-author` skill. Authoritative sources: [the user guide](https://mdhtml.online/docs/USER_GUIDE.md) and [the configuration reference](https://mdhtml.online/docs/api/config-precedence.md).

## Supported Markdown

- **CommonMark** baseline: headings, paragraphs, emphasis, strong, strikethrough (`~~x~~`), nested lists, blockquotes (nestable), links (inline + reference), images, fenced code, indented code, HTML entities.
- **GFM extensions**: tables (with alignment), task lists (`- [x]` — interactive in the reader), autolinks.
- **Not implemented**: footnotes. Never claim them.
- Code blocks carry a language label, syntax highlighting, line numbers, per-block Collapse/Wrap controls and Copy.
- Tables render inside the reading column; wide tables scroll horizontally in a keyboard-focusable region, and long tables with an explicit header keep their headings pinned.

## Frontmatter keys

| Key | Domain | Notes |
|---|---|---|
| `title`, `author`, `description`, `lang` | free text | `author` accepts one name per line (or a JSON array) |
| `date`, `modified` | `YYYY-MM-DD` | validated; invalid dates are ignored |
| `canonical` | an HTTP(S) URL | used for the exported `<link rel="canonical">` |
| `mode` | `full` / `publish` | subject to the artifact profile — never elevates a publish artifact |
| `v-theme` | `auto` / `light` / `dark` | |
| `v-auto-hide-toolbar` | `true` / `false` | |
| `v-size`, `v-line-height`, `v-width` | `s` / `m` / `l` | case-insensitive |
| `v-text-align` | `left` / `center` / `justify` | prose only |
| `v-typeface` | `sans` / `serif` | |
| `v-raw-html` | `sanitise` / `remove` | exactly two options |
| `v-header-accent` | `none` / `blue` / `orange` / `yellow` / `green` | |
| `export-frontmatter` | `true` / `false` | whether Markdown-bearing exports keep the block |
| `export-file-menu` | `true` / `false` | whether a published artifact includes its File menu |
| `print` | `true` / `false` | fires printing once when the document is ready |

Unrecognised keys are ignored at intake (and may still ride along in Markdown exports). Malformed values produce a warning, never corruption.

## Raw HTML and security

- Author-supplied raw HTML is **sanitised** (DOMPurify + a URL-scheme allow-list) or **removed** before rendering — exactly two options, no unsanitised mode.
- The Remove pass protects code contexts: fenced blocks, indented code and inline code spans are never stripped.
- URL schemes are restricted; dangerous schemes are stripped from links and media.
- Imported Markdown is untrusted input regardless of origin — the same rules apply to local files, pasted text and remote URLs.

## Media

- Images, GIFs and videos render inline; every media item joins one navigable collection in the reader's media viewer.
- Image syntax with a video destination (`.mp4`, `.webm`, or a `data:video` URI) renders as a native video player.
- Media loads from its original host when retained (the reader's **Remove media urls** import setting can strip it); data URLs keep the document self-contained. The application's own code and styles never make runtime CDN requests.
