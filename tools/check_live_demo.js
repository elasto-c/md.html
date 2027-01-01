#!/usr/bin/env node
"use strict";

/* Verify that the public Pages demo serves the expected embedded app version.
 *
 * Ported from the former Python utility (v1.9.7 language-profile slimming):
 * same checks, same output labels, same exit codes — now plain Node with the
 * built-in fetch API. No curl, no Python runtime.
 *
 * Usage:
 *   node tools/check_live_demo.js --expect 1.9.7
 *   node tools/check_live_demo.js --expect 1.9.7 --url https://… --timeout 20
 */
const DEFAULT_URL = "https://elasto-c.github.io/md.html/dist/index.html";
const VERSION_RE = /\bAPP_VERSION\s*=\s*["']([^"']+)["']/;

function parseArgs(argv) {
  const args = { url: DEFAULT_URL, timeout: 20 };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--expect") args.expect = argv[++i];
    else if (arg === "--url") args.url = argv[++i];
    else if (arg === "--timeout") args.timeout = Number(argv[++i]);
    else {
      console.error(`check-live-demo: unknown argument ${arg}`);
      process.exit(2);
    }
  }
  if (!args.expect) {
    console.error("check-live-demo: --expect is required (e.g. --expect 1.9.7)");
    process.exit(2);
  }
  if (!Number.isFinite(args.timeout) || args.timeout <= 0) {
    console.error("check-live-demo: --timeout must be a positive number of seconds");
    process.exit(2);
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  try {
    const response = await fetch(args.url, {
      headers: { "User-Agent": "md-html-release-check/1" },
      signal: AbortSignal.timeout(args.timeout * 1000),
      redirect: "follow",
    });
    if (response.status !== 200) throw new Error(`HTTP status ${response.status}`);
    const html = Buffer.from(await response.arrayBuffer());
    const finalUrl = response.url;
    const match = VERSION_RE.exec(html);
    if (!match) {
      console.error("live demo check: ERROR — runtime APP_VERSION was not found in the served artifact");
      return 1;
    }
    const actual = match[1];
    if (actual !== args.expect) {
      console.error(`live demo check: FAIL — public demo is ${actual}, expected ${args.expect} (${finalUrl})`);
      return 1;
    }
    console.log(`live demo check: PASS — ${finalUrl} serves md.html ${actual} (${html.length} bytes)`);
    return 0;
  } catch (error) {
    console.error(`live demo check: ERROR — ${error && error.message ? error.message : error}`);
    return 1;
  }
}

main().then((code) => process.exit(code));
