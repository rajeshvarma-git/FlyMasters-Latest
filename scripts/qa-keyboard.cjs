const {execSync}=require('child_process'),WebSocket=require('ws');
const sh=c=>{try{return execSync('adb '+c,{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim()}catch(e){return 'ERR '+String(e.stderr||e).slice(0,200)}};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  sh('install -r android/app/build/outputs/apk/debug/app-debug.apk');
  sh('shell settings put secure show_ime_with_hard_keyboard 1');
  sh('shell am start -W -n com.flymasters.app/.MainActivity');
  let list=[];
  for(let i=0;i<40&&!list.length;i++){
    await wait(2000);
    const sock=(sh('shell cat /proc/net/unix').match(/webview_devtools_remote_\d+/)||[])[0];
    if(!sock)continue;
    sh('forward tcp:9333 localabstract:'+sock);
    list=(await fetch('http://127.0.0.1:9333/json').then(r=>r.json()).catch(()=>[])).filter(x=>x.type==='page');
  }
  if(!list.length)throw Error('no page');
  const ws=new WebSocket(list[0].webSocketDebuggerUrl);await new Promise(r=>ws.on('open',r));
  let id=0;const js=e=>new Promise(r=>{const n=++id;const f=m=>{const d=JSON.parse(m);if(d.id===n){ws.off('message',f);r(d.result?.result?.value)}};ws.on('message',f);ws.send(JSON.stringify({id:n,method:'Runtime.evaluate',params:{expression:e,returnByValue:true,awaitPromise:true}}))});
  await js("location.href='/auth'");
  for(let i=0;i<30;i++){await wait(1500);if(await js("!!document.querySelector('#signin-password')&&!document.querySelector('#fm-opening')"))break}
  const size=()=>js("JSON.stringify({inner:innerHeight,seen:Math.round(visualViewport.height),screen:screen.height,dpr:devicePixelRatio,focus:document.activeElement?.id,ua:navigator.userAgent.match(/Chrome\\/\\d+/)[0]})");
  // a chat-like box at the bottom of the page, the height the chat uses
  await js("(()=>{const f=()=>document.documentElement.style.setProperty('--qa',Math.round(visualViewport.height)+'px');visualViewport.addEventListener('resize',f);f();document.body.insertAdjacentHTML('beforeend','<div style=\"position:fixed;z-index:99999;inset:0 0 auto;height:var(--qa);display:flex;flex-direction:column;justify-content:flex-end;background:#fff\"><input id=\"qa\" style=\"height:56px;margin:0;border:2px solid red\"></div>')})()");
  const before=JSON.parse(await size());console.log('BEFORE',JSON.stringify(before));
  const r=JSON.parse(await js("(()=>{const b=document.querySelector('#qa').getBoundingClientRect();return JSON.stringify([b.left+b.width/2,b.top+b.height/2])})()"));
  for(const top of [24,32,40,48]){
    sh(`shell input tap ${Math.round(r[0]*before.dpr)} ${Math.round((r[1]+top)*before.dpr)}`);await wait(3500);
    if(await js("document.activeElement?.id")==='qa')break;
  }
  const after=JSON.parse(await size());console.log('AFTER',JSON.stringify(after));
  const box=await js("Math.round(document.querySelector('#qa').getBoundingClientRect().bottom)");
  const ime=sh('shell dumpsys window InputMethod').match(/mHasSurface=\w+|isReadyForDisplay\(\)=\w+/g);
  const vis=(sh('shell dumpsys input_method').match(/mInputShown=\w+/)||[])[0];
  const frame=(sh('shell dumpsys window').match(/type=ime[^\n]*frame=\[[^\n]*/)||[])[0];
  console.log('KEYBOARD',vis,ime,frame);
  const top=(frame||'').match(/frame=\[(\d+),(\d+)\]/);const kbTop=top?+top[2]/before.dpr:0;
  console.log('RESULT '+process.argv[2]+': page',before.inner,'->',after.inner,'| box bottom at',box,'| keyboard top at',Math.round(kbTop),'dp from screen top |',vis==='mInputShown=true'?(before.inner-after.inner>150||before.seen-after.seen>150?'BOX VISIBLE':'BOX HIDDEN'):'KEYBOARD NOT OPEN');
  process.exit(0);
})().catch(e=>{console.log('RESULT '+process.argv[2]+': failed '+e.message);process.exit(1)});
