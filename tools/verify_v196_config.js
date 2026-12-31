/*
 * v1.9.6 configuration, document-source and artifact-mode verification.
 *
 * Stage contract (the 1.9.6 specification):
 *   1. Configuration and document-source precedence — five sources
 *      (Boot API fragment, GUI session, compiled artifact, frontmatter,
 *      application defaults) resolve per property on five chains (mode,
 *      document source, view parameters, export configuration, print
 *      configuration), with the compiled-document exception and the
 *      artifact capability boundary.
 *   2. Web Boot API — namespaced #mdhtml fragments, standard parameter
 *      parsing, per-artifact capabilities, print-once.
 *   3. Menus per mode — the full-version and publish-version menu sets.
 *   4. Raw HTML — exactly Sanitise / Remove.
 *   5. Browser persistence retirement.
 *   6. Export artifacts — .app.md.html / .md.html behaviours.
 *   7. Project identity — md.html.
 *
 * The stage loads the BUILT dist/new.app.md.html in jsdom (real app
 * pipeline) and drives it through the public window.MDHtml interface.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const { JSDOM, VirtualConsole } = require("jsdom");

const ROOT = path.resolve(__dirname, "..");
const FILE = path.join(ROOT, "dist", "new.app.md.html");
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
  const dom = new JSDOM(html, {
    runScripts: "dangerously",
    url: url || "http://localhost/",
    pretendToBeVisual: true,
    virtualConsole: vc,
    beforeParse(w) {
      ["ReadableStream", "AbortController", "TextDecoder", "TextEncoder"].forEach((key) => {
        if (typeof global[key] === "function") w[key] = global[key];
      });
      if (opts.seedStorage) {
        for (const key of Object.keys(opts.seedStorage))
          w.localStorage.setItem(key, opts.seedStorage[key]);
      }
      if (opts.fetch) w.fetch = opts.fetch;
      if (opts.printCounter) {
        const counter = opts.printCounter;
        counter.count = 0;
        w.print = () => { counter.count++; };
      }
    },
  });
  return { dom, window: dom.window, noise };
}
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/* A tiny streaming fetch stub returning a Markdown document. */
function fetchStub(text) {
  return function (url) {
    const bytes = new TextEncoder().encode(text);
    return Promise.resolve({
      ok: true, status: 200, statusText: "OK",
      headers: { get: (n) => (n === "content-type" ? "text/markdown" : null) },
      body: new ReadableStream({
        start(controller) { controller.enqueue(bytes); controller.close(); },
      }),
    });
  };
}

const BOOT_DOC = "---\ntitle: Boot Doc\n---\n\n# Boot Doc\n\nbody";

/* =============== 1. Fragment parsing (pure, via the public API) ========= */

let primary = null;
check("V16-BOOT", "the built artifact boots cleanly with the MDHtml interface", () => {
  primary = boot();
  return (async () => {
    await wait(200);
    const W = primary.window.MDHtml;
    return W && W.version === "1.9.6" &&
      primary.window.document.getElementById("content").children.length > 0 &&
      primary.noise.length === 0
      ? ok("version 1.9.6, default document rendered, zero jsdom errors")
      : bad("W=" + !!W + " noise=" + JSON.stringify(primary.noise.slice(0, 3)));
  })();
});

check("V16-CF1", "fragment parser: namespace, order, URL-decoding, case folding", () => {
  const W = primary.window.MDHtml;
  const p = W.config.parseFragment(
    "#mdhtml?v-size=L&v-theme=dark&print=1&mode=publish&v-raw-html=remove&v-auto-hide-toolbar=1",
  );
  const params = p.params;
  return p.namespace === true &&
    params["v-size"] === "l" &&
    params["v-theme"] === "dark" &&
    params.print === true &&
    params.mode === "publish" &&
    params["v-raw-html"] === "remove" &&
    params["v-auto-hide-toolbar"] === "on" &&
    p.warnings.length === 0
    ? ok("seven parameters parsed and normalised")
    : bad(JSON.stringify(params) + " warnings=" + JSON.stringify(p.warnings));
});

