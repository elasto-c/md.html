#!/usr/bin/env node
"use strict";

/* Language-profile regression check (v1.9.7 maintenance closure).
 *
 * md.html's implementation profile is five languages: JavaScript, Go,
 * HTML, CSS and Shell. Python and TypeScript were removed as
 * implementation languages in the v1.9.7 language-profile slimming; they
 * remain supported as user-content and syntax-highlighting languages.
 * This verifier guards that implementation decision with named checks:
 *
 *   1. no Python/TypeScript implementation sources in the maintained trees;
 *   2. no Python/TypeScript toolchain configuration residue;
 *   3. no Python setup or TypeScript compilation in active workflows;
 *   4. no TypeScript tooling in the root or MCP package manifests;
 *   5. the root and MCP packages declare identical Node.js engine ranges;
 *   6. the MCP package remains plain JavaScript ES modules;
 *   7. the Playwright driver stays a locked root development dependency
 *      while the maintained browser suites still use it.
 *
 * This is deliberately NOT a prose scanner. Documentation, code fences,
 * syntax-highlighting grammars and user-authored examples may legitimately
 * mention Python or TypeScript (docs/DEVELOPMENT.md records the policy).
 * Only machine-executable surfaces are inspected: maintained-tree
 * filenames, toolchain configuration files, package manifests and active
 * GitHub Actions workflows. Dependency-free (node:fs and node:path only),
 * deterministic, no network access, no git dependency.
 */
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const rel = (file) => path.relative(ROOT, file).split(path.sep).join("/");

/* Policy tables. Explicit and documented; extend deliberately rather than
 * broadening this into a generic repository scanner. */

// Implementation source extensions that must not reappear.
const FORBIDDEN_EXTENSIONS = new Set([
    ".py", ".pyw", ".pyi",           // Python sources
    ".ts", ".tsx", ".mts", ".cts",   // TypeScript sources (incl. .d.ts)
]);

// Python/TypeScript environment and compiler configuration residue.
// Generic multi-language files (package.json, package-lock.json, Makefile,
// Markdown, JSON/YAML configuration) are deliberately NOT listed.
const PYTHON_SETUP_BASENAMES = new Set([
    "pipfile", "pipfile.lock", "pyproject.toml", "setup.py", "setup.cfg",
    "tox.ini", ".python-version", "uv.lock",
]);
const SETUP_NAME_TESTS = [
    [/^requirements[\w.-]*\.txt$/i, "Python requirements file"],
    [/^tsconfig.*\.json$/i, "TypeScript project configuration"],
    [/\.tsbuildinfo$/i, "TypeScript incremental build state"],
];

// First-party implementation and tooling trees, scanned recursively, plus
// the repository root's top level. Generated/external trees are excluded.
const MAINTAINED_DIRECTORIES = ["src", "tools", "cli", "mcp", "worker", "build"];
const EXCLUDED_DIRECTORY_NAMES = new Set([".git", "node_modules", "dist", "release-assets"]);

// TypeScript tooling that must not return as a direct dependency or script
// requirement of the root or MCP packages.
const TYPESCRIPT_PACKAGES = new Set([
    "typescript", "ts-node", "ts-node-dev", "tsx", "ttsc", "ts-patch",
]);
const TYPESCRIPT_COMMAND = /\b(?:tsc|ts-node|tsserver|tsx)\b/;
const TYPESCRIPT_SOURCE_REF = /\.(?:ts|tsx|mts|cts)\b/;

