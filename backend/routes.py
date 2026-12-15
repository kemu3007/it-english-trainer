"""IT英語コーチの HTTP ルート。すべて持ち主だけが使える。

進捗はアプリのストレージ（キー progress）に保存する。採点結果は
サーバー側で記録する（画面から合否を送らせない AI 採点のステップ 2・3・5）。
自動採点のステップ 0（読む）・1・4 だけは、画面の判定結果を受け取って記録する。
"""
from __future__ import annotations

import asyncio
import pathlib
from dataclasses import dataclass

from aiohttp import web

from . import curriculum, grader, speech
from .content import TRACKS, ContentError, find, load_content

CONTENT_DIR = pathlib.Path(__file__).resolve().parent.parent / "content"
AI_TIMEOUT = 90
# 採点用セッションは前の依頼を引きずらない指示を毎回入れているが、会話が長くなると
# 遅く高くなるので、この回数ごとに新しいセッションへ切り替える。
TURNS_PER_SESSION = 30

try:
    from kiro_crew.apps.route_registry import AppRoute as Route
except Exception:  # テスト環境
    @dataclass
    class Route:
        method: str
        path: str
        handler: object


class State:
    def __init__(self):
        self.ctx = None
        self.content: dict | None = None
        self.progress: dict | None = None
        self.lock = asyncio.Lock()
        self.turns_used = 0
        self.session_gen = 0


S = State()


def reset_state():
    global S
    S = State()


def content() -> dict:
    if S.content is None:
        S.content = load_content(CONTENT_DIR)
    return S.content


# ---------------------------------------------------------------- storage

def _storage():
    return getattr(S.ctx, "storage", None) if S.ctx is not None else None


async def load_progress() -> dict:
    if S.progress is None:
        stored = None
        store = _storage()
        if store is not None:
            stored = await asyncio.to_thread(store.get, "progress")
        progress = curriculum.empty_progress()
        if isinstance(stored, dict):
            if isinstance(stored.get("records"), dict):
                progress["records"] = stored["records"]
            progress["unlock_all"] = bool(stored.get("unlock_all"))
        S.progress = progress
    return S.progress


async def save_progress() -> None:
    store = _storage()
    if store is not None and S.progress is not None:
        await asyncio.to_thread(store.set, "progress", S.progress)


async def record(step: int, item_id: str, passed: bool, score: int | None) -> dict:
    async with S.lock:
        progress = await load_progress()
        rec = curriculum.apply_result(progress, step, item_id, passed, score)
        await save_progress()
        return dict(rec)


# ---------------------------------------------------------------- helpers

async def json_body(request) -> dict:
    try:
        body = await request.json()
    except Exception:
        raise ValueError("送信内容を読み取れません。") from None
    if not isinstance(body, dict):
        raise ValueError("送信内容の形式が正しくありません。")
    return body


async def respond(request, ctx, action, operation="english_read"):
    S.ctx = S.ctx or ctx
    denied = await ctx.require_owner(request, operation)
    if denied is not None:
        return denied
    try:
        data = await action()
        return web.json_response(data, headers={"Cache-Control": "no-store"})
    except ValueError as exc:
        return web.json_response({"error": str(exc)}, status=400)
    except ContentError as exc:
        ctx.logger.error("IT English content invalid: %s", exc.problems[:5])
        return web.json_response({"error": "教材ファイルに誤りがあります。"}, status=500)
    except Exception:
        ctx.logger.exception("IT English request failed")
        return web.json_response({"error": "処理に失敗しました。"}, status=500)


def _item(kind: str, item_id) -> dict:
    if not isinstance(item_id, str):
        raise ValueError("問題が指定されていません。")
    item = find(content(), kind, item_id)
    if item is None:
        raise ValueError("問題が見つかりません。")
    return item


async def _require_open(item: dict, step: int) -> None:
    progress = await load_progress()
    if not curriculum.is_open(content(), progress, item["level"], step, item.get("track", "it")):
        raise ValueError("このステップはまだ開いていません。前のステップをクリアしてください。")


async def ask_ai(ctx, prompt: str) -> str:
    turns = getattr(ctx, "turns", None)
    if turns is None:
        raise ValueError("AI 採点を使うには、アプリの詳細画面で権限（agentTurns）を承認してください。")
    if S.turns_used >= TURNS_PER_SESSION:
        S.session_gen += 1
        S.turns_used = 0
    S.turns_used += 1
    key = f"it-english-coach-grader{S.session_gen}"
    try:
        return await turns.run(key, prompt, agent=grader.AGENT, timeout_secs=AI_TIMEOUT)
    except asyncio.TimeoutError:
        raise ValueError("AI の採点が時間内に終わりませんでした。もう一度試してください。") from None
    except ValueError:
        raise
    except Exception as exc:  # noqa: BLE001 - 拒否やプロバイダーのエラー
        ctx.logger.warning("IT English grading failed: %s", type(exc).__name__)
        raise ValueError("AI を呼び出せませんでした。少し待ってからもう一度試してください。") from None


