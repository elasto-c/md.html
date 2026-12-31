# Markdown Webbook v1.9.4 — Refinement Report (Round 2)

## Summary

Five changes on the v1.9.4 baseline (version stays 1.9.4), all live-verified in Chromium:

1. **A gap between the resize grip and the outline's scrollbar** — the body gains a 3px right gutter (measured: 4px clear of the sheet's edge), so the drawer's scrollbar and the grip never touch; mobile keeps full-bleed panning (gutter reset there).
2. **The resize grip is now 2px** (was 4px) — the same static, no-feedback affordance, still with an invisible catch extension on the left (the sheet's own `overflow` clip trims anything beyond its edge).
3. **An active heading with sub-headings shows both its chevron and its label in the accent colour.** The chevron already turned accent; the label was losing the cascade to the role-weighted parent/top-level colour rules — the active rule now matches their specificity and, being later in source, wins.
4. **A conditional Share action** in the More menu, before **Command**, opening the OS share sheet with a clipboard fallback — present in both standalone and publishable HTML exports.
5. **The PDF native-bookmarks (outline) concern is removed entirely** from the codebase — comments, checks, docs and changelog no longer claim or test it.

All 8 required verification stages pass; the Chromium smoke is **88/88** (net +1: two outline checks removed, three Share checks added; one grip check updated).

## 1. Grip gap and 2px width

`.toc-body` (the outline's scroll container) now carries `margin-right: 3px` on desktop, measured live as a 4px gap between the body's right edge (scrollbar included) and the sheet's right edge where the 2px grip sits. The mobile media query resets the margin (the grip is hidden there, so full-bleed panning is unchanged). The grip itself narrowed from 4px to 2px with no other change: it remains a static strip that never changes appearance on hover, focus or drag. One smoke consequence: the drag test aimed at `x + 2` — now exactly on the boundary of the narrower strip — so it aims at the strip's centre, which the first drag already did.

## 2. Accent on active parent rows

The chevron plate of an active parent already went accent; the label did not — `.toc-row.is-active .toc-link` (three classes) was outranked by `.toc-item.has-children > .toc-row .toc-link` (four). The active rule is now `.toc-item > .toc-row.is-active .toc-link` — equal specificity, later in source, so it wins for parents and top-level rows alike. Verified live: an active `##` row reports `rgb(9, 105, 218)` (the accent) for **both** `getComputedStyle(link).color` and `getComputedStyle(toggle).color`.

## 3. Share

- **Placement and markup**: `#mi-share` sits in the More menu's root body, directly before `mi-palette` (Command) — verified in DOM order.
- **Visibility**: the item appears only while the document's **canonical URL** (from **Edit HTML metadata**) is *reasonably valid* — non-empty, parses as an absolute URL, and has an `http:`/`https:` protocol. The metadata editor already rejects non-HTTP(S) canonicals at save time, so the guard mainly protects values arriving from a file's own front matter (verified: `canonical: /only/relative` and `javascript:` front matter keep the item hidden; `https://front.example/doc` shows it). Visibility re-syncs on document switch, metadata save, and metadata-dialog cancel-with-restore.
- **Behaviour**: clicking invokes `navigator.share({ title, url })`. Where no share sheet exists — or the call fails — the link is copied to the clipboard with a *Sharing is unavailable here — link copied instead* toast (verified live via toast text); a dismissed sheet (`AbortError`) is treated as a user choice and stays silent (verified). If the clipboard also fails, the existing *Copy failed* toast appears.
- **Exports**: being reader-facing, the item is not in the publication's exclusion list, so it travels with both the standalone and publishable HTML exports — verified by building a publication replica and finding `id="mi-share"` (its visibility then resolves at runtime from the exported document's own canonical URL).

## 4. PDF bookmarks concern removed

Everything in the codebase that described, tested or hedged about native PDF bookmarks/outline is gone:

- **Smoke**: both outline checks removed (`page.pdf(outline/tagged)` assertions); the print-path checks now assert only the PDF **Title** metadata (which remains a real, verified capability).
- **Code comments**: `Exporter.printDoc`, the `beforeprint` hook, and the v1.9.1 suite's header/print comments no longer mention outlines or bookmarks.
- **Docs**: the user guide's printing paragraph, the architecture's print-path description, and the development guide's print paragraph now state the honest model — the document itself prints, and what a saved PDF contains beyond its pages is the browser print pipeline's decision; no outline/bookmark claim is made.
- **Changelog**: the 1.9.4 row documents the removal; the 1.9.3 row's historical bookmark claims are neutralized to what the product now says.
- `verify_docs`'s pinned `PDF outline/bookmarks` guide phrase requirement was dropped with the claim it pinned.

## Verification

| Stage | Result |
|---|---|
| `node build.js` | Passed — 350,249 B, SHA-256 `f55bb6b6b24a94cddc669b77260013cc1fc879107db79d5b6e84d544e93afc7f` |
| All 8 required verify stages | Passed |
| Chromium smoke | **88/88** — Share (visibility/placement, sheet invocation + fallback toast, publication presence), 2px grip + scrollbar gutter, drag re-aimed; outline checks removed |

Live-probed behaviours: grip 2px + 4px measured gutter + static colour across hover/drag; active parent row chevron **and** label at the accent colour; Share hidden with no canonical, shown with valid front matter canonical, hidden for relative/`javascript:` values, placed before Command, sheet called with `{title, url}`, fallback toast text confirmed, AbortError silent, publication replica contains the action.

## Files changed

- `src/index.html` — `#mi-share` menu item (hidden by default) before Command
- `src/styles/chrome.css` — 2px grip, 3px scrollbar gutter (mobile reset), active-link specificity fix
- `src/js/app/application/controller.js` — `shareUrl` / `syncShareItem` / `shareDocument` / `fallbackShare`, DOM cache, applyDoc hook
- `src/js/app/documents/metadata.js` — Share sync on save and cancel-restore
- `src/js/app/ui/event-bindings.js` — Share click; print comment rewritten
- `src/js/app/documents/exporter.js` — print comment rewritten
- `tools/smoke_v193.py` — Share checks, 2px grip + gutter assertions, outline checks removed, drag re-aimed
- `tools/verify_docs.js`, `tools/verify_v191_navigation.js` — outline/bookmark claims dropped, print check renamed to `N2-PRINT-SEMANTIC`
- Docs: `USER_GUIDE.md` (Share row, printing rewrite, publication note), `ARCHITECTURE.md`, `DEVELOPMENT.md`, `CHANGELOG.md`
