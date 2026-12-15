// 実行: node --import ./tests/ui/register.mjs --test tests/ui/ui.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import React,{setStates,text,find} from './stubs.mjs';
import {shuffle,normalize,buildQueue,learnMode,fillQuestion,reorderTokens,checkReorder,initialsHint,pickMime,blobToBase64,errorText} from '../../ui/logic.mjs';
import {LearnQ,SceneQ,SayQ,WritingQ,PronQ} from '../../ui/questions.mjs';
import EnglishCoach,{stepPool,SESSION_SIZE,TABS,TrackSwitch} from '../../ui/index.mjs';
import {highlight,LessonView,LessonList,lessonRead} from '../../ui/lesson.mjs';
const h=React.createElement;

const load=n=>JSON.parse(fs.readFileSync(new URL('../../content/'+n+'.json',import.meta.url)));
const content={stages:[{level:1,title:'基礎'},{level:2,title:'実務'},{level:3,title:'応用'}],
 tracks:[{key:'it',title:'IT ポジション',desc:'',categories:[]},{key:'business',title:'ビジネス英語',desc:'',categories:[]}],
 steps:[0,1,2,3,4,5].map(s=>({step:s,title:'s'+s})),lessons:load('lessons'),phrases:load('phrases'),scenarios:load('scenarios'),writing:load('writing'),speaking:load('speaking')};
function seeded(seed){let s=seed;return()=>{s=(s*1103515245+12345)&0x7fffffff;return s/0x80000000}}
const api={get:async()=>({}),post:async()=>({})};
const P=content.phrases[0];

test('buildQueue: 間違えた問題 → 未回答 → 合格済みの順で、件数上限を守る',()=>{
 // 復習が必要なものから先に出し、合格済みは最後に回すこと
 const items=content.phrases.filter(p=>p.level===1).slice(0,6);
 const records={['1:'+items[0].id]:{tries:2,passed:false},['1:'+items[1].id]:{tries:1,passed:true}};
 const q=buildQueue(items,records,1,0,seeded(1));
 assert.equal(q[0].id,items[0].id);
 assert.equal(q[q.length-1].id,items[1].id);
 assert.equal(buildQueue(items,records,1,3,seeded(1)).length,3);
 // 別ステップの記録は影響しない
 assert.equal(buildQueue(items,records,2,0,seeded(2)).filter(x=>x.id===items[1].id).length,1);
});

test('fillQuestion: 空欄の前後と4択を作り、key が1回でない教材は例外',()=>{
 // 穴埋めが正しく組み立てられ、壊れた教材を出題しないこと
 for(const p of content.phrases){const q=fillQuestion(p,seeded(3));assert.equal(q.before+q.answer+q.after,p.en);assert.equal(new Set(q.choices).size,4)}
 assert.throws(()=>fillQuestion({id:'x',en:'a a',key:'a',distractors:[]}));
});

test('reorderTokens / checkReorder: 単語の欠落なし、偶然の正順を避け、語順で判定する',()=>{
 // 並び替えの材料が元の文と同じ単語で、最初から正解の並びにならないこと
 for(const p of content.phrases.slice(0,30)){
  const t=reorderTokens(p,seeded(5));
  assert.deepEqual([...t].sort(),p.en.split(' ').sort());
  assert.notEqual(t.join(' '),p.en);
 }
 assert.equal(checkReorder(P,P.en.split(' ')),true);
 assert.equal(checkReorder(P,P.en.split(' ').reverse()),false);
 assert.equal(normalize('  Looks  GOOD. '),'looks good');
});

test('initialsHint: 頭文字だけ残し、記号は保つ',()=>{
 // ヒントで答えがそのまま見えないこと
 assert.equal(initialsHint("Let's go over the agenda first."),"L_ g_ o_ t_ a_ f_.");
 assert.equal(initialsHint("'real-time'?"),"'r_'?");
});

test('pickMime / blobToBase64 / errorText',async()=>{
 // サーバーが受け付ける録音形式を優先順に選び、録音を base64 にできること
 assert.equal(pickMime(t=>t==='audio/mp4'),'audio/mp4');
 assert.equal(pickMime(t=>t.startsWith('audio/webm')),'audio/webm;codecs=opus');
 assert.equal(pickMime(()=>false),'');
 const b64=await blobToBase64(new Blob([new Uint8Array([104,105])]));
 assert.equal(b64,'aGk=');
 assert.equal(errorText({body:{error:'x'}}),'x');
 assert.equal(errorText(null),'通信に失敗しました。');
});

