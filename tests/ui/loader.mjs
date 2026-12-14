// Resolve the host-provided modules to local stubs: node --import ./tests/ui/register.mjs
const stub=new URL('./stubs.mjs',import.meta.url).href;
export async function resolve(specifier,context,next){
 if(specifier==='react'||specifier==='@kirocrew/app-sdk')return {url:stub,shortCircuit:true};
 return next(specifier,context);
}
