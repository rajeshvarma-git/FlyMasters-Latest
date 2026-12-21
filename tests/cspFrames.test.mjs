import assert from 'node:assert/strict';
import test from 'node:test';
import {once} from 'node:events';
import express from 'express';
import {protectHttp} from '../server/lib/httpProtection.mjs';
import {publicVideos} from '../server/lib/publicVideos.mjs';
import {frameFile,showInvoice} from '../src/shared/lib/frameFiles.ts';

const pdf='data:application/pdf;base64,'+Buffer.from('%PDF-1.7').toString('base64');
async function fixture(t,enforce){
  const app=express(),events=[];
  protectHttp(app,[],undefined,{enforce,log:{warn:(...args)=>events.push(args)}});
  app.get(/.*/,(_req,res)=>res.type('html').send('<main></main>'));
  const server=app.listen(0,'127.0.0.1');
  t.after(()=>server.close());
  await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port;
  async function check(path,src){
    const response=await fetch(base+path);
    const policy=response.headers.get('content-security-policy');
    const allowed=policy.split(';').find(v=>v.trim().startsWith('frame-src')).trim().split(' ');
    assert.ok(!allowed.includes('data:'));
    const url=new URL(src);
    assert.ok(allowed.includes(url.protocol==='blob:'?'blob:':url.origin));
  }
  return {base,check,events};
}
test('enforced counselor preview reads PDF blob and releases it on cleanup',async t=>{
  const {check}=await fixture(t,true);
  const file=frameFile(pdf);
  await check('/counselor/documents',file.url);
  assert.equal(await (await fetch(file.url)).text(),'%PDF-1.7');
  file.release();
  await assert.rejects(fetch(file.url));
  assert.throws(()=>frameFile('data:text/html;base64,QQ=='));
});
test('enforced Finance popup inherits allowed frame and revokes it on pagehide',async t=>{
  const {check}=await fixture(t,true);
  const popup=new EventTarget();
  let iframe;
  popup.document={createElement:tag=>({tag,style:{}}),body:{replaceChildren:f=>iframe=f}};
  showInvoice(popup,pdf);
  assert.equal(iframe.tag,'iframe');
  await check('/admin/finance',iframe.src);
  popup.dispatchEvent(new Event('pagehide'));
  await assert.rejects(fetch(iframe.src));
});
test('enforced public testimonials and both country frames use embed paths',async t=>{
  const {check}=await fixture(t,true);
  const row={video_url:'https://youtube.com/watch?v=dQw4w9WgXcQ&tracking=x'};
  const [video]=publicVideos('video_testimonials',[row]);
  const [country]=publicVideos('countries',[{country_content:[{video_url:'https://youtu.be/dQw4w9WgXcQ'}],
    country_testimonials:[{video_url:'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'}]}]);
  for(const item of [video,country.country_content[0],country.country_testimonials[0]]){
    assert.equal(new URL(item.video_url).pathname,'/embed/dQw4w9WgXcQ');
    await check(item===video?'/':'/country/uk',item.video_url);
  }
  assert.match(row.video_url,/watch/);
});
test('default CSP reports only and logs no report URLs or samples',async t=>{
  const {base,events}=await fixture(t,false);
  const r=await fetch(base);
  assert.equal(r.headers.get('content-security-policy'),null);
  assert.match(r.headers.get('content-security-policy-report-only'),/report-uri \/api\/csp-report/);
  const res=await fetch(base+'/api/csp-report',{method:'POST',headers:{'Content-Type':'application/csp-report'},
    body:JSON.stringify({'csp-report':{'effective-directive':'frame-src','blocked-uri':'https://private.test/?token=private','script-sample':'private'}})});
  assert.equal(res.status,204);
  assert.deepEqual(events,[['csp_violation','report-only','frame-src','external']]);
});
