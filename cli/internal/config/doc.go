// Package config implements the compile-time subset of the five
// precedence chains defined by docs/api/config-precedence.md (normative)
// and core/config.js (authoritative implementation).
//
// Chains (low -> high): mode — Boot API < Compiled < Frontmatter < GUI;
// document source — Boot API < Compiled < GUI (with the compiled-document
// exception); view — Compiled < Frontmatter < Boot API < GUI; export and
// print — Frontmatter < Compiled < Boot API < GUI. An undefined value
// never overrides; explicit false/0 are defined values; invalid values
// warn and do not block. `resolve` reports per-key provenance.
//
// Status: scaffolded in v1.9.7.
package config
