"""content/parts/<種類>_*.json を既存の content/<種類>.json に追加する。

使い方: python3 tools/merge_parts.py
同じ id があれば parts 側で置き換える。追加後に id 順に並べる。
"""
from __future__ import annotations

import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent / "content"
KINDS = ("lessons", "phrases", "scenarios", "writing", "speaking")


def main() -> None:
    for kind in KINDS:
        path = ROOT / f"{kind}.json"
        items = json.loads(path.read_text(encoding="utf-8")) if path.exists() else []
        by_id = {it["id"]: it for it in items}
        for part in sorted((ROOT / "parts").glob(f"{kind}_*.json")):
            for it in json.loads(part.read_text(encoding="utf-8")):
                by_id[it["id"]] = it
        merged = sorted(by_id.values(), key=lambda it: it["id"])
        path.write_text(json.dumps(merged, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        print(kind, len(merged))


if __name__ == "__main__":
    main()
