# Compiling details

Reference material for the `mdhtml-author` skill. Authoritative sources: [the CLI reference](https://mdhtml.online/docs/api/cli.md), [the configuration reference](https://mdhtml.online/docs/api/config-precedence.md) and [the architecture documentation](https://mdhtml.online/docs/ARCHITECTURE.md).

## What "compiling" means

An md.html artifact is **the application shell plus a compiled payload**: the document's Markdown source is embedded inside `window.MDHTML_COMPILED` — not pre-rendered. The reader's browser does the rendering. The payload carries:

```json
{
  "v": 1,
  "profile": "app" | "publish",
  "mode": "full" | "publish",
  "docRole": "authored" | "default",
  "source": "<the markdown source>",
  "view": { "<resolved view snapshot>" },
  "export": { "frontmatter": true, "fileMenu": true }
}
```

- `docRole: "authored"` — a compiled-in book: an incoming Boot API `url` will not replace it.
- `docRole: "default"` — a fallback welcome book (the shipped application): a Boot API `url` overrides it.

## Containment

Every embedded payload is escaped so document text can never break its host: `</script` → `<\/script`, `<!--` → `<\!--`, and all `<` inside JSON payloads become `\u003c`.

## The publish strip

A **Publish version** (`.md.html`) has its authoring surfaces statically removed — not hidden: the Edit route/panel, the Import group and its settings, the Full-version export item, the file-menu export setting, the empty-state import actions, the metadata editing form (with its Edit button and dialog description) and the authoring rows of the command palette and shortcut map. What remains: reading preferences, copying, exporting (from the restricted File menu when the author includes it), printing, and a read-only **Document properties** popup. Runtime mode resolution clamps the artifact to publish mode permanently.

## Output naming

| Document | Full version | Publish version |
|---|---|---|
| Any document | `<title-slug>.app.md.html` | `<title-slug>.md.html` |
| The default document (the embedded welcome book) | `new.app.md.html` | `new.md.html` |

The application's own build (`dist/index.html`) is the default-document artifact — `new.app.md.html` in spirit, served as `index.html` at the domain root.

## Export settings

- **Include markdown frontmatter** (default on): whether Markdown-bearing exports — including the source embedded in both HTML exports — keep the frontmatter block. Applies to every document, the default document included.
- **Include FILE Menu in .md.html** (default on): whether the published artifact carries its restricted, export-only File menu.

Both affect exported copies only; they never modify the open document.

## Verification

If you need to confirm an artifact's behaviour without a browser: open it in any HTML-capable tool and check (1) the `MDHTML_COMPILED` payload's `profile`/`docRole`/`source`, (2) that a `.md.html` contains no `mi-edit`, `file-import-group` or `mi-export` elements, (3) that no `<script src=` or stylesheet link exists anywhere — a real artifact requests nothing external.
