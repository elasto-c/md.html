# AGENTS.md — md.html

Operating manual for AI coding agents (and any automated contributor) working in this repository. Humans: start from [CONTRIBUTING.md](CONTRIBUTING.md) instead — both documents describe the same project.

## What this is

md.html is a **self-contained Markdown reader and publisher in one standalone HTML file**. The application is assembled from source fragments into a single artifact with zero runtime dependencies, no backend, no account and **no browser persistence** (session-only, in memory). Everything the reader does happens locally in the browser.

- Canonical artifact: **`dist/index.html`** (committed; the exported default document `new.app.md.html` in spirit).
- Two artifact profiles: `.app.md.html` (app profile, full/publish mode) and `.md.html` (publish profile, permanently publish mode).
- Project home: `https://mdhtml.online` (Cloudflare Worker).

## Repository map

| Location | Contents |
|---|---|
| `src/` | The application: `index.html` (shell), `boot.js`, `styles/` (7 CSS), `js/app/` (29 ordered module fragments in one private IIFE), `vendor/` (marked, DOMPurify), `content/default-document.md` (the embedded welcome book / manual). |
| `build.js`, `build/minifier.js` | Dependency-free deterministic assembler. `node build.js` → `dist/index.html`. |
| `dist/` | The single output root. Only `dist/index.html` is committed; `dist/site/` and `dist/cli/` are generated and gitignored. |
| `docs/` | **The one prose tree**: `USER_GUIDE.md`, `DEVELOPMENT.md`, `ARCHITECTURE.md`, `api/` (Web Boot API, configuration precedence, CLI), `spec/` (normative version specs), `reports/` (per-version implementation reports). |
| `tools/` | Verification (`verify_all.js` + `verify_v*.js` jsdom stages, the Node Playwright `browser_compat.js` cross-engine diagnostic and `browser_smoke.js` Chromium suite, `benchmark_browser.js`/`benchmark_v188.js` benchmarks), `package_release.js`, `assemble_site.js`, `check_live_demo.js`. |
| `tests/golden/` | Cross-transport parity fixtures — the shared contract between the application's export path and the CLI (Phase 3). |
| `cli/` | The `mdhtml` CLI (Go; scaffolded — implementation lands in a later phase). |
| `mcp/` | The MCP server (JavaScript ESM; scaffolded). |
| `skills/` | Agent skill bundles (`mdhtml-author`), served verbatim at `https://mdhtml.online/skills/`. |
| `worker/` | The mdhtml.online Cloudflare Worker: `wrangler.toml`, the thin router, and site-root statics (`llms.txt`, `robots.txt`, favicon). |

## Build and verify

```bash
npm ci            # jsdom only — the build itself needs no packages
node build.js     # deterministic; dist/index.html must rebuild byte-identically
npm run verify    # all 11 jsdom stages, aggregated (no stage hides the next)
```

The committed `dist/index.html` is rebuilt by CI and any drift fails the build. After changing `src/`, run `node build.js` and commit the regenerated artifact with the source change.

Optional browser diagnostics (Node Playwright): `node tools/browser_smoke.js` (Chromium interaction/viewport suite), `node tools/browser_compat.js --engine chromium --mode both --require-file` (cross-engine, file:// + HTTP). These are not CI gates.

## Contracts you must never break

1. **Single-file distribution** — no runtime module requests, no external scripts/stylesheets, no service workers, no CDN.
2. **Containment escaping** — every embedded payload escapes `</script` → `<\/script` and `<!--` → `<\!--`; the compiled payload escapes all `<` as `\u003c` (`Source.embedPayload`).
3. **`window.MDHTML_COMPILED` payload shape** — `{ v: 1, profile, mode, docRole, source, view, export, print }`; exports replace it wholesale.
4. **The five precedence chains** (see `docs/api/config-precedence.md`, normative) — mode: Boot API < Compiled < Frontmatter < GUI; document source: Boot API < Compiled < GUI with the compiled-document exception (authored beats an incoming url; default is a fallback; GUI beats both); view: Compiled < Frontmatter < Boot API < GUI; export and print: Frontmatter < Compiled < Boot API < GUI.
5. **The artifact capability boundary** — `.app.md.html` = app profile; `.md.html` = publish profile, permanently publish mode; no configuration source can elevate a publish artifact; frontmatter can never define profile, capabilities, permissions or security restrictions.
6. **The publish strip list** — the authoring surfaces removed from a published artifact (Edit route/panel, Import group + settings, Full-version export item, file-menu export setting, empty-state import actions, `#meta-description`/`#meta-edit`/`#meta-form`, authoring palette/shortcut rows) are removed statically, not hidden.
7. **No browser persistence** — nothing is written to or read from browser storage except the one-time legacy sweep in `boot.js` (deletes old `mdwb:*` records; writes nothing back).
8. **Untrusted input** — imported Markdown is sanitised (DOMPurify + the URL-scheme allow-list); the Raw HTML policy offers exactly Sanitise/Remove; never weaken `Sanitizer.SAFE_URI`.
9. **Draft-release policy** — `gh release create` always runs with `--draft`; publishing is a deliberate human action. Never add an auto-publish path.
10. **The default document is a document** — its frontmatter parses and obeys the same rules as any other document's (1.9.7); exporting it produces `new.app.md.html` / `new.md.html`.

## Conventions

- One `CHANGELOG.md` row per version; reports live in `docs/reports/` as `md.html-vX.Y.Z-<kind>-report.md`; normative specs live in `docs/spec/vX.Y.Z.md`.
- Docs are pinned by `tools/verify_docs.js` — when you move or rename documentation, update the pins in the same change. The root must contain no `*-report.md` files.
- New verify stage: `tools/verify_vX_Y_Z.js` + a row in `tools/verify_all.js` (before `verify_docs.js`).
- New CLI behaviour: `cli/` plus a golden fixture in `tests/golden/` first (the parity contract).
- Each satellite owns its toolchain (`cli/go.mod`, `mcp/package.json`, `worker/wrangler.toml`); the root `package.json` stays app-only.
- Version discipline: `package.json`, `package-lock.json`, `src/js/app/index.js` (`APP_VERSION`), the README current-version line and the CHANGELOG row all move together; `build.js` fails otherwise.

## Where to add things

- Application behaviour → the cohesive module in `src/js/app/` that owns it (update `APP_MODULES` in `build.js` when files move).
- Shell/controls → `src/index.html`; styles → the existing `src/styles/` files; the manual → `src/content/default-document.md`.
- API reference material → `docs/api/`; specs → `docs/spec/`; reports → `docs/reports/`.
- Site payload → `tools/assemble_site.js` (assembles `dist/site/`); Worker routing → `worker/src/index.js`.
