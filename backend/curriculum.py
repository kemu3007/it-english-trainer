"""段階（stage）とステップ（step）の定義、進捗の計算。I/O なし。

コース（track）は IT ポジション（it）とビジネス英語（business）の 2 つ。
進捗と鍵はコースごとに別。各コースに段階 1 基礎 → 2 実務 → 3 応用 があり、
各段階に同じステップがある。

  0 読む     テキスト（レッスン）を読み、確認問題に答える（自動採点）
  1 覚える   フレーズの穴埋め・並び替え（自動採点）
  2 言う     瞬間英作文。日本語を見て英語を書き、Haiku が採点
  3 発音     フレーズを音読し、音声認識と Haiku が採点
  4 場面     状況に合う返答を 4 択から選ぶ（自動採点）
  5 実践     ライティングとスピーキングの課題を Haiku が採点

ステップは、その中の問題の 80% 以上に一度合格するとクリア。
ステップ 0（読む）は段階が開いていればいつでも読め、鍵の条件には入らない（先に読むのを勧める）。
ステップ 2 以降は前のステップがクリアで開く。次の段階は、今の段階の
ステップ 1〜4 がすべてクリアで開く（ステップ 5 は時間がかかるため条件にしない）。
設定で「すべて開放」にすると、鍵を無視して選べる。
"""
from __future__ import annotations

STAGES = [
    {"level": 1, "title": "基礎", "desc": "毎日使う短い定型句。朝会・Slack・報告など。"},
    {"level": 2, "title": "実務", "desc": "依頼・確認・意見。レビュー・会議・見積もり・要件確認。"},
    {"level": 3, "title": "応用", "desc": "配慮・説明・交渉。障害対応・設計議論・顧客対応。"},
]
TRACKS = ("it", "business")
STEPS = [
    {"step": 0, "key": "read", "title": "読む", "source": "lessons", "ai": False,
     "desc": "テキストを読み、重要表現・文法・語彙を確認する。確認問題に全問正解で読了。"},
    {"step": 1, "key": "learn", "title": "覚える", "source": "phrases", "ai": False,
     "desc": "穴埋めと並び替えで、定型表現の形を覚える。"},
    {"step": 2, "key": "say", "title": "言う", "source": "phrases", "ai": True,
     "desc": "日本語を見て英語を書く。AI が意味・文法・自然さを採点する。"},
    {"step": 3, "key": "pron", "title": "発音", "source": "phrases", "ai": True,
     "desc": "英文を音読する。音声認識の結果から AI が発音のコツを返す。"},
    {"step": 4, "key": "scene", "title": "場面", "source": "scenarios", "ai": False,
     "desc": "状況と相手の発言から、最も適切な返答を選ぶ。"},
    {"step": 5, "key": "practice", "title": "実践", "source": "tasks", "ai": True,
     "desc": "Slack・メール・レビューを書き、ロールプレイで話す。AI が添削する。"},
]
CLEAR_RATIO = 0.8
STAGE_GATE_STEPS = (1, 2, 3, 4)


def _pick(items, level, track):
    return [it for it in items if it["level"] == level and it.get("track", "it") == track]


def step_items(content: dict, level: int, step: int, track: str = "it") -> list[dict]:
    """そのステップで出題する問題。返す各要素は {kind, id}。"""
    if step == 0:
        return [{"kind": "lesson", "id": x["id"]} for x in _pick(content.get("lessons", []), level, track)]
    if step in (1, 2, 3):
        return [{"kind": "phrase", "id": p["id"]} for p in _pick(content["phrases"], level, track)]
    if step == 4:
        return [{"kind": "scenario", "id": s["id"]} for s in _pick(content["scenarios"], level, track)]
    return ([{"kind": "writing", "id": w["id"]} for w in _pick(content["writing"], level, track)]
            + [{"kind": "speaking", "id": s["id"]} for s in _pick(content["speaking"], level, track)])


def record_key(level: int, step: int, item_id: str) -> str:
    # 同じフレーズでもステップ 1〜3 で別に記録する（覚えた・言えた・発音できたは別の力のため）。
    return f"{step}:{item_id}"


def empty_progress() -> dict:
    return {"records": {}, "unlock_all": False}


def apply_result(progress: dict, step: int, item_id: str, passed: bool, score: int | None = None) -> dict:
    """1 回の回答を記録する。best は最高点、passed は一度でも合格したか。"""
    records = progress.setdefault("records", {})
    key = record_key(0, step, item_id)
    rec = records.get(key) or {"tries": 0, "ok": 0, "passed": False, "best": None}
    rec["tries"] += 1
    if passed:
        rec["ok"] += 1
        rec["passed"] = True
    if score is not None:
        rec["best"] = score if rec["best"] is None else max(rec["best"], score)
    records[key] = rec
    return rec


def step_status(content: dict, progress: dict, level: int, step: int, track: str = "it") -> dict:
    items = step_items(content, level, step, track)
    records = progress.get("records", {})
    passed = sum(1 for it in items if (records.get(record_key(level, step, it["id"])) or {}).get("passed"))
    total = len(items)
    need = -(-total * 8 // 10) if total else 0          # ceil(total * 0.8)
    return {"total": total, "passed": passed, "need": need, "cleared": total > 0 and passed >= need}


def overview(content: dict, progress: dict, track: str = "it") -> list[dict]:
    """そのコースの、段階ごとのステップ状態と鍵。"""
    unlock_all = bool(progress.get("unlock_all"))
    out = []
    prev_stage_done = True
    for stage in STAGES:
        lv = stage["level"]
        steps = []
        prev_cleared = True
        for st in STEPS:
            status = step_status(content, progress, lv, st["step"], track)
            if st["step"] == 0:
                # 読むステップは段階が開いていれば読める。次のステップの鍵には関わらない。
                steps.append(dict(st, **status, open=unlock_all or prev_stage_done))
                continue
            open_ = unlock_all or (prev_stage_done and prev_cleared)
            steps.append(dict(st, **status, open=open_))
            prev_cleared = status["cleared"]
        gate = all(s["cleared"] for s in steps if s["step"] in STAGE_GATE_STEPS)
        out.append(dict(stage, open=unlock_all or prev_stage_done, steps=steps, done=gate))
        prev_stage_done = prev_stage_done and gate
    return out


def is_open(content: dict, progress: dict, level: int, step: int, track: str = "it") -> bool:
    for stage in overview(content, progress, track):
        if stage["level"] == level:
            for st in stage["steps"]:
                if st["step"] == step:
                    return st["open"]
    return False
