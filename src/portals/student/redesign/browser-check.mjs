// Run against npm run build. No external services or live credentials.
// Set PLAYWRIGHT_MODULE to an installed playwright-core index.mjs URL if needed.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const output=process.env.SCREENSHOTS || 'student-screenshots';
mkdirSync(output,{recursive:true});
const root=resolve('dist');
const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  const file=resolve(root, path.includes('.') ? '.'+path : 'index.html');
  try {
    if(!file.startsWith(root+sep)) throw Error();
    const content=await readFile(file);
    const mime={html:'text/html',js:'text/javascript',css:'text/css',woff2:'font/woff2',svg:'image/svg+xml',png:'image/png'};
    res.writeHead(200,{'Content-Type':mime[file.split('.').pop()] || 'application/octet-stream'}).end(content);
  }catch{res.writeHead(404).end()}
});
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome'});
try{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const origin='http://127.0.0.1:'+server.address().port;
  const page=await browser.newPage();
  page.setDefaultTimeout(12000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(['fonts.googleapis.com','fonts.gstatic.com'].includes(url.hostname))return route.abort();
    if(url.origin!==origin)return route.abort();
    if(url.pathname==='/__auth' && route.request().method()==='POST' && route.request().postDataJSON()?.action==='signin')
      return route.fulfill({json:{storeReview:true}});
    if(/^\/(api\/|__)/.test(url.pathname))return route.fulfill({json:{}});
    return route.continue();
  });
  const shot=async name=>{
    await page.evaluate(()=>document.fonts.ready);
    await page.waitForTimeout(350);
    assert.doesNotMatch(await page.locator('body').innerText(),/Something went wrong/i);
    await page.screenshot({path:output+'/'+name+'.png',fullPage:true});
    console.log('PASS',name);
  };
  for(const [width,height] of [[390,844],[1280,800]]){
    await page.setViewportSize({width,height});
    await page.goto(origin+'/auth');
    await page.locator('#signin-email').waitFor();
    await shot('auth-'+width);
    await page.locator('#signin-email').fill('student@example.test');
    await page.locator('#signin-password').fill('SampleOnly!2026');
    await page.locator('form:has(#signin-password) button[type=submit]').click();
    await page.waitForURL(origin+'/student');
    await page.getByText('Do this next',{exact:true}).first().waitFor();
    await shot('home-'+width);
    await page.locator('nav.fm-tabs a[href="/student/messages"]').click();
    const input=page.locator('.fm-chat-composer :is(input,textarea)').first();
    await input.waitFor();
    for(const h of width===390?[667,844]:[720,800]){
      await page.setViewportSize({width,height:h});
      await shot('chat-'+width+'x'+h);
      assert.ok(await input.evaluate(el=>{
        const rect=el.getBoundingClientRect();
        return rect.bottom<=document.querySelector('nav.fm-tabs').getBoundingClientRect().top &&
          document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2)===el;
      }), 'Covered composer at '+width+'x'+h);
    }
  }
  assert.deepEqual(errors,[]);
}finally{
  await browser.close();
  server.close();
}