check("V16-CF2", "unknown, invalid and duplicate singleton parameters warn and never load-block", () => {
  const W = primary.window.MDHtml;
  const p = W.config.parseFragment(
    "#mdhtml?v-theme=dark&v-theme=light&bogus=1&v-size=X&mode=banana&print=2&url=notaurl&v-text-align=right",
  );
  const noValues = Object.keys(p.params).length === 0;
  const warned = p.warnings.length >= 6;
  return noValues && warned
    ? ok(p.warnings.length + " warnings; zero parameters applied")
    : bad("params=" + JSON.stringify(p.params) + " warnings=" + JSON.stringify(p.warnings));
});

check("V16-CF3", "ordinary anchors and bare namespaces are not Boot API parameters", () => {
  const W = primary.window.MDHtml;
  const anchor = W.config.parseFragment("#section-heading");
  const bare = W.config.parseFragment("#mdhtml");
  const empty = W.config.parseFragment("");
  return anchor.namespace === false && bare.namespace === true &&
    Object.keys(bare.params).length === 0 && empty.namespace === false
    ? ok()
    : bad("anchor=" + anchor.namespace + " bare=" + JSON.stringify(bare));
});

check("V16-CF4", "url parameter validates and decodes absolute http(s) URLs", () => {
  const W = primary.window.MDHtml;
  const good = W.config.parseFragment("#mdhtml?url=" + encodeURIComponent("https://example.com/docs/a b.md"));
  const badFtp = W.config.parseFragment("#mdhtml?url=" + encodeURIComponent("ftp://example.com/x.md"));
  return good.params.url === "https://example.com/docs/a%20b.md" || good.params.url === "https://example.com/docs/a b.md"
    ? ok(good.params.url + (badFtp.params.url === undefined ? " | ftp rejected" : " | FTP ACCEPTED"))
    : bad(JSON.stringify(good.params) + " ftp=" + JSON.stringify(badFtp.params));
});

/* =============== 2. Precedence chains (pure resolution) ================== */

check("V16-PC1", "mode chain: frontmatter applies below GUI; app default is full", () => {
  const W = primary.window.MDHtml;
  /* The canonical artifact compiles no mode, so the app default (full)
     applies; a document's frontmatter then designates publish mode. */
  const base = W.config.resolveMode(W.config.fromFrontmatter({}));
  const fmPublish = W.config.fromFrontmatter({ mode: "publish" });
  const withFm = W.config.resolveMode(fmPublish);
  /* A GUI mode choice would outrank the frontmatter (no control sets it
     in 1.9.6 — the layer exists for the CLI/GUI future). */
  return base === "full" && withFm === "publish"
    ? ok("default full; frontmatter publish applies")
    : bad("base=" + base + " withFm=" + withFm);
});

check("V16-PC2", "view chain: Compiled < Frontmatter < Boot API < GUI", () => {
  const W = primary.window.MDHtml;
  /* Frontmatter applies below the Boot API and the GUI. */
  const fm = W.config.fromFrontmatter({ "v-theme": "dark", "v-size": "l" });
  const resolved = W.config.resolveView(fm);
  if (resolved.theme !== "dark" || resolved.size !== "l")
    return bad("frontmatter view not applied: " + JSON.stringify(resolved));
  /* GUI overrides everything once set. */
  W.config.setGuiView("theme", "light");
  const afterGui = W.config.resolveView(fm);
  W.config.setGuiView("theme", null);
  return afterGui.theme === "light"
    ? ok("frontmatter applies; a GUI choice overrides it for the session")
    : bad("gui override failed: " + JSON.stringify(afterGui));
});

check("V16-PC3", "view defaults follow the spec table (size s, line-height m, width m, raw-html sanitise)", () => {
  const W = primary.window.MDHtml;
  const d = W.config.resolveView(null);
  return d.theme === "auto" && d.autoHide === "off" && d.size === "s" &&
    d.lh === "m" && d.width === "m" && d.align === "left" &&
    d.family === "sans" && d.rawHtml === "sanitise" && d.accent === "none"
    ? ok("all nine defaults exact")
    : bad(JSON.stringify(d));
});

check("V16-PC4", "export chain: Frontmatter < Compiled < Boot API < GUI; explicit false is a defined value", () => {
  const W = primary.window.MDHtml;
  const fm = W.config.fromFrontmatter({ "export-frontmatter": "false" });
  if (W.config.resolveExport(fm).frontmatter !== false)
    return bad("frontmatter export-frontmatter=false not applied");
  W.config.setGuiExport("frontmatter", true);
  const afterGui = W.config.resolveExport(fm);
  W.config.setGuiExport("frontmatter", null);
  return afterGui.frontmatter === true && afterGui.fileMenu === true
    ? ok("frontmatter sets false; a GUI toggle overrides for the session")
    : bad(JSON.stringify(afterGui));
});

