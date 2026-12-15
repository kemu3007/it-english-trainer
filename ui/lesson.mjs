// テキスト（レッスン）: 一覧と本文。本文 → 重要表現 → 文法 → 語彙 → 確認問題 の順に読む。
// 確認問題に全問正解すると「読了」として記録する（ステップ 0）。
import React,{useState} from 'react';
import {errorText} from './logic.mjs';
import {base} from './questions.mjs';
const h=React.createElement;

export const PASSAGE_LABEL={dialogue:'会話',email:'メール',slack:'Slack',document:'文書',presentation:'プレゼン'};

// 本文の英文の中の重要表現を強調する。大文字小文字は区別しない。重なる場合は長い方を優先。
export function highlight(text,phrases){
 const keys=phrases.map(p=>p.replace(/[.!?]+$/,'')).filter(Boolean).sort((a,b)=>b.length-a.length);
 const low=text.toLowerCase();
 const marks=[];
 for(const k of keys){
  const kl=k.toLowerCase();let from=0,i;
  while((i=low.indexOf(kl,from))>=0){
   const end=i+k.length;
   if(!marks.some(m=>i<m[1]&&end>m[0]))marks.push([i,end]);
   from=end;
  }
 }
 marks.sort((a,b)=>a[0]-b[0]);
 const out=[];let pos=0;
 for(const [s,e] of marks){if(s>pos)out.push(text.slice(pos,s));out.push({key:text.slice(s,e)});pos=e}
 if(pos<text.length)out.push(text.slice(pos));
 return out;
}

export function lessonRead(records,id){return !!(records['0:'+id]||{}).passed}

export function LessonList({lessons,records,onOpen,showLevel}){
 if(!lessons.length)return h('p',{className:'muted'},'該当するテキストはありません。');
 return h('ul',{className:'list'},lessons.map(le=>h('li',{key:le.id},
  h('button',{type:'button',className:'lesson-row',onClick:()=>onOpen(le)},
   h('span',{className:'row'},showLevel?h('span',{className:'badge'},'段階 '+le.level):null,
    h('span',{className:'badge'},le.category),h('span',{className:'badge'},PASSAGE_LABEL[le.passage.type])),
   h('strong',null,le.title),
   h('span',{className:'note'},le.goal),
   lessonRead(records,le.id)?h('span',{className:'badge ok'},'読了'):null))));
}

export function LessonView({lesson,api,onBack,onDone}){
 const [showJa,setShowJa]=useState(false),[open,setOpen]=useState({});
 const [answers,setAnswers]=useState({}),[result,setResult]=useState(null),[err,setErr]=useState('');
 const le=lesson,pa=le.passage;
 const exprs=le.expressions.map(e=>e.en);
 const allAnswered=le.check.every((_,i)=>answers[i]!==undefined);
 async function submit(){
  const passed=le.check.every((q,i)=>answers[i]===q.answer);
  setResult({passed});setErr('');
  try{await api.post(base+'/progress/result',{step:0,id:le.id,passed});if(onDone)onDone(passed)}
  catch(e){setErr(errorText(e))}
 }
 return h('div',null,
  h('div',{className:'spread'},h('button',{type:'button',className:'small ghost',onClick:onBack},'← 一覧に戻る'),
   h('span',{className:'row small muted'},'段階 '+le.level,' / ',le.category)),
  h('div',{className:'card'},
   h('h2',null,le.title),
   h('p',{className:'note'},'目標: '+le.goal),
   h('p',null,le.intro)),
  h('div',{className:'card'},
   h('div',{className:'spread'},h('div',{className:'row'},h('span',{className:'badge'},PASSAGE_LABEL[pa.type]),pa.title?h('strong',null,pa.title):null),
    h('button',{type:'button',className:'small',onClick:()=>{setShowJa(!showJa);setOpen({})}},showJa?'日本語訳を隠す':'日本語訳をすべて表示')),
   h('div',{className:'passage passage-'+pa.type},pa.lines.map((ln,i)=>h('div',{key:i,className:'pline'},
    ln.speaker?h('span',{className:'speaker'},ln.speaker):null,
    h('div',{className:'pbody'},
     h('div',{className:'pen',role:'button',tabIndex:0,title:'クリックで日本語訳',
      onClick:()=>setOpen({...open,[i]:!open[i]}),onKeyDown:e=>{if(e.key==='Enter')setOpen({...open,[i]:!open[i]})}},
      highlight(ln.en,exprs).map((part,j)=>typeof part==='string'?part:h('span',{key:j,className:'key'},part.key))),
     showJa||open[i]?h('div',{className:'pja'},ln.ja):null)))),
   h('p',{className:'muted small'},'英文をクリックすると、その行の日本語訳が出ます。黄色は重要表現です。')),
  h('div',{className:'card'},h('h2',null,'重要表現'),
   h('ul',{className:'list'},le.expressions.map((e,i)=>h('li',{key:i},h('div',{className:'model'},h('span',{className:'key'},e.en)),h('div',null,e.ja),h('div',{className:'note'},e.note))))),
  h('div',{className:'card'},h('h2',null,'文法: '+le.grammar.title),
   h('p',null,le.grammar.explain),
   h('ul',{className:'list'},le.grammar.examples.map((x,i)=>h('li',{key:i},h('div',{className:'model'},x.en),h('div',{className:'note'},x.ja))))),
  h('div',{className:'card'},h('h2',null,'語彙'),
   h('table',{className:'vocab'},h('tbody',null,le.vocab.map((v,i)=>h('tr',{key:i},h('td',{className:'model'},v.en),h('td',null,v.ja)))))),
  h('div',{className:'card'},h('h2',null,'確認問題'),
   le.check.map((q,i)=>h('div',{key:i,className:'check-q'},
    h('p',null,(i+1)+'. '+q.q),
    h('div',{className:'choices one'},q.choices.map((c,j)=>{
     const picked=answers[i]===j;
     const cls='choice'+(result&&j===q.answer?' correct':'')+(result&&picked&&j!==q.answer?' wrong':'')+(!result&&picked?' picked':'');
     return h('button',{key:j,type:'button',className:cls,disabled:!!result,'aria-pressed':picked,
      onClick:()=>setAnswers({...answers,[i]:j})},h('span',{className:'k'},j+1),c)})),
    result?h('p',{className:'note'},(answers[i]===q.answer?'○ ':'✕ ')+q.why):null)),
   result?h('div',{className:'feedback '+(result.passed?'good':'retry')},
    h('div',{className:'verdict'},result.passed?'全問正解。読了として記録しました。':'まだ読了ではありません。本文を読み直して、もう一度答えてください。'),
    h('div',{className:'row',style:{marginTop:8}},
     result.passed?null:h('button',{type:'button',onClick:()=>{setAnswers({});setResult(null)}},'もう一度答える'),
     h('button',{type:'button',className:'primary',onClick:onBack},'一覧に戻る'))):
    h('button',{type:'button',className:'primary',disabled:!allAnswered,onClick:submit},'答え合わせ'),
   err?h('p',{className:'notice error'},err):null));
}
