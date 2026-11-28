#!/usr/bin/env bash
# Copies the files that make up the static site into the given output directory.
set -euo pipefail

out="${1:-_site}"
mkdir -p "$out"
cp -r index.html sw.js manifest.webmanifest icon.svg css js games "$out/"
touch "$out/.nojekyll"
