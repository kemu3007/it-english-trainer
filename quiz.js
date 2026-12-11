// 出題と採点のロジック（DOM に依存しない）。
(function (root) {
  // 表現（PHRASES）から作る形式。場面対応は SCENARIOS から作る。
  const PHRASE_TYPES = ["fill", "reorder", "drill", "translate"];
  const ALL_TYPES = ["scenario", ...PHRASE_TYPES];

  function shuffle(arr, rnd) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // 空白・句読点・大文字小文字・アポストロフィの種類の差は無視して比べる。
  function normalize(s) {
    return String(s)
      .toLowerCase()
      .replace(/[’‘`]/g, "'")
      .replace(/[.,!?;:"“”()]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function words(s) {
    const n = normalize(s);
    return n ? n.split(" ") : [];
  }

  // 正解の単語列と入力の単語列を LCS で突き合わせる。
  // expected: 正解の各単語が入力に含まれたか（ok / missing）
  // extra: 正解に対応しない入力の単語
  function wordDiff(expectedText, inputText) {
    const a = words(expectedText);
    const b = words(inputText);
    const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
    for (let i = a.length - 1; i >= 0; i--) {
      for (let j = b.length - 1; j >= 0; j--) {
        dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    const expected = [];
    const extra = [];
    let i = 0;
    let j = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { expected.push({ word: a[i], ok: true }); i++; j++; }
      else if (dp[i + 1][j] >= dp[i][j + 1]) { expected.push({ word: a[i], ok: false }); i++; }
      else { extra.push(b[j]); j++; }
    }
    while (i < a.length) { expected.push({ word: a[i], ok: false }); i++; }
    while (j < b.length) { extra.push(b[j]); j++; }
    const matched = expected.filter((w) => w.ok).length;
    return { expected, extra, matched, total: a.length, exact: matched === a.length && extra.length === 0 };
  }

  function base(item, type) {
    return { type, id: item.id, category: item.category, ja: item.ja, en: item.en, note: item.note, answer: item.en };
  }

  // 穴埋め: 文中の key を空欄にし、正解と誤答3つを選択肢にする。
  function makeFill(item, rnd) {
    if (item.en.split(item.key).length !== 2) {
      throw new Error(`key must appear exactly once: ${item.id}`);
    }
    return Object.assign(base(item, "fill"), {
      prompt: item.en.replace(item.key, "____"),
      choices: shuffle([item.key, ...item.distractors], rnd),
      answer: item.key
    });
  }

  // 並び替え: 単語をばらして、正しい順に並べてもらう。
  function makeReorder(item, rnd) {
    return Object.assign(base(item, "reorder"), { tokens: shuffle(item.en.split(" "), rnd) });
  }

  // ドリル（瞬間英作文）: 日本語を見てすぐ英語を言い、答えを見て自己採点する。
  // 言えなかった文は同じ練習の中で後ろに再出題する。
  function makeDrill(item) {
    return Object.assign(base(item, "drill"), { key: item.key, attempt: 1 });
  }

  // 各単語の頭文字だけを残したヒント（例: "Let's go over the agenda first." -> "L_ g_ o_ t_ a_ f_."）
  function initialsHint(en) {
    return en.split(" ").map((w) => w.replace(/^([^A-Za-z0-9]*[A-Za-z0-9])(?:[A-Za-z0-9]|['’-](?=[A-Za-z0-9]))*/, "$1_")).join(" ");
  }

  // 言えなかったドリルを gap 問後に差し込む。attempt が maxAttempts に達したら差し込まない。
  // 戻り値: 差し込んだら true
  function requeueDrill(questions, index, gap = 3, maxAttempts = 3) {
    const q = questions[index];
    if (!q || q.type !== "drill" || q.attempt >= maxAttempts) return false;
    const pos = Math.min(index + 1 + gap, questions.length);
    questions.splice(pos, 0, Object.assign({}, q, { attempt: q.attempt + 1 }));
    return true;
  }

  // 日本語→英語: 自分で書き、キーフレーズを使えたかを自動確認してから自己採点する。
  function makeTranslate(item) {
    return Object.assign(base(item, "translate"), { key: item.key });
  }

  // 場面対応: 状況と相手の発言から、最も適切な返答を選ぶ。
  function makeScenario(item, rnd) {
    const bests = item.choices.filter((c) => c.best);
    if (bests.length !== 1) throw new Error(`scenario must have exactly one best: ${item.id}`);
    return {
      type: "scenario",
      id: item.id,
      category: item.category,
      ja: item.situation,
      message: item.message || null,
      choices: shuffle(item.choices, rnd),
      answer: bests[0].en,
      en: bests[0].en,
      note: bests[0].why
    };
  }

  function makeQuestion(item, type, rnd) {
    if (type === "fill") return makeFill(item, rnd);
    if (type === "reorder") return makeReorder(item, rnd);
    if (type === "drill") return makeDrill(item);
    if (type === "scenario") return makeScenario(item, rnd);
    return makeTranslate(item);
  }

  function checkFill(question, choice) {
    return choice === question.answer;
  }

  function checkReorder(question, picked) {
    return normalize(picked.join(" ")) === normalize(question.answer);
  }

  function checkScenario(question, choiceEn) {
    return choiceEn === question.answer;
  }

  // 英作文でキーフレーズを使えたか。単語の区切りで判定する。
  function usesKeyPhrase(question, input) {
    const key = ` ${normalize(question.key)} `;
    return ` ${normalize(input)} `.includes(key);
  }

  function isWeak(stat) {
    return Boolean(stat) && stat.ng > stat.ok;
  }

  // mode: "mixed" | "scenario" | "fill" | "reorder" | "drill" | "translate"
  // mixed は表現と場面を混ぜ、表現には4形式を順番に割り当てる。
  // 苦手（誤答が正答より多い）を先頭に寄せ、残りはランダムに並べる。
  function buildSession({ items, scenarios = [], mode = "mixed", count = 10, progress = {}, onlyWeak = false, rnd = Math.random }) {
    let pool;
    if (mode === "scenario") pool = scenarios.map((s) => ({ item: s, kind: "scenario" }));
    else if (mode === "mixed") pool = [...items.map((p) => ({ item: p, kind: "phrase" })), ...scenarios.map((s) => ({ item: s, kind: "scenario" }))];
    else pool = items.map((p) => ({ item: p, kind: "phrase" }));

    if (onlyWeak) pool = pool.filter((e) => isWeak(progress[e.item.id]));
    pool = shuffle(pool, rnd);
    pool.sort((a, b) => Number(isWeak(progress[b.item.id])) - Number(isWeak(progress[a.item.id])));
    const picked = count > 0 ? pool.slice(0, count) : pool;

    let phraseIndex = 0;
    return picked.map((e) => {
      if (e.kind === "scenario") return makeScenario(e.item, rnd);
      const type = mode === "mixed" ? PHRASE_TYPES[phraseIndex++ % PHRASE_TYPES.length] : mode;
      return makeQuestion(e.item, type, rnd);
    });
  }

  const api = {
    PHRASE_TYPES, ALL_TYPES, shuffle, normalize, words, wordDiff,
    makeFill, makeReorder, makeDrill, initialsHint, requeueDrill, makeTranslate, makeScenario, makeQuestion,
    checkFill, checkReorder, checkScenario, usesKeyPhrase, isWeak, buildSession
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.ITEN_QUIZ = api;
})(typeof window !== "undefined" ? window : globalThis);
