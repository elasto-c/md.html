# Markdown Webbook v1.9.3 — Verification Follow-up Report

## Summary

This update corrects three failing assertions in the v1.9.3 toolbar/reading-controls verification stage. Investigation showed that all three failures were caused by verifier assumptions that did not match where the current CSS declarations live or how help rows are structured. No application runtime code, stylesheet, settings value, menu transformation, publication behaviour, dependency, lockfile or application version was changed.

The corrected project remains **Markdown Webbook 1.9.3**.

## Findings and corrections

### T7-WIDTHS — CSS source-fragment mismatch

The failing assertion searched `src/styles/tokens.css` for the container's `max-width` expression. The S/M/L `--measure` tokens correctly live in `tokens.css`, but `.container { max-width: calc(var(--measure) + 2 * var(--space-6)); }` is declared in `src/styles/content.css`. Global `box-sizing: border-box` is declared in `src/styles/base.css`.

The application already defined the intended 40/48/60rem measures with no typeface-specific overrides. The verifier now inspects all three source fragments for their respective responsibilities and verifies the fixed inner-measure model.

The optional Chromium smoke test now measures S, M and L under both Sans and Serif. At a 16px root size the observed inner measures are 640px, 768px and 960px respectively, identical across the two typefaces and strictly increasing.

### T3-PUBLICATION-HELP — visible label versus shortcut hint

Each Help row has two sibling spans: the first contains the user-facing label and the second (`.keys`) contains its shortcut or More-route hint. The publication transformation correctly reads the first span when deciding which rows to remove.

The verifier incorrectly compared the entire `row.textContent` to labels such as `File actions` and `Command palette`. That text includes the shortcut hint as well (for example, `File actionsMore›File`), so exact label comparisons failed even though the row was correct.

The verifier now extracts the first child label separately and checks the `.kbd` hints independently. With the File route included, it requires the File and View navigation hints and reader shortcuts; it also confirms that authoring-only `Open a file` and `Paste from clipboard` hints are absent.

### T3-FILE-PREFERENCE-HELP — File-only visibility

The same concatenated-text mistake affected the File-disabled publication check. The implementation correctly removes the `File actions` Help row when the File route is excluded, while retaining `View settings`, `Command palette` and `This shortcut map`.

The corrected assertion reads the first child label, checks the retained reader rows and their hints, and confirms that import-only rows remain absent. No publication code needed changing.

## Files changed

- `tools/verify_v193_toolbar.js` — reads the width-container rule from `content.css`, validates global border-box sizing, and inspects Help labels and keyboard hints separately.
- `tools/smoke_v193.py` — measures all S/M/L inner widths in Sans and Serif and checks File/View Help rows in publications with and without the File route.
- `tools/verify_docs.js` — adds a guard that the v1.9.3 verification continues to read the correct CSS fragments and Help label node.
- `docs/DEVELOPMENT.md` — documents the source-fragment ownership of width tokens and the Help-row label/hint structure for future verifier maintenance.
- `CHANGELOG.md` — records this verification follow-up under v1.9.3.
- `markdown-webbook-v1.9.3-verification-fix-report.md` — this report.

No application runtime source or CSS changed. The canonical build is byte-identical to the supplied v1.9.3 project.

## Verification performed in this environment

| Check | Result |
|---|---:|
| `node build.js` | Passed; build self-check 5/5 |
| Repeated canonical build identity | Passed; unchanged SHA-256 |
| Source preprocessing (`verify_v188_source.js`) | 27/27 passed |
| Documentation/product-claim verifier (`verify_docs.js`) | 24/24 passed |
| Chromium toolbar/layout/publication smoke (`smoke_v193.py`) | 47/47 passed |
| JavaScript syntax (`node --check`) | Passed for modified/related JS verifiers |
| Python syntax (`py_compile`) | Passed for modified/related Python diagnostics |

The Chromium run measured these inner reading widths:

| Preset | Sans | Serif |
|---|---:|---:|
| Small (40rem) | 640px | 640px |
| Medium (48rem) | 768px | 768px |
| Large (60rem) | 960px | 960px |

The browser smoke also confirmed the publication retains File and View help labels when File is enabled, removes import-only labels, and removes only the File help label when the File route is disabled. No page errors were reported.

## Verification not completed here

The full jsdom-backed `tools/verify_v193_toolbar.js` and aggregate `npm run verify` were not executed in this environment. The available Node runtime is **22.16.0**, below the project's declared verification range (`^22.22.2 || ^24.15.0 || >=26.0.0`). The npm registry was also unreachable (`EAI_AGAIN`), and the jsdom package was not available locally. The verification engine gate was not bypassed or weakened.

The user's supplied Node 26.3.0 run had established all earlier stages passed and isolated these three failures to the v1.9.3 toolbar suite. This follow-up corrects the assertions and the browser diagnostic, but the complete `npm run verify` result must be reconfirmed from the updated archive on the supported Node 26.3.0 environment.

## Build identity

- Application/package version: `1.9.3`
- Canonical artifact: `dist/markdown_webbook.html`
- Artifact size: `540,523` bytes (filesystem byte count)
- Artifact SHA-256: `d3bc149fee2626341959e150fa699c3532eaea3d6bfa4cf268cc399f21685241`
- Build log note: `build.js` currently prints a JavaScript string-length diagnostic of `540,221`; the actual file on disk is `540,523` bytes. The SHA-256 is identical to the supplied v1.9.3 artifact.
- Runtime dependencies: none added
- Development dependencies and lockfile: unchanged
