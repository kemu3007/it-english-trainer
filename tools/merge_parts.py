"""content/parts/*.json を content/{phrases,scenarios,writing,speaking}.json にまとめる。"""
from __future__ import annotations

import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent / "content"
PARTS = {
    "phrases": ["phrases_a.json", "phrases_b.json"],
    "scenarios": ["scenarios.json"],
    "writing": ["writing.json"],
    "speaking": ["speaking.json"],
}


def main() -> None:
    for name, files in PARTS.items():
        items = []
        for f in files:
            items.extend(json.loads((ROOT / "parts" / f).read_text(encoding="utf-8")))
        (ROOT / f"{name}.json").write_text(json.dumps(items, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        print(name, len(items))


if __name__ == "__main__":
    main()
