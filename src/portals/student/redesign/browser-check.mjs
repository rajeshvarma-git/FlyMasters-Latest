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
  // Keep synthetic API responses under Playwright routing on every navigation.
  const page=await browser.newPage({serviceWorkers:'block'});
  page.setDefaultTimeout(30000);
  const errors=[];
  let rejected=false,empty=false,review=false,revoked=false,chatError=false;
  page.on('pageerror',e=>errors.push(e.message));
  const delayed=new Set();
  const id='qa-student';
  const profile={user_id:id,first_name:'Asha',phone:'+12025550119',full_name:'Asha Example',interested_countries:['Canada']};
  const session={access_token:'fixture',expires_at:new Date(Date.now()+3600000).toISOString(),
    user:{id,email:'student@example.test',user_metadata:profile}};
  const tables={
    documents:[{id:'file',user_id:id,document_type:'Passport',request_id:'req',file_name:'synthetic.pdf',status:'approved'}],
    document_requests:[{id:'req',student_id:id,document_type:'Passport',is_mandatory:true,status:'uploaded'}],
    student_country_document_approvals:[{student_id:id,enabled:true}],
    student_document_upload_authorizations:[{student_id:id,enabled:true,scope:'all'}],
    notifications:[{id:'notice',title:'Your counselor has reviewed your documents',user_id:id,message:'Open your document list to see what is next.',type:'info',created_at:new Date().toISOString()}],
    profiles:[profile],user_roles:[{user_id:id,role:'student'}],
    student_leads:[{...profile,id:'lead',assigned_counselor_id:'staff'}],
    applications:[{id:'app',user_id:id,status:'offer_received',university_name:'Example University',course_name:'MSc Computing'}],
    university_shortlists:[{id:'pick',student_id:id,status:'recommended',university_id:'uni',university_name:'Example University',counselor_id:'staff',source_counselor_id:'staff'}],
    universities:[{id:'uni',fit_band:'Safe',name:'Example University',country:'Canada',city:'Toronto'},{id:'uni2',name:'Example College',country:'Canada',city:'Ottawa'}],
  };
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(['fonts.googleapis.com','fonts.gstatic.com'].includes(url.hostname))return route.abort();
    if(url.origin!==origin)return route.abort();
    const reply=json=>route.fulfill({json});
    if(url.pathname==='/__auth')return revoked ? route.fulfill({status:401,json:{error:'Session ended'}}) : reply({session});
    if(url.pathname==='/__local_db'){
      const table=url.searchParams.get('table');
      const delay={profiles:800,university_shortlists:900,applications:1800}[table];
      if(delay){
        delayed.add(table);
        await new Promise(done=>setTimeout(done,delay));
      }
      const rows=empty && ['student_document_upload_authorizations','documents','document_requests','applications','universities','university_shortlists'].includes(table) ? [] : tables[table] || [];
      return reply({rows,countries:['Canada'],more:false,saved:[]});
    }
    if(url.pathname.endsWith('/verification-status'))return reply({verified:true,user_id:id,portal_required:review});
    if(url.pathname==='/api/student/checklists')return reply(empty?{activated:false,checklists:[]}:{activated:true,checklists:[{country:'Canada',items:['Passport','Transcripts','IELTS'].map(document_type=>({
      id:document_type,document_type,country:document_type==='Transcripts'?'Canada':'All countries',is_required:true,already_available:document_type==='IELTS',rejection_reason:rejected && document_type==='Transcripts'?'Scan both sides':'',status:rejected && document_type==='Transcripts'?'resubmit':document_type==='IELTS'?'not_required':document_type==='Passport'?'accepted':'pending',upload_allowed:true,allowed_file_types:['pdf','jpg'],max_file_size_mb:20
    }))}]});
    if(url.pathname.startsWith('/api/university-info/'))return reply({info:{programs:[{degree_level:url.pathname.endsWith('uni')?'Masters':'Bachelors'}],intakes:[{period:'September'}]}});
    if(chatError && url.pathname==='/api/case/me')return route.fulfill({status:500,headers:{'X-Request-Id':'FM-ab1234567890abcdef1234567890abcd'},json:{error:'Internal error'}});
    if(review && url.pathname==='/api/case/me/messages')return reply({messages:[],intake_complete:false,intake_field:'country'});
    if(review && url.pathname==='/api/case/me')return reply({intake_field:'confirm',intake_complete:false,summary_version:'sample',messages:[{id:'summary',sender_role:'ai',kind:'text',created_at:new Date().toISOString(),body:'Check your answers · Please check your details:\n\ndestination: Canada\nfield: Engineering\nbudget: Not sure'}]});
    if(url.pathname==='/api/case/me')return reply({owner:{role:'counselor',id:'staff',name:'Preview Counselor'},messages:[],intake_complete:true});
    if(url.pathname.endsWith('/recommendations'))return reply({known:{country:'Canada'},missing:[],universities:[]});
    if(/^\/(api\/|__)/.test(url.pathname))return reply({});
    return route.continue();
  });
  const shot=async name=>{
    await page.evaluate(()=>document.fonts.ready);
    await page.waitForTimeout(350);
    assert.doesNotMatch(await page.locator(name.startsWith('chat-error')?'main main':'body').innerText(),/Something went wrong/i);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' overflows');
    await page.screenshot({path:output+'/'+name+'.png'});
    const primary=page.locator('[role=dialog]:visible .fm-primary, main .fm-primary:visible');
    if(await primary.count() && !name.startsWith('filters')){
      const colors=await primary.evaluateAll(els=>els.map(el=>getComputedStyle(el).backgroundColor));
      assert.equal(colors.filter(c=>c==='rgb(194, 65, 12)').length,1,name+' should have one orange action');
      if(await primary.first().evaluate(el=>el.getBoundingClientRect().bottom>innerHeight-72)){
        await primary.first().evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
        await page.screenshot({path:output+'/'+name+'-action.png'});
      }
    }
    console.log('PASS',name);
  };
  for(const [width,height] of [[390,844],[1280,800]]){
    empty=false;
    await page.setViewportSize({width,height});
    await page.goto(origin+'/auth');
    await page.locator('#signin-email').waitFor();
    await shot('auth-'+width);
    delayed.clear();
    await page.evaluate(()=>{
      window.observed={stale:false,loading:false};
      new MutationObserver(()=>{
        window.observed.stale ||= /Review your shortlist|Step 2 of 5/i.test(document.body.innerText);
        window.observed.loading ||= !!document.querySelector('[aria-label="Loading study progress"]');
      }).observe(document.body,{subtree:true,childList:true,characterData:true});
    });
    await page.locator('#signin-email').fill('student@example.test');
    await page.locator('#signin-password').fill('SampleOnly!2026');
    await page.locator('form:has(#signin-password) button[type=submit]').click();
    await page.waitForURL(origin+'/student');
    await page.getByRole('status',{name:'Loading study progress'}).waitFor();
    await shot('home-loading-'+width);
    await page.getByText('Do this next',{exact:true}).first().waitFor();
    await page.getByText(/Step 4 of 5/).first().waitFor();
    assert.deepEqual(await page.evaluate(()=>window.observed),{stale:false,loading:true});
    for(const table of ['profiles','university_shortlists','applications'])assert.ok(delayed.has(table),table);
    await shot('home-'+width);
    const header=page.locator('header.fm-header');
    assert.equal(await header.locator('button,a,summary').count(),3);
    await header.getByRole('link',{name:'Fly Masters'}).waitFor();
    await header.getByRole('button',{name:'Search everything'}).waitFor();
    await header.getByRole('link',{name:/Updates, \d+ unread/}).waitFor();
    await page.locator('.fm-tabs a[href*="view=me"]').click();
    await page.getByRole('button',{name:'Sign out'}).waitFor();
    await page.getByText('+12025550119',{exact:true}).waitFor();
    await shot('me-'+width);
    await page.goto(origin+'/student/notifications');
    await page.getByText('Update',{exact:true}).first().waitFor();
    await page.getByText(/ at \d\d:\d\d/).first().waitFor();
    await shot('updates-'+width);
    await page.goto(origin+'/student/profile');
    await page.getByText('Save changes',{exact:true}).first().waitFor();
    assert.equal(await page.locator('#phone').isEditable(),false);
    await shot('profile-'+width);
    await page.locator('#phone').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    await shot('whatsapp-'+width);
    for(const [route,ready] of [
      ['documents','Upload'],['applications','You have an offer'],['shortlists','Not for me'],
      ['universities','View University']
    ]){
      await page.locator('.fm-tabs a[href*="view=me"]').click();
      await page.locator('main a[href="/student/'+route+'"], .fm-tabs a[href="/student/'+route+'"]').first().click();
      await page.getByText(ready,{exact:true}).first().waitFor();
      if(route==='universities'){
        assert.equal(await page.getByRole('button',{name:'Add',exact:true}).count(),0);
        await page.getByRole('button',{name:'Save university: Example University'}).waitFor();
        assert.equal(await page.locator('.fm-chip').getByText('Unrated',{exact:true}).count(),0);
        await page.getByRole('button',{name:'Safe',exact:true}).click();
        assert.equal(await page.getByText('Example College',{exact:true}).count(),0);
        await shot('safe-'+width);
        await page.getByRole('button',{name:'All',exact:true}).click();
      }
      if(route==='shortlists')assert.equal(await page.getByText(/Start Application/i).count(),0);
      if(route==='documents'){
        const passport=page.getByRole('heading',{name:'Passport',exact:true});
        assert.equal(await passport.count(),1);
        await passport.locator('xpath=../../..').getByText('Accepted',{exact:true}).waitFor();
        assert.equal(await passport.locator('xpath=../../..').locator('input[type=file],button:has-text("Delete"),button:has-text("Replace")').count(),0);
        await page.getByText('2 of 3 required done').waitFor();
        await page.getByText('Already with us',{exact:true}).waitFor();
        assert.deepEqual(await page.locator('main h3').allTextContents(),['Needed for every country','Canada only']);
      }
      await shot(route+'-'+width);
      if(route==='documents'){
        rejected=true;
        await page.reload();
        await page.getByText(/Scan both sides/).first().waitFor();
        await page.getByRole('button',{name:'Re-upload',exact:true}).waitFor();
        await shot('documents-rejected-'+width);
        rejected=false;
      }
    }
    await page.getByRole('button',{name:/^Filters/}).click();
    for(const name of ['Masters','Sep'])await page.getByRole('button',{name,exact:true}).click();
    await page.getByRole('button',{name:'Show results',exact:true}).waitFor();
    assert.equal(await page.getByText(/Counts cover loaded universities/i).count(),0);
    await shot('filters-'+width);
    await page.getByRole('button',{name:'Clear',exact:true}).click();
    await page.getByRole('button',{name:'Show results',exact:true}).click();
    await page.locator('nav.fm-tabs a[href="/student/messages"]').click();
    const input=page.locator('.fm-chat-composer :is(input,textarea)').first();
    await input.waitFor();
    await page.getByRole('button',{name:'Request a call'}).waitFor();
    for(const h of width===390?[667,844]:[720,800]){
      await page.setViewportSize({width,height:h});
      await shot('chat-'+width+'x'+h);
      assert.ok(await input.evaluate(el=>{
        const rect=el.getBoundingClientRect();
        return rect.bottom<=document.querySelector('nav.fm-tabs').getBoundingClientRect().top &&
          document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2)===el;
      }), 'Covered composer at '+width+'x'+h);
    }
    empty=true;
    for(const [path,label] of [['documents','Finish my shortlist'],['applications','No applications yet'],['shortlists','Browse universities'],['universities','Show all']]){
      await page.goto(origin+'/student/'+path);
      await page.getByText(label,{exact:true}).first().waitFor();
      if(path==='documents'){
        assert.equal(await page.locator('[data-testid=documents-not-enabled]').count(),1);
        assert.equal(await page.getByText(label).getAttribute('href'),'/student/shortlists');
        assert.equal(await page.locator('main input[type=file]').count(),0);
      }
      await shot(path+'-empty-'+width);
    }
    chatError=true;
    await page.goto(origin+'/student/messages');
    await page.getByRole('alert').filter({hasText:'Ref FM-ab1234567890abcdef1234567890abcd'}).waitFor();
    await page.getByRole('button',{name:'Retry'}).waitFor();
    await shot('chat-error-'+width);
    chatError=false;
    review=true;
    await page.goto(origin+'/student');
    await page.getByRole('button',{name:/Destination Canada Edit/i}).waitFor();
    await shot('summary-'+width);
    const edit=page.waitForRequest(req=>req.url().endsWith('/api/case/me/messages'));
    await page.getByRole('button',{name:/Destination Canada Edit/i}).click();
    const body=(await edit).postDataJSON();
    assert.equal(body.message,'Edit country');
    assert.equal(body.expected_field,'confirm');
    assert.equal(body.summary_version,'sample');
    review=false;
    revoked=true;
    await page.goto(origin+'/student');
    await page.waitForURL('**/auth*');
    await page.locator('#signin-email').waitFor();
    await shot('revoked-'+width);
    revoked=false;
    await page.evaluate(()=>{localStorage.clear();sessionStorage.clear()});
  }
  assert.deepEqual(errors,[]);
}catch(error){
  console.error(error);
  for(const context of browser.contexts())for(const page of context.pages())
    console.error(page.url(),(await page.locator('body').innerText()).slice(0,420));
  throw error;
}finally{
  await Promise.all(browser.contexts().map(context=>context.close()));
  await browser.close();
  server.close();
}