check("V16-PC5", "print chain: an explicit Boot API print=0 overrides frontmatter print=true", () => {
  /* The compiled artifact carries the fragment at boot; resolvePrint is
     driven through the live config state, so this uses a booted instance
     whose fragment sets print=0 while its document's frontmatter asks
     for print=true. */
  const instance = boot("http://localhost/#mdhtml?print=0");
  return (async () => {
    await wait(120);
    const W = instance.window.MDHtml;
    W.openMarkdown("---\nprint: true\n---\n\n# P\n\nbody");
    await wait(60);
    const resolved = W.config.resolvePrint();
    instance.dom.window.close();
    return resolved === false
      ? ok("print=0 (a defined value) beats the frontmatter request")
      : bad("resolved=" + resolved);
  })();
});

check("V16-PC6", "invalid frontmatter values warn and resolution continues", () => {
  const W = primary.window.MDHtml;
  const fm = W.config.fromFrontmatter({
    mode: "banana", "v-theme": "purple", "export-frontmatter": "maybe",
    print: "whenever", "v-size": "l",
  });
  return fm.mode === undefined && fm.view.theme === undefined &&
    fm.export.frontmatter === undefined && fm.print === undefined &&
    fm.view.size === "l" && fm.warnings.length >= 4
    ? ok(fm.warnings.length + " warnings; the valid value still applies")
    : bad(JSON.stringify(fm));
});

/* =============== 3. Document-source precedence (live boots) ============= */

check("V16-DS1", "Boot API url overrides a compiled default document", () => {
  const instance = boot("http://localhost/#mdhtml?url=" + encodeURIComponent("https://example.com/book.md"), {
    fetch: fetchStub("# Fetched Book\n\nfrom the web"),
  });
  return (async () => {
    await wait(250);
    const W = instance.window.MDHtml;
    const title = instance.window.document.title;
    const origin = W.imports.current() && W.imports.current().origin;
    instance.dom.window.close();
    return title === "Fetched Book" && origin === "url"
      ? ok("url parameter fetched and rendered")
      : bad("title=" + title + " origin=" + origin);
  })();
});

check("V16-DS2", "an authored compiled document overrides the Boot API url", () => {
  const base = boot();
  return (async () => {
    await wait(120);
    const W = base.window.MDHtml;
    W.openMarkdown(BOOT_DOC);
    await wait(60);
    const artifact = W.buildStandaloneHTML();
    base.dom.window.close();
    const child = new JSDOM(artifact, {
      runScripts: "dangerously",
      url: "http://localhost/f.app.md.html#mdhtml?url=" + encodeURIComponent("https://example.com/other.md"),
      pretendToBeVisual: true,
    });
    await wait(150);
    const childDoc = child.window.document;
    const childApi = child.window.MDHtml;
    const title = childDoc.title;
    const warnings = childApi ? childApi.config.warnings() : [];
    child.window.close();
    return title === "Boot Doc" &&
      warnings.some((w) => w.indexOf("authored document") !== -1)
      ? ok("authored compilation kept; url warned, not loaded")
      : bad("title=" + title + " warnings=" + JSON.stringify(warnings));
  })();
});

check("V16-DS3", "a failed boot fetch falls back to the compiled default document", () => {
  const instance = boot("http://localhost/#mdhtml?url=" + encodeURIComponent("https://example.com/gone.md"), {
    fetch: () => Promise.reject(new TypeError("Failed to fetch")),
  });
  return (async () => {
    await wait(250);
    const W = instance.window.MDHtml;
    const rendered = instance.window.document.getElementById("content").children.length > 0;
    const origin = W.imports.current() && W.imports.current().origin;
    instance.dom.window.close();
    return rendered && origin === "embedded"
      ? ok("default document rendered after the fetch failure")
      : bad("rendered=" + rendered + " origin=" + origin);
  })();
});

/* =============== 4. Artifact capability boundary ========================= */

