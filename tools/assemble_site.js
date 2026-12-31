#!/usr/bin/env node
"use strict";

/* Assemble the deployable mdhtml.online payload into dist/site/.
 *
 * Sources (all from the repository, nothing fetched):
 *   dist/index.html        -> dist/site/index.html   (byte-identical)
 *   worker/public/*        -> dist/site/*            (llms.txt, robots.txt, favicon)
 *   docs/**                -> dist/site/docs/**      (raw markdown, as-is)
 *   skills/**              -> dist/site/skills/**    (served verbatim)
 *   dist/cli/* (when built)-> dist/site/cli/vX.Y.Z/* and dist/site/cli/latest/
 *                            (+ VERSION; SHA256SUMS written for what is copied)
 *
 * The Worker serves assets first (see worker/wrangler.toml), so every file
 * placed here is served at its own path; non-asset routes (/mcp) go to the
 * Worker script. The result is portable: the same payload works on any
 * static host.
 *
 * Run from the repository root after `node build.js`:
 *   node tools/assemble_site.js
 */
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const ROOT = path.resolve(__dirname, "..");
const SITE = path.join(ROOT, "dist", "site");

function fail(message) {
    console.error("assemble-site: FATAL — " + message);
    process.exit(1);
}

function readJson(rel) {
    return JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));
}

function copyFile(from, to) {
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to);
}

function mirrorDir(fromDir, toDir, filter) {
    let count = 0;
    const walk = (dir) => {
        for (const name of fs.readdirSync(dir).sort()) {
            const abs = path.join(dir, name);
            const rel = path.relative(fromDir, abs);
            if (fs.statSync(abs).isDirectory()) walk(abs);
            else if (!filter || filter(rel, abs)) {
                copyFile(abs, path.join(toDir, rel));
                count++;
            }
        }
    };
    if (fs.existsSync(fromDir)) walk(fromDir);
    return count;
}

/* ---- inputs and checks -------------------------------------------------- */

const pkg = readJson("package.json");
const artifact = path.join(ROOT, "dist", "index.html");
if (!fs.existsSync(artifact)) fail("dist/index.html is missing — run 'node build.js' first");
const artifactBytes = fs.readFileSync(artifact, "utf8");
if (!artifactBytes.includes(`APP_VERSION = "${pkg.version}"`)) {
    fail(`dist/index.html does not carry the current runtime version ${pkg.version}`);
}
for (const staticFile of ["llms.txt", "robots.txt", "favicon.ico"]) {
    if (!fs.existsSync(path.join(ROOT, "worker", "public", staticFile))) {
        fail(`worker/public/${staticFile} is missing`);
    }
}
if (!fs.existsSync(path.join(ROOT, "AGENTS.md"))) fail("AGENTS.md is missing");

/* ---- assemble ----------------------------------------------------------- */

fs.rmSync(SITE, { recursive: true, force: true });

/* 1. The application — the artifact bytes, served at / and /index.html. */
copyFile(artifact, path.join(SITE, "index.html"));

/* 2. Site-root statics. */
for (const name of ["llms.txt", "robots.txt", "favicon.ico"]) {
    copyFile(path.join(ROOT, "worker", "public", name), path.join(SITE, name));
}

/* 3. The one prose tree, served as raw markdown. */
const docsCount = mirrorDir(
    path.join(ROOT, "docs"), path.join(SITE, "docs"),
    (rel) => rel.endsWith(".md"),
);

/* 4. Agent skill bundles, served verbatim. */
const skillsCount = mirrorDir(
    path.join(ROOT, "skills"), path.join(SITE, "skills"),
    (rel) => rel.endsWith(".md"),
);

/* 5. CLI binaries — attached when the release matrix has been built into
      dist/cli/ (Phase 3). Until then /cli/ simply does not exist on the
      site and llms.txt says so; nothing half-empty is ever published. */
let cliNote = "deferred — no binaries in dist/cli/ (the CLI ships in a later phase)";
const cliDir = path.join(ROOT, "dist", "cli");
if (fs.existsSync(cliDir) && fs.readdirSync(cliDir).length) {
    const versionDir = path.join(SITE, "cli", `v${pkg.version}`);
    const latestDir = path.join(SITE, "cli", "latest");
    const sums = [];
    for (const name of fs.readdirSync(cliDir).sort()) {
        const abs = path.join(cliDir, name);
        if (!fs.statSync(abs).isFile()) continue;
        copyFile(abs, path.join(versionDir, name));
        copyFile(abs, path.join(latestDir, name));
        sums.push(`${crypto.createHash("sha256").update(fs.readFileSync(abs)).digest("hex")}  ${name}`);
    }
    const sumText = sums.join("\n") + "\n";
    fs.writeFileSync(path.join(versionDir, "SHA256SUMS"), sumText, "utf8");
    fs.writeFileSync(path.join(latestDir, "SHA256SUMS"), sumText, "utf8");
    fs.writeFileSync(path.join(latestDir, "VERSION"), `${pkg.version}\n`, "utf8");
    cliNote = `${sums.length} binaries under /cli/v${pkg.version}/ and /cli/latest/ (+ VERSION, SHA256SUMS)`;
}

/* ---- report ------------------------------------------------------------- */

const indexBytes = fs.statSync(path.join(SITE, "index.html")).size;
const sha = crypto.createHash("sha256").update(artifactBytes, "utf8").digest("hex");
console.log("assemble-site: " + path.relative(ROOT, SITE));
console.log(`  index.html        ${indexBytes} bytes (sha256 ${sha.slice(0, 16)}…)`);
console.log(`  statics           llms.txt, robots.txt, favicon.ico`);
console.log(`  docs              ${docsCount} markdown files`);
console.log(`  skills            ${skillsCount} files`);
console.log(`  cli               ${cliNote}`);
console.log("done.");
