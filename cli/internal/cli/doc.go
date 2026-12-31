// Package cli owns the user-facing command surface: flags, help text,
// version reporting and exit codes (0 success, 1 usage, 2 runtime/IO,
// 3 configuration error under --strict). The canonical surface is
// documented in docs/api/cli.md and must not drift from it.
//
// Status: scaffolded in v1.9.7.
package cli
