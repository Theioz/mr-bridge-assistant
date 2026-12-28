#!/usr/bin/env python3
"""Fail when web/src uses a CSS variable that nothing defines (#794).

An undefined var(--x) makes the whole declaration invalid, so the element silently inherits its
parent's value: no build, type or lint error. A fallback does not excuse one, because the fallback
is then the only value ever used. Run from the repo root.
"""

import re
import sys
from pathlib import Path

SRC = Path("web/src")
files = {p: p.read_text() for ext in ("css", "ts", "tsx") for p in SRC.rglob(f"*.{ext}")}

defined: set[str] = set()
for path, text in files.items():
    if path.suffix == ".css":
        defined |= set(re.findall(r"(--[\w-]+)\s*:", text))
    else:
        # style={{ "--x": ... }} (optionally ["--x" as string]) and next/font's `variable: "--x"`.
        defined |= set(re.findall(r"""["'`](--[\w-]+)["'`](?:\s+as\s+\w+)?\s*\]?\s*:""", text))
        defined |= set(re.findall(r"""variable:\s*["'](--[\w-]+)["']""", text))

missing = [
    f"{path}:{number}: {name}"
    for path, text in sorted(files.items())
    for number, line in enumerate(text.splitlines(), 1)
    for name in re.findall(r"var\(\s*(--[\w-]+)", line)
    if name not in defined
]
if missing:
    print("\n".join(missing))
    sys.exit(1)
