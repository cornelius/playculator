#!/usr/bin/env bash
# Copies the files that make up the static site into the given output directory.
set -euo pipefail

out="${1:-_site}"
mkdir -p "$out"
cp -r index.html sw.js manifest.webmanifest icon.svg css js games "$out/"
touch "$out/.nojekyll"

# Optional: record the repository URL (e.g. https://github.com/owner/repo) so PR previews
# can link back to their pull request.
if [[ -n "${REPO_URL:-}" ]]; then
  if [[ ! "$REPO_URL" =~ ^https://[A-Za-z0-9.-]+(/[A-Za-z0-9._-]+){2}$ ]]; then
    echo "REPO_URL must look like https://host/owner/repo, got: $REPO_URL" >&2
    exit 1
  fi
  sed -i "s|<meta name=\"playculator:repo-url\" content=\"\">|<meta name=\"playculator:repo-url\" content=\"$REPO_URL\">|" "$out/index.html"
  grep -qF "content=\"$REPO_URL\"" "$out/index.html"
fi
