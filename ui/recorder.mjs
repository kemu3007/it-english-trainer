// マイク録音。MediaRecorder で録って、停止したら {base64, mime} を返す。
import {useState,useRef,useEffect} from 'react';
import {blobToBase64,pickMime} from './logic.mjs';

export const MAX_SECONDS = 45;

export function recordingSupported(){
 return typeof window!=='undefined'&&typeof window.MediaRecorder!=='undefined'&&
  typeof navigator!=='undefined'&&!!navigator.mediaDevices&&typeof navigator.mediaDevices.getUserMedia==='function';
}

export function useRecorder(){
 const [state,setState]=useState('idle'); // idle | recording | done
 const [seconds,setSeconds]=useState(0),[error,setError]=useState('');
 const rec=useRef(null),chunks=useRef([]),stream=useRef(null),timer=useRef(null),resolver=useRef(null),mime=useRef(''),result=useRef(null);
 function cleanup(){
  clearInterval(timer.current);timer.current=null;
  if(stream.current){stream.current.getTracks().forEach(t=>t.stop());stream.current=null}
 }
 useEffect(()=>()=>{try{rec.current&&rec.current.state!=='inactive'&&rec.current.stop()}catch(e){}cleanup()},[]);
 async function start(){
  setError('');
  if(!recordingSupported()){setError('この画面では録音できません。');return false}
  try{stream.current=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}})}
  catch(e){setError('マイクを使えません。ブラウザとOSの設定でマイクを許可してください。');return false}
  mime.current=pickMime(t=>window.MediaRecorder.isTypeSupported(t));
  const r=new window.MediaRecorder(stream.current,mime.current?{mimeType:mime.current}:undefined);
  chunks.current=[];
  r.ondataavailable=e=>{if(e.data&&e.data.size)chunks.current.push(e.data)};
  r.onstop=async()=>{
   cleanup();
   const type=(r.mimeType||mime.current||'audio/webm');
   const blob=new Blob(chunks.current,{type});
   const out={base64:await blobToBase64(blob),mime:type,size:blob.size};
   result.current=out;
   setState('done');
   const done=resolver.current;resolver.current=null;
   if(done)done(out);
  };
  result.current=null;rec.current=r;r.start();
  setSeconds(0);setState('recording');
  const began=Date.now();
  timer.current=setInterval(()=>{const s=Math.floor((Date.now()-began)/1000);setSeconds(s);if(s>=MAX_SECONDS)stop()},250);
  return true;
 }
 function stop(){
  return new Promise(resolve=>{
   if(!rec.current){resolve(null);return}
   if(rec.current.state==='inactive'){
    // 上限時間で自動停止した後なら、その録音を返す（処理中なら終わり次第返す）。
    if(result.current)resolve(result.current);else resolver.current=resolve;
    return;
   }
   resolver.current=resolve;rec.current.stop();
  });
 }
 function reset(){setState('idle');setSeconds(0);setError('');result.current=null}
 return {state,seconds,error,start,stop,reset};
}
