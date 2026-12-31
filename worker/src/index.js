/**
 * mdhtml.online — the thin ESM router.
 *
 * Static assets (the assembled dist/site/ payload: the application at
 * / and /index.html, the documentation under /docs/, the skill bundles
 * under /skills/, the CLI downloads under /cli/ and llms.txt) are served
 * by the Workers static-assets binding before this script runs. This
 * router owns everything else:
 *
 *   /mcp   the MCP server route (Streamable HTTP). The server itself is
 *          scaffolded (mcp/); until it ships, the route answers honestly
 *          with 503 and a machine-readable status.
 *   *      a plain 404 for any other non-asset route.
 */

const MCP_STATUS = {
  status: 503,
  error: "not_implemented",
  message:
    "The mdhtml MCP server is scaffolded and lands in a later phase. " +
    "Documentation: https://mdhtml.online/docs/ · Skills: https://mdhtml.online/skills/",
};

const NOT_FOUND = `<!doctype html>
<meta charset="utf-8">
<title>404 — mdhtml.online</title>
<p>404 — nothing is served at this path.</p>
<p><a href="https://mdhtml.online/">md.html — the app</a> ·
<a href="https://mdhtml.online/docs/">documentation</a> ·
<a href="https://mdhtml.online/llms.txt">llms.txt</a></p>
`;

export default {
  async fetch(request) {
    const url = new URL(request.url);

    if (url.pathname === "/mcp" || url.pathname.startsWith("/mcp/")) {
      return new Response(JSON.stringify(MCP_STATUS, null, 2) + "\n", {
        status: 503,
        headers: {
          "content-type": "application/json; charset=utf-8",
          "cache-control": "no-store",
        },
      });
    }

    return new Response(NOT_FOUND, {
      status: 404,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-cache",
      },
    });
  },
};
