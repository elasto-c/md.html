/*
 * v1.9.7 default-document parity, export naming and organisation verification.
 *
 * Stage contract (the v1.9.7 specification — docs/spec/v1.9.7.md):
 *   1. The canonical build is dist/index.html (the build rename).
 *   2. Default-document export names — new.app.md.html / new.md.html —
 *      while every other document keeps title-slug naming.
 *   3. Frontmatter parity for the default document — its block parses,
 *      joins the chains, never renders as body text, and the
 *      Include-markdown-frontmatter export setting governs its exports.
 *   4. The repository organisation — docs/reports, docs/api, docs/spec,
 *      AGENTS.md, llms.txt, the satellite scaffolds, tests/golden.
 *
 * The stage loads the BUILT dist/index.html in jsdom (the real app
 * pipeline) and drives it through the public window.MDHtml interface.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const { JSDOM, VirtualConsole } = require("jsdom");

const ROOT = path.resolve(__dirname, "..");
const FILE = path.join(ROOT, "dist", "index.html");
const html = fs.readFileSync(FILE, "utf8");
const results = [];
const pending = [];
let chain = Promise.resolve();

function check(id, label, fn) {
  const entry = { id, label, verdict: "CRASH", note: "pending" };
  results.push(entry);
  chain = chain.then(() => {
    const run = () => {
      const r = fn();
      return r && typeof r.then === "function" ? r : Promise.resolve(r);
    };
    return run()
      .then((r) => {
        entry.verdict = r && r.ok ? "PASS" : "FAIL";
        entry.note = (r && r.note) || "";
      })
      .catch((e) => {
        entry.verdict = "CRASH";
        entry.note = e.message;
      });
  });
  pending.push(chain);
}
const ok = (note) => ({ ok: true, note });
const bad = (note) => ({ ok: false, note });

function boot(url, options) {
  const opts = options || {};
  const noise = [];
  const vc = new VirtualConsole();
  vc.on("jsdomError", (e) => {
    const message = String((e && e.message) || e);
    if (/not implemented/i.test(message)) return;
    noise.push(message);
  });
  const dom = new JSDOM(opts.html || html, {
    runScripts: "dangerously",
    url: url || "http://localhost/",
    pretendToBeVisual: true,
    virtualConsole: vc,
    beforeParse(w) {
      ["ReadableStream", "AbortController", "TextDecoder", "TextEncoder"].forEach((key) => {
        if (typeof global[key] === "function") w[key] = global[key];
      });
      if (opts.fetch) w.fetch = opts.fetch;
    },
  });
  return { dom, window: dom.window, noise };
}
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function payloadSource(artifact) {
  const m = /window\.MDHTML_COMPILED = ([\s\S]*?);\s*<\/script>/.exec(artifact);
  return m ? JSON.parse(m[1]).source : null;
}

function interceptDownloads(window) {
  const d = window.document;
  const downloads = [];
  window.URL.createObjectURL = () => "blob:x";
  const realCreate = d.createElement.bind(d);
  d.createElement = function (tag) {
    const el = realCreate.call(d, tag);
    if (tag === "a") el.click = () => downloads.push(el.download);
    return el;
  };
  return {
    downloads,
    restore() { d.createElement = realCreate; },
  };
}

/* =============== 1. Boot and the default document ======================== */

let primary = null;
check("V17-BOOT", "the built dist/index.html boots with the MDHtml interface", () => {
  primary = boot("https://mdhtml.online/");
  return (async () => {
    await wait(200);
    const W = primary.window.MDHtml;
    return W && W.version === "1.9.7" &&
      primary.window.document.getElementById("content").children.length > 0 &&
      primary.noise.length === 0
      ? ok("version 1.9.7, default document rendered, zero jsdom errors")
      : bad("W=" + !!W + " noise=" + JSON.stringify(primary.noise.slice(0, 3)));
  })();
});

check("V17-FM1", "the default document's frontmatter parses and joins the metadata chain", () => {
  const W = primary.window.MDHtml;
  const cur = W.imports.current();
  const split = W.splitFrontmatter(cur.source);
  const d = primary.window.document;
  return split.hasFrontmatter === true &&
    split.meta.title === "Welcome to md.html" &&
    split.meta.author === "md.html" &&
    split.meta.lang === "en" &&
    d.title === "Welcome to md.html" &&
    d.documentElement.lang === "en" &&
    cur.origin === "embedded"
    ? ok("title/author/lang parsed; document title and lang applied")
    : bad("has=" + split.hasFrontmatter + " meta=" + JSON.stringify(split.meta) +
          " title=" + d.title + " lang=" + d.documentElement.lang);
});

