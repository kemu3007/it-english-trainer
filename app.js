(function () {
  "use strict";

  const PHRASES = window.ITEN_DATA.PHRASES;
  const quiz = window.ITEN_QUIZ;
  const STORAGE_KEY = "it-english-progress-v1";
  const MODE_LABEL = {
    mixed: "おまかせ（3形式）",
    fill: "穴埋め",
    reorder: "並び替え",
    translate: "日本語→英語"
  };
  const TYPE_LABEL = { fill: "穴埋め", reorder: "並び替え", translate: "日本語→英語" };
  const CATEGORIES = [...new Set(PHRASES.map((p) => p.category))];

  const app = document.getElementById("app");
  let progress = loadProgress();
  let settings = { mode: "mixed", category: "すべて", count: 10, onlyWeak: false };
  let session = null; // { questions, index, results }

  // ---------- 保存・音声 ----------
  function loadProgress() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    } catch (e) {
      return {};
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch (e) {
      // 保存できない環境（プライベートモードなど）では記録せず、学習だけ続ける。
    }
  }

  function recordResult(id, ok) {
    const stat = progress[id] || { ok: 0, ng: 0 };
    if (ok) stat.ok += 1;
    else stat.ng += 1;
    progress[id] = stat;
    saveProgress();
  }

  function speak(text) {
    if (!("speechSynthesis" in window)) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US";
    u.rate = 0.95;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  }

  // ---------- DOM 補助（テキストは textContent で入れる） ----------
  function h(tag, props, children) {
    const node = document.createElement(tag);
    Object.entries(props || {}).forEach(([k, v]) => {
      if (k === "class") node.className = v;
      else if (k === "text") node.textContent = v;
      else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
      else if (v !== undefined && v !== null && v !== false) node.setAttribute(k, v === true ? "" : v);
    });
    (children || []).forEach((c) => {
      if (c === null || c === undefined || c === false) return;
      node.append(c instanceof Node ? c : document.createTextNode(String(c)));
    });
    return node;
  }

  function render(...nodes) {
    app.replaceChildren(...nodes.filter((n) => n instanceof Node));
  }

  function field(label, control) {
    return h("label", { class: "field" }, [label, control]);
  }

  function selectOf(options, value, onChange) {
    const sel = h("select", { onchange: (e) => onChange(e.target.value) });
    options.forEach(([val, text]) => {
      sel.append(h("option", { value: val, selected: String(val) === String(value) || undefined, text }));
    });
    return sel;
  }

  // ---------- 設定画面 ----------
  function statsBox() {
    const ids = Object.keys(progress);
    const ok = ids.reduce((s, id) => s + progress[id].ok, 0);
    const ng = ids.reduce((s, id) => s + progress[id].ng, 0);
    const total = ok + ng;
    const weak = PHRASES.filter((p) => quiz.isWeak(progress[p.id])).length;
    const rate = total ? Math.round((ok / total) * 100) + "%" : "--";
    return h("div", { class: "stats" }, [
      h("div", { class: "stat" }, [h("strong", { text: String(total) }), h("span", { text: "回答数" })]),
      h("div", { class: "stat" }, [h("strong", { text: rate }), h("span", { text: "正答率（自己採点を含む）" })]),
      h("div", { class: "stat" }, [h("strong", { text: String(weak) }), h("span", { text: "苦手な表現" })])
    ]);
  }

  function renderSetup(notice) {
    const weakCount = PHRASES.filter((p) => quiz.isWeak(progress[p.id])).length;
    if (weakCount === 0) settings.onlyWeak = false;

    const startBtn = h("button", { class: "btn", type: "button", text: "開始する", onclick: startSession });
    const weakCheck = h("input", {
      type: "checkbox",
      checked: settings.onlyWeak || undefined,
      disabled: weakCount === 0 || undefined,
      onchange: (e) => { settings.onlyWeak = e.target.checked; }
    });

    const card = h("section", { class: "card" }, [
      h("h2", { text: "練習の設定" }),
      h("div", { class: "form-grid" }, [
        field("形式", selectOf(Object.entries(MODE_LABEL), settings.mode, (v) => { settings.mode = v; })),
        field("分野", selectOf([["すべて", "すべて"], ...CATEGORIES.map((c) => [c, c])], settings.category, (v) => { settings.category = v; })),
        field("出題数", selectOf([[5, "5問"], [10, "10問"], [0, "すべて"]], settings.count, (v) => { settings.count = Number(v); })),
        h("label", { class: "check" }, [weakCheck, `苦手な表現だけ（${weakCount}件）`])
      ]),
      h("div", { class: "actions" }, [startBtn])
    ]);

    const guide = h("section", { class: "card" }, [
      h("h2", { text: "練習の流れ" }),
      h("ol", {}, [
        h("li", { text: "穴埋め: 場面に合う定型表現を選ぶ。語順と時制を含めて覚える。" }),
        h("li", { text: "並び替え: 単語を正しい順に並べ、文の骨格をつかむ。" }),
        h("li", { text: "日本語→英語: 自分で英文を書いてから模範解答と比べる。話すときに出せる力を鍛える。" }),
        h("li", { text: "各問題の横にある「音声」で発音を聞けます。" })
      ])
    ]);

    render(notice ? h("p", { class: "note", text: notice }) : null, statsBox(), card, guide);
  }

  // ---------- 出題 ----------
  function startSession() {
    const items = settings.category === "すべて" ? PHRASES : PHRASES.filter((p) => p.category === settings.category);
    const questions = quiz.buildSession({
      items,
      mode: settings.mode,
      count: settings.count,
      progress,
      onlyWeak: settings.onlyWeak
    });
    if (questions.length === 0) {
      renderSetup("該当する問題がありません。分野や「苦手な表現だけ」の条件を変えてください。");
      return;
    }
    session = { questions, index: 0, results: [] };
    renderQuestion();
  }

  function finishQuestion(question, ok) {
    recordResult(question.id, ok);
    session.results.push({ id: question.id, type: question.type, ok, question });
  }

  function nextQuestion() {
    session.index += 1;
    if (session.index >= session.questions.length) renderResult();
    else renderQuestion();
  }

  function progressBar() {
    const n = session.index;
    const total = session.questions.length;
    return h("div", {}, [
      h("div", { class: "progress-line" }, [
        h("span", { text: `${n + 1} / ${total}` }),
        h("span", { text: TYPE_LABEL[session.questions[n].type] })
      ]),
      h("div", { class: "bar" }, [h("div", { style: `width:${(n / total) * 100}%` })])
    ]);
  }

  function renderQuestion() {
    const q = session.questions[session.index];
    const view = { fill: fillView, reorder: reorderView, translate: translateView }[q.type];
    const body = view(q);
    const card = h("section", { class: "card" }, [
      progressBar(),
      h("span", { class: "tag", text: TYPE_LABEL[q.type] }),
      h("p", { class: "ja", text: q.ja }),
      body
    ]);
    render(card, h("div", { class: "actions" }, [
      h("button", { class: "btn secondary small", type: "button", text: "音声を聞く", onclick: () => speak(q.en) }),
      h("button", { class: "btn secondary small", type: "button", text: "設定に戻る", onclick: () => renderSetup() })
    ]));
  }

  function feedbackBox(ok, lines, note) {
    return h("div", { class: `feedback ${ok === null ? "" : ok ? "ok" : "ng"}` }, [
      ...lines,
      h("p", { class: "note", text: "ポイント: " + note })
    ]);
  }

  function nextButton() {
    const isLast = session.index + 1 >= session.questions.length;
    return h("button", { class: "btn", type: "button", text: isLast ? "結果を見る" : "次へ", onclick: nextQuestion });
  }

  // 穴埋め
  function fillView(q) {
    const buttons = q.choices.map((c) => h("button", { class: "choice", type: "button", text: c }));
    const feedbackHolder = h("div", {});
    const nextHolder = h("div", { class: "actions" });

    buttons.forEach((btn, i) => {
      btn.addEventListener("click", () => {
        if (feedbackHolder.childElementCount) return;
        const choice = q.choices[i];
        const ok = quiz.checkFill(q, choice);
        buttons.forEach((b, j) => {
          b.disabled = true;
          if (q.choices[j] === q.answer) b.classList.add("correct");
        });
        if (!ok) btn.classList.add("wrong");
        finishQuestion(q, ok);
        feedbackHolder.append(feedbackBox(ok, [
          h("p", { class: "model", text: (ok ? "正解" : "不正解") + "：" + q.en }),
          ok ? null : h("p", { text: "あなたの答え: " + choice })
        ], q.note));
        nextHolder.append(nextButton());
      });
    });

    return h("div", {}, [
      h("p", { class: "prompt", text: q.prompt }),
      h("div", { class: "choices" }, buttons),
      feedbackHolder,
      nextHolder
    ]);
  }

  // 並び替え
  function reorderView(q) {
    const picked = [];
    const zone = h("div", { class: "answer-zone" });
    const bank = h("div", { class: "bank" });
    const feedbackHolder = h("div", {});
    const nextHolder = h("div", { class: "actions" });
    const checkBtn = h("button", { class: "btn", type: "button", text: "確認", disabled: true });
    const resetBtn = h("button", { class: "btn secondary", type: "button", text: "やり直す" });
    const tokenBtns = q.tokens.map((word, i) => {
      const b = h("button", { class: "token", type: "button", text: word });
      b.addEventListener("click", () => {
        if (b.disabled) return;
        picked.push(i);
        b.disabled = true;
        render_();
      });
      return b;
    });

    function render_() {
      zone.replaceChildren(...picked.map((i, pos) => {
        const t = h("button", { class: "token in-zone", type: "button", text: q.tokens[i] });
        t.addEventListener("click", () => {
          if (feedbackHolder.childElementCount) return;
          picked.splice(pos, 1);
          tokenBtns[i].disabled = false;
          render_();
        });
        return t;
      }));
      checkBtn.disabled = picked.length !== q.tokens.length;
    }

    checkBtn.addEventListener("click", () => {
      const words = picked.map((i) => q.tokens[i]);
      const ok = quiz.checkReorder(q, words);
      finishQuestion(q, ok);
      tokenBtns.forEach((b) => { b.disabled = true; });
      checkBtn.disabled = true;
      resetBtn.disabled = true;
      feedbackHolder.append(feedbackBox(ok, [
        h("p", { class: "model", text: (ok ? "正解" : "不正解") + "：" + q.en })
      ], q.note));
      nextHolder.append(nextButton());
    });

    resetBtn.addEventListener("click", () => {
      picked.length = 0;
      tokenBtns.forEach((b) => { b.disabled = false; });
      render_();
    });

    bank.append(...tokenBtns);
    render_();
    return h("div", {}, [
      h("p", { class: "note", text: "単語をクリックして正しい順に並べます。置いた単語をクリックすると戻せます。" }),
      zone,
      bank,
      h("div", { class: "actions" }, [checkBtn, resetBtn]),
      feedbackHolder,
      nextHolder
    ]);
  }

  // 日本語→英語（自己採点）
  function translateView(q) {
    const input = h("textarea", { placeholder: "英語で書いてみてください", "aria-label": "英訳の入力" });
    const revealBtn = h("button", { class: "btn", type: "button", text: "模範解答を見る" });
    const judgeHolder = h("div", { class: "actions" });
    const feedbackHolder = h("div", {});
    const nextHolder = h("div", { class: "actions" });

    revealBtn.addEventListener("click", () => {
      revealBtn.disabled = true;
      input.disabled = true;
      feedbackHolder.append(h("div", { class: "feedback" }, [
        h("p", { class: "note", text: "あなたの英文: " + (input.value.trim() || "（未入力）") }),
        h("p", { class: "model", text: q.answer }),
        h("p", { class: "note", text: "ポイント: " + q.note }),
        h("p", { class: "note", text: "模範解答と違っても、同じ意味で自然なら正解にしてかまいません。" })
      ]));
      const judgeOk = h("button", { class: "btn", type: "button", text: "できた" });
      const judgeNg = h("button", { class: "btn secondary", type: "button", text: "できなかった" });
      judgeOk.addEventListener("click", () => judged(true));
      judgeNg.addEventListener("click", () => judged(false));
      judgeHolder.append(judgeOk, judgeNg);
    });

    function judged(ok) {
      judgeHolder.replaceChildren();
      finishQuestion(q, ok);
      nextHolder.append(nextButton());
    }

    return h("div", {}, [
      h("p", { class: "prompt", text: q.ja }),
      input,
      h("div", { class: "actions" }, [revealBtn]),
      judgeHolder,
      feedbackHolder,
      nextHolder
    ]);
  }

  // ---------- 結果 ----------
  function renderResult() {
    const results = session.results;
    const total = results.length;
    const correct = results.filter((r) => r.ok).length;
    const pct = total ? Math.round((correct / total) * 100) : 0;

    const byType = Object.keys(TYPE_LABEL).map((type) => {
      const rs = results.filter((r) => r.type === type);
      const ok = rs.filter((r) => r.ok).length;
      return h("div", { class: "stat" }, [
        h("strong", { text: rs.length ? `${ok} / ${rs.length}` : "--" }),
        h("span", { text: TYPE_LABEL[type] })
      ]);
    });

    const misses = results.filter((r) => !r.ok);
    const missList = misses.length
      ? h("ul", { class: "miss-list" }, misses.map((r) => h("li", {}, [
          h("div", { text: r.question.ja }),
          h("div", { class: "model", text: r.question.en }),
          h("div", { class: "note", text: r.question.note })
        ])))
      : h("p", { text: "ミスはありませんでした。" });

    const weakLeft = PHRASES.some((p) => quiz.isWeak(progress[p.id]));
    const actions = h("div", { class: "actions" }, [
      h("button", { class: "btn", type: "button", text: "同じ設定でもう一度", onclick: startSession }),
      weakLeft
        ? h("button", { class: "btn secondary", type: "button", text: "苦手な表現だけ練習する", onclick: () => { settings.onlyWeak = true; startSession(); } })
        : null,
      h("button", { class: "btn secondary", type: "button", text: "設定に戻る", onclick: () => renderSetup() })
    ]);

    render(
      h("section", { class: "card" }, [
        h("h2", { text: "結果" }),
        h("p", { class: "prompt", text: `${correct} / ${total} 問正解（${pct}%）` }),
        h("div", { class: "stats" }, byType),
        h("h2", { text: "見直しが必要な表現" }),
        missList,
        actions
      ])
    );
  }

  renderSetup();
})();
