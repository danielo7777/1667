#!/usr/bin/env bash
# Buduje wersję przeglądarkową i otwiera ją w domyślnej przeglądarce.
set -euo pipefail
cd "$(dirname "$0")/.."
python3 tools/build_web.py
target="$PWD/dist/index.html"
if command -v xdg-open >/dev/null 2>&1; then xdg-open "$target"
elif command -v open >/dev/null 2>&1; then open "$target"
else echo "Otwórz w przeglądarce: $target"
fi
