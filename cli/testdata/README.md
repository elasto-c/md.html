# testdata

CLI unit fixtures live here when the Go implementation arrives (Phase 3).

The **parity fixtures are shared** and live in the repository root at
[`tests/golden/`](../../tests/golden/) — outside `cli/` and outside the
jsdom harness, so neither implementation owns the contract. Build wiring
copies or references them here at build time.