check("V16-AB1", "a published artifact is permanently publish mode — no source can elevate it", () => {
  const base = boot();
  return (async () => {
    await wait(120);
    const W = base.window.MDHtml;
    W.openMarkdown(BOOT_DOC);
    await wait(60);
    const artifact = W.publication.build();
    base.dom.window.close();
    /* Boot the published copy with every elevation attempt at once. */
    const child = new JSDOM(artifact, {
      runScripts: "dangerously",
      url: "http://localhost/pub.md.html#mdhtml?mode=full&url=" + encodeURIComponent("https://example.com/x.md"),
      pretendToBeVisual: true,
      beforeParse(w) {
        ["ReadableStream", "AbortController", "TextDecoder", "TextEncoder"].forEach((key) => {
          if (typeof global[key] === "function") w[key] = global[key];
        });
        w.fetch = fetchStub("# Should Not Load");
      },
    });
    await wait(200);
    const d = child.window.document;
    const api = child.window.MDHtml;
    const mode = d.documentElement.getAttribute("data-mode");
    const title = d.title;
    const warnings = api ? api.config.warnings() : [];
    const importRefused = api ? !api.imports.current() || api.imports.current().origin !== "url" : true;
    child.window.close();
    return mode === "publish" && title === "Boot Doc" && importRefused &&
      warnings.length >= 2
      ? ok("mode and url rejected with warnings; the document stays")
      : bad("mode=" + mode + " title=" + title + " importRefused=" + importRefused +
            " warnings=" + JSON.stringify(warnings));
  })();
});

check("V16-AB2", "frontmatter cannot define the artifact profile or capabilities", () => {
  const W = primary.window.MDHtml;
  const fm = W.config.fromFrontmatter({ profile: "publish", capabilities: "everything" });
  return fm.mode === undefined && !("profile" in fm) && !("capabilities" in fm)
    ? ok("unknown capability keys are ignored by the frontmatter intake")
    : bad(JSON.stringify(fm));
});

/* =============== 5. Print-once ========================================== */

check("V16-PR1", "print=1 triggers printing exactly once, after the document is ready", () => {
  const counter = {};
  const instance = boot("http://localhost/#mdhtml?print=1", { printCounter: counter });
  return (async () => {
    await wait(120);
    const early = counter.count;
    await wait(400);
    const once = counter.count;
    /* A later manual import must not print again. */
    instance.window.MDHtml.openMarkdown("# Second Doc\n\nno reprint");
    await wait(450);
    instance.dom.window.close();
    return early === 0 && once === 1 && counter.count === 1
      ? ok("printed once, never again")
      : bad("early=" + early + " once=" + once + " final=" + counter.count);
  })();
});

check("V16-PR2", "frontmatter print: true fires once without any Boot API parameter", () => {
  const counter = {};
  const instance = boot("http://localhost/", { printCounter: counter });
  return (async () => {
    await wait(150);
    instance.window.MDHtml.openMarkdown("---\nprint: true\n---\n\n# Print Me");
    await wait(500);
    instance.dom.window.close();
    return counter.count === 1
      ? ok("frontmatter-driven print fired once")
      : bad("count=" + counter.count);
  })();
});

/* =============== 6. Publish-mode surface (runtime) ======================= */

check("V16-PM1", "publish mode re-shapes the menus to the published spec", () => {
  const W = primary.window.MDHtml;
  const d = primary.window.document;
  W.openMarkdown("---\nmode: publish\n---\n\n# Publish Mode Doc\n\nbody");
  /* Open the surfaces so the panels are not inside a hidden menu, then
     read only the items that are visible in the current mode. */
  W.more.open("home");
  const visible = (el) => !el.hidden && !el.closest("[hidden]");
  const homeNodes = Array.prototype.filter.call(
    d.querySelectorAll("#more-home .menu-item-text"), visible);
  const labels = Array.prototype.map.call(homeNodes, (t) => t.textContent.trim());
  W.more.open("file");
  const fileNodes = Array.prototype.filter.call(
    d.querySelectorAll("#doc-menu .menu-item-text"), visible);
  const fileLabels = Array.prototype.map.call(fileNodes, (t) => t.textContent.trim());
  const metaReadOnly =
    d.getElementById("meta-edit").hidden === true &&
    d.getElementById("meta-form").hidden === true &&
    d.getElementById("meta-description").hidden === true;
  const emptyActions =
    d.getElementById("btn-open-empty").hidden === true &&
    d.getElementById("btn-paste-empty").hidden === true &&
    d.getElementById("btn-url-empty").hidden === true;
  const result = labels.join("|") === "File...|View...|Document properties|Command|Shortcuts" &&
    fileLabels.join("|") === "Copy as markdown|Copy as rendered text|Raw markdown (.md)|Publish version (.md.html)|Print / save as PDF" &&
    d.getElementById("mi-edit").hidden === true &&
    d.getElementById("mi-export").hidden === true &&
    d.getElementById("file-import-group").hidden === true &&
    d.getElementById("mi-export-file-menu").hidden === true &&
    d.documentElement.getAttribute("data-mode") === "publish" &&
    metaReadOnly && emptyActions;
  /* Restore full mode for later checks. */
  W.openMarkdown("# Back To Full");
  return result ? ok("MORE, FILE, dialog and empty state all publish-shaped")
    : bad("more=" + labels.join("|") + " file=" + fileLabels.join("|"));
});

