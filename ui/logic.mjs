// 出題と採点の純粋関数（React に依存しない。tests/ui で直接テストする）。

export function shuffle(arr, rnd = Math.random) {
 const a = arr.slice();
 for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
 return a;
}

export function normalize(s) {
 return String(s || '').toLowerCase().replace(/[’‘`]/g, "'").replace(/[.,!?;:"“”()]/g, '').replace(/\s+/g, ' ').trim();
}

export function recordKey(step, id) { return step + ':' + id; }

// 1 回の練習で出す問題。未合格 → 合格済みの順に並べ、それぞれの中はランダム。
// 未合格の中では、間違えたことがあるもの（tries > 0）を先に出す。
export function buildQueue(items, records, step, count, rnd = Math.random) {
 const rec = it => records[recordKey(step, it.id)] || null;
 const rank = it => { const r = rec(it); return r && r.passed ? 2 : r && r.tries > 0 ? 0 : 1; };
 const groups = [[], [], []];
 for (const it of shuffle(items, rnd)) groups[rank(it)].push(it);
 const ordered = [...groups[0], ...groups[1], ...groups[2]];
 return count > 0 ? ordered.slice(0, count) : ordered;
}

// ステップ 1 は穴埋めと並び替えを交互に出す。
export function learnMode(index) { return index % 2 === 0 ? 'fill' : 'reorder'; }

export function fillQuestion(p, rnd = Math.random) {
 if (p.en.split(p.key).length !== 2) throw new Error('key must appear exactly once: ' + p.id);
 const [before, after] = p.en.split(p.key);
 return { before, after, choices: shuffle([p.key, ...p.distractors], rnd), answer: p.key };
}

export function reorderTokens(p, rnd = Math.random) {
 const words = p.en.split(' ');
 let t = shuffle(words, rnd);
 // 偶然正しい順に並んだら、もう一度混ぜる（2語以上のとき）。
 for (let i = 0; i < 5 && words.length > 1 && t.join(' ') === words.join(' '); i++) t = shuffle(words, rnd);
 return t;
}

export function checkReorder(p, picked) { return normalize(picked.join(' ')) === normalize(p.en); }

// 頭文字ヒント: "Let's go over it." -> "L_ g_ o_ i_."
export function initialsHint(en) {
 return en.split(' ').map(w => w.replace(/^([^A-Za-z0-9]*[A-Za-z0-9])(?:[A-Za-z0-9]|['’-](?=[A-Za-z0-9]))*/, '$1_')).join(' ');
}

// 録音した Blob を base64 文字列にする（data: の接頭辞を外す）。
export async function blobToBase64(blob) {
 const buf = new Uint8Array(await blob.arrayBuffer());
 let s = '';
 for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
 return btoa(s);
}

// MediaRecorder が使える形式のうち、サーバーが受け付けるもの。
export const RECORD_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
export function pickMime(isSupported) {
 for (const t of RECORD_TYPES) if (isSupported(t)) return t;
 return '';
}

export const FORMAT_LABEL = { slack: 'Slack', email: 'メール', pr_comment: 'PR レビュー', ticket: 'チケット', doc: '文書' };
export const VERDICT_LABEL = { good: 'よくできました', ok: '合格', retry: 'もう一度' };

export function errorText(e) {
 return (e && (e.body && e.body.error || e.data && e.data.error || e.message)) || '通信に失敗しました。';
}
