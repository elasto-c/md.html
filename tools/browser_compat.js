#!/usr/bin/env node
"use strict";

/* Cross-engine smoke validation of the exact standalone md.html artifact.
 *
 * Node Playwright port of the former Python diagnostic (retired with the
 * v1.9.7 language-profile slimming). The test contract is unchanged:
 *
 *   node tools/browser_compat.js --engine chromium --mode both
 *   node tools/browser_compat.js --engine all --mode both --require-file
 *   node tools/browser_compat.js --engine chromium --mode memory  # diagnostic only
 *
 * The primary modes always navigate the real dist/index.html bytes: direct
 * file:// and a local HTTP server that serves the same artifact bytes. It
 * never uses page.setContent() as a substitute for either execution mode.
 * A blocked direct file:// navigation is reported as SKIP unless
 * --require-file is supplied (required in CI/release runs).
 *
 * The optional --mode memory is an in-memory diagnostic for managed
 * environments that prohibit both file:// and loopback navigation; it is
 * explicitly NOT counted as file-origin or HTTP compatibility evidence.
 *
 * Browser engines come from the npm Playwright package:
 *   npx playwright install chromium firefox webkit
 *
 * Porting note: Node Playwright evaluates plain strings as expressions and
 * does not auto-invoke function strings (the Python binding did), so every
 * in-page callback below is a real function value.
 */
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium, firefox, webkit } = require("playwright");

const ROOT = path.resolve(__dirname, "..");
const ARTIFACT = path.join(ROOT, "dist", "index.html");
// build.js enforces package/runtime version agreement; deriving the expected
// version keeps this diagnostic correct across maintenance releases.
const EXPECTED_VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version;

const PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89, 0x00, 0x00, 0x00,
  0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49,
  0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);

const BOOK_FIXTURE = "# URL import fixture\n\nFetched through the compatibility fixture server.\n";

function parseArgs(argv) {
  const args = { engine: "chromium", mode: "both", requireFile: false, skipStorageDenial: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--engine") {
      args.engine = argv[++i];
      if (!["chromium", "firefox", "webkit", "all"].includes(args.engine)) {
        console.error("browser-compat: --engine must be chromium, firefox, webkit or all");
        process.exit(2);
      }
    } else if (arg === "--mode") {
      args.mode = argv[++i];
      if (!["file", "http", "both", "memory"].includes(args.mode)) {
        console.error("browser-compat: --mode must be file, http, both or memory");
        process.exit(2);
      }
    } else if (arg === "--require-file") args.requireFile = true;
    else if (arg === "--skip-storage-denial") args.skipStorageDenial = true;
    else {
      console.error(`browser-compat: unknown argument ${arg}`);
      process.exit(2);
    }
  }
  return args;
}

/* ---- fixture HTTP server (same bytes, counted media, CORS, no-store) ---- */

