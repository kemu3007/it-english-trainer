"""音声の文字起こしと、お手本との単語比較。

文字起こしは Kiro Crew 本体の STT（設定の provider。既定はローカル Whisper）を使う。
言語は英語に固定する（設定の auto のままだと、日本人の英語を日本語と判定することがあるため）。
"""
from __future__ import annotations

import asyncio
import base64
import dataclasses
import os
import re
import tempfile
import uuid

MAX_AUDIO_BYTES = 4 * 1024 * 1024       # 約 60 秒の Opus に十分
MIN_AUDIO_BYTES = 800
EXTENSIONS = {"audio/webm": ".webm", "audio/ogg": ".ogg", "audio/mp4": ".mp4", "audio/wav": ".wav",
              "audio/x-wav": ".wav", "audio/mpeg": ".mp3"}


class SpeechError(ValueError):
    pass


def decode_audio(b64: str, mime: str) -> tuple[bytes, str]:
    base_mime = (mime or "").split(";")[0].strip().lower()
    ext = EXTENSIONS.get(base_mime)
    if ext is None:
        raise SpeechError("この録音形式には対応していません。")
    if not isinstance(b64, str) or not b64:
        raise SpeechError("録音がありません。もう一度録音してください。")
    if len(b64) > MAX_AUDIO_BYTES * 4 // 3 + 8:
        raise SpeechError("録音が長すぎます。60 秒以内にしてください。")
    try:
        raw = base64.b64decode(b64, validate=True)
    except ValueError:
        raise SpeechError("録音を読み取れませんでした。もう一度録音してください。") from None
    if len(raw) < MIN_AUDIO_BYTES:
        raise SpeechError("録音が短すぎます。もう一度、はっきり話してください。")
    return raw, ext


async def _host_transcribe(path: str) -> str | None:
    from kiro_crew.config import KiroCrewConfig
    from kiro_crew.transcribe import transcribe_audio

    cfg = await asyncio.to_thread(KiroCrewConfig.load)
    stt = cfg.stt
    if dataclasses.is_dataclass(stt):
        stt = dataclasses.replace(stt, language_code="en")
    return await transcribe_audio(path, stt)


async def transcribe(raw: bytes, ext: str, transcriber=None) -> str:
    """文字起こしした英文を返す。聞き取れなければ SpeechError。"""
    transcriber = transcriber or _host_transcribe
    path = os.path.join(tempfile.gettempdir(), f"itec_{uuid.uuid4().hex}{ext}")
    try:
        await asyncio.to_thread(_write, path, raw)
        text = await transcriber(path)
    finally:
        try:
            os.remove(path)
        except OSError:
            pass
    if text is None:
        raise SpeechError("文字起こしに失敗しました。Kiro Crew の設定で音声入力（STT）が有効か確認してください。")
    text = text.strip()
    if not text:
        raise SpeechError("声を聞き取れませんでした。マイクに近づいて、もう一度話してください。")
    return text[:1500]


def _write(path: str, raw: bytes) -> None:
    with open(path, "wb") as f:
        f.write(raw)


# ---------------------------------------------------------------- word diff

_NUM = {"0": "zero", "1": "one", "2": "two", "3": "three", "4": "four", "5": "five", "6": "six",
        "7": "seven", "8": "eight", "9": "nine", "10": "ten"}


def words(text: str) -> list[str]:
    """比較用の単語列。大文字小文字・句読点・アポストロフィの違いを無視し、数字は英単語にそろえる。"""
    text = (text or "").lower().replace("’", "'").replace("‘", "'")
    text = re.sub(r"[^a-z0-9'%\- ]+", " ", text)
    text = text.replace("-", " ")
    out = []
    for w in text.split():
        w = w.strip("'")
        if not w:
            continue
        out.append(_NUM.get(w, w))
    return out


def word_diff(expected_text: str, heard_text: str) -> dict:
    a, b = words(expected_text), words(heard_text)
    dp = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]
    for i in range(len(a) - 1, -1, -1):
        for j in range(len(b) - 1, -1, -1):
            dp[i][j] = dp[i + 1][j + 1] + 1 if a[i] == b[j] else max(dp[i + 1][j], dp[i][j + 1])
    expected, extra = [], []
    i = j = 0
    while i < len(a) and j < len(b):
        if a[i] == b[j]:
            expected.append({"word": a[i], "ok": True})
            i += 1
            j += 1
        elif dp[i + 1][j] >= dp[i][j + 1]:
            expected.append({"word": a[i], "ok": False})
            i += 1
        else:
            extra.append(b[j])
            j += 1
    expected += [{"word": w, "ok": False} for w in a[i:]]
    extra += b[j:]
    matched = sum(1 for w in expected if w["ok"])
    total = len(a)
    return {"expected": expected, "extra": extra, "matched": matched, "total": total,
            "match_pct": round(matched * 100 / total) if total else 0}
