// 各ステップの問題画面。どれも {item, api, onAnswered(passed, score), next} を受け取る。
// onAnswered は回答が確定したとき 1 回だけ呼ぶ。next は「次へ」ボタン（要素）を渡す。
import React,{useState,useMemo} from 'react';
import {shuffle,fillQuestion,reorderTokens,checkReorder,initialsHint,FORMAT_LABEL,VERDICT_LABEL,errorText} from './logic.mjs';
import {useRecorder,recordingSupported,MAX_SECONDS} from './recorder.mjs';
const h=React.createElement;
export const base='/api/apps/it-english-coach';

function KeyText({en,k}){
 const i=en.indexOf(k);
 if(!k||i<0)return h('span',null,en);
 return h('span',null,en.slice(0,i),h('span',{className:'key'},k),en.slice(i+k.length));
}

function Corrections({list}){
 if(!list||!list.length)return null;
 return h('ul',{className:'corr'},list.map((c,i)=>h('li',{key:i},
  c.from?h('del',null,c.from):null,c.from?' → ':null,h('ins',null,c.to),c.why?h('div',{className:'note'},c.why):null)));
}

function ScoreHead({r}){
 return h('div',{className:'spread'},
  h('div',{className:'row'},h('span',{className:'score'},r.score),h('span',{className:'muted'},'/ 100'),
   h('span',{className:'verdict'},VERDICT_LABEL[r.verdict]||'')),
  r.comment?h('div',{className:'note',style:{flex:'1 1 280px'}},r.comment):null);
}

function Rubric({r,labels}){
 if(!r.rubric)return null;
 return h('div',{className:'rubric'},Object.entries(labels).map(([k,[label,top]])=>
  h('div',{key:k},label,h('br'),h('b',null,r.rubric[k]??0),h('span',{className:'muted'},' / '+top))));
}

function Err({msg}){return msg?h('p',{className:'notice error',role:'alert'},msg):null}

// ---------------------------------------------------------------- ステップ 1: 覚える
export function LearnQ({item,mode,api,onAnswered,next}){
 const q=useMemo(()=>mode==='fill'?fillQuestion(item):{tokens:reorderTokens(item)},[item.id,mode]);
 const [picked,setPicked]=useState(null),[order,setOrder]=useState([]),[done,setDone]=useState(null);
 function finish(ok){setDone({ok});onAnswered(ok);api.post(base+'/progress/result',{step:1,id:item.id,passed:ok}).catch(()=>{})}
 const feedback=done?h('div',{className:'feedback '+(done.ok?'good':'retry')},
  h('div',{className:'verdict'},done.ok?'正解':'不正解'),
  h('p',{className:'model en'},h(KeyText,{en:item.en,k:item.key})),
  h('p',{className:'note'},'ポイント: '+item.note),next):null;
 if(mode==='fill'){
  return h('div',null,
   h('p',{className:'ja'},item.ja),
   h('p',{className:'en'},q.before,h('span',{className:'blank'},picked&&done?picked:'\u00a0'),q.after),
   h('div',{className:'choices'},q.choices.map((c,i)=>h('button',{key:c,type:'button',disabled:!!done,
    className:'choice'+(done&&c===q.answer?' correct':'')+(done&&c===picked&&c!==q.answer?' wrong':''),
    onClick:()=>{setPicked(c);finish(c===q.answer)}},h('span',{className:'k'},i+1),c))),
   feedback);
 }
 const used=new Set(order);
 return h('div',null,
  h('p',{className:'ja'},item.ja),
  h('div',{className:'zone','aria-label':'並べた単語'},order.map((ti,pos)=>h('button',{key:pos,type:'button',className:'token',disabled:!!done,
   onClick:()=>setOrder(order.filter((_,j)=>j!==pos))},q.tokens[ti]))),
  h('div',{className:'bank'},q.tokens.map((w,ti)=>h('button',{key:ti,type:'button',className:'token',disabled:!!done||used.has(ti),
   onClick:()=>setOrder([...order,ti])},w))),
  done?null:h('div',{className:'row',style:{marginTop:12}},
   h('button',{type:'button',className:'primary',disabled:order.length!==q.tokens.length,onClick:()=>finish(checkReorder(item,order.map(i=>q.tokens[i])))},'確認'),
   h('button',{type:'button',onClick:()=>setOrder(order.slice(0,-1)),disabled:!order.length},'1つ戻す'),
   h('button',{type:'button',className:'ghost',onClick:()=>setOrder([]),disabled:!order.length},'やり直す')),
  feedback);
}

