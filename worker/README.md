# mdhtml.online — the Worker

The Cloudflare Worker that serves `mdhtml.online` (the domain is registered on Cloudflare Domains).

## What serves what

| Path | Served by |
|---|---|
| `/`, `/index.html` | the application — `dist/site/index.html`, a byte-identical copy of the committed `dist/index.html` |
| `/llms.txt`, `/robots.txt`, `/favicon.ico` | `worker/public/` (via the assembled payload) |
| `/docs/**` | the repository's `docs/` tree, raw markdown |
| `/skills/**` | the repository's `skills/` tree, verbatim |
| `/cli/**` | CLI release binaries (when the CLI ships) |
| `/mcp` | the Worker script (this router) — the MCP server route, currently a 503 scaffold notice |

Static assets are served before the Worker runs (`[assets]` in `wrangler.toml`); only non-asset routes reach `src/index.js`.

## Deploy

```bash
node build.js                 # dist/index.html must exist and be committed
node tools/assemble_site.js   # assembles dist/site/
npx wrangler deploy --config worker/wrangler.toml
```

The `custom_domain` routes attach `mdhtml.online` (and `www.mdhtml.online`) to the Worker at deploy time. Verify after deploying: `https://mdhtml.online/` serves the app; `/llms.txt`, `/docs/USER_GUIDE.md` and `/skills/mdhtml-author/SKILL.md` resolve; `/mcp` answers the scaffold notice.

## Conventions

- Everything under `dist/site/` is generated — never edit it; edit the sources (`worker/public/`, `docs/`, `skills/`) and re-run `tools/assemble_site.js`.
- `robots.txt` is deliberately permissive (AI crawlers included) — the site exists partly for machines.
- The Worker stays a thin router; product behaviour (the MCP server) lives in `mcp/` and is wired here when it ships.
