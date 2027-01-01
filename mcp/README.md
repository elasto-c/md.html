# mdhtml-mcp — the MCP server

**Status: scaffolded (v1.9.7).** The package layout and tool contract are fixed; the working server lands in a later phase, together with the pure compile core it shares with the CLI. Implemented in **plain JavaScript ES modules** (JSDoc for type information) — the v1.9.7 language-profile slimming removed TypeScript from the project's toolchain, and the future implementation stays in JavaScript.

## What this will be

A [Model Context Protocol](https://modelcontextprotocol.io) server exposing md.html compilation to MCP clients:

| Tool | Input | Output |
|---|---|---|
| `mdhtml_compile` | markdown source, `mode` (full/publish), view/export options | the artifact HTML (text) |
| `mdhtml_resolve_config` | source + option overrides | resolved configuration JSON with per-key provenance |
| `mdhtml_get_docs` | topic or section id | the raw markdown section plus its canonical URL |

Transport: **Streamable HTTP** when hosted at `https://mdhtml.online/mcp` (the Cloudflare Worker's `/mcp` route — see `worker/src/index.js`), **stdio** when run locally. The compile semantics are the application's own export path, and correctness is pinned by the shared fixtures in [`tests/golden/`](../tests/golden/) — the same parity contract as the CLI.

## Layout

```
mcp/
├── package.json     # own toolchain (the root package.json stays app-only)
└── src/index.js     # the planned tool surface, scaffolded (JavaScript, ESM)
```

Run the scaffold status payload with `npm start` (or `node src/index.js`).