const BIZ=new Set(['ビジネスメール','電話・オンライン会議','プレゼン','交渉・商談','雑談・ネットワーキング','依頼・社内調整','謝罪・クレーム対応','出張・来客対応']);
for(const k of ['lessons','phrases','scenarios','writing','speaking'])for(const x of content[k])x.track=BIZ.has(x.category)?'business':'it';

test('stepPool: コースで絞り込み、ステップ0はテキストになる',()=>{
 // 選んだコースの教材だけが出て、もう一方のコースの教材は混ざらないこと
 for(const track of ['it','business'])for(const lv of [1,2,3])for(const step of [0,1,4,5]){
  const pool=stepPool(content,lv,step,track);
  assert.ok(pool.length>0,track+lv+step);
  assert.ok(pool.every(x=>x.track===track&&x.level===lv));
 }
 assert.ok(stepPool(content,1,0,'it').every(x=>x.kind==='lesson'));
});

test('stepPool: ステップ1〜3はフレーズ、4は場面、5はライティングとスピーキング',()=>{
 // 各ステップに正しい種類・段階の問題が入ること
 for(const lv of [1,2,3]){
  assert.ok(stepPool(content,lv,1).every(x=>x.kind==='phrase'&&x.level===lv));
  assert.ok(stepPool(content,lv,4).every(x=>x.kind==='scenario'&&x.level===lv));
  const five=stepPool(content,lv,5);
  assert.ok(five.some(x=>x.kind==='writing')&&five.some(x=>x.kind==='speaking'));
 }
 assert.deepEqual(Object.keys(SESSION_SIZE),['1','2','3','4','5']);
 assert.equal(learnMode(0),'fill');assert.equal(learnMode(1),'reorder');
});

test('LearnQ 穴埋め: 回答前は解説を出さず、回答後に正誤とポイントを出す',()=>{
 // 回答前に答えが見えないこと、回答後に解説と次へが出ること
 setStates({});
 const before=text(h(LearnQ,{item:P,mode:'fill',api,onAnswered(){},next:null}));
 assert.ok(!before.includes('ポイント'));
 setStates({0:P.key,2:{ok:true}});
 const after=text(h(LearnQ,{item:P,mode:'fill',api,onAnswered(){},next:h('button',null,'次へ')}));
 assert.ok(after.includes('正解')&&after.includes('ポイント')&&after.includes('次へ'));
});

test('SceneQ: 選ぶ前は解説なし、選んだ後は全選択肢の理由を出す',()=>{
 // 誤答を選んでも、すべての選択肢の良し悪しが分かること
 const sc=content.scenarios[0];
 setStates({});
 assert.ok(!text(h(SceneQ,{item:sc,api,onAnswered(){},next:null})).includes(sc.choices[0].why));
 const wrong={...sc.choices.find(c=>!c.best),i:9};
 setStates({0:wrong});
 const t=text(h(SceneQ,{item:sc,api,onAnswered(){},next:null}));
 assert.ok(t.includes('不正解'));
 for(const c of sc.choices)assert.ok(t.includes(c.why));
});

test('SayQ / WritingQ: AI の採点結果（点数・修正・要件の達成）を表示する',()=>{
 // AI 採点の結果が画面に反映されること
 setStates({3:{score:72,verdict:'ok',passed:true,comment:'良い',corrections:[{from:'a',to:'b',why:'理由'}],better:'Better.'}});
 const t=text(h(SayQ,{item:P,api,onAnswered(){},next:null}));
 assert.ok(t.includes('72')&&t.includes('合格')&&t.includes('理由')&&t.includes('Better.')&&t.includes(P.key));
 const w=content.writing[0];
 const met=w.requirements.map((_,i)=>i===0);
 setStates({2:{score:60,verdict:'retry',passed:false,rubric:{task:10,accuracy:20,naturalness:20,tone:10},met,corrections:[]}});
 const tw=text(h(WritingQ,{item:w,api,onAnswered(){},next:null}));
 assert.ok(tw.includes('もう一度')&&tw.includes('✓ '+w.requirements[0])&&tw.includes('✕ '+w.requirements[1]));
});

test('PronQ: 聞き取り結果と一致率、AI の助言を表示する',()=>{
 // 発音の採点結果が単語単位で見えること
 const r={score:80,verdict:'ok',passed:true,heard:'hello world',advice:[{word:'world',tip:'舌を巻く'}],
  diff:{match_pct:50,expected:[{word:'hello',ok:true},{word:'there',ok:false}],extra:[]}};
 setStates({1:r});
 const t=text(h(PronQ,{item:P,api,onAnswered(){},next:null}));
 setStates({1:r});
 const node=h(PronQ,{item:P,api,onAnswered(){},next:null});
 assert.ok(t.includes('hello world')&&t.includes('50%')&&t.includes('舌を巻く'));
 assert.equal(find(node,n=>n.props&&n.props.className==='w-miss').length,1);
});

