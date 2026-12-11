const { test } = require("node:test");
const assert = require("node:assert/strict");
const { PHRASES } = require("../data.js");
const quiz = require("../quiz.js");

// 決定的な乱数（テストを安定させる）
function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x80000000;
  };
}

test("教材データ: 各問の key は en 中に1回だけ現れ、誤答は3つで正答と重ならない", () => {
  // 試験の目的: 穴埋め問題が1箇所に決まり、選択肢が重複しないこと
  for (const p of PHRASES) {
    assert.equal(p.en.split(p.key).length, 2, `key once: ${p.id}`);
    assert.equal(p.distractors.length, 3, `3 distractors: ${p.id}`);
    assert.ok(!p.distractors.includes(p.key), `no overlap: ${p.id}`);
    assert.ok(p.note && p.note.length > 0, `note: ${p.id}`);
  }
});

test("教材データ: id は一意で、カテゴリは6つ以上ある", () => {
  // 試験の目的: 回答の記録がid単位で混ざらないこと、分野の偏りがないこと
  const ids = new Set(PHRASES.map((p) => p.id));
  assert.equal(ids.size, PHRASES.length);
  const cats = new Set(PHRASES.map((p) => p.category));
  assert.ok(cats.size >= 6);
});

test("穴埋め: 空欄の文と正答を含む選択肢4つを作る（正常系）", () => {
  // 試験の目的: 空欄化と選択肢生成が正しいこと
  const q = quiz.makeFill(PHRASES[0], seeded(1));
  assert.ok(q.prompt.includes("____"));
  assert.equal(q.choices.length, 4);
  assert.ok(q.choices.includes(q.answer));
});

test("穴埋め: 正答を選ぶと正、誤答を選ぶと誤になる（正常系と異常系）", () => {
  // 試験の目的: 正答判定が選択肢の文字列で厳密に行われること
  const q = quiz.makeFill(PHRASES[0], seeded(2));
  assert.equal(quiz.checkFill(q, q.answer), true);
  const wrong = q.choices.find((c) => c !== q.answer);
  assert.equal(quiz.checkFill(q, wrong), false);
});

test("穴埋め: key が文中に無い、または複数回現れる場合は例外になる（異常系）", () => {
  // 試験の目的: 教材の誤りを出題時に検出できること
  assert.throws(() => quiz.makeFill({ id: "x", en: "Hello there.", key: "bye", distractors: [] }, Math.random));
  assert.throws(() => quiz.makeFill({ id: "y", en: "a a", key: "a", distractors: [] }, Math.random));
});

test("並び替え: 単語を全て含み、正しい順に並べると正解になる（正常系）", () => {
  // 試験の目的: 単語の欠落がなく、正答の判定が語順だけで決まること
  const item = PHRASES[1];
  const q = quiz.makeReorder(item, seeded(3));
  assert.equal([...q.tokens].sort().join(" "), [...item.en.split(" ")].sort().join(" "));
  assert.equal(quiz.checkReorder(q, item.en.split(" ")), true);
});

test("並び替え: 語順が違えば不正解になる（異常系・境界値）", () => {
  // 試験の目的: 同じ単語でも語順が違えば誤答になること
  const q = quiz.makeReorder(PHRASES[1], seeded(4));
  const reversed = [...PHRASES[1].en.split(" ")].reverse();
  assert.equal(quiz.checkReorder(q, reversed), false);
  assert.equal(quiz.checkReorder(q, PHRASES[1].en.split(" ").slice(1)), false);
});

test("正規化: 大文字小文字・句読点・余分な空白を無視する（境界値）", () => {
  // 試験の目的: 表記ゆれで不必要に不正解にならないこと
  assert.equal(quiz.normalize("  Looks  good to me. "), "looks good to me");
  assert.equal(quiz.normalize("I'm fine!"), quiz.normalize("I’m fine"));
});

test("出題セッション: 件数の上限を守り、mixed では3形式を順番に使う（正常系）", () => {
  // 試験の目的: 件数指定と形式の割り当てが期待通りであること
  const qs = quiz.buildSession({ items: PHRASES, mode: "mixed", count: 6, rnd: seeded(5) });
  assert.equal(qs.length, 6);
  assert.deepEqual(qs.map((q) => q.type), ["fill", "reorder", "translate", "fill", "reorder", "translate"]);
});

test("出題セッション: count=0 は全件、件数が教材より多い場合は教材数で止まる（境界値）", () => {
  // 試験の目的: 全件指定と上限超えの扱いが正しいこと
  assert.equal(quiz.buildSession({ items: PHRASES, count: 0, rnd: seeded(6) }).length, PHRASES.length);
  assert.equal(quiz.buildSession({ items: PHRASES, count: 999, rnd: seeded(6) }).length, PHRASES.length);
});

test("出題セッション: 苦手のみ指定では誤答が多い問題だけを出す（正常系と境界値）", () => {
  // 試験の目的: 苦手抽出が誤答数の比較で行われ、正答数が多いものを含まないこと
  const progress = {
    [PHRASES[0].id]: { ok: 0, ng: 2 },
    [PHRASES[1].id]: { ok: 3, ng: 1 },
    [PHRASES[2].id]: { ok: 1, ng: 1 }
  };
  const qs = quiz.buildSession({ items: PHRASES, mode: "fill", count: 0, progress, onlyWeak: true, rnd: seeded(7) });
  assert.deepEqual(qs.map((q) => q.id), [PHRASES[0].id]);
});

test("出題セッション: 苦手問題は先頭に並ぶ（優先順位）", () => {
  // 試験の目的: 苦手問題が先に出題されること
  const weakId = PHRASES[10].id;
  const progress = { [weakId]: { ok: 0, ng: 1 } };
  const qs = quiz.buildSession({ items: PHRASES, mode: "fill", count: 5, progress, rnd: seeded(8) });
  assert.equal(qs[0].id, weakId);
});
