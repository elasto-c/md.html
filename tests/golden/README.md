# Golden parity fixtures

Shared contract between the application's own export path and the `mdhtml` CLI. **Scaffolded in v1.9.7; the byte-diff stage goes live with the CLI (Phase 3).**

## The contract

For the same input document and options, the application's export path (`documents/exporter.js` + `documents/publication.js`, exercised under jsdom — the authoritative implementation) and the CLI must produce **byte-identical artifacts**. These fixtures are compiled by both and byte-diffed in the verification pipeline; parity drift is a failing build, not a bug report.

The contract elements, in fixture order:

1. **The shell** — byte-identical copy of a specific `dist/index.html` build; the CLI stamps artifact version + CLI version together.
2. **The payload** — `MDHTML_COMPILED` with `v`, `profile` (`app`/`publish`), `docRole` (`authored`/`default`), document `source`, view snapshot, export snapshot.
3. **Containment** — `</script` → `<\/script`, `<!--` → `<\!--`; all `<` as `\u003c` inside JSON payloads.
4. **The publish strip** — the authoring surfaces statically removed from a publish-profile artifact.
5. **The frontmatter subset** — metadata, `mode`, the nine `v-*` parameters, `export-frontmatter`, `export-file-menu`, `print`; malformed values warn, never corrupt.
6. **The output names** — `<name>.app.md.html` / `<name>.md.html`; `new.app.md.html` / `new.md.html` for the default document (`render new`).

## Files

| Fixture | Exercises |
|---|---|
| `clean.md` | A plain document with no frontmatter — the baseline render in both profiles. |
| `frontmatter-config.md` | Every supported frontmatter key, including view parameters, export settings and `print`. |
| `containment-nasty.md` | `</script`, `<!--`, inline code spans that look like tags, and a raw-HTML block under both Raw HTML policies. |
| `default-document.md` | A copy of the application's embedded default document — the `render new` / default-document export path. |

Fixture documents are consumed by the jsdom harness (Node, `tools/verify_v197_index.js` and later a dedicated parity stage) and by the Go CLI (`cli/testdata` symlinks or copies at build time). Neither implementation owns the truth; owning them jointly, outside both, is what keeps the parity symmetric.

## Adding a fixture

Add the `.md` file plus its expected behaviour in the stage that consumes it. Fixtures are versioned like any source file; a fixture may change only with a spec (`docs/spec/`) and both implementations updated in the same change.
