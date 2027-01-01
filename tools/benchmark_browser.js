#!/usr/bin/env node
"use strict";

/* Browser-side Find benchmark — the consolidated successor of the former
 * benchmark_v188_browser.py / benchmark_v189_browser.py (retired with the
 * v1.9.7 language-profile slimming; their recorded results remain in
 * docs/DEVELOPMENT.md as historical data).
 *
 * Measures real Chromium Find query/cleanup performance on 100 KB–1 MB
 * documents with many short text nodes (bold + linked fragments), the shape
 * that stress-tests the walker. It attempts file:// first; where a managed
 * Chromium blocks that scheme, it evaluates the exact built artifact through
 * set_content. The fallback measures the application code and DOM but does
 * not certify file://.
 *
 * Usage: node tools/benchmark_browser.js
 * (Chromium comes from the npm Playwright package: npx playwright install chromium)
 */
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const ROOT = path.resolve(__dirname, "..");
const ARTIFACT = path.join(ROOT, "dist", "index.html");

// A tiny in-memory localStorage shim keeps the fallback page deterministic
// in managed environments (persistence is retired; nothing should touch it).
const BOOTSTRAP = `<script>(() => {
const d = Object.create(null);
const s = {get length(){return Object.keys(d).length;}, key(i){return Object.keys(d)[i] ?? null;},
getItem(k){return Object.prototype.hasOwnProperty.call(d,k) ? d[k] : null;},
setItem(k,v){d[String(k)] = String(v);}, removeItem(k){delete d[String(k)];}};
Object.defineProperty(window, 'localStorage', {configurable:true, value:s});
window.confirm = () => true;
})();</script>`;

async function main() {
  if (!fs.existsSync(ARTIFACT)) {
    console.error(`Build the canonical artifact first: ${ARTIFACT}`);
    process.exit(1);
  }
  const html = fs.readFileSync(ARTIFACT, "utf8");

  const launch = { headless: true };
  const executable = process.env.CHROMIUM_PATH ||
    (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : null);
  if (executable) launch.executablePath = executable;
  else launch.args = ["--no-sandbox"];

  const browser = await chromium.launch(launch);
  let page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
  let fileOk = true;
  try {
    await page.goto("file://" + ARTIFACT, { waitUntil: "load", timeout: 8000 });
  } catch (error) {
    fileOk = false;
    console.log("file:// unavailable: " + String(error).split("\n")[0]);
    await page.close();
    page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
    await page.setContent(html.replace("<head>", "<head>" + BOOTSTRAP, 1), { waitUntil: "domcontentloaded" });
  }
  await page.waitForFunction("() => window.MDHtml && !!window.MDHtml.version", null, { timeout: 20000 });
  console.log("Browser: " + (await page.evaluate("navigator.userAgent")));
  console.log("App version: " + (await page.evaluate("MDHtml.version")));
  console.log("file:// execution: " + (fileOk ? "yes" : "blocked; benchmarked exact artifact via set_content"));

  const results = await page.evaluate(() => {
    const sizes = [100 * 1024, 500 * 1024, 1024 * 1024];
    const unit = "Paragraph **needle emphasis** and [linked needle](https://example.test/ref) with a short phrase.\n\n";
    const enc = new TextEncoder();
    const rows = [];
    for (const target of sizes) {
      let source = "";
      while (enc.encode(source).length < target) source += unit;
      const bytes = enc.encode(source).length;
      window.MDHtml.openMarkdown(source);
      const times = [];
      let marks = 0;
      for (let i = 0; i < 4; i++) {
        const start = performance.now();
        const result = window.MDHtml.find.run("needle");
        times.push(performance.now() - start);
        marks = result.count;
      }
      window.MDHtml.find.close();
      times.sort((a, b) => a - b);
      rows.push({
        bytes, medianMs: +((times[1] + times[2]) / 2).toFixed(2), marks,
        remainingMarks: document.querySelectorAll("#content mark.find-hl").length,
      });
    }
    return rows;
  });

  console.log("source bytes | median Find.run ms (4 samples) | matches in final query | marks after close");
  for (const row of results) {
    console.log(`${row.bytes} | ${row.medianMs.toFixed(2)} | ${row.marks} | ${row.remainingMarks}`);
  }
  console.log("\nMethod: median of the middle two of four repeated Find.run('needle') calls after rendering each document.");
  console.log("Scope: DOM scan + prior-mark cleanup + mark insertion; parsing/rendering excluded. The 2,000-match cap applies.");
  await browser.close();
}

main().catch((error) => {
  console.error("benchmark-browser: " + (error && error.message ? error.message : error));
  process.exit(1);
});