// Python/TypeScript usage that must not reappear in an active workflow.
const WORKFLOW_FORBIDDEN_PATTERNS = [
    [/actions\/setup-python/, "uses actions/setup-python"],
    [/\bpip3?\s+install\b/, "installs Python packages with pip"],
    [/requirements[\w.-]*\.txt/, "references a Python requirements file"],
    [/\bpython3?\s+(?:-[cm]\b|[\w.\/$"']*\.pyw?\b)/, "invokes the Python runtime"],
    [/\b(?:tsc|ts-node|tsserver|tsx)\b/, "runs TypeScript compilation tooling"],
];

/* Harness, following the sibling verifiers' conventions. */

let passed = 0;
let failed = 0;
function check(name, problems, detail = "") {
    const ok = problems.length === 0;
    console.log(`[${ok ? "PASS" : "FAIL"}] ${name}${detail ? ` — ${detail}` : ""}`);
    for (const problem of problems.slice(0, 12)) console.log(`        - ${problem}`);
    if (problems.length > 12) console.log(`        - … and ${problems.length - 12} more`);
    if (ok) passed++;
    else failed++;
}

/* File discovery: never follow symlinks; skip generated/external trees. */

function walk(directory) {
    const files = [];
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
        if (entry.isSymbolicLink()) continue;
        const full = path.join(directory, entry.name);
        if (entry.isDirectory()) {
            if (EXCLUDED_DIRECTORY_NAMES.has(entry.name)) continue;
            files.push(...walk(full));
        } else if (entry.isFile()) {
            files.push(full);
        }
    }
    return files;
}

function collectMaintainedFiles() {
    const files = [];
    for (const entry of fs.readdirSync(ROOT, { withFileTypes: true })) {
        if (entry.isFile() && !entry.isSymbolicLink()) files.push(path.join(ROOT, entry.name));
    }
    for (const directory of MAINTAINED_DIRECTORIES) {
        const full = path.join(ROOT, directory);
        if (fs.existsSync(full)) files.push(...walk(full));
    }
    return files;
}

const maintainedFiles = collectMaintainedFiles();

/* 1. Forbidden implementation sources. */

const forbiddenSources = [];
for (const file of maintainedFiles) {
    const extension = path.extname(file).toLowerCase();
    if (FORBIDDEN_EXTENSIONS.has(extension)) {
        const family = [".py", ".pyw", ".pyi"].includes(extension) ? "Python" : "TypeScript";
        forbiddenSources.push(`${rel(file)} (${family} implementation source)`);
    }
}
check("no Python or TypeScript implementation sources in the maintained trees",
    forbiddenSources);

/* 2. Toolchain configuration residue. */

const toolchainResidue = [];
for (const file of maintainedFiles) {
    const base = path.basename(file).toLowerCase();
    if (PYTHON_SETUP_BASENAMES.has(base)) {
        toolchainResidue.push(`${rel(file)} (Python environment file)`);
        continue;
    }
    for (const [pattern, label] of SETUP_NAME_TESTS) {
        if (pattern.test(base)) toolchainResidue.push(`${rel(file)} (${label})`);
    }
}
check("no Python or TypeScript toolchain configuration residue", toolchainResidue);

/* 3. Active workflow inspection. */

const workflowsDirectory = path.join(ROOT, ".github", "workflows");
const workflowFiles = fs.existsSync(workflowsDirectory)
    ? fs.readdirSync(workflowsDirectory)
        .filter((name) => /\.ya?ml$/i.test(name))
        .map((name) => path.join(workflowsDirectory, name))
        .sort()
    : [];
const workflowProblems = [];
for (const file of workflowFiles) {
    const text = read(rel(file));
    for (const [pattern, label] of WORKFLOW_FORBIDDEN_PATTERNS) {
        const match = text.match(pattern);
        if (match) workflowProblems.push(`${rel(file)}: ${label} ("${match[0]}")`);
    }
}
check("no Python setup or TypeScript compilation in active workflows",
    workflowProblems, `${workflowFiles.length} workflow files inspected`);

/* 4. Root and MCP package manifests. */

const rootPkg = JSON.parse(read("package.json"));
const mcpPkg = JSON.parse(read("mcp/package.json"));
const lock = JSON.parse(read("package-lock.json"));

const manifestProblems = [];
for (const [manifest, label] of [[rootPkg, "package.json"], [mcpPkg, "mcp/package.json"]]) {
    for (const section of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"]) {
        for (const name of Object.keys(manifest[section] || {})) {
            if (TYPESCRIPT_PACKAGES.has(name)) {
                manifestProblems.push(`${label}: ${section} reintroduces "${name}"`);
            }
        }
    }
    for (const [script, command] of Object.entries(manifest.scripts || {})) {
        if (TYPESCRIPT_COMMAND.test(command)) {
            manifestProblems.push(`${label}: scripts.${script} runs TypeScript tooling ("${command}")`);
        }
    }
}
check("no TypeScript tooling in the root or MCP package manifests", manifestProblems);

/* 5. Node.js engine alignment (exact string equality is required). */

const engineProblems = [];
const rootEngines = rootPkg.engines && rootPkg.engines.node;
const mcpEngines = mcpPkg.engines && mcpPkg.engines.node;
if (!rootEngines) engineProblems.push("package.json: engines.node is missing");
if (!mcpEngines) engineProblems.push("mcp/package.json: engines.node is missing");
if (rootEngines && mcpEngines && rootEngines !== mcpEngines) {
    engineProblems.push(
        `mcp/package.json engines.node ("${mcpEngines}") differs from the root package ("${rootEngines}")`);
}
check("the MCP package declares the same Node.js engine range as the root package",
    engineProblems,
    rootEngines && mcpEngines && rootEngines === mcpEngines ? `both declare "${rootEngines}"` : "");

/* 6. The MCP package stays plain JavaScript ES modules. */

const mcpProblems = [];
if (mcpPkg.type !== "module") {
    mcpProblems.push(
        `mcp/package.json: "type" is ${JSON.stringify(mcpPkg.type)}; the scaffold is plain JavaScript ESM ("module")`);
}
for (const script of ["start", "check"]) {
    const command = mcpPkg.scripts && mcpPkg.scripts[script];
    if (command === undefined) continue;
    if (TYPESCRIPT_SOURCE_REF.test(command) || TYPESCRIPT_COMMAND.test(command)) {
        mcpProblems.push(`mcp/package.json: scripts.${script} no longer targets plain JavaScript ("${command}")`);
    }
}
for (const field of ["main", "module"]) {
    const value = mcpPkg[field];
    if (typeof value === "string" && TYPESCRIPT_SOURCE_REF.test(value)) {
        mcpProblems.push(`mcp/package.json: ${field} points at a TypeScript source ("${value}")`);
    }
}
check("the MCP package remains plain JavaScript ES modules", mcpProblems);

/* 7. The Playwright driver stays locked for the maintained browser suites. */

const browserSuites = maintainedFiles.filter((file) =>
    file.startsWith(path.join(ROOT, "tools") + path.sep) &&
    file.endsWith(".js") &&
    /require\(\s*["']playwright["']\)|from\s+["']playwright["']/.test(fs.readFileSync(file, "utf8")));
const playwrightProblems = [];
if (browserSuites.length > 0) {
    if (!rootPkg.devDependencies || !rootPkg.devDependencies.playwright) {
        playwrightProblems.push(
            "package.json: devDependencies no longer declare the playwright driver (required by the maintained browser suites)");
    }
    if (!lock.packages || !lock.packages["node_modules/playwright"]) {
        playwrightProblems.push("package-lock.json: the playwright driver is no longer locked");
    }
}
check("the Playwright driver stays a locked root development dependency for the browser suites",
    playwrightProblems,
    browserSuites.length ? `used by ${browserSuites.map(rel).join(", ")}` : "no maintained suite currently requires it");

console.log(`\nFive-language implementation profile checks: ${passed} passed / ${failed} failed / ${passed + failed} total`);
if (failed) process.exit(1);
