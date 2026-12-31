# Configuration precedence — reference

> Normative reference. This page is the authority on how configuration and the document source resolve in md.html. It applies identically to every transport — the browser application, the Web Boot API and, when it ships, the `mdhtml` CLI ([cli.md](cli.md)). The rules were specified transport-independently in v1.9.6; this page restates them as standing reference.

## The five sources

| Source | What it is |
|---|---|
| **CLI / Web Boot API** | Values supplied through the namespaced URL fragment (`#mdhtml?…`). The CLI transport is reserved; when the CLI ships, its flags occupy this same tier. |
| **Graphical interface** | Values the user explicitly selects or changes during the current session (in memory only). |
| **Compiled** | Values and document content embedded in the compiled `.app.md.html` / `.md.html` artifact (`window.MDHTML_COMPILED`). |
| **Frontmatter** | Configuration and metadata in the document's own YAML frontmatter. |
| **Application defaults** | Apply only when no source defines a value. |

## The five chains

Resolution is per property. Within a chain, the highest-precedence defined value wins (low → high):

| Family | Chain (low → high) |
|---|---|
| `mode` | Boot API → Compiled → Frontmatter → GUI |
| Document source | Boot API → Compiled → GUI |
| View parameters | Compiled → Frontmatter → Boot API → GUI |
| Export configuration | Frontmatter → Compiled → Boot API → GUI |
| Print configuration | Frontmatter → Compiled → Boot API → GUI |

### The compiled-document exception

A compiled document is explicitly designated **authored** or **default** inside the artifact (`docRole`) — never inferred from its filename:

- An **authored** compiled document (a Full-version export) takes precedence over an incoming Boot API `url`.
- A **default** compiled document (the embedded welcome book) is only a fallback: a Boot API `url` overrides it.
- A **GUI selection** (any import during the session) takes precedence over both.

### General rules

- An **undefined value never overrides** a lower source.
- Explicit `false` and `0` are **defined values** (a Boot API `print=0` beats a frontmatter `print: true`).
- **Invalid values are ignored** with a non-blocking warning; resolution continues down the chain.
- The **artifact capability boundary** is absolute: `.app.md.html` carries the app profile (full or publish mode); `.md.html` carries the publish profile and is permanently publish mode. No configuration source can elevate a publish artifact — a published artifact rejects `#mdhtml?mode=full&url=…` with warnings and keeps its document.

## What frontmatter may define

Document metadata (title, author, description, dates, canonical URL, language), `mode`, the nine `v-*` view parameters, `export-frontmatter`, `export-file-menu` and `print`. It **must not — and cannot — define** the artifact profile, application capabilities, Boot API permissions or security restrictions; those keys are ignored at intake. Malformed values warn rather than corrupting the document. The rule applies to every document, the embedded default document included (1.9.7).

## View parameters and defaults

| Parameter | Setting | Domain | Default |
|---|---|---|---|
| `v-theme` | Theme | `auto`, `light`, `dark` | `auto` |
| `v-auto-hide-toolbar` | Auto-hide toolbar | `1`/`0` (boolean) | `off` |
| `v-size` | Text size | `s`, `m`, `l` (case-insensitive) | `s` |
| `v-line-height` | Line height | `s`, `m`, `l` | `m` |
| `v-width` | Reading width | `s`, `m`, `l` | `m` |
| `v-text-align` | Text align | `left`, `center`, `justify` | `left` |
| `v-typeface` | Typeface | `sans`, `serif` | `sans` |
| `v-raw-html` | Raw HTML policy | `sanitise`, `remove` | `sanitise` |
| `v-header-accent` | Header accent | `none`, `blue`, `orange`, `yellow`, `green` | `none` |

Export defaults: `export-frontmatter: true`, `export-file-menu: true`. Print default: off (fires once when a carrying document becomes ready, never on view updates).

## Which tier the CLI writes to

When the `mdhtml` CLI ships, `mdhtml render` bakes the **Compiled** layer of the artifact it produces (exactly as the in-application exporter does today), while live transports (`serve`, `resolve`) occupy the **CLI/Web Boot API** tier for view/export/print parameters and the lowest tier for `mode`. `mdhtml resolve --json` prints the resolved configuration with per-key provenance so either behaviour can be inspected offline.