async def _audio_text(body: dict) -> str:
    try:
        raw, ext = speech.decode_audio(body.get("audio"), body.get("mime"))
        return await speech.transcribe(raw, ext)
    except speech.SpeechError as exc:
        raise ValueError(str(exc)) from None


# ---------------------------------------------------------------- routes

async def get_content(request, ctx):
    async def run():
        data = content()
        tracks = [{"key": k, "title": t["title"], "desc": t["desc"], "categories": t["categories"]}
                  for k, t in TRACKS.items()]
        return {"stages": curriculum.STAGES, "steps": curriculum.STEPS, "tracks": tracks, **data}
    return await respond(request, ctx, run)


async def get_progress(request, ctx):
    async def run():
        progress = await load_progress()
        return {"overview": {t: curriculum.overview(content(), progress, t) for t in curriculum.TRACKS},
                "records": progress["records"],
                "unlock_all": progress["unlock_all"], "ai": getattr(ctx, "turns", None) is not None}
    return await respond(request, ctx, run)


async def post_result(request, ctx):
    """自動採点（ステップ 0・1・4）の結果を記録する。"""
    async def run():
        body = await json_body(request)
        step = body.get("step")
        kinds = {0: "lessons", 1: "phrases", 4: "scenarios"}
        if isinstance(step, bool) or step not in kinds:
            raise ValueError("このステップの結果は記録できません。")
        item = _item(kinds[step], body.get("id"))
        await _require_open(item, step)
        rec = await record(step, item["id"], body.get("passed") is True, None)
        return {"record": rec}
    return await respond(request, ctx, run, "english_write")


async def post_settings(request, ctx):
    async def run():
        body = await json_body(request)
        async with S.lock:
            progress = await load_progress()
            if "unlock_all" in body:
                progress["unlock_all"] = body["unlock_all"] is True
            await save_progress()
        return {"unlock_all": progress["unlock_all"]}
    return await respond(request, ctx, run, "english_write")


async def post_reset(request, ctx):
    async def run():
        body = await json_body(request)
        if body.get("confirm") != "reset":
            raise ValueError("リセットの確認がありません。")
        async with S.lock:
            S.progress = curriculum.empty_progress()
            await save_progress()
        return {"ok": True}
    return await respond(request, ctx, run, "english_write")


async def post_grade_say(request, ctx):
    """ステップ 2: 日本語→英語を Haiku が採点。"""
    async def run():
        body = await json_body(request)
        phrase = _item("phrases", body.get("id"))
        await _require_open(phrase, 2)
        result = grader.parse("translate", await ask_ai(ctx, grader.translate_prompt(phrase, body.get("answer"))))
        result["record"] = await record(2, phrase["id"], result["passed"], result["score"])
        result["model"] = phrase["en"]
        return result
    return await respond(request, ctx, run, "english_ai")


async def post_grade_reading(request, ctx):
    """ステップ 3: 音読を文字起こしし、お手本との比較と Haiku の助言を返す。"""
    async def run():
        body = await json_body(request)
        phrase = _item("phrases", body.get("id"))
        await _require_open(phrase, 3)
        heard = await _audio_text(body)
        diff = speech.word_diff(phrase["en"], heard)
        result = grader.parse("reading", await ask_ai(ctx, grader.reading_prompt(phrase, heard, diff)))
        # 聞き取れた語が 6 割未満なら、AI の点が高くても合格にしない（音声認識の結果を優先）。
        if diff["match_pct"] < 60:
            result["score"] = min(result["score"], diff["match_pct"])
            result["passed"] = False
            result["verdict"] = "retry"
        result.update(heard=heard, diff=diff)
        result["record"] = await record(3, phrase["id"], result["passed"], result["score"])
        return result
    return await respond(request, ctx, run, "english_ai")


async def post_grade_writing(request, ctx):
    async def run():
        body = await json_body(request)
        task = _item("writing", body.get("id"))
        await _require_open(task, 5)
        reply = await ask_ai(ctx, grader.writing_prompt(task, body.get("answer")))
        result = grader.parse("writing", reply, requirements=len(task["requirements"]))
        result["record"] = await record(5, task["id"], result["passed"], result["score"])
        return result
    return await respond(request, ctx, run, "english_ai")


async def post_grade_speaking(request, ctx):
    async def run():
        body = await json_body(request)
        task = _item("speaking", body.get("id"))
        await _require_open(task, 5)
        heard = await _audio_text(body)
        result = grader.parse("speaking", await ask_ai(ctx, grader.speaking_prompt(task, heard)))
        result["heard"] = heard
        result["record"] = await record(5, task["id"], result["passed"], result["score"])
        return result
    return await respond(request, ctx, run, "english_ai")


def register_routes(ctx):
    S.ctx = ctx
    return [
        Route("GET", "/content", get_content),
        Route("GET", "/progress", get_progress),
        Route("POST", "/progress/result", post_result),
        Route("POST", "/progress/settings", post_settings),
        Route("POST", "/progress/reset", post_reset),
        Route("POST", "/grade/say", post_grade_say),
        Route("POST", "/grade/reading", post_grade_reading),
        Route("POST", "/grade/writing", post_grade_writing),
        Route("POST", "/grade/speaking", post_grade_speaking),
    ]