check("V17-FM2", "the rendered default document never shows its own frontmatter as body text", () => {
  const content = primary.window.document.getElementById("content");
  const text = content ? content.textContent : "";
  return !/^title: Welcome to md\.html/.test(text.trim()) &&
    text.indexOf("lang: en") === -1 &&
    text.trim().indexOf("Welcome to md.html") === 0
    ? ok("body begins with the document heading")
    : bad(JSON.stringify(text.trim().slice(0, 60)));
});

check("V17-FM3", "Include markdown frontmatter governs the default document's exports", () => {
  const W = primary.window.MDHtml;
  W.exportSettings.setFrontmatter(true);
  const onStandalone = String(payloadSource(W.buildStandaloneHTML()));
  const onMarkdown = W.markdownExport();
  W.exportSettings.setFrontmatter(false);
  const offStandalone = String(payloadSource(W.buildStandaloneHTML()));
  const offPublication = String(payloadSource(W.publication.build()));
  const offMarkdown = W.markdownExport();
  W.exportSettings.setFrontmatter(true);
  const bodyOnly = (s) => !s.startsWith("---") && s.indexOf("lang: en") === -1;
  return onStandalone.startsWith("---") &&
    onStandalone.indexOf("title: Welcome to md.html") !== -1 &&
    onMarkdown.startsWith("---") &&
    onMarkdown.indexOf('title: "Welcome to md.html"') !== -1 &&
    bodyOnly(offStandalone) &&
    bodyOnly(offPublication) &&
    bodyOnly(offMarkdown)
    ? ok("on: block retained in text and both HTML exports; off: body only everywhere")
    : bad("on=" + JSON.stringify(onStandalone.slice(0, 24)) + " off=" +
          JSON.stringify(offStandalone.slice(0, 24)));
});

/* =============== 2. Export naming ======================================== */

check("V17-EX1", "the default document exports as new.app.md.html and new.md.html", () => {
  const d = primary.window.document;
  const dl = interceptDownloads(primary.window);
  d.getElementById("mi-export").click();
  d.getElementById("mi-publish").click();
  dl.restore();
  return dl.downloads.length === 2 &&
    dl.downloads[0] === "new.app.md.html" &&
    dl.downloads[1] === "new.md.html"
    ? ok(dl.downloads.join(" + "))
    : bad(JSON.stringify(dl.downloads));
});

check("V17-EX2", "an ordinary document keeps title-slug export names", () => {
  const W = primary.window.MDHtml;
  const d = primary.window.document;
  W.openMarkdown("---\ntitle: Ordinary Book\n---\n\n# Ordinary Book");
  const dl = interceptDownloads(primary.window);
  d.getElementById("mi-export").click();
  d.getElementById("mi-publish").click();
  dl.restore();
  return dl.downloads[0] === "ordinary-book.app.md.html" &&
    dl.downloads[1] === "ordinary-book.md.html"
    ? ok(dl.downloads.join(" + "))
    : bad(JSON.stringify(dl.downloads));
});

check("V17-EX3", "an authored compilation keeps title-slug names (the compiled-document exception)", () => {
  const W = primary.window.MDHtml;
  W.openMarkdown("---\ntitle: Authored Book\n---\n\n# Authored Book");
  const authored = W.buildStandaloneHTML();
  const instance = boot("https://example.com/authored.app.md.html", { html: authored });
  return (async () => {
    await wait(200);
    const W2 = instance.window.MDHtml;
    if (!W2) return bad("authored artifact failed to boot");
    const plan = W2.config.documentPlan();
    const d2 = instance.window.document;
    const dl = interceptDownloads(instance.window);
    d2.getElementById("mi-export").click();
    d2.getElementById("mi-publish").click();
    dl.restore();
    instance.dom.window.close();
    return plan.kind === "compiled" && plan.role === "authored" &&
      dl.downloads[0] === "authored-book.app.md.html" &&
      dl.downloads[1] === "authored-book.md.html"
      ? ok("role=authored · " + dl.downloads.join(" + "))
      : bad("plan=" + JSON.stringify(plan) + " names=" + JSON.stringify(dl.downloads));
  })();
});

