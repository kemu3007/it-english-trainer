# IT英語コーチ（Kiro Crew アプリ）

IT の現場で使う英語を、3 段階 × 5 ステップで練習する Kiro Crew アプリです。英作文・ライティング・発音・スピーキングは、アプリ専用の採点エージェント（Claude Haiku、ツールなし）が採点します。

## 構成

| 段階 | 内容 |
| --- | --- |
| 1 基礎 | 毎日使う短い定型句（朝会・Slack・報告など） |
| 2 実務 | 依頼・確認・意見（レビュー・会議・見積もり・要件確認） |
| 3 応用 | 配慮・説明・交渉（障害対応・設計議論・顧客対応） |

各段階のステップ:

| ステップ | 練習 | 採点 |
| --- | --- | --- |
| 1 覚える | 穴埋め・並び替え | 自動 |
| 2 言う | 日本語を見て英語を書く（瞬間英作文） | Haiku |
| 3 発音 | 英文を音読して録音 → Kiro Crew の STT で英語として文字起こし → お手本と単語比較 → Haiku が発音のコツを返す | STT + Haiku |
| 4 場面 | 状況と相手の発言から最適な返答を 4 択で選ぶ。全選択肢に解説 | 自動 |
| 5 実践 | Slack・メール・PR レビュー・チケットを書く／ロールプレイで話す | Haiku（項目別の点数と添削） |

- ステップは、問題の 80%（切り上げ）に一度合格するとクリアで、次のステップが開きます。
- 次の段階は、今の段階のステップ 1〜4 をクリアすると開きます。
- 設定の「すべて開放」で、鍵を無視して選べます。
- AI 採点は 70 点以上で合格です。発音は、聞き取れた語が 6 割未満なら AI の点に関係なく不合格にします。

## 教材

| 種類 | 件数 |
| --- | --- |
| フレーズ（`content/phrases.json`） | 120（12 分野 × 10、段階 1:48 / 2:36 / 3:36） |
| 場面対応（`content/scenarios.json`） | 36（12 分野 × 3、段階ごとに 12） |
| ライティング課題（`content/writing.json`） | 24（Slack 8 / メール 8 / PR 4 / チケット 4） |
| スピーキング課題（`content/speaking.json`） | 24 |

教材は自作です。作成後に別の担当がネイティブ視点で全件を見直し、誤答が正解になりうる選択肢、ja と en の意味のずれ、強勢位置の誤り、場面対応の正答位置の偏りなどを直しています。

教材の形式チェック:

```sh
python3 tools/validate_content.py
```

アプリ起動時にも同じ検査が走り、誤りがあれば出題しません。

## 開発

```sh
# バックエンド（aiohttp が入った Python で実行）
/Applications/KiroCrew.app/Contents/Resources/backend-dist/kirocrew-backend-arm64/bin/python3 -m unittest discover -s tests -v
# UI
node --import ./tests/ui/register.mjs --test tests/ui/ui.test.mjs
```

インストール:

```sh
kirocrew app install /Users/ickw/.kiro/crew/workspace/it-english-coach
kirocrew app enable it-english-coach
```

ファイル:

- `backend/content.py` 教材の読み込みと検査
- `backend/curriculum.py` 段階・ステップ・クリア条件
- `backend/grader.py` Haiku へのプロンプトと回答の検証
- `backend/speech.py` 文字起こし（言語を英語に固定）と単語比較
- `backend/routes.py` HTTP ルート（持ち主だけ）
- `agents/it-english-coach-grader.json` 採点エージェント（claude-haiku-5.5、ツールなし）
- `ui/` 画面（段階マップ、各ステップ、フレーズ集、設定）
