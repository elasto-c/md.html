#!/usr/bin/env node
"use strict";

/* Optional Chromium interaction/viewport smoke test for md.html.
 *
 * Node Playwright consolidation of the former smoke_v193.py (the maintained
 * v1.9.3-era suite, extended through 1.9.6) plus the still-unique visual
 * form-surface checks carried over from smoke_v192_forms.py — both retired
 * with the v1.9.7 language-profile slimming.
 *
 * This diagnostic exercises the canonical built HTML as a real file://
 * document (a real origin; a storage probe confirms the stores stay empty).
 * It is not a substitute for `npm run verify` and does not claim to validate
 * cross-engine compatibility — use tools/browser_compat.js for that.
 *
 * Usage: node tools/browser_smoke.js
 * (Chromium comes from the npm Playwright package: npx playwright install chromium)
 */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const zlib = require("node:zlib");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

const ROOT = path.resolve(__dirname, "..");
const ARTIFACT = path.join(ROOT, "dist", "index.html");
if (!fs.existsSync(ARTIFACT)) {
  console.error(`Build the canonical artifact first: ${ARTIFACT}`);
  process.exit(1);
}

const results = [];
function record(name, passed, detail = "") {
  results.push([name, Boolean(passed)]);
  console.log(`${passed ? "PASS" : "FAIL"} ${name}${detail ? " " + detail : ""}`);
}

/* Minimal PDF /Title extraction (latin1 byte scan — no external parser;
 * the former Python suite pulled in pypdf for this one string). */
function pdfTitle(buffer) {
  const text = buffer.toString("latin1");
  const match = /\/Title\s*\(([^)]*)\)/.exec(text);
  return match ? match[1] : null;
}

/* A real PNG of the requested size, generated the way the Python suite did
 * (raw scanlines, zlib IDAT, crc32 chunks). */