check("V17-EX4", "a failed boot-url fetch falls back to the default document and its export names", () => {
  const failingFetch = function () {
    return Promise.resolve({
      ok: false, status: 404, statusText: "Not Found",
      headers: { get: () => "text/markdown" },
      body: new ReadableStream({
        start(controller) { controller.close(); },
      }),
    });
  };
  const instance = boot("https://mdhtml.online/#mdhtml?url=" +
    encodeURIComponent("https://example.com/missing.md"), { fetch: failingFetch });
  return (async () => {
    await wait(250);
    const W = instance.window.MDHtml;
    const cur = W.imports.current();
    const d2 = instance.window.document;
    const dl = interceptDownloads(instance.window);
    d2.getElementById("mi-export").click();
    d2.getElementById("mi-publish").click();
    dl.restore();
    instance.dom.window.close();
    return cur.origin === "embedded" &&
      dl.downloads[0] === "new.app.md.html" &&
      dl.downloads[1] === "new.md.html"
      ? ok("fallback loaded · " + dl.downloads.join(" + "))
      : bad("origin=" + cur.origin + " names=" + JSON.stringify(dl.downloads));
  })();
});

/* =============== 3. Build rename ========================================= */

check("V17-B1", "the build writes dist/index.html and the dist retirement is complete", () => {
  const build = fs.readFileSync(path.join(ROOT, "build.js"), "utf8");
  const ci = fs.readFileSync(path.join(ROOT, ".github/workflows/ci.yml"), "utf8");
  const packager = fs.readFileSync(path.join(ROOT, "tools/package_release.js"), "utf8");
  const gitignore = fs.readFileSync(path.join(ROOT, ".gitignore"), "utf8");
  return build.indexOf('DEFAULT_OUTPUT = "dist/index.html"') !== -1 &&
    fs.existsSync(path.join(ROOT, "dist", "index.html")) &&
    !fs.existsSync(path.join(ROOT, "dist", "new.app.md.html")) &&
    ci.indexOf("dist/index.html") !== -1 &&
    packager.indexOf('`md.html-v${version}.index.html`') !== -1 &&
    /^dist\/\*$/m.test(gitignore) &&
    /^!dist\/index\.html$/m.test(gitignore)
    ? ok("build, CI, packager and .gitignore all target dist/index.html")
    : bad("build/package/ci/gitignore pin mismatch");
});

check("V17-B2", "the built artifact carries the current version and designation", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  return pkg.version === "1.9.7" &&
    html.indexOf('APP_VERSION = "1.9.7"') !== -1 &&
    html.indexOf('window.MDHTML_COMPILED = { "v": 1, "profile": "app", "docRole": "default" }') !== -1
    ? ok("package, runtime and compiled designation agree at 1.9.7")
    : bad("pkg=" + pkg.version);
});

/* =============== 4. Organisation ========================================= */

check("V17-O1", "the reports live under docs/reports and none remain at the root", () => {
  const rootReports = fs.readdirSync(ROOT)
    .filter((name) => /-report\.md$/i.test(name));
  const reports = fs.readdirSync(path.join(ROOT, "docs", "reports"));
  return rootReports.length === 0 &&
    reports.indexOf("md.html-v1.9.6-implementation-report.md") !== -1 &&
    reports.indexOf("markdown-webbook-v1.9.2-verification-report.md") !== -1 &&
    reports.length >= 12
    ? ok(reports.length + " reports in docs/reports; root clean")
    : bad("root=" + JSON.stringify(rootReports) + " count=" + reports.length);
});

check("V17-O2", "the docs tree carries the api references, the spec and the guides", () => {
  const need = [
    "docs/api/boot-api.md", "docs/api/config-precedence.md", "docs/api/cli.md",
    "docs/spec/v1.9.7.md", "docs/USER_GUIDE.md", "docs/ARCHITECTURE.md",
    "docs/DEVELOPMENT.md",
  ];
  const missing = need.filter((rel) => !fs.existsSync(path.join(ROOT, rel)));
  return missing.length === 0
    ? ok("api/, spec/ and the guides all present")
    : bad("missing: " + missing.join(", "));
});

