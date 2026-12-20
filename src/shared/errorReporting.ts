import { options, restrictedTransport, withoutSessions } from './observability.mjs';

declare const __FM_MONITOR__: {dsn:string,release:string,environment:string};
const config = __FM_MONITOR__;
if (config.dsn) {
  void import('@sentry/browser').then(sdk => {
    sdk.init({...options(config.dsn,config.release,config.environment) as any,
      transport:restrictedTransport(sdk.makeFetchTransport),
      integrations:(defaults:any[])=>[...withoutSessions(defaults),sdk.browserTracingIntegration({instrumentNavigation:true})]});
  }).catch(() => { /* reporting must never block sign-in */ });
}

// One independent accessible status region for every portal, including native WebView.
const original = window.fetch.bind(window);
let timer: number;
window.fetch = async (...args) => {
  const response = await original(...args);
  const id = response.headers.get('X-Request-Id');
  if (response.status >= 400 && id && /^FM-[a-f0-9]{32}$/.test(id)) {
    let box = document.getElementById('fm-error-ref');
    if (!box) {
      box = document.createElement('div');
      box.id = 'fm-error-ref';
      box.setAttribute('role','status');
      box.style.cssText = 'position:fixed;bottom:calc(12px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);padding:8px;background:#172033;color:white;z-index:2147483647;pointer-events:none;max-width:96vw;overflow-wrap:anywhere';
      document.body.appendChild(box);
    }
    box.textContent = 'Request failed · Ref ' + id;
    clearTimeout(timer);
    timer = window.setTimeout(() => box?.remove(), 10000);
  }
  return response;
};
