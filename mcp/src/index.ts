/**
 * mdhtml MCP server — scaffolded in v1.9.7.
 *
 * Planned surface (fixed by the project strategy; the working
 * implementation lands in a later phase together with the pure compile
 * core it shares with the CLI):
 *
 *   mdhtml_compile       markdown source, mode (full|publish), view/export
 *                        options -> the artifact HTML (text)
 *   mdhtml_resolve_config source + option overrides -> resolved
 *                        configuration JSON with per-key provenance
 *   mdhtml_get_docs      topic or section id -> the raw markdown section
 *                        plus its canonical URL
 *
 * Transport: Streamable HTTP when hosted at https://mdhtml.online/mcp
 * (Cloudflare Worker route — see worker/src/index.js), stdio when run
 * locally via npx. The compile semantics are the application's own export
 * path (documents/exporter.js + documents/publication.js); correctness is
 * pinned by the shared fixtures in tests/golden/, exactly as for the CLI.
 */

const SCAFFOLD_NOTICE =
  "mdhtml-mcp: scaffolded in v1.9.7 — the working server lands in a later phase";

export const serverInfo = {
  name: "mdhtml-mcp",
  version: "1.9.7",
  status: "scaffold",
  plannedTools: [
    "mdhtml_compile",
    "mdhtml_resolve_config",
    "mdhtml_get_docs",
  ],
} as const;

export function main(): number {
  console.log(JSON.stringify(serverInfo, null, 2));
  console.error(SCAFFOLD_NOTICE);
  return 0;
}

if (process.argv[1] && process.argv[1].endsWith("index.js")) {
  process.exit(main());
}
