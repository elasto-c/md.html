// Package frontmatter mirrors the application's hand-rolled YAML subset
// parser (src/js/app/markdown/parser.js + core/config.js intake).
//
// The accepted keys: document metadata, mode, the nine v-* view
// parameters, export-frontmatter, export-file-menu and print. Values
// accept the bare and quoted/JSON-flow forms the application itself
// writes. Malformed values produce warnings, never corruption — the
// non-blocking warning philosophy is part of the parity contract.
//
// Status: scaffolded in v1.9.7 (see tests/golden/README.md).
package frontmatter
