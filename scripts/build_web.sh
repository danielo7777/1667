#!/usr/bin/env bash
# Buduje dist/index.html (wersja przeglądarkowa, jeden plik, bez zależności).
set -euo pipefail
cd "$(dirname "$0")/.."
python3 tools/build_web.py
