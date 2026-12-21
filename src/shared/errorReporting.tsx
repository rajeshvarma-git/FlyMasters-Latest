import * as sdk from '@sentry/react';
import type {ReactNode} from 'react';
import { options, restrictedTransport, withoutSessions, showReference } from './observability.mjs';

declare const __FM_MONITOR__: {dsn:string,release:string,environment:string,native:boolean};
const config = __FM_MONITOR__;
const portal = location.pathname.match(/^\/(admin|counselor|telecaller|partner|staff)(?:\/|$)/)?.[1] || 'student';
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
  return <sdk.ErrorBoundary key={portal} beforeCapture={scope=>scope.setTag('portal',portal)}
    fallback={<div role="alert">Something went wrong. <button onClick={()=>location.reload()}>Reload</button></div>}>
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
const original=window.fetch.bind(window);
window.fetch=async (...args)=>{
  const input=args[0];
  const api=/^\/(api\/|__)/.test(new URL(input instanceof Request ? input.url : String(input),location.href).pathname);
  try {
    const response=await original(...args);
    if(api && showReference(response.status)) report(response.headers.get('X-Request-Id'));
    return response;
  } catch(error) {
    if(api && showReference(null,(error as Error)?.name)) report(null);
    throw error;
  }
};