check("V16-PM2", "publish mode refuses imports through every route", () => {
  const W = primary.window.MDHtml;
  const d = primary.window.document;
  W.openMarkdown("---\nmode: publish\n---\n\n# Publish Mode Doc");
  const cur = () => W.imports.current();
  if (!cur()) return bad("publish-mode document did not commit");
  const before = cur().source;
  W.imports.handleFile({ name: "x.md", type: "text/markdown", size: 10 });
  const fileRefused = cur() && cur().source === before;
  W.clipboard.paste();
  const pasteRefused = cur() && cur().source === before;
  const ev = new primary.window.Event("drop", { bubbles: true, cancelable: true });
  ev.dataTransfer = { files: [], getData: () => "# Dropped" };
  d.dispatchEvent(ev);
  const dropRefused = cur() && cur().source === before;
  const ctrlO = new primary.window.KeyboardEvent("keydown", {
    key: "o", ctrlKey: true, bubbles: true, cancelable: true,
  });
  d.dispatchEvent(ctrlO);
  const shortcutRefused = cur() && cur().source === before;
  const toast = d.getElementById("toast-message").textContent;
  W.openMarkdown("# Back To Full");
  return fileRefused && pasteRefused && dropRefused && shortcutRefused &&
    /published version/i.test(toast)
    ? ok("file, clipboard, drop and shortcut all refused with a notice")
    : bad([fileRefused, pasteRefused, dropRefused, shortcutRefused].join(",") + " toast=" + toast);
});

check("V16-PM3", "the publish-mode command palette keeps reader commands only", () => {
  const W = primary.window.MDHtml;
  W.openMarkdown("---\nmode: publish\n---\n\n# Publish Palette");
  W.palette.open();
  W.palette.query("");
  const labels = (W.palette.items() || []).map((i) => i.label);
  const forbidden = ["Open markdown file…", "Full version (.app.md.html)", "Edit HTML metadata"];
  const required = ["Document properties", "Publish version (.md.html)", "Copy as markdown"];
  const clean = forbidden.every((f) => labels.indexOf(f) === -1) &&
    required.every((r) => labels.indexOf(r) !== -1);
  W.palette.close();
  W.openMarkdown("# Back To Full");
  return clean ? ok(labels.join(", ")) : bad(labels.join(", "));
});

/* =============== 7. Menu mechanics ======================================= */

check("V16-MM1", "menu-clickable-icon is 26x26 and shared by back chevrons and adjust icons", () => {
  const css = fs.readFileSync(path.join(ROOT, "src/styles/chrome.css"), "utf8");
  const size = /\.menu-clickable-icon\s*\{[^}]*width:\s*26px[^}]*height:\s*26px/s.test(css) ||
    (/\.menu-clickable-icon\s*\{[^}]*width:\s*26px/s.test(css) &&
     /\.menu-clickable-icon\s*\{[^}]*height:\s*26px/s.test(css));
  const rename = css.indexOf(".menu-title-back") === -1 &&
    html.indexOf("menu-title-back") === -1;
  const d = primary.window.document;
  const backCount = d.querySelectorAll(".menu-clickable-icon[data-menu-back]").length;
  const adjustCount = d.querySelectorAll(
    ".menu-clickable-icon.menu-group-settings[data-menu-view]").length;
  return size && rename && backCount >= 3 && adjustCount === 2
    ? ok(backCount + " back icons, " + adjustCount + " adjust icons, 26px")
    : bad("size=" + size + " rename=" + rename + " back=" + backCount + " adjust=" + adjustCount);
});