// ---------------------------------------------------------------- ステップ 2: 言う（AI 採点）
export function SayQ({item,api,onAnswered,next}){
 const [text,setText]=useState(''),[hint,setHint]=useState(false),[busy,setBusy]=useState(false),[r,setR]=useState(null),[err,setErr]=useState('');
 async function grade(){
  setBusy(true);setErr('');
  try{const res=await api.post(base+'/grade/say',{id:item.id,answer:text});setR(res);onAnswered(res.passed,res.score)}
  catch(e){setErr(errorText(e))}finally{setBusy(false)}
 }
 return h('div',null,
  h('p',{className:'ja'},item.ja),
  h('textarea',{value:text,disabled:!!r||busy,placeholder:'英語で書いてください（声に出してから書くと効果的です）','aria-label':'英訳',
   onChange:e=>setText(e.target.value),onKeyDown:e=>{if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)&&text.trim()&&!r)grade()}}),
  hint&&!r?h('p',{className:'note'},'ヒント: '+initialsHint(item.en)):null,
  r?null:h('div',{className:'row',style:{marginTop:8}},
   h('button',{type:'button',className:'primary',disabled:busy||!text.trim(),onClick:grade},busy?'AI が採点中…':'採点する'),
   h('button',{type:'button',onClick:()=>setHint(true),disabled:hint||busy},'ヒント（頭文字）'),
   h('span',{className:'muted small'},'⌘/Ctrl + Enter でも採点')),
  h(Err,{msg:err}),
  r?h('div',{className:'feedback '+r.verdict},h(ScoreHead,{r}),
   h(Corrections,{list:r.corrections}),
   r.better?h('p',null,h('span',{className:'muted small'},'より自然に: '),r.better):null,
   h('p',{className:'model'},h('span',{className:'muted small'},'模範解答: '),h(KeyText,{en:item.en,k:item.key})),
   h('p',{className:'note'},'ポイント: '+item.note),next):null);
}

// ---------------------------------------------------------------- 録音ボタン（ステップ 3・5 共通）
function RecordBox({label,onAudio,disabled}){
 const rec=useRecorder();
 if(!recordingSupported())return h('p',{className:'notice error'},'この画面ではマイク録音を使えません。');
 async function toggle(){
  if(rec.state==='recording'){const audio=await rec.stop();rec.reset();if(audio)onAudio(audio)}
  else await rec.start();
 }
 return h('div',null,
  h('div',{className:'rec'},
   h('button',{type:'button',className:rec.state==='recording'?'':'primary',disabled,onClick:toggle},
    rec.state==='recording'?'■ 停止して採点':'● '+label),
   rec.state==='recording'?h('span',{className:'row'},h('span',{className:'rec-dot','aria-hidden':true}),
    h('span',null,'録音中 '+rec.seconds+' 秒（最大 '+MAX_SECONDS+' 秒）')):null),
  h(Err,{msg:rec.error}));
}

// ---------------------------------------------------------------- ステップ 3: 発音（音読）
export function PronQ({item,api,onAnswered,next}){
 const [busy,setBusy]=useState(false),[r,setR]=useState(null),[err,setErr]=useState(''),[tries,setTries]=useState(0);
 async function send(audio){
  setBusy(true);setErr('');
  try{
   const res=await api.post(base+'/grade/reading',{id:item.id,audio:audio.base64,mime:audio.mime});
   if(!r)onAnswered(res.passed,res.score);
   setR(res);setTries(tries+1);
  }catch(e){setErr(errorText(e))}finally{setBusy(false)}
 }
 return h('div',null,
  h('p',{className:'muted small'},item.ja),
  h('p',{className:'en model'},h(KeyText,{en:item.en,k:item.key})),
  h('p',{className:'note'},'発音のポイント: '+item.pron),
  busy?h('p',{className:'notice'},'文字起こしと AI の採点をしています…'):h(RecordBox,{label:r?'もう一度読む':'録音して読む',onAudio:send,disabled:busy}),
  h(Err,{msg:err}),
  r?h('div',{className:'feedback '+r.verdict},h(ScoreHead,{r}),
   h('p',{className:'small'},h('span',{className:'muted'},'聞き取られた英文: '),r.heard),
   h('div',{className:'words small'},h('span',{className:'muted'},'お手本との一致（'+r.diff.match_pct+'%）: '),
    r.diff.expected.map((w,i)=>h('span',{key:i,className:w.ok?'w-ok':'w-miss'},w.word))),
   r.advice&&r.advice.length?h('ul',{className:'corr'},r.advice.map((a,i)=>h('li',{key:i},h('b',null,a.word),' ',a.tip))):null,
   tries>1?h('p',{className:'muted small'},'読み直しで合格した場合も合格として記録されます。'):null,
   next):null);
}

