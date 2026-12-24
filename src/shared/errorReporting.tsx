import * as sdk from '@sentry/react';
import type {ReactNode} from 'react';
import { options, restrictedTransport, withoutSessions, showReference } from './observability.mjs';

declare const __FM_MONITOR__: {dsn:string,release:string,environment:string,native:boolean};
const config = __FM_MONITOR__;
const currentPortal = () => location.pathname.match(/^\/(admin|counselor|telecaller|partner|staff)(?:\/|$)/)?.[1] || 'student';
const portal=currentPortal();
if (config.dsn) {
  const settings = {...options(config.dsn,config.release,config.environment) as any,
    initialScope:{tags:{portal}},
    transport:restrictedTransport(sdk.makeFetchTransport),
    integrations:(defaults:any[])=>[...withoutSessions(defaults),sdk.browserTracingIntegration()]};
  if (config.native) {
    // MainActivity owns SentryAndroid so the bridge cannot replace its privacy callback.
    void import('@sentry/capacitor').then(cap=>cap.init({...settings,enableNative:false,
      enableNativeNagger:false},sdk.init)).catch(()=>sdk.init(settings));
  } else sdk.init(settings);
}

export function PortalBoundary({children}:{children:ReactNode}) {
  const ref='FM-'+Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
  return <sdk.ErrorBoundary key={portal} beforeCapture={scope=>{
    scope.setTags({portal:currentPortal(),signal:'portal_crash',ref});
  }}
    fallback={
      <div style={{position:'fixed',inset:0,overflow:'auto',display:'grid',placeItems:'center',padding:16,background:'#f1f5f9'}}>
        <section role="alert" style={{width:'100%',maxWidth:420,minWidth:0,boxSizing:'border-box',padding:24,
          borderRadius:16,background:'white',color:'#172033',textAlign:'center',font:'16px/1.5 system-ui',
          boxShadow:'0 6px 24px #0f172a14'}}>
          <h1 style={{fontSize:22,margin:0}}>Something went wrong</h1>
          <p>Reload this page to try again. If it happens again, share this reference with support.</p>
          <code style={{display:'block',overflowWrap:'anywhere',fontSize:14}}>Ref {ref}</code>
          <button type="button" onClick={()=>location.reload()} style={{marginTop:20,padding:'12px 28px',
            border:0,borderRadius:8,background:'#1d4ed8',color:'white',font:'inherit',cursor:'pointer'}}>Reload</button>
        </section>
      </div>
    }>
    {children}
  </sdk.ErrorBoundary>;
}

let timer:number;
function report(id:string|null) {
  const ref=id && /^FM-[a-f0-9]{32}$/.test(id) ? id : 'FM-'+crypto.randomUUID().replaceAll('-','');
  let box=document.getElementById('fm-error-ref');
  if(!box) {
    box=document.createElement('div');
    box.id='fm-error-ref';
    box.setAttribute('role','status');
    box.style.cssText='position:fixed;bottom:calc(12px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);padding:8px;background:#172033;color:white;z-index:2147483647;pointer-events:none;max-width:96vw;overflow-wrap:anywhere';
    document.body.appendChild(box);
  }
  box.textContent='Something went wrong · Ref '+ref;
  clearTimeout(timer);
  timer=window.setTimeout(()=>box?.remove(),10000);
  if(!id && config.dsn) sdk.captureMessage('Network failure',{tags:{ref,portal}});
}
// A browser may reject pending requests just before pagehide, even with TypeError.
// Invalidate old requests across back/forward cache restores as well as unloads.
let pageGeneration=0;
let leaving=false;
window.addEventListener('pagehide',()=>{leaving=true;pageGeneration++});
window.addEventListener('pageshow',()=>{leaving=false});
const original=window.fetch.bind(window);
window.fetch=async (...args)=>{
  const generation=pageGeneration;
  const input=args[0];
  const api=/^\/(api\/|__)/.test(new URL(input instanceof Request ? input.url : String(input),location.href).pathname);
  try {
    const response=await original(...args);
    if(api && showReference(response.status)) report(response.headers.get('X-Request-Id'));
    return response;
  } catch(error) {
    const signal=args[1]?.signal ?? (input instanceof Request ? input.signal : undefined);
    if(api && !signal?.aborted && showReference(null,(error as Error)?.name)){
      window.setTimeout(()=>{
        if(!leaving && generation===pageGeneration) report(null);
      },250);
    }
    throw error;
  }
};
