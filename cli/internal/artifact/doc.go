// Package artifact embeds the application shell the binary compiles
// against (go:embed of a build-wired copy of dist/index.html).
//
// go:embed cannot reference files outside the module, so scripts/
// build-all.sh copies dist/index.html into this package immediately
// before `go build` — the same pattern the application uses for its own
// assembly. A binary can never be ambiguous about which shell version it
// emits: `mdhtml version --json` reports both versions together.
//
// Status: scaffolded in v1.9.7.
package artifact
