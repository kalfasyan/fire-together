#!/usr/bin/env bash
# Build the public website into dist/: the page plus the precomputed examples it reads instead of
# a server. Used by Vercel and CI; see docs/site.md.
set -euo pipefail
cd "$(dirname "$0")/.."

if ! command -v uv >/dev/null; then # e.g. on Vercel: install uv (it also fetches Python)
  curl -LsSf https://astral.sh/uv/install.sh | sh
  export PATH="$HOME/.local/bin:$PATH"
fi

rm -rf dist
# Hugging Face sometimes limits downloads from shared build machines (HTTP 429). Finished
# downloads stay cached, so a later try picks up where the last one stopped.
for wait in 60 120 240 0; do
  if uv run --locked --no-dev --extra examples neurolens build --site --out dist; then exit 0; fi
  if [ "$wait" -gt 0 ]; then echo "Build failed; trying again in ${wait}s"; sleep "$wait"; fi
done
exit 1
