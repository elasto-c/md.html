# `mdhtml` CLI — reference

> Status: **scaffolded** (v1.9.7). The `cli/` package carries the layout, build wiring and this contract; the working binary ships in a later phase. This page is the normative command surface the implementation must satisfy — command names, flags, output names, exit codes and the parity contract with the application's own export path.

## Overview

`mdhtml` is a **compiler driver, not a renderer**: md.html artifacts embed the Markdown source and render in the reader's browser, so the CLI's job is frontmatter intake, compile-time configuration resolution (the [precedence chains](config-precedence.md)), payload building, containment escaping, shell injection and — for the publish profile — the static strip of authoring surfaces. The binary is a self-contained single file (Go, `CGO_ENABLED=0`), carries the exact application shell it compiles against via `go:embed`, and stays under **12 MB** (enforced as a release gate).

## Commands

```
mdhtml render <input.md> [-o <out>] [--mode full|publish] [view flags] [export flags]
    --theme auto|dark|light        --size s|m|l            --line-height s|m|l
    --width s|m|l                  --text-align left|center|justify
    --typeface sans|serif          --raw-html sanitise|remove
    --header-accent none|blue|orange|yellow|green
    --auto-hide-toolbar 0|1        --export-frontmatter BOOL
    --export-file-menu BOOL        --app <shell.html>      --strict --json
mdhtml render new [-o <out>] [--mode full|publish]
mdhtml serve  <input.md> [--port 6464] [--no-watch] [--open]
mdhtml watch  <input.md> -o <out> [--debounce 150ms]
mdhtml resolve <input.md> [--json]
mdhtml version [--json]
mdhtml help [command]
```

- `mdhtml render book.md` → `book.app.md.html` (Full version, app profile, authored compiled document).
- `mdhtml render book.md --mode publish` → `book.md.html` (Publish version).
- **`mdhtml render new`** → `new.app.md.html` / `new.md.html`: renders the **default document** (the embedded welcome book — the same document a fresh application boots with) under the canonical fresh-artifact names, exactly as exporting the default document from the application's **More → File → Export** menu does.
- Input `-` means stdin; `-o -` means stdout (binary-safe).
- View flags map 1:1 to the Boot API's `v-*` parameters; export flags bake the export snapshot.

## Semantics

`render` is the application's export path reborn: its flags bake the **Compiled** layer of the produced artifact (profile, docRole, source, view snapshot, export snapshot), mirroring `documents/exporter.js` and `documents/publication.js`. `serve` and `resolve` act as a live transport: their flags occupy the **CLI/Web Boot API** tier of the [precedence chains](config-precedence.md). `serve` recompiles in memory on save and live-reloads; the reload listener is injected into the served page only, never into compiled artifacts.

## Correctness: the parity contract

The CLI is correct when, for the same input document and options, it produces **byte-identical output to the application's own export path**. The shared fixtures in [`tests/golden/`](../../tests/golden/) are compiled by both implementations and byte-diffed in the verification pipeline; parity drift is a failing build, not a bug report. The contract elements: the shell bytes, the `MDHTML_COMPILED` payload shape, containment escaping (`</script` → `<\/script`, `<!--` → `<\!--`, all `<` as `\u003c` in payloads), the publish strip list, the frontmatter subset, and the output names — including `new.app.md.html` / `new.md.html` for the default document.

## Exit codes and canonical behaviour

| Code | Meaning |
|---|---|
| `0` | Success |
| `1` | Usage error |
| `2` | Runtime / IO error |
| `3` | Configuration error (only with `--strict`; warnings are non-blocking by default, matching the application's warning philosophy) |

`mdhtml version --json` reports the CLI version, the embedded artifact version, `goos`/`goarch` and the build commit — a binary stamped `1.9.7` always compiles against the `1.9.7` shell.

## Distribution

Binaries for darwin/amd64, darwin/arm64, linux/amd64, linux/arm64, windows/amd64 and windows/arm64 are attached to the same draft-gated GitHub releases as the application artifact, and served from `https://mdhtml.online/cli/` — `/cli/vX.Y.Z/…` is immutable; `/cli/latest/…` is re-pointed each release and carries `VERSION` and `SHA256SUMS`. Binaries are not signed; Gatekeeper/SmartScreen first-run warnings are a known, documented limitation.
