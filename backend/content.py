"""教材の読み込みと検査。

教材は content/*.json に置く。起動時にここで全件を検査し、
形式の誤りがあれば ContentError で止める（壊れた問題を出題しないため）。

段階（level）
  1 基礎   短い定型句。朝会・Slack・報告など毎日使うもの
  2 実務   レビュー・会議・見積もり・要件確認など、やり取りが必要なもの
  3 応用   障害対応・設計議論・顧客対応・交渉など、配慮や説明が要るもの
"""
from __future__ import annotations

import json
import pathlib
import re

# コース（track）ごとの分野。各教材の track は分野から決まる（JSON には書かない）。
TRACKS = {
    "it": {
        "title": "IT ポジション",
        "desc": "エンジニア・SRE・QA・PM・データ・セキュリティなど、IT 職の現場で使う英語。",
        "categories": [
            "朝会・スクラム", "Slack・チャット", "報告・メール", "コードレビュー", "会議・調整",
            "見積もり・スケジュール", "要件・仕様確認", "リリース・デプロイ", "障害対応",
            "設計・技術議論", "顧客対応", "1on1・キャリア",
            "SRE・インフラ", "QA・テスト", "PM・プロダクト", "データ・分析", "セキュリティ", "面接・自己紹介",
        ],
    },
    "business": {
        "title": "ビジネス英語",
        "desc": "職種を問わず使う、メール・電話・会議・プレゼン・交渉・社外対応の英語。",
        "categories": [
            "ビジネスメール", "電話・オンライン会議", "プレゼン", "交渉・商談",
            "雑談・ネットワーキング", "依頼・社内調整", "謝罪・クレーム対応", "出張・来客対応",
        ],
    },
}
CATEGORIES = [c for t in TRACKS.values() for c in t["categories"]]
TRACK_OF = {c: key for key, t in TRACKS.items() for c in t["categories"]}
LEVELS = (1, 2, 3)
WRITING_FORMATS = ("slack", "email", "pr_comment", "ticket", "doc")
PASSAGE_TYPES = ("dialogue", "email", "slack", "document", "presentation")
ID_RE = re.compile(r"^[a-z]{2}-\d{2,3}$")
FILES = ("lessons", "phrases", "scenarios", "writing", "speaking")


class ContentError(Exception):
    def __init__(self, problems: list[str]):
        super().__init__("; ".join(problems[:5]))
        self.problems = problems


def _text(v, max_len=400) -> bool:
    return isinstance(v, str) and 0 < len(v.strip()) <= max_len


def _check_common(item, where, problems, seen):
    if not isinstance(item, dict):
        problems.append(f"{where}: オブジェクトではありません")
        return False
    iid = item.get("id")
    if not isinstance(iid, str) or not ID_RE.match(iid):
        problems.append(f"{where}: id が不正です（例: ph-01）: {iid!r}")
    elif iid in seen:
        problems.append(f"{where}: id が重複しています: {iid}")
    else:
        seen.add(iid)
    if item.get("category") not in CATEGORIES:
        problems.append(f"{iid}: category が一覧にありません: {item.get('category')!r}")
    if item.get("level") not in LEVELS:
        problems.append(f"{iid}: level は 1〜3 です: {item.get('level')!r}")
    return True


def check_phrase(p, problems):
    iid = p.get("id")
    for k in ("ja", "en", "key", "note", "pron"):
        if not _text(p.get(k)):
            problems.append(f"{iid}: {k} がありません")
    en, key = p.get("en") or "", p.get("key") or ""
    if key and en.count(key) != 1:
        problems.append(f"{iid}: key「{key}」は en にちょうど1回含めてください")
    ds = p.get("distractors")
    if not isinstance(ds, list) or len(ds) != 3 or not all(_text(d, 80) for d in ds):
        problems.append(f"{iid}: distractors は文字列3つです")
    elif len({key, *ds}) != 4:
        problems.append(f"{iid}: distractors が正答または互いに重複しています")
    if len(en.split()) > 22:
        problems.append(f"{iid}: en が長すぎます（22語まで）")


