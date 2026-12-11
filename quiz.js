// 出題と採点のロジック（DOM に依存しない）。
(function (root) {
  const TYPES = ["fill", "reorder", "translate"];

  function shuffle(arr, rnd) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // 空白・末尾の句読点・大文字小文字の差は無視して比べる。
  function normalize(s) {
    return s
      .toLowerCase()
      .replace(/[’`]/g, "'")
      .replace(/[.,!?;:"]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  // 穴埋め: 文中の key を空欄にし、正解と誤答3つを選択肢にする。
  function makeFill(item, rnd) {
    if (item.en.split(item.key).length !== 2) {
      throw new Error(`key must appear exactly once: ${item.id}`);
    }
    return {
      type: "fill",
      id: item.id,
      ja: item.ja,
      en: item.en,
      note: item.note,
      prompt: item.en.replace(item.key, "____"),
      choices: shuffle([item.key, ...item.distractors], rnd),
      answer: item.key
    };
  }

  // 並び替え: 単語をばらして、正しい順に並べてもらう。
  function makeReorder(item, rnd) {
    return {
      type: "reorder",
      id: item.id,
      ja: item.ja,
      en: item.en,
      note: item.note,
      tokens: shuffle(item.en.split(" "), rnd),
      answer: item.en
    };
  }

  // 日本語→英語: 自分で書いてから模範解答と見比べて自己採点する。
  function makeTranslate(item) {
    return {
      type: "translate",
      id: item.id,
      ja: item.ja,
      en: item.en,
      note: item.note,
      answer: item.en
    };
  }

  function makeQuestion(item, type, rnd) {
    if (type === "fill") return makeFill(item, rnd);
    if (type === "reorder") return makeReorder(item, rnd);
    return makeTranslate(item);
  }

  function checkFill(question, choice) {
    return choice === question.answer;
  }

  function checkReorder(question, picked) {
    return normalize(picked.join(" ")) === normalize(question.answer);
  }

  function isWeak(stat) {
    return Boolean(stat) && stat.ng > stat.ok;
  }

  // mode: "fill" | "reorder" | "translate" | "mixed"
  // 苦手（誤答が正答より多い）の問題を先頭に寄せ、残りはランダムに並べる。
  function buildSession({ items, mode = "mixed", count = 10, progress = {}, onlyWeak = false, rnd = Math.random }) {
    let pool = items.slice();
    if (onlyWeak) pool = pool.filter((it) => isWeak(progress[it.id]));
    pool = shuffle(pool, rnd);
    pool.sort((a, b) => Number(isWeak(progress[b.id])) - Number(isWeak(progress[a.id])));
    const picked = count > 0 ? pool.slice(0, count) : pool;
    return picked.map((item, i) => {
      const type = mode === "mixed" ? TYPES[i % TYPES.length] : mode;
      return makeQuestion(item, type, rnd);
    });
  }

  const api = {
    TYPES, shuffle, normalize, makeFill, makeReorder, makeTranslate,
    makeQuestion, checkFill, checkReorder, isWeak, buildSession
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.ITEN_QUIZ = api;
})(typeof window !== "undefined" ? window : globalThis);
