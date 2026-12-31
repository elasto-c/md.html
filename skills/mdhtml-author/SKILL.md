---
name: mdhtml-author
description: Author and compile Markdown documents into self-contained md.html artifacts (.app.md.html full version / .md.html publish version) that render entirely in the reader's browser. Use when the user wants to create, compile, publish or distribute a document, manual or book as a single portable HTML file.
---

# mdhtml — author and compile documents

md.html turns a Markdown file into **one self-contained HTML artifact** — reader, styles and the document itself in a single file with no backend, no account and no browser persistence. Use this skill whenever the goal is a portable document someone opens in a browser.

## The two artifacts

| Artifact | Extension | Profile |
|---|---|---|
| **Full version** | `.app.md.html` | The complete application with the document compiled in as an *authored* document — its readers can import other documents, switch modes and re-export. |
| **Publish version** | `.md.html` | A published document: permanently read-only (publish mode) — reading preferences, copying, exporting and printing only. |

The artifact **capability boundary** is absolute: a publish artifact can never be elevated to full mode, and no configuration source can change a compiled artifact's profile.

## Authoring rules

- **Markdown**: CommonMark + GitHub Flavoured Markdown (tables, task lists, strikethrough, autolinks). Footnotes are not implemented.
- **Frontmatter** (optional, at the very top of the file):

  ```yaml
  ---
  title: My Document
  author: A. Author
  lang: en
  description: A short description
  date: 2027-01-01
  modified: 2027-01-01
  canonical: https://example.com/my-document
  mode: publish            # full | publish
  v-theme: dark            # auto | light | dark
  v-size: m                # s | m | l
  v-raw-html: sanitise     # sanitise | remove
  export-frontmatter: true
  export-file-menu: true
  print: false
  ---

  ```

  Frontmatter may carry metadata, `mode`, the nine `v-*` view parameters, the two `export-*` keys and `print`. It can **never** define the artifact profile, capabilities, Boot API permissions or security restrictions — those keys are ignored.
- **Raw HTML** in the document is either sanitised (default) or removed, per the resolved `v-raw-html`. There is no unsanitised option — never promise one.
- **Media**: image syntax (and image syntax with a video destination) is supported; media loads from its original host unless the reader removes it on import. Data URLs keep the artifact self-contained.

## Compiling

Three paths produce artifacts; all obey the same rules:

1. **In the application** (a downloaded `index.html` / `new.app.md.html`): open the document (**More → File → Open markdown file…**, drag-drop, **Paste from clipboard** or **Open from url…**), then **More → File → Export → Full version (.app.md.html)** or **Publish version (.md.html)**. Exports download under the document's title slug; exporting the embedded *default document* produces the canonical `new.app.md.html` / `new.md.html`.
2. **The `mdhtml` CLI** (when shipped): `mdhtml render book.md` → `book.app.md.html`; `--mode publish` → `book.md.html`; `mdhtml render new` renders the default document. Reference: https://mdhtml.online/docs/api/cli.md
3. **The MCP server** at `https://mdhtml.online/mcp` (when shipped): `mdhtml_compile` with the source and mode.

Export options — whether Markdown-bearing exports keep the document's frontmatter, and whether a published artifact includes its restricted File menu — are author decisions (Export Settings, or `export-*` frontmatter keys).

## Configuration precedence (the short version)

Five sources — CLI/Web Boot API, GUI, Compiled, Frontmatter, defaults — resolve per property on five chains. The compiled artifact's own values beat frontmatter for view parameters; the Boot API fragment beats both; a user's live GUI choice beats everything. Full reference: https://mdhtml.online/docs/api/config-precedence.md

## Sharing the result

- The artifact opens directly from `file://`, email or removable storage — nothing installs.
- **Boot API** links can pre-load a remote Markdown URL or set view parameters: `https://mdhtml.online/#mdhtml?url=<encoded>&v-theme=dark`. The fragment namespace never conflicts with document anchors.
- Nothing persists in the reader's browser: documents and preferences are session-only.

## References

- [Authoring details](references/authoring.md) — the supported syntax set, frontmatter keys and media rules.
- [Compiling details](references/compiling.md) — the compile contract, profiles, strips and output naming.
- Project documentation: https://mdhtml.online/docs/USER_GUIDE.md