def check_scenario(s, problems):
    iid = s.get("id")
    if not _text(s.get("situation")):
        problems.append(f"{iid}: situation がありません")
    if "message" in s and s["message"] is not None and not _text(s["message"]):
        problems.append(f"{iid}: message が空です")
    cs = s.get("choices")
    if not isinstance(cs, list) or len(cs) != 4:
        problems.append(f"{iid}: choices は4つです")
        return
    if sum(1 for c in cs if isinstance(c, dict) and c.get("best") is True) != 1:
        problems.append(f"{iid}: best はちょうど1つです")
    if not all(isinstance(c, dict) and _text(c.get("en")) and _text(c.get("why")) for c in cs):
        problems.append(f"{iid}: 各選択肢に en と why が必要です")
    elif len({c["en"] for c in cs}) != 4:
        problems.append(f"{iid}: 選択肢の英文が重複しています")


def check_writing(w, problems):
    iid = w.get("id")
    if w.get("format") not in WRITING_FORMATS:
        problems.append(f"{iid}: format は {WRITING_FORMATS} のいずれかです")
    for k in ("title", "situation"):
        if not _text(w.get(k)):
            problems.append(f"{iid}: {k} がありません")
    if not _text(w.get("model_answer"), 1500):
        problems.append(f"{iid}: model_answer がありません")
    req = w.get("requirements")
    if not isinstance(req, list) or not 2 <= len(req) <= 5 or not all(_text(r, 200) for r in req):
        problems.append(f"{iid}: requirements は2〜5個の文字列です")
    kp = w.get("key_phrases")
    if not isinstance(kp, list) or not 1 <= len(kp) <= 5 or not all(_text(k, 80) for k in kp):
        problems.append(f"{iid}: key_phrases は1〜5個の文字列です")
    elif _text(w.get("model_answer"), 1500):
        low = w["model_answer"].lower()
        missing = [k for k in kp if k.lower() not in low]
        if missing:
            problems.append(f"{iid}: key_phrases が model_answer にありません: {missing}")


def check_speaking(s, problems):
    iid = s.get("id")
    for k in ("situation", "goal", "model_answer"):
        if not _text(s.get(k), 600):
            problems.append(f"{iid}: {k} がありません")
    if "prompt_en" in s and s["prompt_en"] is not None and not _text(s["prompt_en"]):
        problems.append(f"{iid}: prompt_en が空です")
    kp = s.get("key_phrases")
    if not isinstance(kp, list) or not 1 <= len(kp) <= 4 or not all(_text(k, 80) for k in kp):
        problems.append(f"{iid}: key_phrases は1〜4個の文字列です")
    elif _text(s.get("model_answer"), 600):
        low = s["model_answer"].lower()
        missing = [k for k in kp if k.lower() not in low]
        if missing:
            problems.append(f"{iid}: key_phrases が model_answer にありません: {missing}")
    if _text(s.get("model_answer"), 600) and len(s["model_answer"].split()) > 60:
        problems.append(f"{iid}: model_answer は60語までにしてください（話す練習のため）")


