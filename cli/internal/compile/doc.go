// Package compile builds the MDHTML_COMPILED payload
// ({ v: 1, profile, mode, docRole, source, view, export, print }) and
// injects it into the application shell, mirroring the application's
// export path: documents/exporter.js (full) and documents/publication.js
// (publish). Output names follow the same rules, including
// new.app.md.html / new.md.html for `render new`.
//
// Status: scaffolded in v1.9.7.
package compile
