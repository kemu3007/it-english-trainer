export const css = `
.iec{--bg:var(--color-bg,#15161b);--panel:var(--color-surface,#1f2027);--panel2:color-mix(in srgb,var(--text) 5%,var(--panel));--text:var(--color-text,#ececf2);--border:var(--color-border,#33343e);--accent:var(--color-accent,#7aa7ff);
 --ok:#5cc98a;--ng:#f08a8a;--warn:#f0c674;--key:#ffd479;
 height:100%;min-height:0;overflow:auto;background:var(--bg);color:var(--text);font:14px/1.6 system-ui,-apple-system,"Hiragino Sans",sans-serif}
.iec *{box-sizing:border-box}
.iec button,.iec textarea,.iec select{font:inherit;color:var(--text);background:var(--panel2);border:1px solid var(--border);border-radius:8px;padding:8px 14px}
.iec button{cursor:pointer}.iec button:disabled{opacity:.45;cursor:default}
.iec button:hover:not(:disabled){border-color:color-mix(in srgb,var(--text) 35%,var(--border))}
.iec button.primary{background:var(--accent);color:#0f1530;border-color:transparent;font-weight:650}
.iec button.ghost{background:transparent}
.iec button.small{padding:4px 10px;font-size:12px}
.iec textarea{width:100%;min-height:96px;resize:vertical;line-height:1.6}
.iec :focus-visible{outline:2px solid var(--accent);outline-offset:1px}
.iec .muted{opacity:.65}.iec .small{font-size:12px}
.iec header{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:24px;padding:12px 28px;background:var(--bg);border-bottom:1px solid var(--border)}
.iec header h1{margin:0;font-size:17px}
.iec header nav{display:flex;gap:4px}
.iec header nav button{background:transparent;border-color:transparent}
.iec header nav button[aria-pressed=true]{background:var(--panel2);border-color:var(--border);font-weight:650}
.iec main{max-width:980px;margin:0 auto;padding:24px 28px 48px}
.iec .notice{padding:10px 14px;border-radius:8px;border:1px solid var(--border);background:var(--panel2);margin:0 0 14px}
.iec .notice.error{border-color:var(--ng);color:var(--ng)}
.iec .card{background:var(--panel);border:1px solid var(--border);border-radius:12px;padding:18px 20px;margin-bottom:16px}
.iec .card h2{margin:0 0 4px;font-size:16px}
.iec .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.iec .spread{display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap}
/* stage map */
.iec .stage{margin-bottom:22px}
.iec .stage-head{display:flex;align-items:baseline;gap:10px;margin:0 0 10px}
.iec .stage-head h2{margin:0;font-size:18px}
.iec .steps{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px}
.iec .step{text-align:left;display:flex;flex-direction:column;gap:6px;padding:14px;border-radius:12px;background:var(--panel);min-height:150px}
.iec .step .num{font-size:11px;opacity:.6;letter-spacing:.04em}
.iec .step strong{font-size:15px}
.iec .step .desc{font-size:12px;opacity:.72;flex:1}
.iec .step.cleared{border-color:color-mix(in srgb,var(--ok) 60%,var(--border))}
.iec .step.locked{opacity:.5}
.iec .meter{height:6px;border-radius:3px;background:var(--panel2);overflow:hidden}
.iec .meter>i{display:block;height:100%;background:var(--accent)}
.iec .step.cleared .meter>i{background:var(--ok)}
.iec .badge{display:inline-block;font-size:11px;padding:1px 8px;border-radius:999px;border:1px solid var(--border)}
.iec .badge.ai{border-color:var(--accent);color:var(--accent)}
.iec .badge.ok{border-color:var(--ok);color:var(--ok)}
/* question */
.iec .q-top{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;font-size:12px;opacity:.75}
.iec .bar{height:4px;background:var(--panel2);border-radius:2px;margin-bottom:16px;overflow:hidden}.iec .bar>i{display:block;height:100%;background:var(--accent)}
.iec .ja{font-size:17px;font-weight:600;margin:4px 0 14px}
.iec .en{font-size:18px;line-height:1.7}
.iec .blank{display:inline-block;min-width:5em;border-bottom:2px solid var(--text);margin:0 4px}
.iec .choices{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.iec .choices.one{grid-template-columns:1fr}
.iec .choice{text-align:left;display:flex;gap:10px;align-items:flex-start;padding:12px}
.iec .choice .k{flex:none;width:22px;height:22px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:11px;background:var(--panel);border:1px solid var(--border)}
.iec .choice.correct{border-color:var(--ok);background:color-mix(in srgb,var(--ok) 14%,var(--panel2))}
.iec .choice.wrong{border-color:var(--ng);background:color-mix(in srgb,var(--ng) 14%,var(--panel2))}
.iec .zone{min-height:54px;border:1px dashed var(--border);border-radius:8px;padding:8px;display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}
.iec .bank{display:flex;flex-wrap:wrap;gap:6px}
.iec .token{padding:6px 10px}
.iec .bubble{background:var(--panel2);border:1px solid var(--border);border-radius:12px 12px 12px 3px;padding:10px 14px;margin:0 0 12px;font-size:16px}
.iec .bubble small{display:block;opacity:.6;font-size:11px}
.iec .feedback{margin-top:16px;padding:14px 16px;border-radius:10px;border:1px solid var(--border);background:var(--panel2)}
.iec .feedback.good,.iec .feedback.ok{border-color:var(--ok)}
.iec .feedback.retry{border-color:var(--ng)}
.iec .score{font-size:28px;font-weight:700;line-height:1}
.iec .verdict{font-weight:650}
.iec .feedback.good .verdict,.iec .feedback.ok .verdict{color:var(--ok)}.iec .feedback.retry .verdict{color:var(--ng)}
.iec .model{font-weight:600}
.iec .model .key{color:var(--key)}
.iec .note{opacity:.8;font-size:13px}
.iec .corr{list-style:none;padding:0;margin:8px 0}
.iec .corr li{padding:6px 0;border-top:1px solid var(--border)}
.iec .corr del{color:var(--ng)}.iec .corr ins{color:var(--ok);text-decoration:none;font-weight:600}
.iec .rubric{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin:10px 0}
.iec .rubric div{background:var(--panel);border:1px solid var(--border);border-radius:8px;padding:6px 10px;font-size:12px}
.iec .rubric b{font-size:15px}
.iec .words span{display:inline-block;margin:2px 3px;padding:0 6px;border-radius:4px}
.iec .w-ok{background:color-mix(in srgb,var(--ok) 22%,transparent)}
.iec .w-miss{background:color-mix(in srgb,var(--ng) 22%,transparent);text-decoration:underline wavy var(--ng)}
.iec .rec{display:flex;align-items:center;gap:12px;margin:12px 0}
.iec .rec-dot{width:10px;height:10px;border-radius:50%;background:var(--ng);animation:iecblink 1s infinite}
@keyframes iecblink{50%{opacity:.2}}
@media (prefers-reduced-motion:reduce){.iec .rec-dot{animation:none}}
.iec .why li{padding:6px 0;border-top:1px solid var(--border);list-style:none}
.iec .why{padding:0;margin:8px 0 0}
.iec .why .best{color:var(--ok);font-weight:600}
.iec .task-req{margin:8px 0 12px;padding-left:20px}
.iec .met-ok{color:var(--ok)}.iec .met-ng{color:var(--ng)}
.iec .list li{padding:10px 0;border-bottom:1px solid var(--border);list-style:none}
.iec .list{padding:0;margin:0}
/* track switch */
.iec .tracks{display:flex;gap:8px;margin:0 0 18px;flex-wrap:wrap}
.iec .tracks button{flex:1 1 220px;text-align:left;padding:12px 14px;border-radius:12px}
.iec .tracks button[aria-pressed=true]{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 12%,var(--panel2))}
.iec .tracks strong{display:block;font-size:15px}
/* lessons */
.iec .lesson-row{width:100%;text-align:left;display:flex;flex-direction:column;gap:4px;background:transparent;border-color:transparent;padding:6px 4px}
.iec .lesson-row:hover:not(:disabled){background:var(--panel2)}
.iec .passage{display:flex;flex-direction:column;gap:10px;margin:12px 0}
.iec .pline{display:flex;gap:12px;align-items:flex-start}
.iec .speaker{flex:none;min-width:72px;font-weight:650;font-size:13px;opacity:.8;padding-top:2px}
.iec .pbody{flex:1}
.iec .pen{font-size:16px;line-height:1.7;cursor:pointer}
.iec .pja{font-size:13px;opacity:.75;margin-top:2px}
.iec .passage-email,.iec .passage-document,.iec .passage-slack{background:var(--panel2);border:1px solid var(--border);border-radius:10px;padding:14px 16px}
.iec .key{color:var(--key)}
.iec .vocab{border-collapse:collapse;width:100%}
.iec .vocab td{padding:6px 8px;border-top:1px solid var(--border)}
.iec .check-q{margin-bottom:14px}
.iec .choice.picked{border-color:var(--accent)}
@media (max-width:820px){.iec .steps{grid-template-columns:1fr 1fr}.iec .choices{grid-template-columns:1fr}.iec header{flex-wrap:wrap;padding:10px 16px}.iec main{padding:16px}}
`;