function makePng(width, height) {
  const chunk = (tag, data) => {
    const body = Buffer.concat([Buffer.from(tag, "latin1"), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length, 0);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(zlib.crc32(body) >>> 0, 0);
    return Buffer.concat([length, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 0; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.concat(Array.from({ length: height }, () =>
    Buffer.concat([Buffer.from([0]), Buffer.alloc(width, 0x40)])));
  return "data:image/png;base64," + Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]).toString("base64");
}

async function main() {
  const launch = { headless: true, args: ["--no-sandbox"] };
  const executable = process.env.MD_HTML_CHROMIUM ||
    process.env.MARKDOWN_WEBBOOK_CHROMIUM || null;
  if (executable) {
    launch.executablePath = executable;
    launch.args = [];
  }
  let browser;
  try {
    browser = await chromium.launch(launch);
  } catch (error) {
    console.error(
      "Chromium is unavailable. Install it with `npx playwright install chromium` " +
      "or set MD_HTML_CHROMIUM. Details: " + error);
    process.exit(1);
  }

  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(String(error)));
  // Load the canonical artifact as a real file:// document: this is how
  // the product is opened, and it gives the page a real origin (browser
  // persistence is retired in 1.9.6 — a storage probe below confirms the
  // stores stay empty even on a real origin).
  await page.goto(pathToFileURL(ARTIFACT).href, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(120);

  const check = async (name, expression) => {
    const value = await page.evaluate(expression);
    record(name, value);
    return value;
  };

  await check("application boots without fatal panel", () =>
    !document.querySelector("#fatal") || document.querySelector("#fatal").hidden);
  await check("browser storage stays empty on a real file:// origin (1.9.6)", () => {
    try { return localStorage.length === 0 && sessionStorage.length === 0; } catch (_e) { return true; }
  });
  await check("compiled designation is the app profile with a default document", () =>
    window.MDHTML_COMPILED && window.MDHTML_COMPILED.profile === "app" &&
    window.MDHTML_COMPILED.docRole === "default");
  await check("unified toolbar has TOC, Search and More controls only", () =>
    JSON.stringify([...document.querySelectorAll("#app-toolbar button")].map((button) => button.id)) ===
    JSON.stringify(["btn-toc", "btn-search", "btn-more"]));
  await check("legacy toolbar triggers are absent", () =>
    !document.getElementById("btn-docs") && !document.getElementById("btn-aa"));

  await page.click("#btn-more");
  await check("More opens its single primary surface", () =>
    !document.getElementById("more-menu").hidden && document.activeElement.id === "mi-file");
  await page.click("#mi-view");
  await check("View route exposes persisted settings", () =>
    !document.getElementById("aa-popover").hidden &&
    document.getElementById("mi-view").getAttribute("aria-expanded") === "true");
  await check("auto-hide defaults Off", () =>
    document.querySelector('[data-setting=autoHide] [aria-pressed=true]')?.dataset.value === "off");
  await check("text alignment defaults Left", () =>
    document.querySelector('[data-setting=align] [aria-pressed=true]')?.dataset.value === "left");
  await page.locator("#aa-popover [data-menu-back]").click();
  await check("View Back returns focus to its More route", () =>
    !document.getElementById("more-home").hidden && document.activeElement.id === "mi-view");

  await page.click("#mi-file");
  await check("File route carries Import/Export groups, each with its settings route (1.9.6)", () => {
    const panel = document.getElementById("doc-menu");
    const labels = [...panel.querySelectorAll(".section-label")].map((x) => x.textContent.trim());
    const importGroup = document.getElementById("file-import-group");
    const exportGroup = document.getElementById("file-export-group");
    const icon = document.getElementById("mi-import-settings");
    const iconCss = icon ? getComputedStyle(icon) : null;
    return !panel.hidden && labels.join("|") === "Import|Export" && Boolean(importGroup) && Boolean(exportGroup) &&
      importGroup.contains(document.getElementById("mi-paste")) &&
      exportGroup.contains(document.getElementById("mi-print")) &&
      Boolean(iconCss) && iconCss.width === "26px" && iconCss.height === "26px";
  });
  // The settings menus route File -> settings -> back to File.
  await page.click("#mi-import-settings");
  await check("Import Settings opens from the group's adjust icon", () =>
    !document.getElementById("import-settings").hidden &&
    document.getElementById("mi-import-settings").getAttribute("aria-expanded") === "true");
  await page.locator("#import-settings [data-menu-back]").click();
  await check("Import Settings back returns to the File panel", () =>
    !document.getElementById("doc-menu").hidden && document.activeElement.id === "mi-import-settings");
  await check("menu surface is the shared 264px / 10px component", () => {
    const menu = getComputedStyle(document.getElementById("more-menu"));
    return menu.width === "264px" && menu.padding === "10px";
  });
  await page.locator("#doc-menu [data-menu-back]").click();
  await page.click("#mi-edit");
  await check("Edit route opens existing metadata editor", () => !document.getElementById("edit-menu").hidden);
  await page.click("#mi-meta-edit");
  // 1.9.5: the popover's dismissal and the dialog's reveal both animate;
  // assert the settled end state (the animation contract: hidden lands
  // within ~200ms).
  await page.waitForTimeout(320);
  await check("metadata editor opens from More > Edit", () =>
    !document.getElementById("meta-backdrop").hidden && document.getElementById("more-menu").hidden);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(260);
  await check("metadata dialog dismisses normally", () => document.getElementById("meta-backdrop").hidden);

  await page.evaluate(() => window.MDHtml.openMarkdown("# Test\n\nSome content for Find.\n\n## Second\n\nMore text."));
  await page.waitForTimeout(90);
  await page.click("#btn-more");
  await page.click("#mi-view");
  await page.click('[data-setting="autoHide"] [data-value="on"]');
  await check("auto-hide setting applies to root and Settings", () =>
    document.documentElement.dataset.autoHide === "on" && window.MDHtml.settings.get("autoHide") === "on");
  await page.locator("#aa-popover [data-menu-back]").click();
  await page.keyboard.press("Escape");

  await page.evaluate(() => {
    document.activeElement.blur();
    window.MDHtml.toolbar.updateScroll(0);
    window.MDHtml.toolbar.updateScroll(120);
    window.MDHtml.toolbar.updateScroll(165);
  });
  await check("toolbar hides after sustained downward threshold", () =>
    window.MDHtml.toolbar.state().hidden === true &&
    document.documentElement.dataset.toolbarHidden === "true");
  await page.evaluate(() => {
    window.MDHtml.toolbar.updateScroll(145);
    window.MDHtml.toolbar.updateScroll(120);
  });
  await check("toolbar reveals after upward threshold", () => window.MDHtml.toolbar.state().hidden === false);

  await page.evaluate(() => {
    window.MDHtml.toolbar.setHidden(true);
    document.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientY: 10, pointerType: "mouse" }));
  });
  await check("top-edge pointer movement reveals toolbar", () => window.MDHtml.toolbar.state().hidden === false);
  await page.evaluate(() => {
    window.MDHtml.toolbar.setHidden(true);
    document.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientY: 10, pointerType: "touch" }));
  });
  await check("top-edge touch press reveals toolbar", () => window.MDHtml.toolbar.state().hidden === false);

  await page.evaluate(() => {
    document.getElementById("btn-more").focus();
    window.MDHtml.toolbar.updateScroll(0);
    window.MDHtml.toolbar.updateScroll(150);
  });
  await check("focused toolbar control suspends auto-hide", () => window.MDHtml.toolbar.state().hidden === false);
  await page.evaluate(() => {
    document.activeElement.blur();
    window.MDHtml.more.open("view");
    window.MDHtml.toolbar.updateScroll(0);
    window.MDHtml.toolbar.updateScroll(150);
  });
  await check("open More view suspends auto-hide", () => window.MDHtml.toolbar.state().hidden === false);
  await page.evaluate(() => window.MDHtml.more.close());

  // The reading-progress line must stay visible at the top of the viewport
  // even while the auto-hiding toolbar is collapsed.
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    document.activeElement.blur();
    window.MDHtml.toolbar.updateScroll(0);
    window.MDHtml.toolbar.setHidden(true);
    window.scrollTo(0, 400);
    window.MDHtml.toolbar.updateScroll(400);
  });
  await page.waitForTimeout(260);
  await check("hidden toolbar keeps the read-progress line pinned to the viewport top", () => {
    const bar = document.getElementById("read-progress");
    const rect = bar.getBoundingClientRect();
    const css = getComputedStyle(bar);
    return window.MDHtml.toolbar.state().hidden === true &&
      css.position === "fixed" && css.display !== "none" &&
      Math.abs(rect.top) < 1 && rect.height > 0;
  });
  // 1.9.5: the media viewer (a 1:1 Gallery Mode port) carries its own
  // device branches alongside the toc-sidebar's: hover-capable pointers
  // show the navigation pills, <=380px compacts the chrome, >=680px
  // widens the chrome padding and the image ceiling.
  await check("media queries are scoped to the toc-sidebar and media-viewer device branches", () => {
    const attrs = document.documentElement.dataset;
    const css = document.querySelector("style")?.textContent || "";
    const allowed = ["@media(max-width:1024px)",
      "@media(hover:hover)and(pointer:fine),(min-width:680px)",
      "@media(hover:hover)", "@media(max-width:380px)", "@media(min-width:680px)"];
    const queries = css.match(/@media[^{]+(?=\{)/g) || [];
    return queries.length >= 1 &&
      queries.every((q) => allowed.includes(q.replace(/\s+/g, ""))) &&
      ("hover" in attrs) && ("pointer" in attrs) && ("reducedMotion" in attrs);
  });
  await page.evaluate(() => {
    window.MDHtml.toolbar.updateScroll(0);
    window.scrollTo(0, 0);
  });

  // The reported flicker: with auto-hide on, continuous downward scrolling
  // briefly switched the toolbar hidden → visible → hidden. Root cause was
  // the collapsing height shifting layout mid-scroll (scroll anchoring fed
  // its own corrections back to the direction state machine). Drive REAL
  // wheel events over a long document and require the toolbar to stay
  // hidden without a single reveal transition once hidden.
  await page.evaluate(() => window.MDHtml.openMarkdown(
    "# Long reading document\n\n" + "text paragraph\n\n".repeat(220)));
  await page.waitForTimeout(120);
  await page.evaluate(() => {
    window.MDHtml.toolbar.updateScroll(0);
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(120);
  let reveals = 0;
  let hiddenSeen = false;
  for (let i = 0; i < 10; i++) {
    await page.mouse.wheel(0, 120);
    await page.waitForTimeout(110);
    const hiddenNow = await page.evaluate(() => window.MDHtml.toolbar.state().hidden);
    if (hiddenNow) hiddenSeen = true;
    else if (hiddenSeen) reveals += 1;
  }
  record("toolbar stays hidden through continuous downward wheel scroll",
    hiddenSeen && reveals === 0, `hiddenSeen=${hiddenSeen} reveals=${reveals}`);
  await page.evaluate(() => {
    window.MDHtml.toolbar.updateScroll(0);
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(200);
  await page.mouse.wheel(0, 300);
  await page.waitForTimeout(200);
  await page.mouse.wheel(0, -400);
  await page.waitForTimeout(250);
  await check("toolbar still reveals on genuine upward scroll after the slide-out fix",
    () => window.MDHtml.toolbar.state().hidden === false);
  await page.evaluate(() => {
    window.MDHtml.toolbar.updateScroll(0);
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(150);

  await page.evaluate(() => window.MDHtml.toolbar.setHidden(true));
  await page.keyboard.press("Control+f");
  await check("Find opens from shortcut and reveals/focuses toolbar search", () =>
    window.MDHtml.find.state().open && !window.MDHtml.toolbar.state().hidden &&
    document.activeElement.id === "find-input");
  await check("Find is a 48px chrome row with 32px field and buttons", () => {
    const layer = document.getElementById("findbar");
    const field = layer.querySelector(".search-field");
    const btn = document.getElementById("find-prev");
    return Math.abs(parseFloat(getComputedStyle(layer).height) - 48) < 1 &&
      Math.abs(parseFloat(getComputedStyle(field).height) - 32) < 1 &&
      Math.abs(parseFloat(getComputedStyle(btn).height) - 32) < 1;
  });
  // With auto-hide on, the toolbar now hides even while Find is open.
  // The Find row docks to the reading-progress line at the top of the
  // viewport; an upward scroll reveals the toolbar again and returns the
  // row below it.
  await page.evaluate(() => {
    document.activeElement.blur();
    window.MDHtml.toolbar.updateScroll(0);
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(150);
  for (let i = 0; i < 4; i++) {
    await page.mouse.wheel(0, 120);
    await page.waitForTimeout(110);
  }
  const docked = await page.evaluate(() => ({
    hidden: window.MDHtml.toolbar.state().hidden,
    findOpen: window.MDHtml.find.state().open,
    top: document.getElementById("findbar").getBoundingClientRect().top,
  }));
  record("toolbar hides with Find open; the bar docks to the progress line",
    docked.hidden && docked.findOpen && Math.abs(docked.top) < 2,
    `top=${docked.top.toFixed(1)}`);
  await page.mouse.wheel(0, -400);
  await page.waitForTimeout(300);
  const restored = await page.evaluate(() => ({
    hidden: window.MDHtml.toolbar.state().hidden,
    top: document.getElementById("findbar").getBoundingClientRect().top,
  }));
  record("upward scroll reveals the toolbar and returns the Find row below it",
    !restored.hidden && Math.abs(restored.top - 48) < 2,
    `top=${restored.top.toFixed(1)}`);
  // Menu and Find are mutually exclusive: each opening path dismisses the other.
  await page.click("#btn-more");
  await check("opening a menu dismisses the findbar", () =>
    !window.MDHtml.find.state().open && window.MDHtml.more.state().open);
  await page.keyboard.press("Escape");
  await page.evaluate(() => window.MDHtml.find.open());
  await check("opening Find dismisses the menu", () =>
    !window.MDHtml.more.state().open && window.MDHtml.find.state().open);
  await page.click("#find-close");
  await check("Find restores focus to Search trigger", () => document.activeElement.id === "btn-search");

  await page.click("#btn-more");
  await page.click("#mi-view");
  await page.click('[data-setting="align"] [data-value="center"]');
  await check("centre text alignment is persisted and applied", () =>
    window.MDHtml.settings.get("align") === "center" &&
    document.documentElement.dataset.align === "center");
  await check("alignment CSS leaves code and tables left-aligned", () =>
    getComputedStyle(document.querySelector("#content pre") || document.body).textAlign !== "center" &&
    document.querySelector("html[data-align=center] #content p") !== null);
  await page.keyboard.press("Escape");

  // Every width preset must produce the intended physical inner measure,
  // independent of Sans/Serif font metrics. With the browser's default
  // 16px root size the 40/48/60rem targets are 640/768/960px.
  const widthMeasurements = {};
  for (const [key, expectedPx] of [["s", 640], ["m", 768], ["l", 960]]) {
    for (const family of ["sans", "serif"]) {
      await page.evaluate(([width, typeface]) => {
        window.MDHtml.settings.set("width", width);
        window.MDHtml.settings.set("family", typeface);
      }, [key, family]);
      const measured = await page.locator("main.container").evaluate(
        (el) => el.getBoundingClientRect().width -
          parseFloat(getComputedStyle(el).paddingLeft) -
          parseFloat(getComputedStyle(el).paddingRight));
      widthMeasurements[`${key}:${family}`] = measured;
      record(`${key.toUpperCase()} width has its target inner measure in ${family}`,
        Math.abs(measured - expectedPx) < 1,
        `measured=${measured.toFixed(1)}px expected=${expectedPx}px`);
    }
  }
  const sameAcrossFamilies = ["s", "m", "l"].every((key) =>
    Math.abs(widthMeasurements[`${key}:sans`] - widthMeasurements[`${key}:serif`]) < 1);
  const distinctAndOrdered =
    widthMeasurements["s:sans"] < widthMeasurements["m:sans"] &&
    widthMeasurements["m:sans"] < widthMeasurements["l:sans"];
  record("all S/M/L measures are font-independent", sameAcrossFamilies);
  record("S/M/L measures are distinct and progressively wider", distinctAndOrdered);
  await page.evaluate(() => {
    window.MDHtml.settings.set("width", "m");
    window.MDHtml.settings.set("family", "sans");
  });

  // ---- Contents drawer: geometry, alignment, one-line links, resize ----
  await page.evaluate(() => window.MDHtml.openMarkdown(
    "# Top\n\n" + "text\n\n".repeat(30) +
    "## Nested one\n\n" + "text\n\n".repeat(20) +
    "### Deep " + "L".repeat(700) + "\n\n" + "text\n\n".repeat(20) +
    "## Nested two\n\n" + "more text"));
  await page.waitForTimeout(120);
  await page.click("#btn-toc");
  await page.waitForTimeout(300);
  // 1.9.4 refinement: branches start expanded — the nested geometry is
  // measurable without preparation.
  const tocDesktop = await page.evaluate(() => {
    const sidebar = document.getElementById("toc-sidebar");
    const rail = document.getElementById("toc-resize");
    const cs = getComputedStyle(sidebar);
    const rs = getComputedStyle(rail);
    const rr = rail.getBoundingClientRect();
    const sr = sidebar.getBoundingClientRect();
    const link = document.querySelector(".toc-link");
    const ls = getComputedStyle(link);
    // 1.9.4 refinement: the grip is the drawer's own right edge — an
    // absolute 4px strip spanning the sheet's full height, flush to
    // the drawer's border, no radius, and it never changes appearance
    // on hover (no visual feedback while hovering or dragging).
    const railFullHeight = Math.abs(rr.top - sr.top) < 1 && Math.abs(rr.bottom - sr.bottom) < 1;
    // Branch rail geometry: nested rows sit right of their branch's
    // guide line; one --toc-indent step (16px) per level.
    const branch = document.querySelector(".toc-children");
    const br = branch && branch.getBoundingClientRect();
    const nestedRow = branch && branch.querySelector(":scope > li .toc-row");
    const nr = nestedRow && nestedRow.getBoundingClientRect();
    const rootRow = document.querySelector("#toc-content > ul > li > .toc-row");
    const rootr = rootRow.getBoundingClientRect();
    const rowRadius = getComputedStyle(rootRow).borderTopLeftRadius;
    // The level-3 link belongs to a 700-character heading: clamped to
    // 600 characters plus the ellipsis.
    const deep = [...document.querySelectorAll(".toc-link")].find((a) => a.textContent.indexOf("Deep") === 0);
    return {
      open: sidebar.classList.contains("open"),
      width: sr.width,
      defaultWidth: Math.abs(sr.width - 300) < 1,
      overflowX: cs.overflowX,
      railVisible: rs.display !== "none" && rs.position === "absolute",
      railFlush: Math.abs(rr.right - sr.right) <= 1,
      railTwoPx: Math.abs(rr.width - 2) < 0.5,
      scrollbarGutter: Math.round(sr.right -
        document.getElementById("toc-content").getBoundingClientRect().right) >= 3,
      railFullHeight,
      railNoRadius: rs.borderRadius === "0px",
      railNoHoverFeedback: (() => {
        rail.matches(":hover") || void 0;
        return getComputedStyle(rail).transitionDuration === "0s" ||
          getComputedStyle(rail).transitionProperty === "none" ||
          !/background/.test(getComputedStyle(rail).transitionProperty);
      })(),
      nestedRightOfRail: Boolean(nr) && Boolean(br) && nr.left - br.left >= 9,
      indentPerLevel: Boolean(nr) && Math.abs((nr.left - rootr.left) - 16) < 1,
      rowRadius: rowRadius === "5px",
      linkOneLine: ls.whiteSpace === "nowrap" && ls.textOverflow === "ellipsis" &&
        link.getBoundingClientRect().height < 42,
      clamped: Boolean(deep) && deep.textContent.length === 600 && deep.textContent.endsWith("…") &&
        deep.title.length === 705 && deep.getBoundingClientRect().height < 42,
    };
  });
  record("desktop drawer opens at the 300px default with overflow clipped",
    tocDesktop.open && tocDesktop.defaultWidth && tocDesktop.overflowX === "hidden");
  record("resize grip is the drawer's static 2px right edge with a scrollbar gutter and no hover feedback",
    tocDesktop.railVisible && tocDesktop.railFlush && tocDesktop.railTwoPx &&
    tocDesktop.railFullHeight && tocDesktop.railNoRadius &&
    tocDesktop.railNoHoverFeedback && tocDesktop.scrollbarGutter);
  record("toc links stay on one line with ellipsis and the 600-character clamp",
    tocDesktop.linkOneLine && tocDesktop.clamped);
  record("nested rows step right of their branch rail; rows round at 5px",
    tocDesktop.nestedRightOfRail && tocDesktop.indentPerLevel && tocDesktop.rowRadius);

  // 1.9.4 refinement: active rows are marker+accent (no background),
  // aria-current="location", the collapsed-parent dot, no scrollspy
  // auto-expansion, and the collapse-all control.
  const tocBehaviour = await page.evaluate(async () => {
    const links = [...document.querySelectorAll(".toc-link")];
    const find = (t) => links.find((a) => a.textContent.slice(0, t.length) === t);
    const rowOf = (a) => a.closest(".toc-row");
    const itemOf = (a) => a.closest("li");
    const deep = find("Deep");
    // 1. navigate to the deep heading while everything is open. The
    // smooth scroll settles asynchronously: poll until the window's
    // scroll position stops moving (bounded).
    deep.click();
    await new Promise((resolve) => {
      let last = -1;
      const step = (tries) => {
        const y = Math.round(window.scrollY);
        if ((y === last && y > 0) || tries <= 0) resolve();
        else { last = y; setTimeout(() => step(tries - 1), 120); }
      };
      step(40);
    });
    const activeRow = rowOf(deep);
    const style = getComputedStyle(deep);
    const before = {
      activeRow: activeRow.classList.contains("is-active"),
      ariaCurrent: deep.getAttribute("aria-current"),
      accent: style.color === "rgb(9, 105, 218)",
      noBackgroundPill: getComputedStyle(activeRow).backgroundColor === "rgba(0, 0, 0, 0)",
    };
    // 2. fold both ancestors, then nudge the scroll: nothing re-expands,
    //    the hiding parents are flagged with the trailing dot.
    const alpha = itemOf(find("Nested one"));
    const root = itemOf(links[0]);
    alpha.querySelector(":scope > .toc-row .toc-toggle").click();
    root.querySelector(":scope > .toc-row .toc-toggle").click();
    window.scrollBy(0, 40);
    await new Promise((resolve) => setTimeout(resolve, 500));
    const after = {
      alphaFolded: alpha.classList.contains("is-collapsed"),
      rootFolded: root.classList.contains("is-collapsed"),
      alphaDotted: alpha.classList.contains("has-active-descendant") &&
        getComputedStyle(alpha.querySelector(".toc-active-dot")).display !== "none",
      rootDotted: root.classList.contains("has-active-descendant"),
      activeKept: rowOf(deep).classList.contains("is-active") &&
        deep.getAttribute("aria-current") === "location",
      inertWrap: alpha.querySelector(":scope > .toc-children-wrap").hasAttribute("inert"),
    };
    // 3. The header control toggles the whole outline: everything
    //    is folded right now, so the first click re-opens it all and
    //    the second folds it all again (label + icon flip with it).
    const btn = document.getElementById("toc-collapse-all");
    const parents = [...document.querySelectorAll("li.toc-item.has-children")];
    btn.click();
    const everyOpenAfterFirst = parents.every((li) => !li.classList.contains("is-collapsed"));
    const collapseLabel = btn.getAttribute("aria-label") === "Collapse all headings";
    btn.click();
    const everyFolded = parents.every((li) => li.classList.contains("is-collapsed"));
    const flipped = btn.getAttribute("aria-label") === "Expand all headings";
    const expandIcon = btn.classList.contains("is-expand");
    return Object.assign(before, after, { everyOpenAfterFirst, collapseLabel, everyFolded, flipped, expandIcon });
  });
  await page.evaluate(() => window.scrollBy(0, -40));
  record("active heading is accent text + marker with aria-current=location and no background pill",
    tocBehaviour.activeRow && tocBehaviour.ariaCurrent === "location" &&
    tocBehaviour.accent && tocBehaviour.noBackgroundPill);
  record("folded ancestors stay folded across scroll frames and carry the trailing dot",
    tocBehaviour.alphaFolded && tocBehaviour.rootFolded &&
    tocBehaviour.alphaDotted && tocBehaviour.rootDotted &&
    tocBehaviour.activeKept && tocBehaviour.inertWrap,
    ["alphaFolded", "rootFolded", "alphaDotted", "rootDotted", "activeKept", "inertWrap"]
      .map((k) => `${k}=${tocBehaviour[k]}`).join(", "));
  record("collapse-all toggles the whole outline and flips its own label",
    tocBehaviour.everyOpenAfterFirst && tocBehaviour.collapseLabel &&
    tocBehaviour.everyFolded && tocBehaviour.flipped && tocBehaviour.expandIcon);

  // ---- Print/PDF metadata: the print output carries the effective
  // document title as the PDF's Title metadata (what a saved PDF
  // contains beyond that is decided by the browser's print pipeline;
  // the app makes no outline/bookmark claim). ----
  await page.evaluate(() => window.MDHtml.openMarkdown(
    "# PDF Head One\n\n" + "text\n\n".repeat(40) +
    "## PDF Section A\n\n" + "text\n\n".repeat(40) +
    "### PDF Deep A1\n\n" + "text\n\n".repeat(40) +
    "## PDF Section B\n\n" + "text\n\n".repeat(40)));
  await page.waitForTimeout(150);
  await page.evaluate(() => {
    window.MDHtml.metaDialog.open();
    document.getElementById("meta-edit").click();
    document.getElementById("mf-title").value = "PDF Metadata Doc";
    window.MDHtml.metaDialog.save();
    window.MDHtml.metaDialog.close();
  });
  await page.waitForTimeout(150);
  const pdfBytes = await page.pdf({ printBackground: true });
  const pdfTitleValue = pdfTitle(pdfBytes);
  record("print output embeds the effective document title as the PDF Title",
    pdfTitleValue === "PDF Metadata Doc", `title=${pdfTitleValue}`);

  // Copy Markdown embeds the same metadata block as Download .md.
  const clip = await page.evaluate(() => {
    const text = window.MDHtml.markdownExport();
    return {
      starts: text.indexOf('---\ntitle: "PDF Metadata Doc"') === 0,
      hasBody: text.indexOf("# PDF Head One") > 0,
    };
  });
  record("Markdown-out text (download/copy) embeds the effective metadata block",
    clip.starts && clip.hasBody);

  // ---- 1.9.6: the Share action is retired; the same slots verify the
  // Boot API view parameters (a live fragment reload) and the export
  // settings' effect on the Markdown-out bytes. ----
  const bootView = await page.evaluate(() => ({
    mode: document.documentElement.getAttribute("data-mode"),
    hasShare: Boolean(document.getElementById("mi-share")),
  }));
  record("Share is retired and the app boots in full mode",
    bootView.hasShare === false && bootView.mode === "full");
  const exportSettings = await page.evaluate(() => {
    const W = window.MDHtml;
    W.openMarkdown("---\ntitle: FM Doc\n---\n\n# FM Doc\ntext");
    const withFm = W.markdownExport().indexOf("---\ntitle:") === 0;
    W.exportSettings.setFrontmatter(false);
    const withoutFm = W.markdownExport().indexOf("title:") === -1;
    W.exportSettings.setFrontmatter(true);
    return { withFm, withoutFm };
  });
  record("Include markdown frontmatter governs the Markdown-out bytes",
    exportSettings.withFm && exportSettings.withoutFm,
    JSON.stringify(exportSettings));
  const publishMode = await page.evaluate(() => {
    const W = window.MDHtml;
    W.openMarkdown("---\nmode: publish\n---\n\n# Publish Mode Doc");
    return {
      mode: document.documentElement.getAttribute("data-mode"),
      editHidden: document.getElementById("mi-edit").hidden,
      docPropsVisible: !document.getElementById("mi-meta").hidden,
      importHidden: document.getElementById("file-import-group").hidden,
      fullExportHidden: document.getElementById("mi-export").hidden,
      formHidden: document.getElementById("meta-form").hidden,
    };
  });
  record("frontmatter mode:publish switches the whole surface",
    publishMode.mode === "publish" && publishMode.editHidden &&
    publishMode.docPropsVisible && publishMode.importHidden &&
    publishMode.fullExportHidden && publishMode.formHidden,
    JSON.stringify(publishMode));
  await page.evaluate(() => window.MDHtml.openMarkdown("# Back to full mode"));

  // ---- 1.9.5: animated dismissal, submenu direction, the collection
  // viewer, the favicon round trip and one contents inset. ----
  // (a) A real browser defers the hide behind the Web Animations exit
  //     and the hide always lands.
  await page.click("#btn-more");
  await page.waitForTimeout(220);
  const midDismiss = await page.evaluate(() => ({
    anim: typeof document.getElementById("more-menu").animate === "function",
  }));
  await page.evaluate(() => document.getElementById("btn-more").click());
  await page.waitForTimeout(40);
  const midFlight = await page.evaluate(() => {
    const menu = document.getElementById("more-menu");
    return { hidden: menu.hidden, opacity: parseFloat(getComputedStyle(menu).opacity) };
  });
  await page.waitForTimeout(300);
  const settledHidden = await page.evaluate(() => document.getElementById("more-menu").hidden);
  record("menu dismissal animates (opacity mid-flight) then hides",
    midDismiss.anim && midFlight.hidden === false &&
    midFlight.opacity < 0.99 && settledHidden === true,
    JSON.stringify(midFlight));

  // (b) Submenu navigation records its direction of travel and the
  //     entering panel slides in from that side.
  await page.click("#btn-more");
  await page.waitForTimeout(220);
  await page.click("#mi-file");
  const navForward = await page.evaluate(() => ({
    nav: document.getElementById("more-menu").getAttribute("data-nav"),
    anim: getComputedStyle(document.getElementById("doc-menu")).animationName,
  }));
  await page.locator("#doc-menu [data-menu-back]").click();
  const navBack = await page.evaluate(() => ({
    nav: document.getElementById("more-menu").getAttribute("data-nav"),
    anim: getComputedStyle(document.getElementById("more-home")).animationName,
  }));
  await page.keyboard.press("Escape");
  await page.waitForTimeout(240);
  record("submenu panels slide in from the direction of travel",
    navForward.nav === "forward" && navForward.anim === "panel-slide-right" &&
    navBack.nav === "back" && navBack.anim === "panel-slide-left",
    JSON.stringify(navForward) + " " + JSON.stringify(navBack));

  // (c) The Gallery-Mode media viewer: collection open at the clicked
  //     image (padded counter, status region), keyboard navigation,
  //     click-to-hide chrome, and a video item in the collection.
  //     A real 1200×800 PNG: the image fills the stage, so a centre
  //     click lands on it (the viewer's tap layer checks pointIsOnImage).
  const tinyPng = makePng(1200, 800);
  await page.evaluate(([first, second, third]) =>
    window.MDHtml.openMarkdown(`# Viewer\n\n![first](${first})\n\n![second](${second})\n\n![third](${third})`),
    [tinyPng, tinyPng, tinyPng]);
  await page.waitForTimeout(140);
  await page.locator("#content img").nth(1).click();
  await page.waitForTimeout(160);
  const viewerOpen = await page.evaluate(() => ({
    open: window.MDHtml.lightbox.state().open,
    index: window.MDHtml.lightbox.state().index,
    count: window.MDHtml.lightbox.state().count,
    counter: document.getElementById("lightbox-counter").textContent,
    status: document.getElementById("lightbox-status").textContent,
  }));
  await page.keyboard.press("ArrowRight");
  const viewerNext = await page.evaluate(() => ({
    index: window.MDHtml.lightbox.state().index,
    counter: document.getElementById("lightbox-counter").textContent,
  }));
  await page.keyboard.press("Home");
  const viewerHome = await page.evaluate(() => window.MDHtml.lightbox.state().index);
  // A single click at the image's centre hides the chrome (the stage is
  // the click surface; the image itself never takes pointer events);
  // H brings it back.
  await page.locator("#lightbox-stage").click({ position: { x: 512, y: 384 } });
  await page.waitForTimeout(320);
  const chromeHidden = await page.evaluate(() => ({
    state: window.MDHtml.lightbox.state().chromeVisible,
    cls: document.getElementById("lightbox-top").classList.contains("is-hidden"),
    inert: document.getElementById("lightbox-top").inert === true,
  }));
  await page.keyboard.press("h");
  await page.waitForTimeout(60);
  const chromeShown = await page.evaluate(() => window.MDHtml.lightbox.state().chromeVisible);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(120);
  // A video item: image syntax with a video destination is promoted to a
  // native player, joins the collection, and opens in the viewer.
  await page.evaluate(([still, clip, last]) => window.MDHtml.openMarkdown(
    `# Video\n\n![still](${still})\n\n![demo clip](${clip})\n\n![last](${last})`),
    [tinyPng, "data:video/mp4;base64,AAAAIGZ0eXBpc29tAAACAGlzb21pc28ybXA0MQ==", tinyPng]);
  await page.waitForTimeout(160);
  const videoPromoted = await page.evaluate(() =>
    document.querySelectorAll("#content video").length === 1 &&
    document.querySelector("#content video").controls === true);
  await page.locator("#content video").click();
  await page.waitForTimeout(160);
  const videoOpen = await page.evaluate(() => ({
    open: window.MDHtml.lightbox.state().open,
    index: window.MDHtml.lightbox.state().index,
    count: window.MDHtml.lightbox.state().count,
    videoShown: !document.getElementById("lightbox-video").hidden,
    imageHidden: document.getElementById("lightbox-image").hidden === true,
    nativeHidden: document.getElementById("lightbox-native-size").hidden === true,
    status: document.getElementById("lightbox-status").textContent,
  }));
  await page.keyboard.press("Escape");
  await page.waitForTimeout(120);
  record("viewer opens the media collection at the clicked item with counter and status",
    viewerOpen.open && viewerOpen.index === 1 && viewerOpen.count === 3 &&
    viewerOpen.counter === "02 / 03" &&
    viewerOpen.status === "Image 2 of 3: second" &&
    viewerNext.index === 2 && viewerNext.counter === "03 / 03" &&
    viewerHome === 0 &&
    chromeHidden.state === false && chromeHidden.cls && chromeHidden.inert &&
    chromeShown === true,
    JSON.stringify(viewerOpen) + " " + JSON.stringify(chromeHidden));
  record("video media joins the collection and opens as a native player",
    videoPromoted && videoOpen.open && videoOpen.count === 3 &&
    videoOpen.index === 1 && videoOpen.videoShown &&
    videoOpen.imageHidden && videoOpen.nativeHidden &&
    videoOpen.status === "Video 2 of 3: demo clip",
    JSON.stringify(videoOpen));

  // (d) The favicon round trip: select a real file through the dialog,
  //     save, swap the live tab icon, export, remove, restore.
  const faviconFile = path.join(os.tmpdir(), "mdhtml_favicon_probe.png");
  fs.writeFileSync(faviconFile, Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13,
  ]));
  await page.evaluate(() => window.MDHtml.openMarkdown("# Favicon probe\n\nbody"));
  await page.waitForTimeout(120);
  await page.evaluate(() => window.MDHtml.metaDialog.open());
  await page.waitForTimeout(120);
  await page.click("#meta-edit");
  await page.setInputFiles("#mf-favicon-file", faviconFile);
  await page.waitForTimeout(300);
  const faviconPicked = await page.evaluate(() => ({
    preview: !document.getElementById("mf-favicon-preview").hidden,
    src: document.getElementById("mf-favicon-preview").src.slice(0, 22),
    remove: !document.getElementById("meta-favicon-remove").hidden,
  }));
  await page.click("#meta-save");
  await page.waitForTimeout(160);
  const faviconSaved = await page.evaluate(() => ({
    href: document.querySelector('link[rel="icon"]').getAttribute("href").slice(0, 22),
    inExport: window.MDHtml.publication.build().indexOf("data:image/png;base64,") !== -1,
  }));
  await page.evaluate(() => window.MDHtml.metaDialog.open());
  await page.waitForTimeout(120);
  await page.click("#meta-edit");
  await page.click("#meta-favicon-remove");
  await page.click("#meta-save");
  await page.waitForTimeout(160);
  const faviconRemoved = await page.evaluate(() => ({
    href: document.querySelector('link[rel="icon"]').getAttribute("href").slice(0, 18),
    gone: window.MDHtml.publication.build().indexOf("data:image/png;base64,") === -1,
  }));
  await page.evaluate(() => window.MDHtml.metaDialog.close());
  record("favicon: select, live swap, export, remove, restore",
    faviconPicked.preview && faviconPicked.src === "data:image/png;base64," &&
    faviconPicked.remove &&
    faviconSaved.href === "data:image/png;base64," && faviconSaved.inExport &&
    faviconRemoved.href === "data:image/svg+xml" && faviconRemoved.gone,
    JSON.stringify(faviconSaved) + " " + JSON.stringify(faviconRemoved));

  // (e) One contents inset at every width: the sheet header and the
  //     outline body agree on both a phone and a desktop drawer.
  const insets = {};
  for (const [width, height, key] of [[1280, 900, "desktop"], [390, 780, "phone"]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(120);
    await page.evaluate(() => window.MDHtml.openMarkdown("# Inset\n\n## Sub\n\nbody"));
    await page.waitForTimeout(100);
    await page.evaluate(() => document.getElementById("btn-toc").click());
    await page.waitForTimeout(120);
    insets[key] = await page.evaluate(() => ({
      h: getComputedStyle(document.querySelector(".toc-header")).paddingLeft,
      b: getComputedStyle(document.getElementById("toc-content")).paddingLeft,
    }));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(140);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  record("contents sheet header and body share one inset at every width",
    insets.desktop.h === insets.desktop.b && insets.phone.h === insets.phone.b &&
    insets.desktop.h === insets.phone.h && insets.desktop.h === "12px",
    JSON.stringify(insets));
  fs.rmSync(faviconFile, { force: true });
  // The drag section below measures the grip of an OPEN drawer; leave
  // it open, exactly as the sections before this one did.
  await page.click("#btn-toc");
  await page.waitForTimeout(260);

  // Drag the rail: the drawer follows the pointer, the width clamps to
  // 240px–half the viewport, and the result stays session-only.
  const gripBox = await page.locator("#toc-resize").boundingBox();
  const gripX = gripBox.x + gripBox.width / 2;
  const gripY = gripBox.y + gripBox.height / 2;
  await page.mouse.move(gripX, gripY);
  await page.mouse.down();
  await page.mouse.move(gripX - 40, gripY, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(150);
  const draggedWidth = await page.evaluate(() =>
    document.getElementById("toc-sidebar").getBoundingClientRect().width);
  record("dragging the rail resizes the drawer", Math.abs(draggedWidth - 260) < 2,
    `width=${draggedWidth.toFixed(0)}px`);
  const storedWidth = await page.evaluate(() => {
    try { return localStorage.getItem("mdwb:tocWidth"); } catch (_e) { return "x"; }
  });
  record("dragged width stays session-only (storage untouched, 1.9.6)",
    storedWidth === null, `stored=${storedWidth}`);

  // The upper ceiling is half the viewport (640px at 1280px wide).
  const railBox = await page.locator("#toc-resize").boundingBox();
  const railY = railBox.y + railBox.height / 2;
  // Aim at the strip's centre: the 2px strip plus its invisible left
  // extension is the grab area (the sheet's overflow clip trims the
  // right extension at the sheet edge itself).
  await page.mouse.move(railBox.x + railBox.width / 2, railY);
  await page.mouse.down();
  await page.mouse.move(railBox.x + 600, railY, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(150);
  const maxWidth = await page.evaluate(() =>
    document.getElementById("toc-sidebar").getBoundingClientRect().width);
  record("drawer width is draggable up to half the viewport", Math.abs(maxWidth - 640) < 2,
    `width=${maxWidth.toFixed(0)}px`);
  const storedMax = await page.evaluate(() => {
    try { return localStorage.getItem("mdwb:tocWidth"); } catch (_e) { return "x"; }
  });
  record("half-viewport ceiling also stays session-only", storedMax === null, `stored=${storedMax}`);
  await page.keyboard.press("Escape");

  // Tablet width: the sheet spans the viewport and the grip is gone,
  // but the outline body renders exactly like the desktop drawer (1.9.5):
  // no sideways panning — long labels ellipsize and the column stays
  // aligned under the header on every form factor.
  await page.setViewportSize({ width: 900, height: 780 });
  await page.waitForTimeout(120);
  await page.click("#btn-toc");
  await page.waitForTimeout(300);
  const tocTablet = await page.evaluate(() => {
    const sidebar = document.getElementById("toc-sidebar");
    const body = document.getElementById("toc-content");
    const cs = getComputedStyle(body);
    const row = document.querySelector(".toc-row");
    return {
      fullSpan: Math.abs(sidebar.getBoundingClientRect().width - innerWidth) < 1,
      likeDesktop: cs.overflowX === "hidden" &&
        cs.scrollbarWidth !== "none" &&
        body.scrollWidth <= body.clientWidth + 1 &&
        Math.abs(row.getBoundingClientRect().right - (body.getBoundingClientRect().right - 12)) < 1,
      gripHidden: getComputedStyle(document.getElementById("toc-resize")).display === "none",
    };
  });
  record("tablet drawer spans the viewport; the outline renders like the desktop drawer",
    tocTablet.fullSpan && tocTablet.likeDesktop && tocTablet.gripHidden);
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.waitForTimeout(120);

  // Verify a compact viewport without changing toolbar structure.
  await page.setViewportSize({ width: 320, height: 780 });
  await page.waitForTimeout(80);
  const compact = await page.evaluate(() => {
    const toolbar = document.getElementById("app-toolbar");
    const title = document.getElementById("header-title");
    const search = document.getElementById("btn-search");
    const more = document.getElementById("btn-more");
    const style = getComputedStyle(title);
    return toolbar.scrollWidth <= toolbar.clientWidth + 1 &&
      more.getBoundingClientRect().right <= innerWidth + 1 &&
      search.getBoundingClientRect().right < more.getBoundingClientRect().left &&
      style.whiteSpace === "nowrap" && style.overflow === "hidden" && style.textOverflow === "ellipsis";
  });
  record("320px toolbar retains one layout and truncates title without overflow", compact);
  await page.setViewportSize({ width: 1280, height: 900 });

  const pubOn = await page.evaluate(() => window.MDHtml.publication.build());
  const page2 = await browser.newPage();
  const page2Errors = [];
  page2.on("pageerror", (error) => page2Errors.push(String(error)));
  await page2.setContent(pubOn, { waitUntil: "domcontentloaded" });
  await page2.waitForTimeout(100);
  const pubOnHelp = await page2.locator("#help-panel .help-row").evaluateAll((rows) =>
    rows.map((row) => ({
      label: row.firstElementChild?.textContent.trim() || "",
      keys: [...row.querySelectorAll(".keys .kbd")].map((key) => key.textContent.trim()),
    })));
  const pubOnHelpMap = Object.fromEntries(pubOnHelp.map((row) => [row.label, row.keys]));
  const pubOnLabels = new Set(pubOnHelp.map((row) => row.label));
  const pubOnChecks = {
    "publication retains More and Search":
      (await page2.locator("#btn-more").count()) === 1 && (await page2.locator("#btn-search").count()) === 1,
    "publication retains File by default":
      (await page2.locator("#mi-file").count()) === 1 &&
      (await page2.locator("#mi-file").evaluate((el) => !el.hidden)),
    "publication Export group is exactly the five reader items with spec labels":
      await page2.evaluate(() => {
        const group = document.getElementById("file-export-group");
        const items = group ? [...group.querySelectorAll(".menu-item")] : [];
        return items.map((el) => el.id).join(",") ===
          "mi-copy-md,mi-copy-text,mi-download,mi-publish,mi-print" &&
          items.map((el) => el.querySelector(".menu-item-text").textContent.trim()).join("|") ===
          "Copy as markdown|Copy as rendered text|Raw markdown (.md)|Publish version (.md.html)|Print / save as PDF";
      }),
    "publication removes Edit and the metadata editor":
      (await page2.locator("#mi-edit").count()) === 0 &&
      (await page2.locator("#mi-meta-edit").count()) === 0 &&
      (await page2.locator("#meta-form").count()) === 0,
    "publication shows read-only Document properties":
      (await page2.locator("#mi-meta").count()) === 1 &&
      (await page2.evaluate(() => !document.getElementById("mi-meta").hidden)) &&
      (await page2.evaluate(() => document.getElementById("mi-meta").textContent.includes("Document properties"))),
    "publication removes authoring imports and the import settings route":
      (await page2.locator("#mi-open").count()) === 0 &&
      (await page2.locator("#mi-open-url").count()) === 0 &&
      (await page2.locator("#mi-import-settings").count()) === 0 &&
      (await page2.locator("#import-settings").count()) === 0,
    "publication removes the full-version export":
      (await page2.locator("#mi-export").count()) === 0,
    "publication retains View and Command":
      (await page2.locator("#mi-view").count()) === 1 && (await page2.locator("#mi-palette").count()) === 1,
    "publication retains File and View help labels with correct route hints":
      JSON.stringify(pubOnHelpMap["File actions"]) === JSON.stringify(["More", "›", "File"]) &&
      JSON.stringify(pubOnHelpMap["View settings"]) === JSON.stringify(["More", "›", "View"]),
    "publication retains reader shortcut hints and removes import-only rows":
      JSON.stringify(pubOnHelpMap["Command palette"]) === JSON.stringify(["Ctrl", "K"]) &&
      JSON.stringify(pubOnHelpMap["This shortcut map"]) === JSON.stringify(["?"]) &&
      !pubOnLabels.has("Open a file") && !pubOnLabels.has("Paste from clipboard"),
  };
  for (const [name, value] of Object.entries(pubOnChecks)) record(name, value);
  await page2.close();

  // The per-document preference must suppress File only, not the whole More reader surface.
  await page.evaluate(() => window.MDHtml.exportSettings.setFileMenu(false));
  const pubOff = await page.evaluate(() => window.MDHtml.publication.build());
  const page3 = await browser.newPage();
  const page3Errors = [];
  page3.on("pageerror", (error) => page3Errors.push(String(error)));
  await page3.setContent(pubOff, { waitUntil: "domcontentloaded" });
  await page3.waitForTimeout(100);
  const pubOffHelp = await page3.locator("#help-panel .help-row").evaluateAll((rows) =>
    rows.map((row) => ({
      label: row.firstElementChild?.textContent.trim() || "",
      keys: [...row.querySelectorAll(".keys .kbd")].map((key) => key.textContent.trim()),
    })));
  const pubOffHelpMap = Object.fromEntries(pubOffHelp.map((row) => [row.label, row.keys]));
  const pubOffChecks = {
    "File preference removes the File route entirely (1.9.6)":
      (await page3.locator("#mi-file").count()) === 0 && (await page3.locator("#doc-menu").count()) === 0,
    "File preference preserves More and Search":
      (await page3.locator("#btn-more").count()) === 1 && (await page3.locator("#btn-search").count()) === 1,
    "File preference preserves View and Command":
      (await page3.locator("#mi-view").count()) === 1 && (await page3.locator("#mi-palette").count()) === 1,
    "File preference preserves Shortcuts":
      (await page3.locator("#mi-shortcuts-menu").count()) === 1,
    "File preference removes File help but keeps View route hint":
      !("File actions" in pubOffHelpMap) &&
      JSON.stringify(pubOffHelpMap["View settings"]) === JSON.stringify(["More", "›", "View"]),
    "File preference retains reader shortcut hints":
      JSON.stringify(pubOffHelpMap["Command palette"]) === JSON.stringify(["Ctrl", "K"]) &&
      JSON.stringify(pubOffHelpMap["This shortcut map"]) === JSON.stringify(["?"]),
  };
  for (const [name, value] of Object.entries(pubOffChecks)) record(name, value);
  await page3.close();

  // ---- Sticky table headers (1.9.4): explicit-header pinning, chrome
  // offset contract, pan alignment, and lifecycle. Real geometry only. ----
  const stickyMd = "# Sticky\n\n| " + Array.from({ length: 8 }, (_v, i) => `col_header_${i + 1}`).join(" | ") + " |\n" +
    "| " + Array.from({ length: 8 }, () => "---").join(" | ") + " |\n" +
    Array.from({ length: 30 }, () => "| " + Array.from({ length: 8 }, () => "x".repeat(30)).join(" | ") + " |").join("\n") +
    "\n\n" + "Filler paragraph.\n\n".repeat(12) +
    "<table>\n<tr><td>no</td><td>header</td></tr>\n</table>\n" +
    "\n\n" + "Tail paragraph.\n\n".repeat(12);
  await page.evaluate((source) => window.MDHtml.openMarkdown(source), stickyMd);
  await page.waitForTimeout(150);
  await page.evaluate(() => window.scrollTo(
    0, document.querySelector(".table-scroll").getBoundingClientRect().top + window.scrollY - 0 + 100));
  await page.waitForTimeout(400);
  const stickyState = await page.evaluate(() => {
    const mirror = document.querySelector(".table-sticky");
    if (!mirror) return { present: false };
    const mirrorRect = mirror.getBoundingClientRect();
    const scroller = document.querySelector(".table-scroll");
    const mirrorCells = [...mirror.querySelectorAll("th")].map((c) => c.getBoundingClientRect());
    const realCells = [...scroller.querySelectorAll("thead th")].map((c) => c.getBoundingClientRect());
    return {
      present: true,
      top: mirrorRect.top,
      label: mirror.textContent.trim().replace(/\s+/g, " "),
      ariaHidden: mirror.getAttribute("aria-hidden") === "true",
      inert: mirror.hasAttribute("inert"),
      pointerEvents: getComputedStyle(mirror).pointerEvents,
      opaque: getComputedStyle(mirror).backgroundColor !== "rgba(0, 0, 0, 0)",
      aligns: mirrorCells.every((m, i) =>
        Math.abs(m.left - realCells[i].left) < 0.6 && Math.abs(m.width - realCells[i].width) < 0.6),
    };
  });
  record("sticky header mirror pins at the toolbar line for an explicit thead",
    Boolean(stickyState.present) && Math.abs((stickyState.top ?? -1) - 48) < 1.5 &&
    (stickyState.label || "").startsWith("col_header_1 col_header_2 col_header_3"));
  record("sticky mirror is inert, aria-hidden, non-interactive and opaque",
    Boolean(stickyState.ariaHidden) && Boolean(stickyState.inert) &&
    stickyState.pointerEvents === "none" && Boolean(stickyState.opaque));
  record("sticky mirror columns align with the real table (incl. width)",
    stickyState.aligns === true);
  // Horizontal pan: the mirror tracks the scroller's own scrollLeft.
  await page.evaluate(() => { document.querySelector(".table-scroll").scrollLeft = 90; });
  await page.waitForTimeout(200);
  const pan = await page.evaluate(() => {
    const scroller = document.querySelector(".table-scroll");
    const mirror = document.querySelector(".table-sticky");
    if (!mirror) return { present: false };
    const mirrorTable = mirror.firstChild.getBoundingClientRect();
    const realTable = scroller.querySelector("table").getBoundingClientRect();
    return { delta: Math.abs(mirrorTable.left - realTable.left) };
  });
  record("sticky mirror tracks horizontal panning",
    (pan.present ?? true) === true && pan.present !== false && pan.delta < 0.6);
  // Auto-hide: the toolbar line collapses to the viewport top.
  await page.evaluate(() => window.MDHtml.settings.set("autoHide", "on"));
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.evaluate(() => window.scrollBy(0, 400));
  await page.waitForTimeout(500);
  const hiddenTop = await page.evaluate(() => ({
    hidden: document.documentElement.getAttribute("data-toolbar-hidden"),
    top: document.querySelector(".table-sticky") ?
      document.querySelector(".table-sticky").getBoundingClientRect().top : null,
  }));
  record("sticky mirror docks to the viewport top when the toolbar auto-hides",
    hiddenTop.hidden === "true" && Math.abs(hiddenTop.top - 0) < 1.5);
  // Find open: the mirror sits below toolbar + Find bar (96 after the slide).
  await page.evaluate(() => window.scrollBy(0, -300));
  await page.waitForTimeout(400);
  await page.keyboard.press("Control+f");
  await page.waitForTimeout(500);
  const findTop = await page.evaluate(() => ({
    find: Boolean(document.documentElement.getAttribute("data-find")),
    top: document.querySelector(".table-sticky") ?
      document.querySelector(".table-sticky").getBoundingClientRect().top : null,
  }));
  record("sticky mirror follows the Find bar below the toolbar",
    findTop.find && Math.abs(findTop.top - 96) < 1.5);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  // Lifecycle: past the table, headerless tables, print, replacement.
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(300);
  const past = await page.evaluate(() => !document.querySelector(".table-sticky"));
  await page.evaluate(() => {
    const scrollers = document.querySelectorAll(".table-scroll");
    const target = scrollers[scrollers.length - 1];
    window.scrollTo(0, target.getBoundingClientRect().top + window.scrollY + 30);
  });
  await page.waitForTimeout(350);
  const noMirror = await page.evaluate(() => !document.querySelector(".table-sticky"));
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  await page.waitForTimeout(100);
  const printed = await page.evaluate(() => !document.querySelector(".table-sticky"));
  // A real beforeprint is always followed by afterprint, which returns
  // the app to its screen presentation; mirror that lifecycle.
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await page.waitForTimeout(100);
  await page.evaluate(() => window.MDHtml.openMarkdown("# Fresh\n\nNo tables."));
  await page.waitForTimeout(200);
  const replaced = await page.evaluate(() => !document.querySelector(".table-sticky"));
  record("sticky mirror leaves when the table passes and never pins a headerless table",
    past && noMirror);
  record("print clears the mirror and replacement removes it", printed && replaced);

  // Later sections expect the default reading settings.
  await page.evaluate(() => window.MDHtml.settings.set("autoHide", "off"));
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);

  // Minified build (1.9.4): no token leftovers, no raw <!-- anywhere
  // (the containment contract), and a compact artifact.
  const artifactText = fs.readFileSync(ARTIFACT, "utf8");
  // 1.9.6: the configuration model (core/config.js), the session store
  // and the settings menus grew the artifact past the old 400 KB guard;
  // the ceiling tracks the compact build, not a fixed product size.
  record("minified artifact is token-free, comment-free and compact",
    !artifactText.includes("__WB_INLINE") &&
    !artifactText.includes("<!--") &&
    artifactText.length < 420000,
    `size=${artifactText.length}`);

  // ---- Export embeds document properties; the print PDF carries the title ----
  await page.evaluate(() => window.MDHtml.openMarkdown("# Export metadata\n\nBody text."));
  await page.waitForTimeout(120);
  await page.evaluate(() => {
    window.MDHtml.metaDialog.open();
    document.getElementById("meta-edit").click();
    document.getElementById("mf-title").value = "Export metadata";
    document.getElementById("mf-desc").value = 'A description with "quotes" to prove escaping.';
    document.getElementById("mf-author").value = "Ada Lovelace\nGrace Hopper";
    document.getElementById("mf-date").value = "2026-12-16";
    document.getElementById("mf-modified").value = "2026-12-17";
    document.getElementById("mf-canonical").value = "https://example.com/export-metadata";
    window.MDHtml.metaDialog.save();
    window.MDHtml.metaDialog.close();
  });
  await page.waitForTimeout(120);
  await page.click("#btn-more");
  await page.click("#mi-file");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.click("#mi-download"),
  ]);
  const exported = fs.readFileSync(await download.path(), "utf8");
  const fmExpected =
    exported.startsWith("---\n") &&
    exported.includes('title: "Export metadata"') &&
    exported.includes('description: "A description with \\"quotes\\" to prove escaping."') &&
    exported.includes('author: ["Ada Lovelace","Grace Hopper"]') &&
    exported.includes('date: "2026-12-16"') &&
    exported.includes('modified: "2026-12-17"') &&
    exported.includes('canonical: "https://example.com/export-metadata"') &&
    exported.endsWith("---\n# Export metadata\n\nBody text.");
  record("Download .md embeds the document properties as YAML front matter",
    fmExpected && download.suggestedFilename() === "export-metadata.md",
    `file=${download.suggestedFilename()}`);

  // Re-importing the exported file restores the same properties.
  await page.evaluate((source) => window.MDHtml.openMarkdown(source), exported);
  await page.waitForTimeout(120);
  const roundtrip = await page.evaluate(() => {
    window.MDHtml.metaDialog.open();
    const read = (id) => document.getElementById(id).textContent.trim();
    const out = {
      title: document.title,
      author: read("meta-read-author"),
      desc: read("meta-read-description"),
      date: read("meta-read-date"),
      modified: read("meta-read-modified"),
      canonical: read("meta-read-canonical"),
    };
    window.MDHtml.metaDialog.close();
    return out;
  });
  record("re-importing the exported file restores the same properties",
    roundtrip.title === "Export metadata" &&
    roundtrip.author.includes("Ada Lovelace") && roundtrip.author.includes("Grace Hopper") &&
    roundtrip.desc === 'A description with "quotes" to prove escaping.' &&
    roundtrip.date === "December 16, 2026" && roundtrip.modified === "December 17, 2026" &&
    roundtrip.canonical === "https://example.com/export-metadata",
    JSON.stringify(roundtrip));

  // A document without metadata downloads with its original bytes.
  await page.evaluate(() => window.MDHtml.openMarkdown("# Plain\n\ntext"));
  await page.waitForTimeout(120);
  await page.click("#btn-more");
  await page.click("#mi-file");
  const [plainDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.click("#mi-download"),
  ]);
  const plain = fs.readFileSync(await plainDownload.path(), "utf8");
  record("documents without metadata download byte-for-byte", plain === "# Plain\n\ntext",
    JSON.stringify(plain.slice(0, 70)));

  // Print / save as PDF: no contents page is rendered, and the PDF
  // Title metadata carries the effective document title.
  await page.evaluate(() => window.MDHtml.openMarkdown("# Print title\n\ntext"));
  await page.waitForTimeout(120);
  const printTitle = await page.evaluate(() => document.title);
  await page.evaluate(() => document.documentElement.setAttribute("data-printing", "true"));
  const pdfPrint = await page.pdf({ printBackground: true });
  await page.evaluate(() => document.documentElement.removeAttribute("data-printing"));
  record("print PDF carries the effective document title",
    pdfPrint.includes(Buffer.from("/Title")) && pdfPrint.includes(Buffer.from(printTitle)),
    `title=${printTitle}`);

  // The palette input is the documented exception: bare focus, no ring.
  await page.keyboard.press("Control+k");
  await page.waitForTimeout(250);
  await check("palette input keeps its bare focus styling (documented exception)", () => {
    const input = document.getElementById("palette-input");
    input.focus();
    const css = getComputedStyle(input);
    return css.boxShadow === "none" && css.borderTopWidth === "0px" && css.outlineStyle === "none";
  });
  await page.keyboard.press("Escape");

  // ---- Carried from the retired v1.9.2 focused form smoke: the two
  // visual-surface regressions that only a real renderer can see — the
  // recessed URL row and the native calendar icon, in both themes. ----
  await page.evaluate(() => window.MDHtml.openMarkdown("---\ntitle: Form surfaces\n---\n\n# Form surfaces\n\nBody."));
  await page.waitForTimeout(120);
  await page.evaluate(() => window.MDHtml.openUrlDialog.open());
  const urlLight = await page.evaluate(() => {
    const row = document.querySelector(".openurl-row");
    const panel = document.getElementById("openurl-panel");
    return {
      bg: getComputedStyle(row).backgroundColor,
      border: getComputedStyle(row).borderColor,
      panel: getComputedStyle(panel).backgroundColor,
    };
  });
  await page.evaluate(() => window.MDHtml.settings.set("theme", "dark"));
  await page.waitForTimeout(220);
  const urlDark = await page.evaluate(() => {
    const row = document.querySelector(".openurl-row");
    const panel = document.getElementById("openurl-panel");
    return {
      bg: getComputedStyle(row).backgroundColor,
      border: getComputedStyle(row).borderColor,
      panel: getComputedStyle(panel).backgroundColor,
    };
  });
  await page.evaluate(() => window.MDHtml.settings.set("theme", "auto"));
  await page.evaluate(() => window.MDHtml.openUrlDialog.close());
  record("URL field keeps a distinct surface and defined edge in light mode",
    urlLight.bg !== urlLight.panel &&
    urlLight.border !== "rgba(0, 0, 0, 0)" && urlLight.border !== "rgb(255, 255, 255)",
    JSON.stringify(urlLight));
  record("URL field keeps a distinct surface and defined edge in dark mode",
    urlDark.bg !== urlDark.panel &&
    urlDark.border !== "rgba(0, 0, 0, 0)" && urlDark.border !== "rgb(13, 17, 23)",
    JSON.stringify(urlDark));

  await page.evaluate(() => window.MDHtml.metaDialog.open());
  await page.locator("#meta-edit").click();
  const dateLight = await page.evaluate(() => {
    const field = document.getElementById("mf-date");
    const icon = getComputedStyle(field, "::-webkit-calendar-picker-indicator");
    return {
      scheme: getComputedStyle(field).colorScheme,
      display: icon.display,
      visibility: icon.visibility,
      opacity: icon.opacity,
    };
  });
  await page.evaluate(() => window.MDHtml.settings.set("theme", "dark"));
  await page.waitForTimeout(220);
  const dateDark = await page.evaluate(() => {
    const field = document.getElementById("mf-date");
    const icon = getComputedStyle(field, "::-webkit-calendar-picker-indicator");
    return {
      scheme: getComputedStyle(field).colorScheme,
      display: icon.display,
      visibility: icon.visibility,
      opacity: icon.opacity,
    };
  });
  await page.evaluate(() => window.MDHtml.settings.set("theme", "auto"));
  await page.evaluate(() => window.MDHtml.metaDialog.close());
  record("native calendar icon remains visible against light date fields",
    dateLight.scheme === "light" && dateLight.display === "block" &&
    dateLight.visibility === "visible" && dateLight.opacity === "1",
    JSON.stringify(dateLight));
  record("native calendar icon remains visible against dark date fields",
    dateDark.scheme === "dark" && dateDark.display === "block" &&
    dateDark.visibility === "visible" && dateDark.opacity === "1",
    JSON.stringify(dateDark));

  pageErrors.push(...page2Errors);
  pageErrors.push(...page3Errors);
  record("no uncaught page errors in source or published views", pageErrors.length === 0,
    pageErrors.slice(0, 4).join(" | "));
  await browser.close();

  const failed = results.filter(([, ok]) => !ok);
  console.log(`\nTOTAL ${results.length} PASS ${results.length - failed.length} FAIL ${failed.length}`);
  if (failed.length) process.exit(1);
}

main().catch((error) => {
  console.error("browser-smoke: " + (error && error.stack ? error.stack : error));
  process.exit(1);
});
