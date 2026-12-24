// Standalone synthetic crash probe. The real browser SDK sends only to loopback.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {build} from 'esbuild';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const events=[];
let bundle;
const server=createServer(async(req,res)=>{
  if(req.method==='POST'){
    let data='';
    for await(const part of req)data+=part;
    for(const line of data.split('\n')){
      if(line.startsWith('{')){
        const event=JSON.parse(line);
        if(event.exception)events.push(event);
      }
    }
    return res.end('{}');
  }
  if(req.url==='/app.js'){
    res.setHeader('Content-Type','application/javascript');
    return res.end(bundle);
  }
  res.setHeader('Content-Type','text/html');
  res.end('<div id="root"></div><script src="/app.js"></script>');
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const host='127.0.0.1:'+server.address().port;
let browser;
try{
  const result=await build({bundle:true,write:false,jsx:'automatic',define:{
    'process.env.NODE_ENV':'"production"',
    __FM_MONITOR__:JSON.stringify({dsn:'http://abc@'+host+'/1',release:'QA',environment:'test',native:false})
  },stdin:{loader:'tsx',resolveDir:process.cwd(),contents:`
    import {PortalBoundary} from './src/shared/errorReporting';
    import {createRoot} from 'react-dom/client';
    function Crash(){throw Error('QA crash qa@example.invalid')}
    createRoot(document.getElementById('root')).render(<PortalBoundary><Crash/></PortalBoundary>);
  `}});
  bundle=result.outputFiles[0].contents;
  browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome'});
  for(const portal of ['admin','counselor','telecaller','partner','student']){
    const page=await browser.newPage({viewport:{width:360,height:740}});
    const delivered=page.waitForResponse(r=>r.request().method()==='POST'&&r.url().includes('/envelope/'));
    await page.goto('http://'+host+'/'+portal);
    const text=await page.getByRole('alert').innerText();
    const card=await page.getByRole('alert').boundingBox();
    assert.ok(Math.abs(card.x+card.width/2-180)<1 && Math.abs(card.y+card.height/2-370)<1);
    assert.ok(await page.getByRole('alert').evaluate(el=>el.scrollWidth<=el.clientWidth));
    const reload=await page.getByRole('button',{name:'Reload'}).boundingBox();
    assert.ok(reload.height>=40 && reload.y+reload.height<=740);
    await delivered;
    await page.close();
    const matches=events.filter(e=>e.tags.portal===portal);
    assert.equal(matches.length,1);
    const event=matches[0];
    assert.equal(event.tags.signal,'portal_crash');
    assert.match(event.tags.ref,/^FM-[a-f0-9]{32}$/);
    assert.ok(text.includes(event.tags.ref));
    assert.ok(!JSON.stringify(event).includes('qa@example.invalid'));
    console.log('PASS',portal);
  }
}finally{await browser?.close();server.close();}
