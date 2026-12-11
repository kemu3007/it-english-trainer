const { test } = require("node:test");
const assert = require("node:assert/strict");
const { PHRASES, SCENARIOS } = require("../data.js");
const quiz = require("../quiz.js");

// 決定的な乱数（テストを安定させる）
function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x80000000;
  };
}

test("教材データ: 各表現の key は en 中に1回だけ現れ、誤答は3つで正答と重ならない", () => {
  // 試験の目的: 穴埋め問題が1箇所に決まり、選択肢が重複しないこと
  for (const p of PHRASES) {
    assert.equal(p.en.split(p.key).length, 2, `key once: ${p.id}`);
    assert.equal(p.distractors.length, 3, `3 distractors: ${p.id}`);
    assert.equal(new Set([p.key, ...p.distractors]).size, 4, `no overlap: ${p.id}`);
    assert.ok(p.note && p.note.length > 0, `note: ${p.id}`);
  }
});

test("教材データ: 英作文のキーフレーズは正規化後も模範解答に含まれる", () => {
  // 試験の目的: 模範解答そのものを入力したときにキーフレーズ判定が成立すること
  for (const p of PHRASES) {
    const q = quiz.makeTranslate(p);
    assert.equal(quiz.usesKeyPhrase(q, p.en), true, p.id);
  }
});

test("教材データ: id は表現と場面を通して一意で、分野は12以上ある", () => {
  // 試験の目的: 回答の記録がid単位で混ざらないこと、分野の偏りがないこと
  const all = [...PHRASES, ...SCENARIOS].map((x) => x.id);
  assert.equal(new Set(all).size, all.length);
  assert.ok(new Set(PHRASES.map((p) => p.category)).size >= 12);
});

test("教材データ: 場面対応は選択肢4つ、最適解ちょうど1つ、全選択肢に解説がある", () => {
  // 試験の目的: 正解が一意に決まり、誤答を選んでも理由が分かること
  for (const s of SCENARIOS) {
    assert.equal(s.choices.length, 4, s.id);
    assert.equal(s.choices.filter((c) => c.best).length, 1, s.id);
    assert.ok(s.choices.every((c) => c.why && c.why.length > 0), s.id);
    assert.equal(new Set(s.choices.map((c) => c.en)).size, 4, s.id);
  }
});

test("穴埋め: 空欄の文と正答を含む選択肢4つを作り、正誤を判定する", () => {
  // 試験の目的: 空欄化・選択肢生成・正誤判定が正しいこと
  const q = quiz.makeFill(PHRASES[0], seeded(1));
  assert.ok(q.prompt.includes("____"));
  assert.ok(!q.prompt.includes(q.answer));
  assert.equal(q.choices.length, 4);
  assert.equal(quiz.checkFill(q, q.answer), true);
  assert.equal(quiz.checkFill(q, q.choices.find((c) => c !== q.answer)), false);
});

test("穴埋め: key が文中に無い、または複数回現れる場合は例外になる（異常系）", () => {
  // 試験の目的: 教材の誤りを出題時に検出できること
  assert.throws(() => quiz.makeFill({ id: "x", en: "Hello there.", key: "bye", distractors: [] }, Math.random));
  assert.throws(() => quiz.makeFill({ id: "y", en: "a a", key: "a", distractors: [] }, Math.random));
});

test("並び替え: 単語を全て含み、正しい順なら正解、語順違いや欠落は不正解", () => {
  // 試験の目的: 単語の欠落がなく、正答の判定が語順で決まること
  const item = PHRASES[1];
  const q = quiz.makeReorder(item, seeded(3));
  assert.deepEqual([...q.tokens].sort(), [...item.en.split(" ")].sort());
  assert.equal(quiz.checkReorder(q, item.en.split(" ")), true);
  assert.equal(quiz.checkReorder(q, [...item.en.split(" ")].reverse()), false);
  assert.equal(quiz.checkReorder(q, item.en.split(" ").slice(1)), false);
});

test("正規化: 大文字小文字・句読点・余分な空白・アポストロフィの違いを無視する（境界値）", () => {
  // 試験の目的: 表記ゆれで不必要に不正解にならないこと
  assert.equal(quiz.normalize("  Looks  good to me. "), "looks good to me");
  assert.equal(quiz.normalize("I'm fine!"), quiz.normalize("I’m fine"));
  assert.deepEqual(quiz.words("   "), []);
});

