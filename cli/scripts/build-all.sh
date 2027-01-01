#!/usr/bin/env bash
# Build the mdhtml release matrix and enforce the 12 MB size gate.
#
# Status: scaffolded in v1.9.7. The matrix layout and the gate are the
# release contract (docs/api/cli.md); the Go implementation arrives with
# the CLI phase. Run from the repository root AFTER `node build.js` —
# the binary embeds dist/index.html.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
OUT="${ROOT}/dist/cli"
VERSION="$(node -e 'process.stdout.write(require(process.argv[1]).version)' "${ROOT}/package.json")"
SHELL_SRC="${ROOT}/dist/index.html"
EMBED_DST="${ROOT}/cli/internal/artifact"
MAX_BYTES=12000000 # 12 MB decimal — the hard gate (D7)

TARGETS=(
  "darwin/amd64"   "darwin/arm64"
  "linux/amd64"    "linux/arm64"
  "windows/amd64"  "windows/arm64"
)

command -v go >/dev/null || { echo "build-all: Go toolchain required"; exit 2; }
[ -f "${SHELL_SRC}" ] || { echo "build-all: ${SHELL_SRC} missing — run 'node build.js' first"; exit 2; }

# go:embed cannot reference files outside the module: stage the shell.
cp "${SHELL_SRC}" "${EMBED_DST}/shell.html"

mkdir -p "${OUT}"
for target in "${TARGETS[@]}"; do
  os="${target%/*}"; arch="${target#*/}"
  ext=""; [ "${os}" = "windows" ] && ext=".exe"
  name="mdhtml-v${VERSION}-${os}-${arch}${ext}"
  echo "building ${name}"
  CGO_ENABLED=0 GOOS="${os}" GOARCH="${arch}" \
    go build -trimpath -ldflags "-s -w" -o "${OUT}/${name}" ./cmd/mdhtml
  size=$(wc -c < "${OUT}/${name}")
  if [ "${size}" -gt "${MAX_BYTES}" ]; then
    echo "build-all: FAIL — ${name} is ${size} bytes (gate: ${MAX_BYTES})"
    exit 1
  fi
  echo "  ${size} bytes — within the ${MAX_BYTES} byte gate"
done

echo "build-all: all targets within the 12 MB gate; output in ${OUT}"
