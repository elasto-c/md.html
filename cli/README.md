# mdhtml — the CLI

**Status: scaffolded (v1.9.7).** This package carries the layout, the build wiring and the contract; the working implementation lands in a later phase. The command surface is normative: [docs/api/cli.md](../../docs/api/cli.md).

## What this will be

A **compiler driver, not a renderer**: md.html artifacts embed the Markdown source and render in the reader's browser. The CLI's compile path is frontmatter intake → compile-time configuration resolution → `MDHTML_COMPILED` payload → containment escaping → shell injection → (publish only) the static authoring-surface strip. The heavy libraries live inside the artifact.

- `mdhtml render <input.md>` → `<name>.app.md.html` (full) / `<name>.md.html` (publish)
- `mdhtml render new` → `new.app.md.html` / `new.md.html` — the embedded default document, exactly as the application's own export of it
- `mdhtml serve` / `watch` / `resolve` / `version` / `help` — see the reference

## Layout

```
cli/
├── go.mod                     # module github.com/elasto-c/md.html/cli
├── cmd/mdhtml/main.go         # entry point; subcommand dispatch
├── internal/
│   ├── frontmatter/           # the app's YAML-subset parser, mirrored
│   ├── config/                # precedence chains (compile-time subset)
│   ├── compile/               # payload builder + shell injection
│   ├── strip/                 # publish-profile static strip
│   ├── artifact/              # go:embed of the app shell (build-wired)
│   ├── watch/                 # fsnotify + debounce
│   ├── serve/                 # localhost preview + live reload
│   └── cli/                   # flags, help, version, exit codes
├── testdata/                  # points at the shared fixtures
└── scripts/build-all.sh       # release matrix + the 12 MB size gate
```

## Correctness

The CLI is correct when it produces **byte-identical output to the application's own export path** for the same input and options. The shared fixtures live in [`tests/golden/`](../../tests/golden/) (outside this package on purpose — neither implementation owns the truth); the verification pipeline byte-diffs both outputs.

## Build

```bash
node build.js                      # dist/index.html must exist first
cd cli && ./scripts/build-all.sh   # six targets, each gated at 12,000,000 bytes
```

`go:embed` cannot reference files outside the module, so the build script stages `dist/index.html` into `internal/artifact/` (gitignored) before `go build` — a binary always knows exactly which shell it compiles against, and `mdhtml version --json` reports both versions.
