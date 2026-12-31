# md.html v1.9.7 — Implementation Report

## Summary

v1.9.7 is the **default-document parity and project organisation** release. The canonical build is renamed to **`dist/index.html`** — the name under which the application is served at `https://mdhtml.online` ("`new.app.md.html` in spirit") — with `new.app.md.html` retired as a dist filename. The name now refers to what the application *produces*: exporting the compiled default document (or, later, `mdhtml render new`) yields **`new.app.md.html`** (Full version) and **`new.md.html`** (Publish version). The default document gains full frontmatter parity — its YAML block parses and joins the metadata and configuration chains like any other document's, and **Include markdown frontmatter** governs its exports exactly as for any other document (a v1.9.6 defect: a leading newline in `src/content/default-document.md` defeated the anchored front-matter regex, so the block was neither parsed, nor stripped from exports, nor kept out of the rendered body). The repository is reorganised per the final CLI-and-organisation strategy — *rooted core, packaged satellites, one prose tree* — with `AGENTS.md`, `llms.txt`, `docs/api/`, `docs/spec/`, `docs/reports/`, `tests/golden/` and self-contained scaffolds for the `cli/` (Go), `mcp/` (TypeScript), `skills/` and the mdhtml.online `worker/`. Verification is fully green: **all 11 jsdom stages pass** (the new 16-check `verify_v197_index.js` included) and the **Chromium smoke passes 100/100**.

## 1. The canonical build is `dist/index.html` (spec §1)

`build.js` writes `dist/index.html`; the committed artifact, CI's reproducibility check (`git diff --exit-code -- dist/`), the upload step, the release packager (`md.html-v1.9.7.index.html` + SHA-256 sidecar), the Pages demo/raw URLs and every tool that reads the built artifact follow the rename. `.gitignore` adopts the explicit dist policy (`dist/*` negated only for `!dist/index.html`), so `dist/site/` and `dist/cli/` are generated outputs that can never be committed. The release asset carries the artifact's own filename since this version; the `new.app.md.html` name survives exactly where it has product meaning — the export operations and the future `mdhtml render new`.

## 2. Default-document export names (spec §2)

`Exporter.exportStem()` returns `new` when the open document **is** the compiled default document — `App.current.origin === "embedded"` and `Config.compiled.docRole === "default"` — and the title slug otherwise. The Full version downloads as `new.app.md.html` and the Publish version as `new.md.html` through the real menu handlers. The detection honours the compiled-document exception precisely: an **authored** compilation of the same welcome book keeps title-derived names (its designation is `authored`), an ordinary imported document keeps them, and the boot-URL **failure fallback** to the compiled default document produces the `new.*` names (verified end-to-end with a failing fetch). The `markdownExport`/Raw markdown path is untouched — its naming was never the default document's problem.

## 3. Frontmatter parity for the default document (spec §3)

The root cause was a single leading `\n` before the `---` fence in `src/content/default-document.md`: `Parser.FRONTMATTER_RE` is anchored at byte zero (correctly — frontmatter is a file-start construct), so the welcome book's block was silently treated as body content. Consequences in v1.9.6: `title`/`author`/`lang` never joined the metadata chain (the title happened to match the H1 fallback, masking it); the block rendered as literal body text between two rules; and *Include markdown frontmatter* had no effect on the default document — the "strip frontmatter" path (`split.body`) could not remove a block it never recognised, so `new.*`-equivalent exports always carried it.

The fix removes the leading newline (the file now begins `---`), which activates the existing, untouched machinery for the default document like any other: the block parses (`title: Welcome to md.html`, `author: md.html`, `lang: en`), the metadata chain resolves from it (`document.title` and `documentElement.lang` apply from frontmatter rather than the shell defaults — same values, now by the correct path), the rendered body begins at the `# Welcome to md.html` heading, and the export setting behaves symmetrically: **on** — the block is retained in Markdown exports and in the source embedded in both HTML exports; **off** — the body only everywhere. The manual documents both the naming and the parity.

## 4. Project organisation (spec §4)

Per the final strategy (candidates A/B/C synthesised as *rooted core, packaged satellites, one prose tree*):

