"""教材ファイルの形式チェック。

使い方: python3 tools/validate_content.py
問題があれば一覧を出して終了コード 1、なければ件数を出して 0。
backend/content.py と同じ規則を使う（アプリ起動時にも同じ検査が走る）。
"""
from __future__ import annotations

import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from backend.content import load_content, ContentError  # noqa: E402


def main() -> int:
    try:
        data = load_content(ROOT / "content")
    except ContentError as exc:
        print("教材にエラーがあります:")
        for line in exc.problems:
            print(" -", line)
        return 1
    for name in ("lessons", "phrases", "scenarios", "writing", "speaking"):
        items = data[name]
        counts = {}
        for item in items:
            k = f"{item['track']}-{item['level']}"
            counts[k] = counts.get(k, 0) + 1
        print(f"{name}: {len(items)} 件 {dict(sorted(counts.items()))}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
