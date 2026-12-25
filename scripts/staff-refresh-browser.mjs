const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
import {resolve} from 'node:path';
const browser=await chromium.launch({channel:'chrome'});
let failures=0;
try{
for(const role of ['admin','telecaller','partner','counselor']){
 const path=role==='telecaller'?'/telecaller/queue':'/'+role;
 for(const mode of ['503','offline','reload']){
 const page=await browser.newPage({serviceWorkers:'block'});
 const user={id:'QA',role,first_name:'QA',email:'qa@example.test',name:'QA'};
 await page.addInitScript(user=>{if(!sessionStorage.fm_tab){Object.assign(sessionStorage,{fm_tab:'qa-tab',fm_token:'QA-old',fm_refresh:'QA-refresh',fm_user:JSON.stringify(user)})}},user);
 let tries=0,first,ok=false;
 await page.route('**/*',async r=>{
  const u=new URL(r.request().url()),p=u.pathname;
  if(u.hostname!=='127.0.0.1')return r.abort();
  if(p.startsWith('/assets/'))return r.fulfill({path:resolve('dist'+p)});
  if(r.request().isNavigationRequest())return r.fulfill({path:resolve('dist/index.html')});
  if(p==='/api/auth/refresh'){
   tries++;const op=r.request().postDataJSON().retryId;
   if(mode==='offline')return r.abort('internetdisconnected');
   if(mode==='503')return r.fulfill({status:503,json:{}});
   if(!first){first=op;return}
   ok=first===op;return r.fulfill({json:{user,token:'QA-new',refreshToken:'QA-next'}});
  }
  if(p.endsWith('/me')&&r.request().headers().authorization==='Bearer QA-old')return r.fulfill({status:401,json:{}});
  return r.fulfill({json:{user,partner:{full_name:'QA'},items:[],leads:[],users:[],branches:[],notifications:[],students:[],features:{},data:[]}});
 });
 await page.goto('http://127.0.0.1:58175'+path);
 for(let n=0;n<40&&!tries;n++)await page.waitForTimeout(100);
 if(mode==='reload')await page.reload();
 await page.waitForTimeout(1000);
 const state=await page.evaluate(()=>[location.pathname,sessionStorage.fm_token==='QA-old',sessionStorage.fm_token==='QA-new',document.body.innerText.includes('Could not connect. Try again.')]);
 const pass=tries&&state[0].startsWith(path)&&(mode==='reload'?ok&&state[2]:state[1]&&state[3]);
 if(!pass)failures++;
 console.log(role,mode,tries,state,pass?'PASS':'FAIL');
 await page.close();
 }
}
}finally{await browser.close()}
process.exitCode=failures?1:0;
