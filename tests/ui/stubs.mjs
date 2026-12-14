// Minimal stand-ins for the host's React and app-sdk, enough to call a
// component once and inspect the element tree it returns.
export const calls={get:[],post:[],openChat:[]};
let override=null,slot=0;
// Replace useState initial values by call order for one render: setStates({5:data}).
export function setStates(map){override=map;slot=0}
const React={
 createElement:(type,props,...children)=>({type,props:props||{},children:children.flat(Infinity)}),
 Fragment:'Fragment',
};
export default React;
export function useState(initial){const i=slot++;const v=override&&i in override?override[i]:typeof initial==='function'?initial():initial;return [v,()=>{}]}
export function useEffect(){}
export function useRef(value){return {current:value}}
export function useMemo(fn){return fn()}
export function useAppApi(){return {get:async p=>{calls.get.push(p);return {}},post:async(p,b)=>{calls.post.push([p,b]);return {}}}}
export function useChatLauncher(){return {openChat:o=>calls.openChat.push(o)}}
export function render(node){slot=0;return node}
export function text(node){
 if(node==null||node===false||node===true)return '';
 if(typeof node!=='object')return String(node);
 if(typeof node.type==='function')return text(node.type({...node.props,children:node.children}));
 return node.children.map(text).join(' ');
}
export function find(node,pred,out=[]){
 if(!node||typeof node!=='object')return out;
 if(typeof node.type==='function')return find(node.type({...node.props,children:node.children}),pred,out);
 if(pred(node))out.push(node);
 node.children.forEach(c=>find(c,pred,out));
 return out;
}
