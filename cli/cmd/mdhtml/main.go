// Command mdhtml is the md.html compiler driver.
//
// Status: scaffolded in v1.9.7. The command surface, naming rules and
// parity contract are fixed by docs/api/cli.md and docs/spec/v1.9.7.md;
// the working implementation lands in a later phase. This entry point
// wires the canonical CLI furniture (version, help, exit codes) so the
// binary exists, compiles and reports honestly from day one.
package main

import (
	"fmt"
	"os"
)

// cliVersion is the CLI's own semver. It shares the project release
// cadence: a binary stamped X.Y.Z compiles against the X.Y.Z shell.
const cliVersion = "1.9.7"

// artifactVersion is the version of the application shell the binary
// embeds. With the compiler implemented it is stamped at build time
// from package.json (see scripts/build-all.sh); it is declared here so
// `mdhtml version` can never disagree with the release it belongs to.
const artifactVersion = "1.9.7"

const scaffoldNotice = "mdhtml: %s is scaffolded — the working implementation lands in a later phase (see docs/api/cli.md)\n"

const usage = `mdhtml — the md.html compiler driver

Usage:

  mdhtml render <input.md> [-o <out>] [--mode full|publish] [view flags] [export flags]
                 render the document as .app.md.html (full) or .md.html (publish)
  mdhtml render new [-o <out>] [--mode full|publish]
                 render the embedded default document -> new.app.md.html / new.md.html
  mdhtml serve  <input.md> [--port 6464] [--no-watch] [--open]
                 localhost live preview with reload
  mdhtml watch  <input.md> -o <out> [--debounce 150ms]
                 headless recompile-on-save
  mdhtml resolve <input.md> [--json]
                 print the resolved configuration with per-key provenance
  mdhtml version [--json]
  mdhtml help [command]

Input '-' reads stdin; '-o -' writes stdout.

Exit codes: 0 success · 1 usage · 2 runtime/IO · 3 configuration error (--strict only)

Full reference: https://mdhtml.online/docs/api/cli.md
`

func main() {
	args := os.Args[1:]
	if len(args) == 0 {
		fmt.Fprint(os.Stdout, usage)
		os.Exit(0)
	}
	cmd, rest := args[0], args[1:]
	switch cmd {
	case "version":
		returnCode := versionCommand(rest)
		os.Exit(returnCode)
	case "help", "--help", "-h":
		fmt.Fprint(os.Stdout, usage)
		os.Exit(0)
	case "render", "serve", "watch", "resolve":
		// The command surface is fixed; the implementations arrive with
		// the CLI phase. Report honestly rather than partially working.
		fmt.Fprintf(os.Stderr, scaffoldNotice, cmd)
		os.Exit(2)
	default:
		fmt.Fprintf(os.Stderr, "mdhtml: unknown command %q\n\n", cmd)
		fmt.Fprint(os.Stderr, usage)
		os.Exit(1)
	}
}

func versionCommand(args []string) int {
	json := false
	for _, arg := range args {
		switch arg {
		case "--json":
			json = true
		default:
			fmt.Fprintf(os.Stderr, "mdhtml version: unknown flag %q\n", arg)
			return 1
		}
	}
	if json {
		fmt.Printf("{\"cli\":\"%s\",\"artifact\":\"%s\"}\n", cliVersion, artifactVersion)
	} else {
		fmt.Printf("mdhtml %s (artifact %s)\n", cliVersion, artifactVersion)
	}
	return 0
}