// ---------------------------------------------------------------- ステップ 4: 場面
export function SceneQ({item,api,onAnswered,next}){
 const choices=useMemo(()=>shuffle(item.choices.map((c,i)=>({...c,i}))),[item.id]);
 const [picked,setPicked]=useState(null);
 function pick(c){
  if(picked)return;
  setPicked(c);const ok=!!c.best;onAnswered(ok);
  api.post(base+'/progress/result',{step:4,id:item.id,passed:ok}).catch(()=>{});
 }
 return h('div',null,
  h('p',{className:'ja'},item.situation),
  item.message?h('div',{className:'bubble'},h('small',null,'相手'),item.message):null,
  h('p',{className:'muted small'},'最も適切な返答を選んでください。'),
  h('div',{className:'choices one'},choices.map((c,n)=>h('button',{key:c.i,type:'button',disabled:!!picked,
   className:'choice'+(picked&&c.best?' correct':'')+(picked&&picked===c&&!c.best?' wrong':''),onClick:()=>pick(c)},
   h('span',{className:'k'},n+1),c.en))),
  picked?h('div',{className:'feedback '+(picked.best?'good':'retry')},
   h('div',{className:'verdict'},picked.best?'正解':'不正解'),
   h('ul',{className:'why'},choices.map(c=>h('li',{key:c.i},
    h('div',{className:c.best?'best':''},(c.best?'◎ ':c===picked?'✕ ':'・ ')+c.en),h('div',{className:'note'},c.why)))),next):null);
}

// ---------------------------------------------------------------- ステップ 5: 実践
const W_RUBRIC={task:['要件',25],accuracy:['正確さ',25],naturalness:['自然さ',25],tone:['トーン',25]};
const S_RUBRIC={content:['内容',40],accuracy:['正確さ',30],naturalness:['自然さ',30]};

export function WritingQ({item,api,onAnswered,next}){
 const [text,setText]=useState(''),[busy,setBusy]=useState(false),[r,setR]=useState(null),[err,setErr]=useState(''),[show,setShow]=useState(false);
 async function grade(){
  setBusy(true);setErr('');
  try{const res=await api.post(base+'/grade/writing',{id:item.id,answer:text});setR(res);onAnswered(res.passed,res.score)}
  catch(e){setErr(errorText(e))}finally{setBusy(false)}
 }
 return h('div',null,
  h('div',{className:'row'},h('span',{className:'badge'},FORMAT_LABEL[item.format]),h('strong',null,item.title)),
  h('p',null,item.situation),
  h('ol',{className:'task-req'},item.requirements.map((q,i)=>h('li',{key:i,className:r?(r.met[i]?'met-ok':'met-ng'):''},(r?(r.met[i]?'✓ ':'✕ '):'')+q))),
  h('textarea',{value:text,disabled:!!r||busy,style:{minHeight:160},placeholder:'英語で書いてください','aria-label':'回答',onChange:e=>setText(e.target.value)}),
  r?null:h('div',{className:'row',style:{marginTop:8}},
   h('button',{type:'button',className:'primary',disabled:busy||!text.trim(),onClick:grade},busy?'AI が添削中…':'添削する'),
   h('span',{className:'muted small'},'使うと良い表現: '+item.key_phrases.join(' / '))),
  h(Err,{msg:err}),
  r?h('div',{className:'feedback '+r.verdict},h(ScoreHead,{r}),h(Rubric,{r,labels:W_RUBRIC}),h(Corrections,{list:r.corrections}),
   r.better?h('div',null,h('div',{className:'muted small'},'あなたの文章を直したもの'),h('p',{style:{whiteSpace:'pre-wrap'}},r.better)):null,
   h('button',{type:'button',className:'small',onClick:()=>setShow(!show)},show?'模範解答を閉じる':'模範解答を見る'),
   show?h('p',{style:{whiteSpace:'pre-wrap'}},item.model_answer):null,next):null);
}

export function SpeakingQ({item,api,onAnswered,next}){
 const [busy,setBusy]=useState(false),[r,setR]=useState(null),[err,setErr]=useState(''),[show,setShow]=useState(false);
 async function send(audio){
  setBusy(true);setErr('');
  try{const res=await api.post(base+'/grade/speaking',{id:item.id,audio:audio.base64,mime:audio.mime});setR(res);onAnswered(res.passed,res.score)}
  catch(e){setErr(errorText(e))}finally{setBusy(false)}
 }
 return h('div',null,
  h('div',{className:'row'},h('span',{className:'badge'},'ロールプレイ')),
  h('p',null,item.situation),
  item.prompt_en?h('div',{className:'bubble'},h('small',null,'相手'),item.prompt_en):null,
  h('p',{className:'note'},'伝えること: '+item.goal),
  r?null:busy?h('p',{className:'notice'},'文字起こしと AI の採点をしています…'):h(RecordBox,{label:'録音して答える',onAudio:send,disabled:busy}),
  r?null:h('p',{className:'muted small'},'使うと良い表現: '+item.key_phrases.join(' / ')),
  h(Err,{msg:err}),
  r?h('div',{className:'feedback '+r.verdict},h(ScoreHead,{r}),
   h('p',{className:'small'},h('span',{className:'muted'},'あなたの発言（音声認識）: '),r.heard),
   h(Rubric,{r,labels:S_RUBRIC}),h(Corrections,{list:r.corrections}),
   r.better?h('p',null,h('span',{className:'muted small'},'より自然に: '),r.better):null,
   h('button',{type:'button',className:'small',onClick:()=>setShow(!show)},show?'模範解答を閉じる':'模範解答を見る'),
   show?h('p',null,item.model_answer):null,next):null);
}