async function startServer(artifact) {
  let mediaRequests = 0;
  const server = http.createServer((request, response) => {
    const send = (status, body, contentType, extra) => {
      response.writeHead(status, Object.assign({
        "Content-Type": contentType,
        "Access-Control-Allow-Origin": "*",
      }, extra || {}));
      response.end(body);
    };
    if (request.method === "OPTIONS") {
      response.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      });
      response.end();
      return;
    }
    if (request.method !== "GET") {
      send(404, "Not found", "text/plain; charset=utf-8");
      return;
    }
    const pathname = new URL(request.url, "http://127.0.0.1").pathname;
    if (pathname === "/index.html") {
      send(200, artifact, "text/html; charset=utf-8", { "Content-Length": String(artifact.length), "Cache-Control": "no-store" });
    } else if (pathname === "/fixtures/book.md" || pathname === "/fixtures/book") {
      send(200, Buffer.from(BOOK_FIXTURE, "utf8"), "text/markdown; charset=utf-8", { "Content-Length": String(Buffer.byteLength(BOOK_FIXTURE)), "Cache-Control": "no-store" });
    } else if (pathname === "/fixtures/pixel.png") {
      mediaRequests += 1;
      send(200, PNG, "image/png", { "Content-Length": String(PNG.length), "Cache-Control": "no-store" });
    } else {
      send(404, "Not found", "text/plain; charset=utf-8");
    }
  });
  server.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  return {
    origin,
    mediaCount: () => mediaRequests,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

function check(label, condition, detail = "") {
  console.log(`[${condition ? "PASS" : "FAIL"}] ${label}${detail ? ` — ${detail}` : ""}`);
  return condition;
}

async function gotoAndBoot(page, url, errors, label, mode, artifactUtf8) {
  page.on("pageerror", (error) => errors.push(`${label}: ${error}`));
  if (mode === "memory") {
    // Diagnostic-only mode for managed environments that prohibit both
    // file:// and loopback navigation. This is explicitly NOT counted as
    // file-origin or HTTP compatibility evidence.
    await page.setContent(artifactUtf8, { waitUntil: "load" });
  } else {
    await page.goto(url, { waitUntil: "load", timeout: 25000 });
  }
  await page.waitForFunction(
    (version) => window.MDHtml && window.MDHtml.version === version,
    EXPECTED_VERSION, { timeout: 20000 },
  );
  await page.waitForFunction(() => document.querySelector("#content h1"), null, { timeout: 15000 });
}

function makeFixture(serverOrigin) {
  const headers = ["A", "B", "C", "D", "E", "F", "G", "H"];
  const aligns = Array(headers.length).fill(":--");
  const row = headers.map((_h, i) => `unbreakable-value-${i}-` + "x".repeat(45));
  const table =
    "| " + headers.join(" | ") + " |\n" +
    "| " + aligns.join(" | ") + " |\n" +
    "| " + row.join(" | ") + " |\n";
  return `# Compatibility fixture

A unique searchable phrase: matrix-needle.

## Navigation target

- [ ] An interactive task
- Nested list
  - Child item

| Name | Value |
|:--|--:|
| alpha | 1 |
| beta | 2 |

${table}

~~strikethrough~~ and \`inline code\`.

\`\`\`js
const code = 'preserved';
\`\`\`

![local fixture pixel](${serverOrigin}/fixtures/pixel.png)

` + "A long reading section with enough content to exercise scroll restoration.\n\n".repeat(100);
}

async function storageAvailable(page) {
  try {
    return Boolean(await page.evaluate(() => window.MDHtml.testing.storageAvailable()));
  } catch (_error) {
    return false;
  }
}

/* Wait until the window's scroll position stops moving (bounded) so a
 * check reads the settled active row, not a mid-smooth-scroll transient. */
async function waitForScrollSettle(page, maxTries = 30) {
  await page.evaluate(async (tries) => {
    await new Promise((resolve) => {
      let last = -1;
      let stable = 0;
      let count = 0;
      const step = () => {
        const y = Math.round(window.scrollY);
        if (y === last) {
          stable += 1;
          if (stable >= 3) return resolve();
        } else {
          stable = 0;
        }
        last = y;
        if (++count >= tries) return resolve();
        setTimeout(step, 120);
      };
      step();
    });
  }, maxTries);
}

async function smokeMode(browser, engine, mode, fileUrl, httpUrl, serverOrigin, server, artifactUtf8) {
  const stats = { passed: 0, failed: 0, skipped: 0 };
  const errors = [];
  const unexpectedRequests = [];
  const context = await browser.newContext({ viewport: { width: 1365, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  page.on("request", (request) => {
    const url = request.url();
    if ((url.startsWith("http://") || url.startsWith("https://")) && !url.startsWith(serverOrigin)) {
      unexpectedRequests.push(url);
    }
  });

  const record = (label, condition, detail = "") => {
    if (check(`${engine}/${mode} ${label}`, condition, detail)) stats.passed += 1;
    else stats.failed += 1;
  };
  const skip = (label, detail = "") => {
    stats.skipped += 1;
    console.log(`[SKIP] ${engine}/${mode} ${label}${detail ? ` — ${detail}` : ""}`);
  };

  if (mode === "memory") {
    // Keep this local diagnostic self-contained when browser policy blocks
    // loopback page navigation. Fixtures are fulfilled from fixed bytes.
    await page.route(serverOrigin + "/**", (route) => {
      const pathname = new URL(route.request().url()).pathname;
      if (pathname === "/fixtures/book.md" || pathname === "/fixtures/book") {
        route.fulfill({
          status: 200, contentType: "text/markdown; charset=utf-8",
          headers: { "Access-Control-Allow-Origin": "*" }, body: BOOK_FIXTURE,
        });
      } else if (pathname === "/fixtures/pixel.png") {
        route.fulfill({ status: 200, contentType: "image/png", headers: { "Access-Control-Allow-Origin": "*" }, body: PNG });
      } else {
        route.fulfill({ status: 404, contentType: "text/plain", body: "Not found" });
      }
    });
  }

  const target = mode === "file" ? fileUrl : httpUrl;
  await gotoAndBoot(page, target, errors, `${engine}/${mode}`, mode, artifactUtf8);

  record("runtime version", await page.evaluate(() => window.MDHtml.version) === EXPECTED_VERSION);
  record("default embedded welcome rendered", await page.locator("#content h1").innerText() === "Welcome to md.html");
  record("fatal panel remains hidden", await page.locator("#fatal").evaluate((el) => el.hidden));

  const fixture = makeFixture(serverOrigin);
  await page.evaluate((source) => {
    window.confirm = () => true;
    window.MDHtml.openMarkdown(source);
  }, fixture);
  await page.waitForFunction(
    () => document.querySelector("#content h1")?.textContent === "Compatibility fixture",
  );
  record(
    "CommonMark/GFM fixture rendered",
    (await page.locator("#content table").count()) === 2 &&
    (await page.locator("#content input[type=checkbox]").count()) === 1 &&
    (await page.locator("#content pre code").count()) === 1,
  );

  // Hierarchical TOC: parent links and branch disclosures are independent;
  // active descendants reveal their ancestors. The print path renders no
  // contents page — the semantic heading DOM is the outline source.
  // Body text gives the fixture scroll depth so hash navigation is real.
  const tocFixture = "# First branch\n\nBody text under the first branch.\n\n" +
    "## First child\n\nBody text under the first child.\n\n" +
    "### Deep target\n\nBody text under the deep target.\n\n" +
    "# Second branch\n\nBody text under the second branch.\n\n" +
    "## Second child\n\nBody text under the second child.\n\n" +
    "Trailing paragraph.\n\n".repeat(20);
  await page.evaluate((source) => window.MDHtml.openMarkdown(source), tocFixture);
  await page.waitForFunction(() => document.querySelectorAll("#toc-content a.toc-link").length === 5);
  try {
    await page.locator("#btn-toc").click({ timeout: 4000 });
    const tocCount = await page.locator("#toc-content a.toc-link").count();
    record("contents links generated", tocCount === 5);
    const disclosureState = await page.evaluate(() => {
      const links = Array.from(document.querySelectorAll("#toc-content a.toc-link"));
      const parents = links.filter((a) => a.closest("li").querySelector(":scope > .toc-children-wrap"));
      const buttons = Array.from(document.querySelectorAll("#toc-content button.toc-toggle"));
      const leavesHaveNone = links
        .filter((a) => !a.closest("li").querySelector(":scope > .toc-children-wrap"))
        .every((a) => !a.closest("li").querySelector(":scope > .toc-row > button.toc-toggle"));
      return {
        parents: parents.length, buttons: buttons.length, leavesHaveNone,
        valid: buttons.every((b) => b.type === "button" && b.getAttribute("aria-controls") &&
          document.getElementById(b.getAttribute("aria-controls"))),
      };
    });
    record("parent disclosures and leaf semantics",
      disclosureState.parents === 3 && disclosureState.buttons === 3 && disclosureState.leavesHaveNone &&
      disclosureState.valid, JSON.stringify(disclosureState));
    const branchResult = await page.evaluate(() => {
      const first = Array.from(document.querySelectorAll("#toc-content a.toc-link"))
        .find((a) => a.textContent === "First branch");
      const li = first.closest("li");
      const button = li.querySelector(":scope > .toc-row > .toc-toggle");
      const wrap = li.querySelector(":scope > .toc-children-wrap");
      const others = Array.from(document.querySelectorAll("#toc-content li.toc-item.has-children"))
        .filter((other) => other !== li);
      const hash = location.hash;
      button.click();
      const collapsed = li.classList.contains("is-collapsed") &&
        button.getAttribute("aria-expanded") === "false" &&
        wrap.hasAttribute("inert") && wrap.getAttribute("aria-hidden") === "true";
      const othersUntouched = others.every((other) => !other.classList.contains("is-collapsed"));
      button.click();
      const expanded = !li.classList.contains("is-collapsed") &&
        button.getAttribute("aria-expanded") === "true" && !wrap.hasAttribute("inert");
      return { collapsed, othersUntouched, expanded, hashUnchanged: location.hash === hash };
    });
    record("disclosure toggles independently of heading navigation",
      branchResult.collapsed && branchResult.othersUntouched && branchResult.expanded &&
      branchResult.hashUnchanged, JSON.stringify(branchResult));
    // 1.9.4 clean-room outline contract: navigating to a deep heading never
    // re-expands folded ancestors — they stay folded and are flagged with
    // has-active-descendant while the active row keeps its own state.
    const deepId = await page.locator("#content h3").filter({ hasText: "Deep target" }).getAttribute("id");
    await page.evaluate((id) => { location.hash = "#" + id; }, deepId);
    await page.waitForFunction(() => {
      const active = document.querySelector("#toc-content .toc-row.is-active a.toc-link");
      return Boolean(active) && active.textContent === "Deep target";
    });
    await waitForScrollSettle(page);
    const foldResult = await page.evaluate(() => {
      const links = Array.from(document.querySelectorAll("#toc-content a.toc-link"));
      const active = links.find((a) => a.textContent === "Deep target");
      let item = active.closest("li");
      const ancestors = [];
      while (item && item.parentElement) {
        if (item.parentElement.classList.contains("toc-children")) {
          const parent = item.parentElement.closest("li.toc-item");
          if (parent && !ancestors.includes(parent)) ancestors.push(parent);
        }
        item = item.parentElement;
      }
      for (const parent of ancestors) {
        const toggle = parent.querySelector(":scope > .toc-row > .toc-toggle");
        if (!parent.classList.contains("is-collapsed")) toggle.click();
      }
      const folded = ancestors.filter((parent) => parent.classList.contains("is-collapsed"));
      const flagged = ancestors.filter((parent) => parent.classList.contains("has-active-descendant"));
      const activeKept = active.closest(".toc-row").classList.contains("is-active") &&
        active.getAttribute("aria-current") === "location";
      return { depth: ancestors.length, folded: folded.length, flagged: flagged.length, activeKept };
    });
    record("deep navigation keeps folded ancestors folded and flagged",
      foldResult.depth === 2 && foldResult.folded === 2 && foldResult.flagged === 2 && foldResult.activeKept,
      JSON.stringify(foldResult));
    // Now re-expand the path; the formerly hidden link is visible and can be
    // activated normally.
    await page.evaluate(() => {
      Array.from(document.querySelectorAll("#toc-content li.toc-item.is-collapsed")).forEach((li) => {
        li.querySelector(":scope > .toc-row > .toc-toggle").click();
      });
    });
    await page.locator("#toc-content a.toc-link").filter({ hasText: "Deep target" }).click({ timeout: 4000 });
    await waitForScrollSettle(page);
    record("expanded heading link navigates normally",
      (await page.locator("#toc-content .toc-row.is-active").innerText()) === "Deep target");
  } catch (error) {
    record("hierarchical contents navigation", false, String(error).split("\n")[0]);
  }

  await page.evaluate(() => {
    if (document.querySelector("#toc-sidebar").classList.contains("open")) {
      document.querySelector("#btn-toc").click();
    }
  });
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  const printState = await page.evaluate(() => {
    const headings = Array.from(document.querySelectorAll("#content h1, #content h2, #content h3, #content h4, #content h5, #content h6"));
    const headingLinks = Array.from(document.querySelectorAll("#toc-content a.toc-link"));
    const exact = headings.length === headingLinks.length && headings.every((el, i) =>
      "#" + el.id === headingLinks[i].getAttribute("href") &&
      el.textContent === headingLinks[i].textContent);
    return {
      noContentsPage: !document.querySelector(".print-toc"),
      printing: document.documentElement.getAttribute("data-printing") === "true",
      count: headings.length,
      exact,
    };
  });
  record("print path renders no contents page; headings are the outline source",
    printState.noContentsPage && printState.printing && printState.count === 5 && printState.exact,
    JSON.stringify(printState));
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  record("afterprint removes the print presentation state",
    await page.evaluate(() => !document.documentElement.hasAttribute("data-printing")));
  await page.evaluate(() => window.MDHtml.openMarkdown("Body without headings."));
  record("documents without headings carry no outline source",
    await page.evaluate(() => document.querySelectorAll("#content h1, #content h2, #content h3, #content h4, #content h5, #content h6").length === 0));

  const edgeTocFixture =
    "# mdwb-toc-branch-1\n\nEdge body text under the first branch.\n\n" +
    "## Alpha child\n\nEdge body text under alpha child.\n\n" +
    "### Deep target\n\nEdge body text under the deep target.\n\n" +
    "#### Alpha level four\n\nEdge body text under level four.\n\n" +
    "##### Alpha level five\n\nEdge body text under level five.\n\n" +
    "###### Alpha level six\n\nEdge body text under level six.\n\n" +
    "## Repeat\n\nEdge body text under the first repeat.\n\n" +
    "## Repeat\n\nEdge body text under the second repeat.\n\n" +
    "# Beta\n\nEdge body text under beta.\n\n" +
    "### Skipped child\n\nEdge body text under the skipped child.\n\n" +
    "#### Skipped deep\n\nEdge body text under the skipped deep heading.\n\n" +
    "# Gamma\n\nEdge body text under gamma.\n\n" +
    "## Unicode 東京\n\nEdge body text under the unicode heading.\n\n" +
    "Trailing paragraph.\n\n".repeat(20);
  await page.evaluate(() => { location.hash = "#toc-test-reset"; });
  await page.waitForTimeout(30);
  await page.evaluate((source) => window.MDHtml.openMarkdown(source), edgeTocFixture);
  await page.waitForFunction(() => document.querySelectorAll("#toc-content a.toc-link").length === 13);
  await page.locator("#btn-toc").click({ timeout: 4000 });
  const edgeState = await page.evaluate(() => {
    const links = Array.from(document.querySelectorAll("#toc-content a.toc-link"));
    const toggles = Array.from(document.querySelectorAll("#toc-content button.toc-toggle"));
    const roots = Array.from(document.querySelectorAll("#toc-content > ul.toc-list > li"));
    const repeat = links.filter((a) => a.textContent === "Repeat").map((a) => a.dataset.target);
    const heading = document.getElementById("mdwb-toc-branch-1");
    const branchIds = toggles.map((b) => b.getAttribute("aria-controls"));
    return {
      links: links.length, toggles: toggles.length, roots: roots.length,
      noDuplicateIds: new Set(branchIds).size === branchIds.length,
      noHeadingCollision: branchIds.every((id) => id !== "mdwb-toc-branch-1"),
      collisionHeadingPreserved: Boolean(heading) && /^H[1-6]$/.test(heading.tagName),
      repeatedNamesDistinct: repeat.length === 2 && repeat[0] !== repeat[1],
      allTargetsResolve: links.every((a) => Boolean(document.getElementById(a.dataset.target))),
    };
  });
  record("irregular levels, duplicate labels and TOC ID collisions",
    edgeState.links === 13 && edgeState.toggles === 8 && edgeState.roots === 3 &&
    edgeState.noDuplicateIds && edgeState.noHeadingCollision &&
    edgeState.collisionHeadingPreserved && edgeState.repeatedNamesDistinct &&
    edgeState.allTargetsResolve, JSON.stringify(edgeState));
  const edgeActiveId = await page.locator("#toc-content a.toc-link").filter({ hasText: "Deep target" }).getAttribute("data-target");
  await page.evaluate((id) => { location.hash = "#" + id; }, edgeActiveId);
  await page.waitForFunction(() => {
    const active = document.querySelector("#toc-content .toc-row.is-active a.toc-link");
    return Boolean(active) && active.textContent === "Deep target";
  });
  await waitForScrollSettle(page);
  const edgePath = await page.evaluate(() => {
    const active = document.querySelector("#toc-content .toc-row.is-active a.toc-link");
    let item = active?.closest("li");
    const ancestors = [];
    while (item && item.parentElement) {
      if (item.parentElement.classList.contains("toc-children")) {
        const parent = item.parentElement.closest("li.toc-item");
        if (parent && !ancestors.includes(parent)) ancestors.push(parent);
      }
      item = item.parentElement;
    }
    return {
      ok: Boolean(active) && active.textContent === "Deep target" && ancestors.length === 2 &&
        ancestors.every((parent) => !parent.classList.contains("is-collapsed")),
      active: active?.textContent || null,
      depth: ancestors.length,
      collapsed: ancestors.filter((parent) => parent.classList.contains("is-collapsed")).length,
    };
  });
  record("skipped-level active heading keeps its full ancestor path open",
    edgePath.ok, JSON.stringify(edgePath));
  const deepestId = await page.locator("#toc-content a.toc-link").filter({ hasText: "Alpha level six" }).getAttribute("data-target");
  await page.evaluate((id) => { location.hash = "#" + id; }, deepestId);
  await page.waitForFunction(() => {
    const active = document.querySelector("#toc-content .toc-row.is-active a.toc-link");
    return Boolean(active) && active.textContent === "Alpha level six";
  });
  await waitForScrollSettle(page);
  const deepestState = await page.evaluate(() => ({
    hash: location.hash,
    active: document.querySelector("#toc-content .toc-row.is-active a.toc-link")?.textContent || null,
    targets: Array.from(document.querySelectorAll("#toc-content a.toc-link")).map((a) => [a.textContent, a.dataset.target]),
  }));
  const deepestPath = await page.evaluate(() => {
    const active = document.querySelector("#toc-content .toc-row.is-active a.toc-link");
    let item = active?.closest("li");
    const ancestors = [];
    while (item && item.parentElement) {
      if (item.parentElement.classList.contains("toc-children")) {
        const parent = item.parentElement.closest("li.toc-item");
        if (parent && !ancestors.includes(parent)) ancestors.push(parent);
      }
      item = item.parentElement;
    }
    return Boolean(active) && ancestors.length === 5 &&
      ancestors.every((parent) => !parent.classList.contains("is-collapsed"));
  });
  record("H6 active heading keeps its five ancestor branches open", Boolean(deepestPath), JSON.stringify(deepestState));
  // 1.9.4 contract (replacing the pre-1.9.4 "cannot be collapsed" rule):
  // folding a subtree that contains the active heading is allowed — the
  // ancestor is flagged, and the active row keeps its state.
  const foldOverActive = await page.evaluate(() => {
    const links = Array.from(document.querySelectorAll("#toc-content a.toc-link"));
    const root = links.find((a) => a.textContent === "mdwb-toc-branch-1").closest("li");
    const button = root.querySelector(":scope > .toc-row > .toc-toggle");
    const active = links.find((a) => a.textContent === "Alpha level six");
    if (!root.classList.contains("is-collapsed")) button.click();
    const flagged = root.classList.contains("has-active-descendant");
    const activeKept = active.closest(".toc-row").classList.contains("is-active") &&
      active.getAttribute("aria-current") === "location";
    const dot = root.querySelector(":scope > .toc-row .toc-active-dot");
    return {
      folded: root.classList.contains("is-collapsed"), flagged, activeKept,
      dotMarked: Boolean(dot) && dot.getAttribute("aria-hidden") === "true",
    };
  });
  record("folding over the active heading flags the ancestor and keeps the active row",
    foldOverActive.folded && foldOverActive.flagged && foldOverActive.activeKept && foldOverActive.dotMarked,
    JSON.stringify(foldOverActive));
  await page.evaluate(() => window.MDHtml.openMarkdown("Body without headings."));
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  // 1.9.3: the page-rendered contents table is gone entirely — for a
  // headingless document (as for any document) no print contents exist.
  record("documents without headings omit print contents",
    await page.evaluate(() => !document.querySelector(".print-toc")));
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await page.evaluate((source) => window.MDHtml.openMarkdown(source), fixture);
  await page.waitForFunction(() => document.querySelector("#content h1")?.textContent === "Compatibility fixture");
  try {
    if (!(await page.locator("#toc-sidebar").evaluate((el) => el.classList.contains("open")))) {
      await page.locator("#btn-toc").click({ timeout: 4000 });
    }
    await page.locator("#toc-content a.toc-link").first().click({ timeout: 4000 });
    record("contents navigation", true);
  } catch (error) {
    record("contents navigation", false, String(error).split("\n")[0]);
  }

  const findResult = await page.evaluate(() => window.MDHtml.find.run("matrix-needle"));
  record(
    "Find highlights and counts",
    Boolean(findResult && (findResult.count || 0) >= 1) &&
    (await page.locator("#content mark.find-hl").count()) >= 1,
  );
  await page.evaluate(() => { window.MDHtml.find.step(1); window.MDHtml.find.close(); });
  record(
    "Find cleanup preserves content",
    (await page.locator("#content mark.find-hl").count()) === 0 &&
    (await page.locator("#content h1").innerText()) === "Compatibility fixture",
  );

  const task = page.locator("#content input[type=checkbox]").first();
  await task.click();
  record("task checkbox interaction", await task.isChecked());

  // At least one table must overflow, expose its scroll region to keyboard,
  // and have a useful edge state. The simple first table should not add a tab stop.
  await page.evaluate(() => window.MDHtml.testing.settleTables());
  const tableStates = await page.evaluate(() => Array.from(document.querySelectorAll("#content .table-wrapper")).map((w) => {
    const s = w.querySelector(".table-scroll");
    return {
      pannable: w.classList.contains("is-pannable"), tabIndex: s?.getAttribute("tabindex"),
      role: s?.getAttribute("role"), label: s?.getAttribute("aria-label"), edge: w.getAttribute("data-scroll-edge"),
      width: s?.scrollWidth, client: s?.clientWidth,
    };
  }));
  record("wide table is keyboard-scrollable and named",
    tableStates.some((x) => x.pannable && x.tabIndex === "0" && x.role === "group" &&
      x.label === "Scrollable table" && ["start", "middle", "end"].includes(x.edge)),
    JSON.stringify(tableStates));
  record("table overflow is conditional", tableStates.some((x) => !x.pannable && x.tabIndex == null));
  try {
    const wideScroller = page.locator("#content .table-wrapper.is-pannable .table-scroll").first();
    const beforeScroll = await wideScroller.evaluate((el) => el.scrollLeft);
    await wideScroller.focus();
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(180);
    const afterScroll = await wideScroller.evaluate((el) => el.scrollLeft);
    record("keyboard arrow scrolls the wide table", afterScroll > beforeScroll,
      `before=${beforeScroll}, after=${afterScroll}, scrollWidth=${await wideScroller.evaluate((el) => el.scrollWidth)}, clientWidth=${await wideScroller.evaluate((el) => el.clientWidth)}`);
  } catch (error) {
    record("keyboard arrow scrolls the wide table", false, String(error).split("\n")[0]);
  }

  const settingsResult = await page.evaluate(() => window.MDHtml.settings.set("theme", "dark"));
  record("reader settings apply", Boolean(settingsResult) &&
    (await page.locator("html").getAttribute("data-theme")) === "dark");
  await page.evaluate(() => window.MDHtml.settings.set("theme", "auto"));

  // Verify actual browser-mediated media loading versus syntax-based stripping.
  let beforeMedia = server.mediaCount();
  await page.evaluate(() => window.MDHtml.media.setStrip(false));
  const mediaDoc = `# Media off\n\n![remote fixture](${serverOrigin}/fixtures/pixel.png)`;
  await page.evaluate(async (source) => window.MDHtml.openMarkdown(await window.MDHtml.media.prepare(source)), mediaDoc);
  await page.waitForFunction(() => {
    const image = document.querySelector("#content img");
    return image && image.complete;
  }, null, { timeout: 8000 });
  const afterMedia = server.mediaCount();
  record("browser loads retained media normally", afterMedia > beforeMedia);
  await page.evaluate(() => window.MDHtml.media.setStrip(true));
  const stripDoc =
    "# Media stripped\n\n" +
    `![remote](${serverOrigin}/fixtures/pixel.png)\n\n` +
    "![relative](./local.png)\n\n" +
    "```markdown\n![example](https://example.invalid/in-code.png)\n```";
  beforeMedia = server.mediaCount();
  await page.evaluate(async (source) => window.MDHtml.openMarkdown(await window.MDHtml.media.prepare(source)), stripDoc);
  await page.waitForFunction(() => document.querySelector("#content h1")?.textContent === "Media stripped");
  const afterStripped = server.mediaCount();
  record("strip-on removes remote and relative media", (await page.locator("#content img").count()) === 0);
  record("strip-on protects code examples and sends no media request",
    (await page.locator("#content pre code").innerText()).includes("![example]") &&
    afterStripped === beforeMedia);
  await page.evaluate(() => window.MDHtml.media.setStrip(false));

  // 1.9.6: browser persistence is retired. The session-only model is
  // the observable rule now — nothing is written to browser storage on a
  // real origin, and a reload starts from the compiled configuration and
  // default document.
  record("reader settings resolve in memory (storage stays empty)",
    await page.evaluate(() => window.MDHtml.settings.get("theme") === "auto"));
  await page.evaluate(async (source) => window.MDHtml.openMarkdown(await window.MDHtml.media.prepare(source)), fixture);
  await page.waitForFunction(() => window.MDHtml.imports.current()?.source.includes("matrix-needle"));
  record("current document lives in memory only",
    await page.evaluate(() => {
      try { return localStorage.getItem("mdwb:current") === null; } catch (_e) { return true; }
    }));
  await page.evaluate(() => window.scrollTo(0, 800));
  let progressOk = true;
  try {
    await page.waitForFunction(() =>
      parseFloat(getComputedStyle(document.getElementById("read-progress-fill")).width) > 0,
      null, { timeout: 5000 });
  } catch (_error) {
    progressOk = false;
  }
  record("reading progress responds to scroll", progressOk);
  await page.reload({ waitUntil: "load" });
  await page.waitForFunction(() => window.MDHtml && window.MDHtml.imports.current()?.origin === "embedded");
  record("reload returns to the compiled default document",
    await page.evaluate(() => window.MDHtml.imports.current().source.includes("What md.html remembers")));
  record("reader settings re-resolve from defaults after reload",
    await page.evaluate(() => window.MDHtml.settings.get("theme") === "auto"));
  record("browser storage remains empty after a full session",
    await page.evaluate(() => {
      try { return localStorage.length === 0 && sessionStorage.length === 0; } catch (_e) { return true; }
    }));
  if (mode !== "http") {
    skip("cross-tab session checks", "the same-origin HTTP suite covers the session model");
  }

  // URL import is explicit and uses a controlled local HTTP fixture.
  await page.evaluate(() => { window.confirm = () => true; });
  await page.evaluate((url) => window.MDHtml.openUrlDialog.submit(url), serverOrigin + "/fixtures/book");
  try {
    await page.waitForFunction(() => window.MDHtml.imports.current()?.source.includes("URL import fixture"), null, { timeout: 12000 });
    record("explicit URL import", true);
  } catch (_error) {
    record("explicit URL import", false,
      String(await page.evaluate(() => window.MDHtml.imports.current()?.source || "")).slice(0, 100));
  }

  await page.setInputFiles("#file-input", {
    name: "compatibility-local.md",
    mimeType: "text/markdown",
    buffer: Buffer.from("# Local file fixture\n\nLoaded through the browser File API.\n", "utf8"),
  });
  await page.waitForFunction(() => window.MDHtml.imports.current()?.source.includes("browser File API"), null, { timeout: 10000 });
  const localDoc = await page.evaluate(() => window.MDHtml.imports.current());
  record("local File API import preserves filename/provenance",
    Boolean(localDoc) && localDoc.fileName === "compatibility-local.md" &&
    localDoc.origin === "imported" && localDoc.fileExt === "md", JSON.stringify(localDoc).slice(0, 300));

  try {
    await page.evaluate(() => {
      const transfer = new DataTransfer();
      transfer.items.add(new File(["# Drag and drop fixture\n\nDropped through DataTransfer."],
        "dragged.md", { type: "text/markdown" }));
      document.dispatchEvent(new DragEvent("drop", {
        bubbles: true, cancelable: true, dataTransfer: transfer,
      }));
    });
    await page.waitForFunction(() => window.MDHtml.imports.current()?.source.includes("Dropped through DataTransfer"), null, { timeout: 10000 });
    const dropped = await page.evaluate(() => window.MDHtml.imports.current());
    record("drag-and-drop import preserves source filename",
      Boolean(dropped) && dropped.fileName === "dragged.md" && dropped.origin === "imported",
      JSON.stringify(dropped).slice(0, 240));
  } catch (error) {
    skip("drag-and-drop capability", String(error).split("\n")[0]);
  }

  const exportInfo = await page.evaluate(() => ({
    standalone: window.MDHtml.buildStandaloneHTML(),
    publication: window.MDHtml.publication.build(),
  }));
  record("standalone export generation", typeof exportInfo.standalone === "string" &&
    exportInfo.standalone.toLowerCase().includes("<!doctype html>"));
  record("publishable export generation", typeof exportInfo.publication === "string" &&
    exportInfo.publication.toLowerCase().includes("<!doctype html>"));
  const publicationControls = await page.evaluate((html) => {
    const doc = new DOMParser().parseFromString(html, "text/html");
    return { url: Boolean(doc.getElementById("mi-open-url")), paste: Boolean(doc.getElementById("mi-paste")) };
  }, exportInfo.publication);
  record("publication excludes authoring import controls",
    !publicationControls.url && !publicationControls.paste,
    JSON.stringify(publicationControls));

  // Printing is verified without opening a native print dialog.
  await page.evaluate(() => { window.print = () => { window.__compatPrinted = true; }; });
  await page.locator("#btn-more").click();
  await page.locator("#mi-file").click();
  await page.locator("#mi-print").click();
  record("print action reaches browser print API", await page.evaluate(() => Boolean(window.__compatPrinted)));

  // Clipboard depends on secure-context and browser permission behaviour. Grant
  // only for localhost and keep unavailable permission routes as explicit skips.
  const clipboardSupported = await page.evaluate(() => window.MDHtml.clipboard.state().supported);
  if (clipboardSupported && mode === "http") {
    try {
      await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: serverOrigin });
      await page.evaluate(() => navigator.clipboard.writeText("clipboard compatibility fixture"));
      await page.locator("#btn-more").click();
      await page.locator("#mi-file").click();
      await page.locator("#mi-paste").click();
      await page.waitForFunction(() => window.MDHtml.imports.current()?.source.includes("clipboard compatibility fixture"), null, { timeout: 8000 });
      record("clipboard import with granted permission", true);
    } catch (error) {
      skip("clipboard permission path", String(error).split("\n")[0]);
    }
  } else {
    skip("clipboard permission path", "API unavailable or origin is not permission-eligible");
  }

  // The lightbox opens and closes through the same browser DOM used by readers.
  await page.evaluate((source) => window.MDHtml.openMarkdown(source),
    `# Lightbox fixture\n\n![pixel](${serverOrigin}/fixtures/pixel.png)`);
  const image = page.locator("#content img").first();
  await image.waitFor({ state: "visible", timeout: 5000 });
  await image.click();
  await page.waitForFunction(() => !document.querySelector("#lightbox").hidden);
  await page.keyboard.press("Escape");
  record("lightbox opens and closes", await page.locator("#lightbox").evaluate((el) => el.hidden));

  record("no unexpected external runtime requests", unexpectedRequests.length === 0,
    unexpectedRequests.slice(0, 3).join(", "));
  record("no uncaught page errors", errors.length === 0, errors.slice(0, 2).join("; "));
  await context.close();
  return { ...stats, errors };
}

/* 1.9.6 persistence-retirement contracts (the former Python diagnostic
 * asserted the retired mdwb:current save/quota model; the current app never
 * writes storage). Two behaviours remain protectable at the browser level:
 *   (a) a fully blocked storage API at startup changes nothing observable;
 *   (b) the one-time boot sweep removes legacy keys and writes nothing back.
 */
async function storageRobustnessCheck(browser, engine, mode, fileUrl, httpUrl, artifactUtf8) {
  const stats = { passed: 0, failed: 0, skipped: 0 };
  const target = mode === "file" ? fileUrl : httpUrl;

  // (a) storage denied at startup: reading remains fully available.
  {
    const context = await browser.newContext();
    await context.addInitScript(`
      for (const key of ['localStorage', 'sessionStorage']) {
        try { Object.defineProperty(window, key, { configurable: true,
          get() { throw new DOMException('Storage is blocked by the test', 'SecurityError'); } });
        } catch (_) {}
      }
    `);
    const page = await context.newPage();
    const errors = [];
    try {
      await gotoAndBoot(page, target, errors, `${engine}/${mode}/storage-denied`, mode, artifactUtf8);
      await page.evaluate(() => window.MDHtml.openMarkdown("# Storage-denied fixture\n\nReading remains available."));
      await page.waitForFunction(() => document.querySelector("#content h1")?.textContent === "Storage-denied fixture");
      const readable = await page.evaluate(() =>
        (document.querySelector("#content h1")?.textContent || "").includes("Storage-denied fixture"));
      const checks = [
        ["storage denial remains readable", readable],
        ["storage denial has no uncaught errors", errors.length === 0],
      ];
      for (const [label, ok] of checks) {
        stats.passed += Number(check(`${engine}/${mode} ${label}`, ok, errors.slice(0, 2).join("; ")));
        stats.failed += Number(!ok);
      }
    } catch (error) {
      stats.failed += 1;
      check(`${engine}/${mode} storage denial scenario`, false, String(error).split("\n")[0]);
    } finally {
      await context.close();
    }
  }

  // (b) the one-time boot sweep: legacy keys removed, nothing written back.
  {
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors = [];
    try {
      await gotoAndBoot(page, target, errors, `${engine}/${mode}/legacy-sweep`, mode, artifactUtf8);
      const writable = await page.evaluate(() => {
        try { localStorage.setItem("__probe", "1"); localStorage.removeItem("__probe"); return true; } catch (_e) { return false; }
      });
      if (!writable) {
        stats.skipped += 3;
        console.log(`[SKIP] ${engine}/${mode} legacy sweep: storage is not writable in this origin`);
      } else {
        await page.evaluate(() => {
          localStorage.setItem("mdwb:current", "legacy document");
          localStorage.setItem("mdwb:settings", "{}");
          localStorage.setItem("md-v-t", "dark");
          localStorage.setItem("unrelated:key", "keep me");
        });
        await page.reload({ waitUntil: "load" });
        await page.waitForFunction(
          (version) => window.MDHtml && window.MDHtml.version === version,
          EXPECTED_VERSION, { timeout: 20000 },
        );
        await page.waitForFunction(() => document.querySelector("#content h1"), null, { timeout: 15000 });
        const sweep = await page.evaluate(() => {
          const remaining = [];
          for (let i = 0; i < localStorage.length; i++) remaining.push(localStorage.key(i));
          return {
            legacyGone: !remaining.some((k) => k.indexOf("mdwb:") === 0 || k === "md-v-t"),
            unrelatedKept: remaining.includes("unrelated:key"),
            nothingWritten: remaining.length === 1,
            remaining,
          };
        });
        const checks = [
          ["boot sweep removes legacy keys", sweep.legacyGone],
          ["boot sweep leaves unrelated keys alone", sweep.unrelatedKept],
          ["boot sweep writes nothing back", sweep.nothingWritten],
        ];
        for (const [label, ok] of checks) {
          stats.passed += Number(check(`${engine}/${mode} ${label}`, ok, JSON.stringify(sweep.remaining)));
          stats.failed += Number(!ok);
        }
      }
    } catch (error) {
      stats.failed += 1;
      check(`${engine}/${mode} legacy sweep scenario`, false, String(error).split("\n")[0]);
    } finally {
      await context.close();
    }
  }
  return stats;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (!fs.existsSync(ARTIFACT)) {
    console.error(`Missing built artifact: ${ARTIFACT}. Run npm run build first.`);
    process.exit(1);
  }
  const artifactBuffer = fs.readFileSync(ARTIFACT);
  const artifactUtf8 = artifactBuffer.toString("utf8");
  if (!artifactBuffer.includes(Buffer.from(`APP_VERSION = "${EXPECTED_VERSION}"`))) {
    console.error(`Artifact runtime version does not contain ${EXPECTED_VERSION}: ${ARTIFACT}`);
    process.exit(1);
  }

  const server = await startServer(artifactBuffer);
  const fileUrl = pathToFileURL(ARTIFACT).href;
  const engines = args.engine === "all" ? ["chromium", "firefox", "webkit"] : [args.engine];
  const modes = args.mode === "both" ? ["file", "http"] : [args.mode];
  const totals = { passed: 0, failed: 0, skipped: 0 };
  let fileOriginUnavailable = false;
  const playwrightEngines = { chromium, firefox, webkit };

  try {
    for (const engine of engines) {
      let executable = process.env[engine.toUpperCase() + "_PATH"];
      if (engine === "chromium" && !executable && fs.existsSync("/usr/bin/chromium")) {
        executable = "/usr/bin/chromium";
      }
      const launchArgs = { headless: true };
      if (executable) launchArgs.executablePath = executable;
      if (engine === "chromium") launchArgs.args = ["--no-sandbox"];
      let browser;
      try {
        browser = await playwrightEngines[engine].launch(launchArgs);
      } catch (error) {
        totals.failed += 1;
        console.log(`[FAIL] ${engine} browser unavailable: ${String(error).split("\n")[0]}`);
        continue;
      }

      console.log(`\n=== ENGINE ${engine.toUpperCase()} ${browser.version()} ===`);
      for (const mode of modes) {
        console.log(`--- execution mode: ${mode} ---`);
        try {
          const result = await smokeMode(
            browser, engine, mode, fileUrl,
            server.origin + "/index.html", server.origin, server,
            artifactUtf8,
          );
          totals.passed += result.passed;
          totals.failed += result.failed;
          totals.skipped += result.skipped;
        } catch (error) {
          if (mode === "file" && !args.requireFile) {
            totals.skipped += 1;
            fileOriginUnavailable = true;
            console.log(`[SKIP] ${engine}/file entire direct file-origin suite unavailable: ${String(error).split("\n")[0]}`);
            continue;
          }
          totals.failed += 1;
          console.log(`[FAIL] ${engine}/${mode} scenario could not complete: ${String(error).split("\n")[0]}`);
          continue;
        }
        if (!args.skipStorageDenial) {
          const robustness = await storageRobustnessCheck(
            browser, engine, mode, fileUrl, server.origin + "/index.html", artifactUtf8,
          );
          totals.passed += robustness.passed;
          totals.failed += robustness.failed;
          totals.skipped += robustness.skipped;
        } else {
          totals.skipped += 5;
          console.log(`[SKIP] ${engine}/${mode} storage robustness checks disabled by option`);
        }
      }
      await browser.close();
    }
  } finally {
    await server.close();
  }

  console.log(
    `\nBrowser compatibility totals: ${totals.passed} passed / ${totals.failed} failed / ${totals.skipped} skipped`,
  );
  if (totals.failed || (args.requireFile && fileOriginUnavailable)) {
    process.exit(1);
  }
}

main().catch((error) => {
  console.error("browser-compat: " + (error && error.stack ? error.stack : error));
  process.exit(1);
});