test('アプリ本体: 読み込み中と段階マップを表示する',()=>{
 // 読み込み前は読み込み中、読み込み後は3段階×5ステップが並び、未開放は押せないこと
 setStates({});
 assert.ok(text(h(EnglishCoach)).includes('読み込み中'));
 const step=(n,open)=>({step:n,title:'T'+n,desc:'d',ai:n!==1&&n!==4,open,cleared:false,passed:0,total:10,need:8});
 const one=[1,2,3].map(lv=>({level:lv,title:'S'+lv,desc:'',open:lv===1,done:false,steps:[0,1,2,3,4,5].map(n=>step(n,lv===1&&n<=1))}));
 const overview={it:one,business:one};
 setStates({1:content,2:{overview,records:{},ai:true}});
 const node=h(EnglishCoach);
 const buttons=find(node,n=>n.type==='button'&&String(n.props.className||'').startsWith('step'));
 assert.equal(buttons.length,18);
 assert.equal(buttons.filter(b=>!b.props.disabled).length,2);
 // コース切り替えのボタンがある
 setStates({1:content,2:{overview,records:{},ai:true}});
 assert.equal(find(h(EnglishCoach),n=>n.type==='button'&&'aria-pressed' in n.props&&text(n).includes('ビジネス英語')).length,1);
 assert.deepEqual(TABS.map(t=>t[0]),['learn','text','phrases','settings']);
});

test('highlight: 重要表現を大文字小文字を無視して強調し、重なりは長い方を優先',()=>{
 // 本文中の表現が正しく切り出され、元の文が欠けないこと
 const parts=highlight('Could you take a look at this? Take a look when you can.',['take a look','take a look at this','when you can.']);
 assert.deepEqual(parts,['Could you ',{key:'take a look at this'},'? ',{key:'Take a look'},' ',{key:'when you can'},'.']);
 assert.deepEqual(highlight('No match here',['zzz']),['No match here']);
});

test('教材: すべてのテキストの重要表現が本文で強調できる',()=>{
 // 検査を通った教材なら、どの表現も本文のどこかで強調されること
 for(const le of content.lessons){
  const all=le.passage.lines.flatMap(l=>highlight(l.en,le.expressions.map(e=>e.en))).filter(p=>typeof p!=='string').map(p=>p.key.toLowerCase());
  for(const e of le.expressions)assert.ok(all.some(k=>k===e.en.toLowerCase().replace(/[.!?]+$/,'')),le.id+' '+e.en);
 }
});

test('LessonView: 答え合わせ前は解説を出さず、全問答えるまで押せない。全問正解で読了',()=>{
 // 確認問題の流れ（未回答で送れない・正誤と解説・読了表示）が正しいこと
 const le=content.lessons[0];
 setStates({});
 const before=h(LessonView,{lesson:le,api,onBack(){}});
 assert.ok(!text(before).includes(le.check[0].why));
 setStates({});
 const submit=find(h(LessonView,{lesson:le,api,onBack(){}}),n=>n.type==='button'&&text(n).includes('答え合わせ'))[0];
 assert.equal(submit.props.disabled,true);
 const all=Object.fromEntries(le.check.map((q,i)=>[i,q.answer]));
 setStates({2:all,3:{passed:true}});
 const t=text(h(LessonView,{lesson:le,api,onBack(){}}));
 assert.ok(t.includes('全問正解')&&t.includes(le.check[0].why)&&t.includes(le.grammar.title));
 const wrong=Object.fromEntries(le.check.map((q,i)=>[i,(q.answer+1)%q.choices.length]));
 setStates({2:wrong,3:{passed:false}});
 assert.ok(text(h(LessonView,{lesson:le,api,onBack(){}})).includes('もう一度答える'));
});

test('LessonList: 読了の印と、空の一覧',()=>{
 // 読了したテキストに印が付き、該当なしのときは案内を出すこと
 const le=content.lessons[0];
 assert.equal(lessonRead({['0:'+le.id]:{passed:true}},le.id),true);
 assert.ok(text(h(LessonList,{lessons:[le],records:{['0:'+le.id]:{passed:true}},onOpen(){}})).includes('読了'));
 assert.ok(text(h(LessonList,{lessons:[],records:{},onOpen(){}})).includes('ありません'));
});