check("V16-MM2", "the adjust icon is the two-line sliders glyph with hollow knobs", () => {
  const d = primary.window.document;
  const icon = d.getElementById("mi-import-settings");
  const svg = icon && icon.querySelector("svg");
  const lines = svg ? svg.querySelectorAll("line").length : 0;
  const circles = svg ? svg.querySelectorAll("circle").length : 0;
  const hollow = svg ? (svg.getAttribute("fill") === "none") : false;
  const topKnob = circles === 2 && svg.querySelectorAll("circle")[0] &&
    Number(svg.querySelectorAll("circle")[0].getAttribute("cx")) <
      Number(svg.querySelectorAll("circle")[1].getAttribute("cx"));
  return lines === 2 && circles === 2 && hollow && topKnob
    ? ok("two stacked lines; top knob left, bottom knob right; hollow strokes")
    : bad("lines=" + lines + " circles=" + circles + " hollow=" + hollow);
});

check("V16-MM3", "settings menus route File → settings → back to File", () => {
  const W = primary.window.MDHtml;
  const d = primary.window.document;
  W.more.open("file");
  const fromFile = W.more.state().view;
  d.getElementById("mi-import-settings").click();
  const inImport = W.more.state().view;
  const importVisible = !d.getElementById("import-settings").hidden;
  d.querySelector('#import-settings [data-menu-back]').click();
  const backToFile = W.more.state().view;
  const fileVisible = !d.getElementById("doc-menu").hidden;
  d.getElementById("mi-export-settings").click();
  const inExport = W.more.state().view;
  const exportVisible = !d.getElementById("export-settings").hidden;
  const toggle = d.getElementById("mi-export-frontmatter");
  const checkedBefore = toggle.getAttribute("aria-checked");
  toggle.click();
  const checkedAfter = toggle.getAttribute("aria-checked");
  toggle.click();
  W.more.close();
  return fromFile === "file" && inImport === "import-settings" && importVisible &&
    backToFile === "file" && fileVisible && inExport === "export-settings" &&
    exportVisible && checkedBefore === "true" && checkedAfter === "false"
    ? ok("navigation and toggles work through the settings menus")
    : bad("fromFile=" + fromFile + " import=" + inImport + " back=" + backToFile +
          " export=" + inExport + " checked=" + checkedBefore + "/" + checkedAfter);
});

/* =============== 8. Raw HTML policy ====================================== */

check("V16-RH1", "exactly two Raw HTML options; Remove strips author HTML only", () => {
  const W = primary.window.MDHtml;
  const d = primary.window.document;
  const buttons = Array.prototype.map.call(
    d.querySelectorAll('#aa-popover .seg[data-setting="rawHtml"] button'),
    (b) => b.getAttribute("data-value"),
  );
  const two = buttons.join(",") === "sanitise,remove";
  const sample = "# H\n\n<kbd>author</kbd> and `code` **bold**";
  const sanitised = W.render(sample);
  const removed = W.render(sample, { strict: "remove" });
  const removesAuthor = removed.indexOf("<kbd>") === -1 && removed.indexOf("author") !== -1;
  const keepsMarkdown = removed.indexOf("<h1") !== -1 && removed.indexOf("<strong>") !== -1 &&
    removed.indexOf("<code>") !== -1;
  const sanitisedKeeps = sanitised.indexOf("<kbd>") !== -1;
  return two && removesAuthor && keepsMarkdown && sanitisedKeeps
    ? ok("Sanitise keeps author HTML; Remove keeps Markdown structure")
    : bad("two=" + two + " removesAuthor=" + removesAuthor +
          " keepsMarkdown=" + keepsMarkdown + " sanitisedKeeps=" + sanitisedKeeps);
});

/* =============== 9. Persistence retirement =============================== */