test("単語比較: 完全一致なら exact、表記ゆれは許容する（正常系）", () => {
  // 試験の目的: 英作文で模範解答と同じ文を書いたとき、句読点や大文字の違いだけで不一致にならないこと
  const r = quiz.wordDiff(PHRASES[0].en, PHRASES[0].en.toUpperCase().replace(".", ""));
  assert.equal(r.exact, true);
  assert.equal(r.matched, r.total);
});

test("ドリル: 日本語・英文・キーフレーズを持ち、初回は attempt=1", () => {
  // 試験の目的: ドリル問題が答え表示に必要な情報を持ち、初回の記録対象になること
  const q = quiz.makeDrill(PHRASES[0]);
  assert.equal(q.type, "drill");
  assert.equal(q.ja, PHRASES[0].ja);
  assert.equal(q.en, PHRASES[0].en);
  assert.equal(q.key, PHRASES[0].key);
  assert.equal(q.attempt, 1);
  for (const p of PHRASES) assert.equal(p.en.split(p.key).length, 2, `key split for highlight: ${p.id}`);
});

test("ドリル: 頭文字ヒントは各単語の1文字目だけを残し、記号は保つ", () => {
  // 試験の目的: ヒントで答えがそのまま見えず、語数と頭文字だけが分かること
  assert.equal(quiz.initialsHint("Let's go over the agenda first."), "L_ g_ o_ t_ a_ f_.");
  assert.equal(quiz.initialsHint("Heads-up: the build is broken on main."), "H_: t_ b_ i_ b_ o_ m_.");
  assert.equal(quiz.initialsHint("'real-time'?"), "'r_'?");
});

test("ドリル: 言えなかった問題は3問後に attempt+1 で再出題される（正常系）", () => {
  // 試験の目的: 再出題の位置と回数の記録が正しく、元の問題は変わらないこと
  const qs = PHRASES.slice(0, 6).map((p) => quiz.makeDrill(p));
  assert.equal(quiz.requeueDrill(qs, 0), true);
  assert.equal(qs.length, 7);
  assert.equal(qs[4].id, PHRASES[0].id);
  assert.equal(qs[4].attempt, 2);
  assert.equal(qs[0].attempt, 1);
});

test("ドリル: 終盤では末尾に追加し、3回目以降・ドリル以外は再出題しない（境界値・異常系）", () => {
  // 試験の目的: 残り問題が少なくても再出題が失われず、無限に繰り返さないこと
  const qs = [quiz.makeDrill(PHRASES[0]), quiz.makeDrill(PHRASES[1])];
  assert.equal(quiz.requeueDrill(qs, 1), true);
  assert.equal(qs.length, 3);
  assert.equal(qs[2].id, PHRASES[1].id);
  qs[2].attempt = 3;
  assert.equal(quiz.requeueDrill(qs, 2), false);
  assert.equal(qs.length, 3);
  const fill = [quiz.makeFill(PHRASES[0], Math.random)];
  assert.equal(quiz.requeueDrill(fill, 0), false);
  assert.equal(quiz.requeueDrill(fill, 5), false);
});

test("単語比較: 抜けた単語は missing、余分な単語は extra として返す（異常系）", () => {
  // 試験の目的: 模範解答との違いを単語単位で取り出せること
  const r = quiz.wordDiff("I fixed a bug", "I fixed the bug today");
  assert.deepEqual(r.expected, [
    { word: "i", ok: true }, { word: "fixed", ok: true }, { word: "a", ok: false }, { word: "bug", ok: true }
  ]);
  assert.deepEqual(r.extra, ["the", "today"]);
  assert.equal(r.exact, false);
});

test("単語比較: 空入力は全単語 missing で一致数0（境界値）", () => {
  // 試験の目的: 未入力のまま確認しても例外にならず、誤答として扱えること
  const r = quiz.wordDiff("Ship it", "");
  assert.equal(r.matched, 0);
  assert.equal(r.total, 2);
  assert.equal(r.exact, false);
});