- **Reports** — the 12 per-version reports moved verbatim from the repository root to **`docs/reports/`** (`git mv` semantics; git's rename detection preserves history when the tree is committed). This report is the first to be born there. `verify_docs.js` and `verify_v197_index.js` both pin "no `*-report.md` at the root", so the relocation cannot silently regress.
- **`docs/api/`** — the extracted references: `boot-api.md` (parameters, per-profile capability table, fragment semantics), `config-precedence.md` (the five sources, five chains, the compiled-document exception, general rules, parameter/default tables — normative), `cli.md` (the `mdhtml` command surface: `render` with `render new`, `serve`, `watch`, `resolve`, `version`, `help`; exit codes; the parity contract; distribution). The user guide keeps summaries and links.
- **`docs/spec/v1.9.7.md`** — the normative specification of this version; the spec folder is the standing home for version specs from now on.
- **`AGENTS.md`** (root) — the AI-agent operating manual: what the project is, the repository map, build/verify commands, the ten never-break contracts (single-file distribution, containment escaping, payload shape, precedence chains, capability boundary, publish strip, no persistence, untrusted input, draft-release policy, default-document parity), conventions and where to add things.
- **`tests/golden/`** — the parity fixtures shared by the jsdom harness and the future CLI: `clean.md`, `frontmatter-config.md` (every supported key), `containment-nasty.md` (`</script`, `<!--`, raw HTML under both policies) and `default-document.md` (a byte-identical copy of the source, pinned by a check that fails on drift). The README states the contract: byte-identical output between the application's export path and the CLI, byte-diffed in the pipeline.
- **`cli/`** — the Go scaffold: `go.mod`, `cmd/mdhtml/main.go` (a compiling entry point wiring the canonical furniture — `version`/`help`/usage and exit codes work; `render`/`serve`/`watch`/`resolve` answer an honest "scaffolded" notice with exit 2), the eight `internal/` packages as documented stubs (frontmatter, config, compile, strip, artifact, watch, serve, cli — each carrying its contract in the package docs), `scripts/build-all.sh` (the six-target matrix with the 12,000,000-byte gate and the `go:embed` shell staging) and a README. No Go toolchain was available in the implementation environment; the scaffold is deliberately minimal and syntax-conservative, and CI will exercise it from the CLI phase.
- **`mcp/`** — the TypeScript scaffold: `package.json`, `tsconfig.json` (strict), `src/index.ts` declaring the planned tool surface (`mdhtml_compile`, `mdhtml_resolve_config`, `mdhtml_get_docs`) and transport (Streamable HTTP at `/mcp`, stdio locally), with an honest scaffold status.
- **`skills/mdhtml-author/`** — the agent skill bundle: `SKILL.md` (front-matter metadata, description, when-to-use; the two artifacts; authoring rules; the three compile paths) plus `references/authoring.md` (syntax, frontmatter key table, security) and `references/compiling.md` (the compile contract, publish strip, output naming, verification recipe).
- **`worker/`** — the mdhtml.online Cloudflare Worker: `wrangler.toml` (assets-first binding over `../dist/site`, custom-domain routes for `mdhtml.online` and `www.mdhtml.online`), `src/index.js` (the thin ESM router: `/mcp` answers a machine-readable 503 scaffold notice; everything else 404s with links), `public/llms.txt` (the llmstxt.org-style index: docs, tools, downloads — listing the CLI/MCP honestly as later phases), `public/robots.txt` (permissive, AI crawlers included) and `public/favicon.ico` (a rasterisation of the app's own book glyph, generated and validated).
- **`tools/assemble_site.js`** — assembles `dist/site/`: the artifact bytes as `index.html`, the site statics, the `docs/` and `skills/` mirrors, and (when `dist/cli/` is built) the versioned CLI downloads with `VERSION` and `SHA256SUMS`. It validates the artifact version and required inputs, wipes and rebuilds the payload idempotently, and refuses to publish a half-empty `/cli/` — until binaries exist, the directory simply is not assembled.
- **Root `package.json` stays app-only** (D10): the satellites own their toolchains; `npm ci && npm run verify` remains the complete app-and-docs gate.

## 5. Domain (spec §5)

`mdhtml.online` is registered on Cloudflare Domains; the README and guides now state it as the canonical project URL (served by a Cloudflare Worker, with the Pages mirror as the fallback link while the deployment is completed). The v1.9.6 "not yet purchased" disclaimers are retired everywhere they were pinned, and the pins now assert the *registered* wording. The Boot API examples keep the domain.

## Documentation alignment

README (version, live/raw/demo URLs on `dist/index.html`, the registered-domain note, a repository-organisation section, AGENTS.md/docs pointers, default-document naming), USER_GUIDE (api-reference links, the index.html/dist link, the naming sentences, the frontmatter-parity sentence), ARCHITECTURE (the full organisation tree with the satellites, the rooted-core rationale, the dist table, the `exportStem` behaviour), DEVELOPMENT (build output, the eleven-stage list — which also gains the v1.9.6 stage entry that had drifted from the list — the satellite/golden/site sections, the `md.html-v1.9.7.index.html` release naming, the live-demo URL), CONTRIBUTING (the one-prose-tree rule, agent entry points, `dist/index.html`), CHANGELOG (full 1.9.7 row), the default document (the manual's export section documents `new.app.md.html`/`new.md.html` and the frontmatter parity) and `verify_docs.js` (all pins updated; new checks for the prose tree, the AI-agent surface, and AGENTS.md/`docs/api/`/`docs/spec/` in the link checker).

## Verification

| Stage | Result |
|---|---|
| `node build.js` | 415,803 chars / 416,017 bytes on disk (SHA-256 `30ade21dc17e1d5937ab1a556aa30ee10d353003d1b23233ae6a1c42ad374a82`), version 1.9.7 (package/lockfile/runtime match), deterministic double build |
| `npm ci` + `npm run verify` | **All 11 stages pass** |
| v1.8.8 source preprocessing | 27/27 |
| legacy integration and refactor | **190/190** |
| v1.8.9 UI corpus | 19/19 |
| v1.9.1 navigation and print | 25/25 |
| v1.9.2 document metadata | 25/25 |
| v1.9.3 toolbar and reading controls | 47/47 |
| v1.9.4 reliability/output/finishing | 12/12 |
| v1.9.5 viewer, motion and finishing | 16/16 |
| v1.9.6 configuration, modes and artifacts | 33/33 |
| **v1.9.7 default-document parity, naming and organisation (new)** | **16/16** |
| documentation and product claims | **29/29** |
| `tools/assemble_site.js` | payload assembled (index.html + statics + 20 docs + 3 skill files; `/cli/` correctly deferred) |
| `tools/package_release.js` dry run | `md.html-v1.9.7.index.html` + sidecar, `sha256sum --check` OK |
| Chromium smoke (`smoke_v193.py`) | **100/100** |

The new stage covers: the boot (version, designation, zero jsdom errors); default-document frontmatter parsing and chain application (title/lang, rendered body free of the block); the export-setting symmetry across `markdownExport`, the standalone payload and the publication payload; the naming rules via real download interception for the default document, an ordinary document, an authored compilation (booted end-to-end in a second jsdom — the compiled-document exception) and the boot-URL failure fallback; the build-rename pins (build/CI/packager/.gitignore); and the organisation pins (reports relocated, docs/api + spec present, the 21 AGENTS/llms/scaffold/fixture files, the golden fixture's byte-sync with the source, and the documentation alignment).

## Notable implementation decisions (flagged for review)

- **The release asset is `md.html-vX.Y.Z.index.html`** — one name for one file (the dist artifact and the release asset are the same bytes). The `.app.md.html` extension survives where it names a *kind* of artifact (user exports); the release asset names *this* artifact. Alternative retained: keeping `md.html-vX.Y.Z.app.md.html` for profile-descriptiveness; rejected to avoid two names for the same bytes.
- **The authored-artifact naming test exposed no product bug** — the first failure was a defect in the check itself (booting the base artifact instead of the authored one); the fix is in the stage, not the app.
- **The default-document fix is one byte** (the removed leading newline) plus the manual updates; no parser change was made or needed. Making `FRONTMATTER_RE` tolerant of leading whitespace was considered and rejected — frontmatter at byte zero is the CommonMark-adjacent convention every other document already follows.
- **The Go scaffold compiles-by-inspection only** (no Go toolchain in the implementation environment); it is intentionally trivial, and `cli/scripts/build-all.sh` documents the full wiring (shell staging for `go:embed`, the six-target matrix, the 12 MB gate) for the CLI phase.
- **`llms.txt` lists the CLI and MCP as later phases** rather than advertising URLs that do not serve yet; the file gains those entries the day the binaries/server ship.
- **`dist/site/` is never committed** and the zip archive does not carry it — it is assembled by `tools/assemble_site.js` at deploy time.

## Files changed (overview)

- **App**: `src/content/default-document.md` (leading newline removed; naming + parity documented in the manual), `src/js/app/documents/exporter.js` (`isDefaultDocument`/`exportStem`), `src/js/app/index.js` (APP_VERSION 1.9.7)
- **Build/packaging**: `build.js`, `package.json`, `package-lock.json`, `.gitignore`, `.github/workflows/ci.yml`, `tools/package_release.js`, `tools/check_live_demo.py`
- **New (organisation)**: `AGENTS.md`, `docs/api/{boot-api,config-precedence,cli}.md`, `docs/spec/v1.9.7.md`, `docs/reports/` (12 reports relocated + this one), `tests/golden/` (README + 4 fixtures), `cli/` (9 files), `mcp/` (4 files), `skills/mdhtml-author/` (3 files), `worker/` (6 files), `tools/assemble_site.js`, `tools/verify_v197_index.js`
- **Tooling**: all verify/smoke/benchmark/browser-compat tools follow the `dist/index.html` rename and the 1.9.7 version gates; `tools/verify_all.js` gains the eleventh stage; `tools/verify_docs.js` pins the new structure
- **Docs**: README, USER_GUIDE, ARCHITECTURE, DEVELOPMENT, CONTRIBUTING, CHANGELOG