check("V17-O3", "the AI-agent surface exists: AGENTS.md, llms.txt, skills, scaffolds, fixtures", () => {
  const need = [
    "AGENTS.md",
    "worker/public/llms.txt", "worker/public/robots.txt", "worker/public/favicon.ico",
    "worker/wrangler.toml", "worker/src/index.js",
    "cli/go.mod", "cli/cmd/mdhtml/main.go", "cli/scripts/build-all.sh",
    "mcp/package.json", "mcp/tsconfig.json", "mcp/src/index.ts",
    "skills/mdhtml-author/SKILL.md", "skills/mdhtml-author/references/authoring.md",
    "skills/mdhtml-author/references/compiling.md",
    "tests/golden/README.md", "tests/golden/clean.md", "tests/golden/frontmatter-config.md",
    "tests/golden/containment-nasty.md", "tests/golden/default-document.md",
    "tools/assemble_site.js",
  ];
  const missing = need.filter((rel) => !fs.existsSync(path.join(ROOT, rel)));
  return missing.length === 0
    ? ok("all " + need.length + " scaffolding files present")
    : bad("missing: " + missing.join(", "));
});

check("V17-O4", "AGENTS.md and llms.txt carry the standing contracts", () => {
  const agents = fs.readFileSync(path.join(ROOT, "AGENTS.md"), "utf8");
  const llms = fs.readFileSync(path.join(ROOT, "worker", "public", "llms.txt"), "utf8");
  const robots = fs.readFileSync(path.join(ROOT, "worker", "public", "robots.txt"), "utf8");
  return agents.indexOf("dist/index.html") !== -1 &&
    agents.indexOf("precedence") !== -1 &&
    agents.indexOf("docs/reports/") !== -1 &&
    agents.indexOf("--draft") !== -1 &&
    llms.indexOf("https://mdhtml.online/docs/USER_GUIDE.md") !== -1 &&
    llms.indexOf("https://mdhtml.online/skills/mdhtml-author/SKILL.md") !== -1 &&
    /User-agent: \*/.test(robots) && /Allow: \//.test(robots)
    ? ok("agent manual, machine index and robots aligned")
    : bad("AGENTS/llms/robots pin mismatch");
});

check("V17-O5", "the golden default-document fixture stays in sync with the source", () => {
  const src = fs.readFileSync(path.join(ROOT, "src", "content", "default-document.md"));
  const fixture = fs.readFileSync(path.join(ROOT, "tests", "golden", "default-document.md"));
  return src.equals(fixture)
    ? ok("tests/golden/default-document.md is byte-identical to the source")
    : bad("fixture drift — refresh the copy (the fixture documents the render new path)");
});

check("V17-D1", "the documentation describes the v1.9.7 behaviour and the registered domain", () => {
  const readme = fs.readFileSync(path.join(ROOT, "README.md"), "utf8");
  const guide = fs.readFileSync(path.join(ROOT, "docs", "USER_GUIDE.md"), "utf8");
  const sample = fs.readFileSync(path.join(ROOT, "src", "content", "default-document.md"), "utf8");
  const changelog = fs.readFileSync(path.join(ROOT, "CHANGELOG.md"), "utf8");
  return readme.indexOf("**Current version: 1.9.7**") !== -1 &&
    /mdhtml\.online/.test(readme) &&
    !/has not been purchased/i.test(readme) &&
    /registered/i.test(readme) &&
    guide.indexOf("new.app.md.html") !== -1 &&
    guide.indexOf("new.md.html") !== -1 &&
    guide.indexOf("api/config-precedence.md") !== -1 &&
    sample.indexOf("new.app.md.html") !== -1 &&
    sample.indexOf("new.md.html") !== -1 &&
    sample.indexOf("exactly as it does any other document") !== -1 &&
    changelog.indexOf("| 1.9.7 |") !== -1
    ? ok("README, guide, manual and changelog aligned")
    : bad("documentation pin mismatch");
});

/* =============== report ================================================== */

setTimeout(() => {
  Promise.all(pending).then(() => {
    process.stdout.write("\n# v1.9.7 verification — built dist/index.html in jsdom\n\n");
    for (const r of results)
      process.stdout.write(`[${r.verdict}] ${r.id} ${r.label}${r.note ? " — " + r.note : ""}\n`);
    const failed = results.filter((r) => r.verdict !== "PASS");
    process.stdout.write(
      `\nv1.9.7 checks: ${results.length - failed.length} passed / ${failed.length} failed / ${results.length} total\n`,
    );
    if (failed.length) process.exitCode = 1;
    if (primary) primary.dom.window.close();
  });
}, 600);