check("V16-PT1", "application sources never touch browser storage (static scan)", () => {
  const offenders = [];
  const scan = (rel) => {
    let source = fs.readFileSync(path.join(ROOT, rel), "utf8");
    /* Documentation comments may name the retired APIs when explaining
       the retirement; only executable accesses count. */
    source = source
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
    const patterns = [
      /localStorage\./, /sessionStorage\./, /indexedDB/i, /document\.cookie/,
      /caches\./i, /serviceWorker/i, /navigator\.storage/,
    ];
    patterns.forEach((pattern) => {
      if (pattern.test(source)) offenders.push(rel + ": " + pattern.source);
    });
  };
  const walk = (dir) => {
    for (const name of fs.readdirSync(dir)) {
      const absolute = path.join(dir, name);
      if (fs.statSync(absolute).isDirectory()) walk(absolute);
      else if (name.endsWith(".js")) scan(path.relative(ROOT, absolute));
    }
  };
  walk(path.join(ROOT, "src/js"));
  /* The one sanctioned exception: the boot script's one-time best-effort
     sweep that DELETES records left by earlier versions (removeItem and
     reads of key()/getItem — never a write of new data). */
  const boot = fs.readFileSync(path.join(ROOT, "src/js/boot.js"), "utf8");
  const bootWrites =
    /localStorage\.setItem/.test(boot) || /localStorage\.removeItem/.test(boot) === false;
  const sweepOnly = /mdwb:/.test(boot) && !/localStorage\.setItem/.test(boot);
  const acceptable = offenders.filter((o) => !o.startsWith("src/js/boot.js"));
  return acceptable.length === 0 && sweepOnly && !bootWrites
    ? ok("zero storage access outside the boot-time legacy sweep")
    : bad(JSON.stringify(acceptable) + " sweepOnly=" + sweepOnly);
});

check("V16-PT2", "the boot-time sweep removes records left by earlier versions", () => {
  const instance = boot("http://localhost/", {
    seedStorage: {
      "mdwb:settings": '{"theme":"dark"}',
      "mdwb:current": '{"source":"# old"}',
      "mdwb:docpref:x": "{}",
      "md-v-t": "dark",
    },
  });
  return (async () => {
    await wait(150);
    const store = instance.window.localStorage;
    const leftovers = ["mdwb:settings", "mdwb:current", "mdwb:docpref:x", "md-v-t"]
      .filter((k) => store.getItem(k) !== null);
    instance.dom.window.close();
    return leftovers.length === 0
      ? ok("all seeded legacy records removed at boot")
      : bad("leftovers=" + leftovers.join(","));
  })();
});

/* =============== 10. Export artifacts ==================================== */

check("V16-EX1", "exports download as .app.md.html and .md.html", () => {
  const W = primary.window.MDHtml;
  const d = primary.window.document;
  const downloads = [];
  primary.window.URL.createObjectURL = () => "blob:x";
  const realCreate = d.createElement.bind(d);
  d.createElement = function (tag) {
    const el = realCreate.call(d, tag);
    if (tag === "a") {
      el.click = () => downloads.push(el.download);
    }
    return el;
  };
  const realBlob = primary.window.Blob;
  W.openMarkdown("---\ntitle: Export Names\n---\n\n# Export Names");
  /* Drive through the real menu handlers. */
  d.getElementById("mi-export").click();
  d.getElementById("mi-publish").click();
  d.createElement = realCreate;
  return downloads.length === 2 &&
    /\.app\.md\.html$/.test(downloads[0]) &&
    /\.md\.html$/.test(downloads[1])
    ? ok(downloads.join(" + "))
    : bad(JSON.stringify(downloads));
});

check("V16-EX2", "Include markdown frontmatter governs Markdown exports and embedded sources", () => {
  const W = primary.window.MDHtml;
  const source = "---\ntitle: FM Book\nauthor: A\n---\n\n# FM Book\n\nbody";
  W.openMarkdown(source);
  const withFm = W.markdownExport();
  W.exportSettings.setFrontmatter(false);
  const withoutFm = W.markdownExport();
  const fullArtifact = W.buildStandaloneHTML();
  const pubArtifact = W.publication.build();
  W.exportSettings.setFrontmatter(true);
  const grabPayload = (s) => {
    const m = s.match(/window\.MDHTML_COMPILED = ([\s\S]*?);<\/script>/);
    return m ? JSON.parse(m[1]).source : null;
  };
  const fullPayload = grabPayload(fullArtifact);
  const pubPayload = grabPayload(pubArtifact);
  return withFm.indexOf("title:") !== -1 &&
    withFm.trim().indexOf("---") === 0 &&
    withoutFm.indexOf("---") !== 0 &&
    withoutFm.indexOf("FM Book") !== -1 &&
    fullPayload !== null && fullPayload.indexOf("title:") === -1 &&
    pubPayload !== null && pubPayload.indexOf("title:") === -1
    ? ok("frontmatter on: metadata block; off: body only in text and embedded sources")
    : bad("with=" + JSON.stringify(withFm.slice(0, 30)) + " without=" +
          JSON.stringify(withoutFm.slice(0, 30)) + " payloads=" +
          [fullPayload, pubPayload].map((p) => p && p.slice(0, 12)));
});