def check_lesson(le, problems):
    """テキスト（レッスン）。本文・表現・文法・語彙・確認問題を持つ。"""
    iid = le.get("id")
    for k in ("title", "goal"):
        if not _text(le.get(k), 120):
            problems.append(f"{iid}: {k} がありません（120字まで）")
    if not _text(le.get("intro"), 600):
        problems.append(f"{iid}: intro がありません（600字まで）")
    pa = le.get("passage")
    text = ""
    if not isinstance(pa, dict) or pa.get("type") not in PASSAGE_TYPES:
        problems.append(f"{iid}: passage.type は {PASSAGE_TYPES} のいずれかです")
    else:
        if "title" in pa and pa["title"] is not None and not _text(pa["title"], 160):
            problems.append(f"{iid}: passage.title が空です")
        lines = pa.get("lines")
        if not isinstance(lines, list) or not 4 <= len(lines) <= 16:
            problems.append(f"{iid}: passage.lines は4〜16行です")
        else:
            for n, ln in enumerate(lines):
                if not isinstance(ln, dict) or not _text(ln.get("en"), 600) or not _text(ln.get("ja"), 600):
                    problems.append(f"{iid}: passage.lines[{n}] に en と ja が必要です")
                elif pa["type"] == "dialogue" and not _text(ln.get("speaker"), 40):
                    problems.append(f"{iid}: 会話の passage.lines[{n}] に speaker が必要です")
            text = " ".join(ln.get("en", "") for ln in lines if isinstance(ln, dict)).lower()
            words = len(text.split())
            if not 50 <= words <= 400:
                problems.append(f"{iid}: 本文は50〜400語にしてください（現在 {words} 語）")
    ex = le.get("expressions")
    if not isinstance(ex, list) or not 3 <= len(ex) <= 6:
        problems.append(f"{iid}: expressions は3〜6個です")
    else:
        for n, e in enumerate(ex):
            if not isinstance(e, dict) or not all(_text(e.get(k), 300) for k in ("en", "ja", "note")):
                problems.append(f"{iid}: expressions[{n}] に en・ja・note が必要です")
            elif text and e["en"].lower().rstrip(".!?") not in text:
                problems.append(f"{iid}: expressions[{n}]「{e['en']}」が本文にありません")
    gr = le.get("grammar")
    if not isinstance(gr, dict) or not _text(gr.get("title"), 80) or not _text(gr.get("explain"), 800):
        problems.append(f"{iid}: grammar に title と explain が必要です")
    else:
        exs = gr.get("examples")
        if not isinstance(exs, list) or not 2 <= len(exs) <= 4 or not all(
                isinstance(x, dict) and _text(x.get("en"), 300) and _text(x.get("ja"), 300) for x in exs):
            problems.append(f"{iid}: grammar.examples は en・ja を持つ2〜4個です")
    vo = le.get("vocab")
    if not isinstance(vo, list) or not 4 <= len(vo) <= 10 or not all(
            isinstance(v, dict) and _text(v.get("en"), 80) and _text(v.get("ja"), 120) for v in vo):
        problems.append(f"{iid}: vocab は en・ja を持つ4〜10個です")
    ck = le.get("check")
    if not isinstance(ck, list) or not 2 <= len(ck) <= 4:
        problems.append(f"{iid}: check は2〜4問です")
    else:
        for n, q in enumerate(ck):
            ch = q.get("choices") if isinstance(q, dict) else None
            ok = (isinstance(q, dict) and _text(q.get("q"), 300) and _text(q.get("why"), 400)
                  and isinstance(ch, list) and 3 <= len(ch) <= 4 and all(_text(c, 200) for c in ch)
                  and len(set(ch)) == len(ch)
                  and isinstance(q.get("answer"), int) and not isinstance(q.get("answer"), bool)
                  and 0 <= q["answer"] < len(ch))
            if not ok:
                problems.append(f"{iid}: check[{n}] は q・choices(3〜4)・answer(番号)・why が必要です")


CHECKS = {"lessons": check_lesson, "phrases": check_phrase, "scenarios": check_scenario,
          "writing": check_writing, "speaking": check_speaking}


def validate(data: dict) -> list[str]:
    problems: list[str] = []
    seen: set[str] = set()
    for name in FILES:
        items = data.get(name)
        if not isinstance(items, list) or not items:
            problems.append(f"{name}: 1件以上の配列が必要です")
            continue
        for i, item in enumerate(items):
            if _check_common(item, f"{name}[{i}]", problems, seen):
                CHECKS[name](item, problems)
    return problems


def load_content(directory) -> dict:
    directory = pathlib.Path(directory)
    data = {}
    problems = []
    for name in FILES:
        path = directory / f"{name}.json"
        try:
            data[name] = json.loads(path.read_text(encoding="utf-8"))
        except FileNotFoundError:
            problems.append(f"{path.name} がありません")
        except ValueError as exc:
            problems.append(f"{path.name} を JSON として読めません: {exc}")
    if problems:
        raise ContentError(problems)
    problems = validate(data)
    if problems:
        raise ContentError(problems)
    for items in data.values():
        for item in items:
            item["track"] = TRACK_OF[item["category"]]
    return data


def find(data: dict, kind: str, item_id: str) -> dict | None:
    for item in data.get(kind, []):
        if item.get("id") == item_id:
            return item
    return None
