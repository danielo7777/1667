#!/usr/bin/env bash
# Pełny zestaw testów:
#  1) składnia wszystkich modułów JS,
#  2) testy logiki silnika w Node (tests/run_tests.js),
#  3) test E2E w headless Google Chrome przez CDP (tests/browser/e2e_cdp.mjs).
# Krok 3 wymaga Google Chrome (zmienna CHROME, domyślnie /usr/bin/google-chrome).
set -euo pipefail
cd "$(dirname "$0")/.."
for f in web/js/*.js; do node --check "$f"; done
echo "składnia: OK"
node tests/run_tests.js
node tests/browser/e2e_cdp.mjs
