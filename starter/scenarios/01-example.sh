#!/usr/bin/env bash
# Hidden acceptance scenario. Replace with an end-to-end check of the real product.
# $1 is the app directory. Exit non-zero on failure and print why.
set -euo pipefail
cd "$1"
test -f package.json || { echo "package.json missing"; exit 1; }
