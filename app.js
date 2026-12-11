(function () {
  "use strict";

  const { PHRASES, SCENARIOS } = window.ITEN_DATA;
  const quiz = window.ITEN_QUIZ;
  const STORAGE_KEY = "it-english-progress-v1";
  const HAS_TTS = "speechSynthesis" in window;

  const MODE_LABEL = {
    mixed: "おまかせ（全形式）",
    scenario: "場面対応",
    fill: "穴埋め",
    reorder: "並び替え",
    listen: "聞き取り",
    translate: "日本語→英語"
  };
  const TYPE_LABEL = {
    scenario: "場面対応", fill: "穴埋め", reorder: "並び替え", listen: "聞き取り", translate: "日本語→英語"
  };
  const CATEGORIES = [...new Set([...PHRASES, ...SCENARIOS].map((p) => p.category))];

  const app = document.getElementById("app");
  const tabs = document.querySelectorAll("[data-tab]");
  let progress = loadProgress();
  let settings = { mode: "mixed", category: "すべて", count: 10, onlyWeak: false };
  let session = null; // { questions, index, results }
  let keyHandler = null; // 問題ごとのキーボード操作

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

  let voice = null;
  function pickVoice() {
    if (!HAS_TTS) return;
    const voices = window.speechSynthesis.getVoices();
    voice = voices.find((v) => v.lang === "en-US" && /Samantha|Google US English|Aria|Jenny/.test(v.name))
      || voices.find((v) => v.lang === "en-US")
      || voices.find((v) => v.lang && v.lang.startsWith("en"))
      || null;
  }
  if (HAS_TTS) {
    pickVoice();
    window.speechSynthesis.addEventListener("voiceschanged", pickVoice);
  }

  function speak(text, rate) {
    if (!HAS_TTS) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US";
    if (voice) u.voice = voice;
    u.rate = rate || 0.95;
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
    window.scrollTo(0, 0);
  }

  function setKeys(handler) {
    keyHandler = handler;
  }

  document.addEventListener("keydown", (e) => {
    if (!keyHandler) return;
    const tag = (e.target && e.target.tagName) || "";
    const typing = tag === "TEXTAREA" || tag === "INPUT";
    if (typing && !(e.key === "Enter" && (e.metaKey || e.ctrlKey))) return;
    keyHandler(e);
  });

  function setTab(name) {
    tabs.forEach((t) => t.setAttribute("aria-current", t.dataset.tab === name ? "page" : "false"));
  }

  tabs.forEach((t) => t.addEventListener("click", () => {
    if (t.dataset.tab === "phrases") renderPhrasebook();
    else renderSetup();
  }));

  function speakButton(text, label) {
    return h("button", {
      class: "btn secondary small", type: "button", text: label || "音声", disabled: !HAS_TTS || undefined,
      onclick: () => speak(text)
    });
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
  const ALL_ITEMS = [...PHRASES, ...SCENARIOS];

  function statsBox() {
    const ids = Object.keys(progress);
    const ok = ids.reduce((s, id) => s + progress[id].ok, 0);
    const ng = ids.reduce((s, id) => s + progress[id].ng, 0);
    const total = ok + ng;
    const learned = ALL_ITEMS.filter((p) => progress[p.id] && progress[p.id].ok > 0).length;
    const weak = ALL_ITEMS.filter((p) => quiz.isWeak(progress[p.id])).length;
    const rate = total ? Math.round((ok / total) * 100) + "%" : "--";
    return h("div", { class: "stats" }, [
      h("div", { class: "stat" }, [h("strong", { text: `${learned} / ${ALL_ITEMS.length}` }), h("span", { text: "正解したことがある問題" })]),
      h("div", { class: "stat" }, [h("strong", { text: rate }), h("span", { text: `正答率（${total}回答）` })]),
      h("div", { class: "stat" }, [h("strong", { text: String(weak) }), h("span", { text: "苦手な問題" })])
    ]);
  }

  function filteredItems() {
    const inCat = (p) => settings.category === "すべて" || p.category === settings.category;
    return { items: PHRASES.filter(inCat), scenarios: SCENARIOS.filter(inCat) };
  }

  function renderSetup(notice) {
    setTab("practice");
    setKeys(null);
    const weakCount = ALL_ITEMS.filter((p) => quiz.isWeak(progress[p.id])).length;
    if (weakCount === 0) settings.onlyWeak = false;

    const modes = Object.entries(MODE_LABEL).filter(([m]) => HAS_TTS || m !== "listen");
    const weakCheck = h("input", {
      type: "checkbox",
      checked: settings.onlyWeak || undefined,
      disabled: weakCount === 0 || undefined,
      onchange: (e) => { settings.onlyWeak = e.target.checked; }
    });

    const card = h("section", { class: "card" }, [
      h("h2", { text: "練習" }),
      h("div", { class: "form-grid" }, [
        field("形式", selectOf(modes, settings.mode, (v) => { settings.mode = v; })),
        field("分野", selectOf([["すべて", "すべて"], ...CATEGORIES.map((c) => [c, c])], settings.category, (v) => { settings.category = v; })),
        field("出題数", selectOf([[5, "5問"], [10, "10問"], [20, "20問"], [0, "すべて"]], settings.count, (v) => { settings.count = Number(v); })),
        h("label", { class: "check" }, [weakCheck, `苦手な問題だけ（${weakCount}件）`])
      ]),
      h("div", { class: "actions" }, [h("button", { class: "btn", type: "button", text: "開始する", onclick: startSession })])
    ]);

    const guide = h("section", { class: "card" }, [
      h("h2", { text: "形式" }),
      h("dl", { class: "mode-list" }, [
        h("dt", { text: "場面対応" }), h("dd", { text: "状況と相手の発言から、最も適切な返答を選ぶ。丁寧さや伝え方の良し悪しを全選択肢の解説で確認する。" }),
        h("dt", { text: "穴埋め" }), h("dd", { text: "場面に合う語句を選ぶ。前置詞・時制・似た句動詞の違いを確認する。" }),
        h("dt", { text: "並び替え" }), h("dd", { text: "単語を正しい順に並べ、文の骨格を覚える。" }),
        HAS_TTS ? h("dt", { text: "聞き取り" }) : null,
        HAS_TTS ? h("dd", { text: "音声を聞いて英文を書き取る。聞き落とした単語を表示する。" }) : null,
        h("dt", { text: "日本語→英語" }), h("dd", { text: "自分で英文を書き、キーフレーズを使えたかを確認してから自己採点する。" })
      ]),
      h("p", { class: "note", text: "キーボード: 1〜4 で選択、Enter で確認・次へ。英文入力中は Ctrl（⌘）+ Enter。" })
    ]);

    render(notice ? h("p", { class: "notice", text: notice }) : null, statsBox(), card, guide);
  }

  // ---------- フレーズ集 ----------
  function renderPhrasebook() {
    setTab("phrases");
    setKeys(null);
    let cat = "すべて";
    const list = h("div", {});
    const draw = () => {
      const groups = CATEGORIES.filter((c) => cat === "すべて" || c === cat);
      list.replaceChildren(...groups.map((c) => {
        const ps = PHRASES.filter((p) => p.category === c);
        if (ps.length === 0) return null;
        return h("section", { class: "card" }, [
          h("h2", { text: c }),
          h("ul", { class: "phrase-list" }, ps.map((p) => {
            const st = progress[p.id];
            const mark = !st ? "" : quiz.isWeak(st) ? "苦手" : st.ok > 0 ? "正解済み" : "";
            return h("li", {}, [
              h("div", { class: "phrase-head" }, [
                h("span", { class: "model", text: p.en }),
                speakButton(p.en)
              ]),
              h("div", { text: p.ja }),
              h("div", { class: "note", text: p.note }),
              mark ? h("span", { class: `badge ${mark === "苦手" ? "weak" : "done"}`, text: mark }) : null
            ]);
          }))
        ]);
      }).filter(Boolean));
    };
    const sel = selectOf([["すべて", "すべて"], ...CATEGORIES.filter((c) => PHRASES.some((p) => p.category === c)).map((c) => [c, c])], cat, (v) => { cat = v; draw(); });
    draw();
    render(h("section", { class: "card" }, [
      h("h2", { text: `フレーズ集（${PHRASES.length}件）` }),
      field("分野", sel)
    ]), list);
  }

  // ---------- 出題 ----------
  function startSession() {
    const { items, scenarios } = filteredItems();
    let questions = quiz.buildSession({
      items, scenarios, mode: settings.mode, count: settings.count, progress, onlyWeak: settings.onlyWeak
    });
    if (!HAS_TTS) {
      // 音声が使えない環境では、聞き取りを穴埋めに置き換える。
      questions = questions.map((q) => (q.type === "listen" ? quiz.makeFill(PHRASES.find((p) => p.id === q.id), Math.random) : q));
    }
    if (questions.length === 0) {
      renderSetup("該当する問題がありません。分野や「苦手な問題だけ」の条件を変えてください。");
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
    const q = session.questions[n];
    return h("div", {}, [
      h("div", { class: "progress-line" }, [
        h("span", { text: `${n + 1} / ${total}` }),
        h("span", { text: q.category })
      ]),
      h("div", { class: "bar" }, [h("div", { style: `width:${(n / total) * 100}%` })])
    ]);
  }

  function renderQuestion() {
    const q = session.questions[session.index];
    const view = { scenario: scenarioView, fill: fillView, reorder: reorderView, listen: listenView, translate: translateView }[q.type];
    const card = h("section", { class: "card" }, [
      progressBar(),
      h("span", { class: "tag", text: TYPE_LABEL[q.type] }),
      view(q)
    ]);
    render(card, h("div", { class: "actions" }, [
      h("button", { class: "btn secondary small", type: "button", text: "練習をやめる", onclick: () => renderSetup() })
    ]));
  }

  function nextButton(holder) {
    const isLast = session.index + 1 >= session.questions.length;
    const btn = h("button", { class: "btn", type: "button", text: isLast ? "結果を見る" : "次へ", onclick: nextQuestion });
    holder.append(btn);
    btn.focus({ preventScroll: true });
    setKeys((e) => { if (e.key === "Enter") { e.preventDefault(); nextQuestion(); } });
  }

  function resultLine(ok, text) {
    return h("p", { class: "model" }, [h("span", { class: ok ? "ok-mark" : "ng-mark", text: ok ? "正解" : "不正解" }), " ", text]);
  }

  // 選択式（穴埋め・場面対応）の共通処理
  function choiceKeys(buttons) {
    setKeys((e) => {
      const n = Number(e.key);
      if (n >= 1 && n <= buttons.length && !buttons[n - 1].disabled) { e.preventDefault(); buttons[n - 1].click(); }
    });
  }

  // 場面対応
  function scenarioView(q) {
    const feedback = h("div", {});
    const next = h("div", { class: "actions" });
    const buttons = q.choices.map((c, i) => h("button", { class: "choice", type: "button" }, [
      h("span", { class: "num", text: String(i + 1) }), c.en
    ]));
    buttons.forEach((btn, i) => btn.addEventListener("click", () => {
      const ok = quiz.checkScenario(q, q.choices[i].en);
      buttons.forEach((b, j) => {
        b.disabled = true;
        if (q.choices[j].best) b.classList.add("correct");
      });
      if (!ok) btn.classList.add("wrong");
      finishQuestion(q, ok);
      feedback.append(h("div", { class: `feedback ${ok ? "ok" : "ng"}` }, [
        resultLine(ok, ""),
        h("ul", { class: "why-list" }, q.choices.map((c, j) => h("li", { class: c.best ? "best" : j === i ? "picked" : "" }, [
          h("div", { class: "why-en" }, [c.best ? "◎ " : j === i ? "✕ " : "・", c.en]),
          h("div", { class: "note", text: c.why })
        ]))),
        h("div", { class: "actions" }, [speakButton(q.answer, "最適な返答を聞く")])
      ]));
      nextButton(next);
    }));
    choiceKeys(buttons);
    return h("div", {}, [
      h("p", { class: "ja", text: q.ja }),
      q.message ? h("div", { class: "bubble" }, [
        h("span", { class: "bubble-from", text: "相手" }),
        h("span", { text: q.message }),
        speakButton(q.message)
      ]) : null,
      h("p", { class: "note", text: "最も適切な返答を選んでください。" }),
      h("div", { class: "choices one-col" }, buttons),
      feedback,
      next
    ]);
  }

  // 穴埋め
  function fillView(q) {
    const feedback = h("div", {});
    const next = h("div", { class: "actions" });
    const buttons = q.choices.map((c, i) => h("button", { class: "choice", type: "button" }, [
      h("span", { class: "num", text: String(i + 1) }), c
    ]));
    buttons.forEach((btn, i) => btn.addEventListener("click", () => {
      const choice = q.choices[i];
      const ok = quiz.checkFill(q, choice);
      buttons.forEach((b, j) => {
        b.disabled = true;
        if (q.choices[j] === q.answer) b.classList.add("correct");
      });
      if (!ok) btn.classList.add("wrong");
      finishQuestion(q, ok);
      feedback.append(h("div", { class: `feedback ${ok ? "ok" : "ng"}` }, [
        resultLine(ok, q.en),
        h("p", { class: "note", text: "ポイント: " + q.note }),
        h("div", { class: "actions" }, [speakButton(q.en)])
      ]));
      nextButton(next);
    }));
    choiceKeys(buttons);
    return h("div", {}, [
      h("p", { class: "ja", text: q.ja }),
      h("p", { class: "prompt", text: q.prompt }),
      h("div", { class: "choices" }, buttons),
      feedback,
      next
    ]);
  }

  // 並び替え
  function reorderView(q) {
    const picked = [];
    const zone = h("div", { class: "answer-zone", "aria-label": "並べた単語" });
    const bank = h("div", { class: "bank" });
    const feedback = h("div", {});
    const next = h("div", { class: "actions" });
    const checkBtn = h("button", { class: "btn", type: "button", text: "確認", disabled: true });
    const undoBtn = h("button", { class: "btn secondary", type: "button", text: "1つ戻す" });
    const resetBtn = h("button", { class: "btn secondary", type: "button", text: "やり直す" });
    let done = false;
    const tokenBtns = q.tokens.map((word, i) => {
      const b = h("button", { class: "token", type: "button", text: word });
      b.addEventListener("click", () => {
        if (b.disabled || done) return;
        picked.push(i);
        b.disabled = true;
        draw();
      });
      return b;
    });

    function draw() {
      zone.replaceChildren(...picked.map((i, pos) => {
        const t = h("button", { class: "token in-zone", type: "button", text: q.tokens[i] });
        t.addEventListener("click", () => {
          if (done) return;
          picked.splice(pos, 1);
          tokenBtns[i].disabled = false;
          draw();
        });
        return t;
      }));
      checkBtn.disabled = done || picked.length !== q.tokens.length;
    }

    function check() {
      if (checkBtn.disabled) return;
      done = true;
      const ok = quiz.checkReorder(q, picked.map((i) => q.tokens[i]));
      finishQuestion(q, ok);
      [...tokenBtns, checkBtn, undoBtn, resetBtn].forEach((b) => { b.disabled = true; });
      feedback.append(h("div", { class: `feedback ${ok ? "ok" : "ng"}` }, [
        resultLine(ok, q.en),
        h("p", { class: "note", text: "ポイント: " + q.note }),
        h("div", { class: "actions" }, [speakButton(q.en)])
      ]));
      nextButton(next);
    }

    checkBtn.addEventListener("click", check);
    undoBtn.addEventListener("click", () => {
      const i = picked.pop();
      if (i !== undefined) tokenBtns[i].disabled = false;
      draw();
    });
    resetBtn.addEventListener("click", () => {
      picked.length = 0;
      tokenBtns.forEach((b) => { b.disabled = false; });
      draw();
    });
    setKeys((e) => {
      if (e.key === "Enter") { e.preventDefault(); check(); }
      if (e.key === "Backspace") { e.preventDefault(); undoBtn.click(); }
    });

    bank.append(...tokenBtns);
    draw();
    return h("div", {}, [
      h("p", { class: "ja", text: q.ja }),
      zone,
      bank,
      h("div", { class: "actions" }, [checkBtn, undoBtn, resetBtn]),
      feedback,
      next
    ]);
  }

  // 聞き取り
  function listenView(q) {
    const input = h("textarea", { placeholder: "聞こえた英文を入力", "aria-label": "書き取り", autocapitalize: "off", spellcheck: "false" });
    const checkBtn = h("button", { class: "btn", type: "button", text: "確認" });
    const jaHint = h("p", { class: "ja hidden", text: q.ja });
    const feedback = h("div", {});
    const next = h("div", { class: "actions" });

    function check() {
      if (checkBtn.disabled) return;
      checkBtn.disabled = true;
      input.disabled = true;
      const r = quiz.checkListen(q, input.value);
      finishQuestion(q, r.exact);
      feedback.append(h("div", { class: `feedback ${r.exact ? "ok" : "ng"}` }, [
        resultLine(r.exact, q.en),
        r.exact ? null : h("p", { class: "diff" }, [
          "聞き取れた単語: ",
          ...r.expected.map((w) => h("span", { class: w.ok ? "w-ok" : "w-miss", text: w.word })),
          ` （${r.matched} / ${r.total}）`
        ]),
        r.extra.length ? h("p", { class: "note", text: "余分な単語: " + r.extra.join(" ") }) : null,
        h("p", { text: q.ja }),
        h("p", { class: "note", text: "ポイント: " + q.note })
      ]));
      nextButton(next);
    }

    checkBtn.addEventListener("click", check);
    // 書き取りは1文なので、Enter だけで確認する（Shift+Enter は改行）。
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); e.stopPropagation(); check(); }
    });
    setKeys((e) => { if (e.key === "Enter") { e.preventDefault(); check(); } });
    setTimeout(() => { speak(q.en); input.focus({ preventScroll: true }); }, 50);

    return h("div", {}, [
      h("div", { class: "actions" }, [
        h("button", { class: "btn secondary", type: "button", text: "もう一度聞く", onclick: () => speak(q.en) }),
        h("button", { class: "btn secondary", type: "button", text: "ゆっくり聞く", onclick: () => speak(q.en, 0.7) }),
        h("button", { class: "btn secondary", type: "button", text: "日本語訳を見る", onclick: (e) => { jaHint.classList.remove("hidden"); e.target.disabled = true; } })
      ]),
      jaHint,
      input,
      h("div", { class: "actions" }, [checkBtn]),
      feedback,
      next
    ]);
  }

  // 日本語→英語（キーフレーズ確認＋自己採点）
  function translateView(q) {
    const input = h("textarea", { placeholder: "英語で書いてみてください", "aria-label": "英訳の入力", autocapitalize: "off" });
    const revealBtn = h("button", { class: "btn", type: "button", text: "模範解答を見る" });
    const hintBtn = h("button", { class: "btn secondary", type: "button", text: "ヒント" });
    const hint = h("p", { class: "note hidden", text: `キーフレーズ: ${q.key.split(" ").map((w) => w[0] + "…").join(" ")}（${q.key.split(" ").length}語）` });
    const judge = h("div", { class: "actions" });
    const feedback = h("div", {});
    const next = h("div", { class: "actions" });

    hintBtn.addEventListener("click", () => { hint.classList.remove("hidden"); hintBtn.disabled = true; });

    function reveal() {
      if (revealBtn.disabled) return;
      revealBtn.disabled = true;
      hintBtn.disabled = true;
      input.disabled = true;
      const text = input.value.trim();
      const used = text && quiz.usesKeyPhrase(q, text);
      const r = text ? quiz.wordDiff(q.answer, text) : null;
      feedback.append(h("div", { class: "feedback" }, [
        h("p", { class: "note", text: "あなたの英文: " + (text || "（未入力）") }),
        h("p", { class: "model", text: q.answer }),
        h("p", { class: used ? "ok-text" : "ng-text", text: used ? `キーフレーズ「${q.key}」を使えています。` : `キーフレーズ「${q.key}」が入っていません。` }),
        r && r.exact ? h("p", { class: "ok-text", text: "模範解答と同じ英文です。" }) : null,
        h("p", { class: "note", text: "ポイント: " + q.note }),
        h("p", { class: "note", text: "模範解答と違っても、同じ意味で自然なら「できた」にしてかまいません。" }),
        h("div", { class: "actions" }, [speakButton(q.answer)])
      ]));
      const ok = h("button", { class: "btn", type: "button", text: "できた" });
      const ng = h("button", { class: "btn secondary", type: "button", text: "できなかった" });
      ok.addEventListener("click", () => judged(true));
      ng.addEventListener("click", () => judged(false));
      judge.append(ok, ng);
      setKeys((e) => {
        if (e.key === "1") { e.preventDefault(); judged(true); }
        if (e.key === "2") { e.preventDefault(); judged(false); }
      });
    }

    function judged(ok) {
      if (!judge.childElementCount) return;
      judge.replaceChildren();
      finishQuestion(q, ok);
      nextButton(next);
    }

    revealBtn.addEventListener("click", reveal);
    setKeys((e) => { if (e.key === "Enter") { e.preventDefault(); reveal(); } });
    setTimeout(() => input.focus({ preventScroll: true }), 50);

    return h("div", {}, [
      h("p", { class: "prompt", text: q.ja }),
      input,
      hint,
      h("div", { class: "actions" }, [revealBtn, hintBtn]),
      feedback,
      judge,
      next
    ]);
  }

  // ---------- 結果 ----------
  function renderResult() {
    setKeys(null);
    const results = session.results;
    const total = results.length;
    const correct = results.filter((r) => r.ok).length;
    const pct = total ? Math.round((correct / total) * 100) : 0;

    const byType = Object.keys(TYPE_LABEL).map((type) => {
      const rs = results.filter((r) => r.type === type);
      if (rs.length === 0) return null;
      const ok = rs.filter((r) => r.ok).length;
      return h("div", { class: "stat" }, [
        h("strong", { text: `${ok} / ${rs.length}` }),
        h("span", { text: TYPE_LABEL[type] })
      ]);
    }).filter(Boolean);

    const misses = results.filter((r) => !r.ok);
    const missList = misses.length
      ? h("ul", { class: "miss-list" }, misses.map((r) => h("li", {}, [
          h("div", { text: r.question.ja }),
          h("div", { class: "phrase-head" }, [h("span", { class: "model", text: r.question.en }), speakButton(r.question.en)]),
          h("div", { class: "note", text: r.question.note })
        ])))
      : h("p", { text: "ミスはありませんでした。" });

    const weakLeft = ALL_ITEMS.some((p) => quiz.isWeak(progress[p.id]));
    render(
      h("section", { class: "card" }, [
        h("h2", { text: "結果" }),
        h("p", { class: "prompt", text: `${correct} / ${total} 問正解（${pct}%）` }),
        h("div", { class: "stats" }, byType),
        h("h2", { text: "見直す表現" }),
        missList,
        h("div", { class: "actions" }, [
          h("button", { class: "btn", type: "button", text: "同じ設定でもう一度", onclick: startSession }),
          weakLeft ? h("button", { class: "btn secondary", type: "button", text: "苦手な問題だけ練習する", onclick: () => { settings.onlyWeak = true; startSession(); } }) : null,
          h("button", { class: "btn secondary", type: "button", text: "設定に戻る", onclick: () => renderSetup() })
        ])
      ])
    );
  }

  // ---------- PWA ----------
  const installBtn = document.getElementById("install-btn");
  let deferredPrompt = null;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    if (installBtn) installBtn.hidden = false;
  });
  if (installBtn) {
    installBtn.addEventListener("click", async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt = null;
      installBtn.hidden = true;
    });
  }
  window.addEventListener("appinstalled", () => { if (installBtn) installBtn.hidden = true; });

  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch(() => {
        // 登録できなくてもアプリはオンラインで使える。
      });
    });
  }

  renderSetup();
})();
