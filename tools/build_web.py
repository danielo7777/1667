#!/usr/bin/env python3
"""Buduje jednoplikową wersję przeglądarkową: dist/index.html.

Skleja pliki web/js/*.js (w stałej kolejności) w jeden <script> wstawiony
w miejsce znacznika <!--SCRIPTS--> w web/index.html. Bez zależności zewnętrznych.
"""
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
ORDER = ["data.js", "map.js", "game.js", "ai.js", "bake.js", "models.js", "units.js", "art.js", "render.js", "ui.js", "app.js"]
MARK = "<!--SCRIPTS-->"


def main() -> int:
    html = (ROOT / "web" / "index.html").read_text(encoding="utf-8")
    if MARK not in html:
        print("Brak znacznika " + MARK, file=sys.stderr)
        return 1
    parts = []
    for name in ORDER:
        src = (ROOT / "web" / "js" / name).read_text(encoding="utf-8")
        if "</script" in src.lower():
            print("Niedozwolone </script> w " + name, file=sys.stderr)
            return 1
        parts.append("<script>\n// ---- " + name + " ----\n" + src + "\n</script>")
    out = html.replace(MARK, "\n".join(parts))
    dist = ROOT / "dist"
    dist.mkdir(exist_ok=True)
    (dist / "index.html").write_text(out, encoding="utf-8")
    print("Zbudowano dist/index.html (%d bajtów, %d modułów)" % (len(out.encode("utf-8")), len(ORDER)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
