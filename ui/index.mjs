// IT英語コーチ: 段階マップ → ステップの練習 → 結果。フレーズ集と設定のタブ。
import React,{useState,useEffect} from 'react';
import {useAppApi} from '@kirocrew/app-sdk';
import {css} from './styles.mjs';
import {buildQueue,learnMode,errorText} from './logic.mjs';
import {base,LearnQ,SayQ,PronQ,SceneQ,WritingQ,SpeakingQ} from './questions.mjs';
const h=React.createElement;

export const TABS=[['learn','学習'],['phrases','フレーズ集'],['settings','設定']];
export const SESSION_SIZE={1:10,2:5,3:5,4:8,5:3};

export function stepPool(content,level,step){
 if(step<=3)return content.phrases.filter(p=>p.level===level).map(p=>({...p,kind:'phrase'}));
 if(step===4)return content.scenarios.filter(s=>s.level===level).map(s=>({...s,kind:'scenario'}));
 return [...content.writing.filter(w=>w.level===level).map(w=>({...w,kind:'writing'})),
  ...content.speaking.filter(s=>s.level===level).map(s=>({...s,kind:'speaking'}))];
}

export default function EnglishCoach(){
 const api=useAppApi();
 const [tab,setTab]=useState('learn');
 const [content,setContent]=useState(null),[progress,setProgress]=useState(null),[error,setError]=useState('');
 const [session,setSession]=useState(null); // {level, step}
 async function loadProgress(){try{setProgress(await api.get(base+'/progress'))}catch(e){setError(errorText(e))}}
 useEffect(()=>{(async()=>{try{setContent(await api.get(base+'/content'));await loadProgress()}catch(e){setError(errorText(e))}})()},[api]);
 const ready=content&&progress;
 return h('div',{className:'iec'},h('style',null,css),
  h('header',null,h('h1',null,'IT英語コーチ'),
   h('nav',{'aria-label':'画面'},TABS.map(([k,l])=>h('button',{key:k,type:'button','aria-pressed':tab===k&&!session,
    onClick:()=>{setSession(null);setTab(k)}},l)))),
  h('main',null,
   error?h('p',{className:'notice error',role:'alert'},error):null,
   !ready?(error?null:h('p',{className:'notice'},'読み込み中…')):
   session?h(Session,{api,content,progress,...session,onExit:()=>{setSession(null);loadProgress()}}):
   tab==='learn'?h(StageMap,{progress,onStart:(level,step)=>setSession({level,step})}):
   tab==='phrases'?h(Phrasebook,{content,progress}):
   h(Settings,{api,progress,reload:loadProgress})));
}

function StageMap({progress,onStart}){
 return h('div',null,
  progress.ai?null:h('p',{className:'notice error'},'AI 採点を使うには、アプリの詳細画面で権限（agentTurns）を承認してください。'),
  progress.overview.map(stage=>h('section',{key:stage.level,className:'stage'},
   h('div',{className:'stage-head'},h('h2',null,'段階 '+stage.level+'　'+stage.title),h('span',{className:'muted small'},stage.desc),
    stage.done?h('span',{className:'badge ok'},'修了'):!stage.open?h('span',{className:'badge'},'🔒 前の段階のステップ1〜4をクリアで開放'):null),
   h('div',{className:'steps'},stage.steps.map(st=>{
    const pct=st.total?Math.round(st.passed*100/st.total):0;
    return h('button',{key:st.step,type:'button',disabled:!st.open,className:'step'+(st.cleared?' cleared':'')+(st.open?'':' locked'),
     onClick:()=>onStart(stage.level,st.step),'aria-label':'段階'+stage.level+' ステップ'+st.step+' '+st.title},
     h('span',{className:'num'},'STEP '+st.step+(st.open?'':' 🔒')),
     h('strong',null,st.title),
     h('span',{className:'desc'},st.desc),
     h('span',{className:'row'},st.ai?h('span',{className:'badge ai'},'AI 採点'):null,st.cleared?h('span',{className:'badge ok'},'クリア'):null),
     h('div',{className:'meter','aria-hidden':true},h('i',{style:{width:pct+'%'}})),
     h('span',{className:'small muted'},st.passed+' / '+st.total+'（クリア '+st.need+'）'));
   })))));
}

