"""教材の一部ファイルだけを検査する（分担して作るとき用）。

使い方: python3 tools/validate_part.py <phrases|scenarios|writing|speaking> <file.json>
"""
from __future__ import annotations

import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from backend.content import CHECKS, _check_common  # noqa: E402


def main() -> int:
    kind, path = sys.argv[1], pathlib.Path(sys.argv[2])
    items = json.loads(path.read_text(encoding="utf-8"))
    problems: list[str] = []
    seen: set[str] = set()
    for i, item in enumerate(items):
        if _check_common(item, f"{kind}[{i}]", problems, seen):
            CHECKS[kind](item, problems)
    counts: dict = {}
    for item in items:
        k = (item.get("level"), item.get("category"))
        counts[k] = counts.get(k, 0) + 1
    for line in problems:
        print("NG", line)
    print(f"{len(items)} 件, 問題 {len(problems)} 件")
    for (lv, cat), n in sorted(counts.items(), key=lambda x: (str(x[0][0]), str(x[0][1]))):
        print(f"  level {lv} {cat}: {n}")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