test("英作文: キーフレーズを単語の区切りで判定する（正常系と境界値）", () => {
  // 試験の目的: 語の一部が偶然一致しただけでは使用ありと判定しないこと
  const q = quiz.makeTranslate({ id: "t", en: "Let's wrap up here.", key: "wrap up", note: "" });
  assert.equal(quiz.usesKeyPhrase(q, "OK, let's WRAP UP."), true);
  assert.equal(quiz.usesKeyPhrase(q, "Let's finish here."), false);
  assert.equal(quiz.usesKeyPhrase(quiz.makeTranslate({ id: "u", en: "a nit", key: "nit", note: "" }), "unit test"), false);
});

test("場面対応: 最適解を選ぶと正解、それ以外は不正解。最適解が無い・複数なら例外", () => {
  // 試験の目的: 正解判定が最適解の文で行われ、教材の誤りを検出できること
  const q = quiz.makeScenario(SCENARIOS[0], seeded(9));
  assert.equal(q.type, "scenario");
  assert.equal(quiz.checkScenario(q, q.answer), true);
  assert.equal(quiz.checkScenario(q, q.choices.find((c) => !c.best).en), false);
  const bad = { id: "z", situation: "", choices: [{ en: "a", why: "x" }, { en: "b", why: "y" }] };
  assert.throws(() => quiz.makeScenario(bad, Math.random));
  const twoBest = { id: "w", situation: "", choices: [{ en: "a", best: true, why: "x" }, { en: "b", best: true, why: "y" }] };
  assert.throws(() => quiz.makeScenario(twoBest, Math.random));
});

test("出題セッション: 表現のみの mixed では4形式を順番に使う", () => {
  // 試験の目的: 形式の割り当てが偏らないこと
  const qs = quiz.buildSession({ items: PHRASES, mode: "mixed", count: 8, rnd: seeded(5) });
  assert.deepEqual(qs.map((q) => q.type), ["fill", "reorder", "drill", "translate", "fill", "reorder", "drill", "translate"]);
});

test("出題セッション: mixed で場面を渡すと場面対応も含まれ、scenario 指定では場面だけになる", () => {
  // 試験の目的: 場面対応が出題対象に入り、形式指定が守られること
  const mixed = quiz.buildSession({ items: PHRASES, scenarios: SCENARIOS, mode: "mixed", count: 0, rnd: seeded(5) });
  assert.equal(mixed.length, PHRASES.length + SCENARIOS.length);
  assert.equal(mixed.filter((q) => q.type === "scenario").length, SCENARIOS.length);
  const only = quiz.buildSession({ items: PHRASES, scenarios: SCENARIOS, mode: "scenario", count: 5, rnd: seeded(5) });
  assert.ok(only.every((q) => q.type === "scenario"));
  assert.equal(only.length, 5);
});

test("出題セッション: count=0 は全件、件数が教材より多い場合は教材数で止まる（境界値）", () => {
  // 試験の目的: 全件指定と上限超えの扱いが正しいこと
  assert.equal(quiz.buildSession({ items: PHRASES, mode: "fill", count: 0, rnd: seeded(6) }).length, PHRASES.length);
  assert.equal(quiz.buildSession({ items: PHRASES, mode: "fill", count: 999, rnd: seeded(6) }).length, PHRASES.length);
});

test("出題セッション: 苦手のみ指定では誤答が正答より多い問題だけを出す", () => {
  // 試験の目的: 苦手抽出が誤答数の比較で行われ、同数や正答が多いものを含まないこと
  const progress = {
    [PHRASES[0].id]: { ok: 0, ng: 2 },
    [PHRASES[1].id]: { ok: 3, ng: 1 },
    [PHRASES[2].id]: { ok: 1, ng: 1 },
    [SCENARIOS[0].id]: { ok: 0, ng: 1 }
  };
  const qs = quiz.buildSession({ items: PHRASES, scenarios: SCENARIOS, mode: "mixed", count: 0, progress, onlyWeak: true, rnd: seeded(7) });
  assert.deepEqual(qs.map((q) => q.id).sort(), [PHRASES[0].id, SCENARIOS[0].id].sort());
});

test("出題セッション: 苦手問題は先頭に並ぶ", () => {
  // 試験の目的: 苦手問題が先に出題されること
  const weakId = PHRASES[10].id;
  const qs = quiz.buildSession({ items: PHRASES, mode: "fill", count: 5, progress: { [weakId]: { ok: 0, ng: 1 } }, rnd: seeded(8) });
  assert.equal(qs[0].id, weakId);
});