function Session({api,content,progress,level,step,onExit}){
 const [queue]=useState(()=>buildQueue(stepPool(content,level,step),progress.records,step,SESSION_SIZE[step]));
 const [index,setIndex]=useState(0),[results,setResults]=useState([]),[answered,setAnswered]=useState(false);
 const stepInfo=content.steps.find(s=>s.step===step),stage=content.stages.find(s=>s.level===level);
 if(!queue.length)return h('div',{className:'card'},h('p',null,'このステップには問題がありません。'),h('button',{type:'button',onClick:onExit},'戻る'));
 if(index>=queue.length){
  const ok=results.filter(r=>r.passed).length;
  const scores=results.filter(r=>typeof r.score==='number');
  return h('div',{className:'card'},
   h('h2',null,'段階 '+level+' '+stage.title+' / STEP '+step+' '+stepInfo.title+' の結果'),
   h('p',{className:'score'},ok+' / '+results.length),
   scores.length?h('p',{className:'muted'},'平均 '+Math.round(scores.reduce((a,r)=>a+r.score,0)/scores.length)+' 点'):null,
   h('ul',{className:'list'},results.map((r,i)=>h('li',{key:i,className:'spread'},
    h('span',null,r.label),h('span',{className:r.passed?'met-ok':'met-ng'},(r.passed?'合格':'もう一度')+(typeof r.score==='number'?'（'+r.score+'点）':''))))),
   h('div',{className:'row',style:{marginTop:12}},h('button',{type:'button',className:'primary',onClick:onExit},'段階マップに戻る')));
 }
 const item=queue[index];
 const label=item.ja||item.title||item.situation;
 const onAnswered=(passed,score)=>{if(answered)return;setAnswered(true);setResults(rs=>[...rs,{passed,score,label:String(label).slice(0,60)}])};
 const next=h('div',{className:'row',style:{marginTop:12}},h('button',{type:'button',className:'primary',autoFocus:true,
  onClick:()=>{setAnswered(false);setIndex(index+1)}},index+1>=queue.length?'結果を見る':'次へ'));
 const props={key:item.id+':'+index,item,api,onAnswered,next:answered?next:null};
 const view=step===1?h(LearnQ,{...props,mode:learnMode(index)}):step===2?h(SayQ,props):step===3?h(PronQ,props):
  step===4?h(SceneQ,props):item.kind==='writing'?h(WritingQ,props):h(SpeakingQ,props);
 return h('div',{className:'card'},
  h('div',{className:'q-top'},h('span',null,'段階 '+level+' '+stage.title+' / STEP '+step+' '+stepInfo.title+'　'+item.category),
   h('span',null,(index+1)+' / '+queue.length),h('button',{type:'button',className:'small ghost',onClick:onExit},'やめる')),
  h('div',{className:'bar'},h('i',{style:{width:(index/queue.length*100)+'%'}})),
  view);
}

function Phrasebook({content,progress}){
 const [level,setLevel]=useState(1),[cat,setCat]=useState('');
 const cats=[...new Set(content.phrases.map(p=>p.category))];
 const list=content.phrases.filter(p=>p.level===level&&(!cat||p.category===cat));
 const mark=p=>[1,2,3].filter(s=>(progress.records[s+':'+p.id]||{}).passed);
 return h('div',null,
  h('div',{className:'card row'},
   [1,2,3].map(lv=>h('button',{key:lv,type:'button','aria-pressed':level===lv,className:level===lv?'primary':'',onClick:()=>setLevel(lv)},'段階 '+lv)),
   h('select',{value:cat,onChange:e=>setCat(e.target.value),'aria-label':'分野'},h('option',{value:''},'すべての分野'),cats.map(c=>h('option',{key:c,value:c},c))),
   h('span',{className:'muted small'},list.length+' 件')),
  h('div',{className:'card'},h('ul',{className:'list'},list.map(p=>{const m=mark(p);return h('li',{key:p.id},
   h('div',{className:'spread'},h('span',{className:'model'},p.en),
    h('span',{className:'row'},['覚える','言う','発音'].map((t,i)=>h('span',{key:t,className:'badge'+(m.includes(i+1)?' ok':'')},t)))),
   h('div',null,p.ja),h('div',{className:'note'},p.note),h('div',{className:'note'},'発音: '+p.pron))}))));
}

function Settings({api,progress,reload}){
 const [busy,setBusy]=useState(false),[err,setErr]=useState(''),[confirm,setConfirm]=useState(false);
 async function save(body,path='/progress/settings'){setBusy(true);setErr('');try{await api.post(base+path,body);await reload()}catch(e){setErr(errorText(e))}finally{setBusy(false)}}
 return h('div',null,
  h('div',{className:'card'},h('h2',null,'すべてのステップを開放'),
   h('p',{className:'muted'},'鍵を無視して、好きな段階・ステップから練習できます。'),
   h('label',{className:'row'},h('input',{type:'checkbox',checked:!!progress.unlock_all,disabled:busy,onChange:e=>save({unlock_all:e.target.checked})}),'すべて開放する')),
  h('div',{className:'card'},h('h2',null,'採点について'),
   h('p',{className:'note'},'英作文・ライティング・発音・スピーキングは、アプリ専用の採点エージェント（Claude Haiku）が採点します。70 点以上で合格です。'),
   h('p',{className:'note'},'発音とスピーキングは、Kiro Crew の音声入力（設定の STT）で英語として文字起こししてから採点します。STT が無効だと使えません。')),
  h('div',{className:'card'},h('h2',null,'学習記録のリセット'),
   confirm?h('div',{className:'row'},h('span',null,'すべての記録を消します。元に戻せません。'),
    h('button',{type:'button',disabled:busy,onClick:async()=>{await save({confirm:'reset'},'/progress/reset');setConfirm(false)}},'消す'),
    h('button',{type:'button',className:'ghost',onClick:()=>setConfirm(false)},'やめる')):
    h('button',{type:'button',onClick:()=>setConfirm(true)},'記録をリセット')),
  err?h('p',{className:'notice error'},err):null);
}