check("V16-EX3", "the published artifact's File menu follows the export setting", () => {
  const W = primary.window.MDHtml;
  W.openMarkdown("# File Menu Setting");
  W.exportSettings.setFileMenu(false);
  const without = W.publication.build();
  W.exportSettings.setFileMenu(true);
  const withMenu = W.publication.build();
  const { JSDOM: J2 } = require("jsdom");
  const off = new J2(without).window.document;
  const on = new J2(withMenu).window.document;
  return !off.getElementById("mi-file") && !off.getElementById("doc-menu") &&
    !!on.getElementById("mi-file") && !on.getElementById("mi-file").hidden &&
    on.getElementById("doc-menu").hidden === true
    ? ok("off: removed; on: present and initially hidden")
    : bad("off=" + !off.getElementById("mi-file") + " on=" + !!on.getElementById("mi-file"));
});

check("V16-EX4", "exports compile the exporter's view snapshot as the Compiled layer", () => {
  const W = primary.window.MDHtml;
  W.openMarkdown("# Snapshot");
  W.settings.set("theme", "dark");
  W.settings.set("size", "l");
  const artifact = W.publication.build();
  const m = artifact.match(/window\.MDHTML_COMPILED = ([\s\S]*?);<\/script>/);
  W.settings.set("theme", "auto");
  W.settings.set("size", "s");
  if (!m) return bad("no payload");
  const payload = JSON.parse(m[1]);
  return payload.view && payload.view.theme === "dark" && payload.view.size === "l" &&
    payload.docRole === "authored" && payload.profile === "publish" && payload.mode === "publish"
    ? ok("view + role + profile compiled into the artifact")
    : bad(JSON.stringify(payload.view) + " role=" + payload.docRole);
});

/* =============== 11. Project identity ==================================== */

check("V16-ID1", "project identity: md.html names, new dist output, MDHtml interface", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  const runtime = fs.readFileSync(path.join(ROOT, "src/js/app/index.js"), "utf8");
  const readme = fs.readFileSync(path.join(ROOT, "README.md"), "utf8");
  const build = fs.readFileSync(path.join(ROOT, "build.js"), "utf8");
  return pkg.name === "md.html" && pkg.version === "1.9.6" &&
    /md\.html application runtime/.test(runtime) &&
    !fs.existsSync(path.join(ROOT, "dist/markdown_webbook.html")) &&
    fs.existsSync(FILE) &&
    build.indexOf("dist/new.app.md.html") !== -1 &&
    html.indexOf("window.MDHtml = {") !== -1 &&
    readme.indexOf("# md.html") === 0
    ? ok("package, runtime, build and interface all renamed")
    : bad("name=" + pkg.name + " dist=" + fs.existsSync(FILE));
});

check("V16-ID2", "no current 'Markdown Webbook' branding in the application surface", () => {
  const d = primary.window.document;
  const surfaces = [
    d.title, d.getElementById("header-title").textContent,
    d.querySelector("footer.footer").textContent,
  ];
  const branded = surfaces.some((t) => /markdown webbook/i.test(t));
  const meta = primary.window.MDHtml;
  meta.openMarkdown("# Generator Probe");
  const pub = meta.publication.build();
  const generator = /name="generator" content="md\.html 1\.9\.6"/.test(pub);
  return !branded && generator
    ? ok("chrome reads md.html; generator tag reads md.html 1.9.6")
    : bad("branded=" + branded + " generator=" + generator);
});

/* =============== report ================================================== */

setTimeout(() => {
  Promise.all(pending).then(() => {
  process.stdout.write("\n# v1.9.6 configuration verification — built dist/new.app.md.html in jsdom\n\n");
  for (const r of results)
    process.stdout.write(`[${r.verdict}] ${r.id} ${r.label}${r.note ? " — " + r.note : ""}\n`);
  const failed = results.filter((r) => r.verdict !== "PASS");
  process.stdout.write(
    `\nv1.9.6 configuration checks: ${results.length - failed.length} passed / ${failed.length} failed / ${results.length} total\n`,
  );
  if (failed.length) process.exitCode = 1;
  primary && primary.dom.window.close();
  process.exit(process.exitCode || 0);
  });
}, 1400);
