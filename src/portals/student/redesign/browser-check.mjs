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
  let availability={whatsapp:true,email:true};
  let branchFailure=false,unavailable=false;
  const resetActions=[];
  const branches=[{id:'viz',city:'Vizag',name:'Beach Road'},{id:'hyd',city:'Hyderabad',name:'Ameerpet'},
    {id:'hyd2',city:'Hyderabad',name:'Kukatpally'},...Array.from({length:6},(_,i)=>({id:'qa'+i,city:'Test City',name:'Office '+i}))];
  let field='confirm';
  let chatExample=false,otp=false,stale=false,rejected=false,empty=false,review=false,revoked=false,chatError=false;
  page.on('pageerror',e=>errors.push(e.message));
  const delayed=new Set();
  const id='qa-student';
  const profile={user_id:id,english_test:'IELTS 7',completion_year:'2025',first_name:'Asha',phone:'+12025550119',full_name:'Asha Example',interested_countries:['Canada']};
  const session={access_token:'fixture',expires_at:new Date(Date.now()+3600000).toISOString(),
    user:{id,email:'student@example.test',user_metadata:profile}};
  const tables={
    document_versions:[2,1].map(n=>({id:'v'+n,document_id:'file',user_id:id,file_name:'old'+n+'.pdf',created_at:'2026-01-0'+n+'T00:00:00Z',status:'rejected'})),
    documents:[{id:'file',created_at:'2026-01-01T00:00:00Z',file_path:'qa/Passport_'+Date.parse('2026-01-03T00:00:00Z')+'.pdf',reviewed_at:'2026-01-04T00:00:00Z',user_id:id,document_type:'Passport',request_id:'req',file_name:'synthetic.pdf',status:'approved'}],
    document_requests:[{id:'req',student_id:id,document_type:'Passport',is_mandatory:true,status:'uploaded'}],
    student_country_document_approvals:[{student_id:id,enabled:true}],
    student_document_upload_authorizations:[{student_id:id,enabled:true,scope:'all'}],
    notifications:[{id:'notice',title:'Your counselor has reviewed your documents',user_id:id,message:'Open your document list to see what is next.',type:'info',created_at:new Date().toISOString()}],
    profiles:[profile],user_roles:[{user_id:id,role:'student'}],
    student_leads:[{...profile,branch_id:'hyd',preferences:{home_city:'Vizag'},id:'lead',assigned_counselor_id:'staff'}],
    applications:[{id:'app',user_id:id,status:'offer_received',university_name:'Example University',course_name:'MSc Computing'}],
    user_favorites:[{id:'favorite',university_id:'uni2',user_id:id}],
    university_shortlists:[{id:'suggestion',student_id:id,source:'ai',status:'recommended',university_name:'Suggested Institute'},{id:'pick',student_id:id,status:'recommended',university_id:'uni',university_name:'Example University',counselor_id:'staff',source_counselor_id:'staff'}],
    universities:[{id:'uni',fit_band:'Safe',matched_program:'MSc Computing',name:'Example University',country:'Canada',city:'Toronto'},{id:'uni2',name:'Example College',country:'Canada',city:'Ottawa'}],
  };
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(['fonts.googleapis.com','fonts.gstatic.com'].includes(url.hostname))return route.abort();
    if(url.origin!==origin)return route.abort();
    const reply=json=>route.fulfill({json});
    if(url.pathname==='/__auth/recovery-options')return reply(availability);
    if(url.pathname==='/__branch_choice')throw Error('Unexpected branch change');
    if(url.pathname==='/__auth' && route.request().method()==='POST'){
      const data=route.request().postDataJSON();
      if(['reset_request','whatsapp_reset_request','whatsapp_reset_confirm'].includes(data.action)){
        resetActions.push(data.action);
        const fail=status=>route.fulfill({status,json:{error:'PRIVATE SERVER MESSAGE'}});
        if(unavailable)return fail(data.action==='reset_request'?503:404);
        if(data.action==='reset_request')return reply({ok:true});
        assert.equal(data.phone,'+919876543210');
        if(data.action==='whatsapp_reset_request')return reply({challengeId:'mock'});
        assert.equal(data.challengeId,'mock');
        assert.equal(data.password,'SampleOnly!2026');
        return data.code==='000000'?fail(400):data.code==='111111'?fail(429):reply({ok:true});
      }
    }
    if(url.pathname==='/api/public/branches')return branchFailure?route.fulfill({status:503,json:{}}):reply(branches);
    if(url.pathname==='/__auth' && route.request().method()==='POST' && route.request().postDataJSON()?.action==='signup'){
      return route.fulfill({status:400,json:{error:route.request().postDataJSON().branch_id?'Choose a branch from the list.':'QA signup intercepted'}});
    }
    if(url.pathname==='/api/referral/QA')return reply({partner:{name:'QA partner',type:'agent'}});
    if(url.pathname==='/__auth' && route.request().method()==='POST' && route.request().postDataJSON()?.action==='request_erasure'){
      assert.equal(route.request().postDataJSON().confirm,'DELETE');
      revoked=true;
      return route.fulfill({status:202,json:{requested:true,receipt:'Request received. Your account will be deleted within 30 days.'}});
    }
    if(url.pathname==='/__auth')return revoked ? route.fulfill({status:401,json:{error:'Session ended'}}) : reply({session});
    if(url.pathname==='/__local_db'){
      if(route.request().method()==='POST' && route.request().postDataJSON()?.action==='delete'){
        assert.equal(stale,true);
        return route.fulfill({status:403,json:{error:'Approved documents cannot be changed or deleted.'}});
      }
      const table=url.searchParams.get('table');
      if(table==='documents' && !empty)return reply({rows:[
        {...tables.documents[0],status:stale?'uploaded':'approved'},
        ...(rejected?[{id:'rejected',user_id:id,document_type:'Transcripts',file_name:'scan.pdf',status:'rejected',admin_comments:'Scan both sides'}]:[])
      ]});
      const delay={profiles:800,university_shortlists:900,applications:1800}[table];
      if(delay){
        delayed.add(table);
        await new Promise(done=>setTimeout(done,delay));
      }
      const rows=empty && ['student_document_upload_authorizations','documents','document_requests','applications','universities','university_shortlists'].includes(table) ? [] : tables[table] || [];
      return reply({rows,countries:['Canada'],more:false,saved:[]});
    }
    if(url.pathname.endsWith('/verification-status'))return reply({verified:!otp,user_id:id,portal_required:review||otp});
    if(url.pathname.endsWith('/send-otp'))return reply({phone_number:profile.phone});
    if(url.pathname==='/api/student/checklists')return reply(empty?{activated:false,checklists:[]}:{activated:true,checklists:[{country:'Canada',items:['Passport','Transcripts','IELTS','Test waiver'].map(document_type=>({
      id:document_type,document_type,country:document_type==='Transcripts'?'Canada':'All countries',is_required:true,already_available:document_type==='IELTS',rejection_reason:rejected && document_type==='Transcripts'?'Scan both sides':'',status:rejected && document_type==='Transcripts'?'resubmit':['IELTS','Test waiver'].includes(document_type)?'not_required':document_type==='Passport'?(stale?'uploaded':'accepted'):'pending',upload_allowed:true,allowed_file_types:['pdf','jpg'],max_file_size_mb:20
    }))}]});
    if(url.pathname.startsWith('/api/university-info/'))return reply({info:{basic:{name:'Example University',overview:'A synthetic university.'},fees:{tuition:'2000',currency:'USD'},programs:[{name:'Engineering',courses:'Mechanics',degree_level:url.pathname.endsWith('uni')?'Masters':'Bachelors'}],intakes:[{period:'September'}]}});
    if(chatError && url.pathname==='/api/case/me')return route.fulfill({status:500,headers:{'X-Request-Id':'FM-ab1234567890abcdef1234567890abcd'},json:{error:'Internal error'}});
    if(review && url.pathname==='/api/case/me/messages')return reply({messages:[],intake_complete:false,intake_field:'country'});
    if(review && url.pathname==='/api/case/me')return reply({intake_field:field,intake_complete:false,summary_version:'sample',messages:[{id:'summary',sender_role:'ai',kind:'text',created_at:new Date().toISOString(),body:'Check your answers · Please check your details:\n\ndestination: Canada\nfield: Engineering\nbudget: Not sure\nhome city: Vizag\ncompletion year: 2025\nEnglish test: IELTS 7\n\nReply Confirm if correct. To change one answer, reply Edit followed by home_city, target_degree, completion_year or english_test.'}]});
    if(chatExample && url.pathname==='/api/case/me')return reply({intake_complete:true,messages:[
      {id:'answer',sender_role:'ai',body:'Example University',source:'catalogue',created_at:new Date().toISOString()},
      {id:'call',sender_role:'student',body:'Please call me about my study plans.',created_at:new Date().toISOString()}
    ]});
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
    if(page.viewportSize().width<=390){
      const small=await page.evaluate(()=>[...document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button]')].filter(el=>{
        const box=el.getBoundingClientRect();
        return !el.matches('.sr-only') && el.checkVisibility({checkVisibilityCSS:true}) && box.width && box.height && (box.width<48 || box.height<48) && !el.closest('[inert],[aria-hidden=true]');
      }).map(el=>[el.tagName,el.getAttribute('aria-label')||el.innerText?.slice(0,24),el.className?.toString().slice(0,50),el.offsetWidth,el.offsetHeight]));
      assert.deepEqual(small,[],name+' has controls smaller than 48 px');
    }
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
  for(const [width,height] of [[360,740],[390,844],[1280,800]]){
    empty=false;
    await page.setViewportSize({width,height});
    await page.goto(origin+'/r/QA');
    await page.getByText('QA partner',{exact:true}).waitFor();
    await shot('referral-'+width);
    await page.goto(origin+'/auth');
    await page.locator('#signin-email').waitFor();
    await shot('auth-'+width);
    for(const [tab,name] of [['Sign Up','signup'],['Forgot password','recovery']]){
      await page.getByRole('tab',{name:tab}).click();
      if(name==='signup'){
        const picker=page.getByLabel('Nearest Fly Masters branch');
        const city=page.locator('#branch-city');
        await picker.waitFor();
        assert.equal(await picker.inputValue(),'');
        await city.fill(' vizag ');
        assert.equal(await picker.inputValue(),'viz');
        assert.equal(await picker.locator('optgroup').first().getAttribute('label'),'Vizag');
        await city.fill('Hyderabad');
        assert.equal(await picker.inputValue(),'');
        await page.getByLabel('Search branches').fill('Ameerpet');
        assert.equal(await picker.locator('option').count(),2);
        await picker.selectOption({label:'Hyderabad — Ameerpet'});
        async function submitSignup(expected){
          await page.locator('#signin-email').fill('9876543210');
          await page.locator('#firstName').fill('Test');
          await page.locator('#lastName').fill('Student');
          await page.locator('#signup-email').fill('student@example.test');
          await page.locator('#signup-password').fill('SampleOnly!2026');
          const pending=page.waitForRequest(req=>req.url().endsWith('/__auth') && req.method()==='POST' && req.postDataJSON()?.action==='signup');
          await page.locator('form:has(#signup-password) button[type=submit]').click();
          const data=(await pending).postDataJSON();
          assert.equal(data.home_city,(await city.count())?(await city.inputValue()).trim()||undefined:undefined);
          assert.equal(data.branch_id,expected);
          assert.equal(Object.hasOwn(data,'branch_id'),!!expected);
          await page.getByText(expected?'Choose a branch from the list.':'QA signup intercepted',{exact:true}).waitFor();
        }
        await city.fill('Vizag');
        await submitSignup(undefined);
        await city.fill('Hyderabad');
        await picker.selectOption('hyd');
        await submitSignup('hyd');
        assert.equal(await picker.getAttribute('aria-describedby'),'branch-error');
        await shot('branch-error-'+width);
        await picker.selectOption('');
        await submitSignup(undefined);
        branchFailure=true;
        await page.getByRole('tab',{name:'Sign In'}).click();
        const failed=page.waitForResponse(res=>res.url().endsWith('/api/public/branches') && res.status()===503);
        await page.getByRole('tab',{name:'Sign Up'}).click();
        await failed;
        assert.equal(await picker.count(),0);
        await submitSignup(undefined);
        await shot('branch-unavailable-'+width);
        branchFailure=false;
        await page.getByRole('tab',{name:'Sign In'}).click();
        await page.getByRole('tab',{name:'Sign Up'}).click();
        await picker.waitFor();
        await page.locator('#signin-email').fill('');
      }
      await shot(name+'-'+width);
      if(name==='recovery'){
        resetActions.length=0;
        const button=name=>page.getByRole('button',{name,exact:true});
        const email=async()=>{
          await page.locator('#reset-email').fill('qa@example.test');
          await button('Send reset link').click();
        };
        const mobile=async()=>{
          await page.getByLabel('WhatsApp number',{exact:true}).fill('9876543210');
          await button('Send WhatsApp code').click();
        };
        await email();
        await page.getByText(/^If that email has an account/).waitFor();
        await button('WhatsApp code').click();
        await mobile();
        await page.getByLabel('New password',{exact:true}).fill('SampleOnly!2026');
        for(const [code,result] of [['000000',/^Wrong or expired/],['111111',/^Too many attempts/],['222222',/^Password changed/]]){
          await page.getByLabel('Six-digit code').fill(code);
          await button('Reset password').click();
          await page.getByText(result).waitFor();
          assert.doesNotMatch(await page.locator('body').innerText(),/PRIVATE SERVER MESSAGE/);
          await shot('recovery-'+code[0]+'-'+width);
        }
        assert.equal(resetActions.length,5);
        await page.getByRole('tab',{name:'Sign In'}).click();
        await page.getByRole('tab',{name:'Forgot password'}).click();
        unavailable=true;
        await button('WhatsApp code').click();
        await mobile();
        await page.locator('#reset-email').waitFor();
        assert.equal(await button('WhatsApp code').count(),0);
        await email();
        await page.getByRole('link',{name:'WhatsApp us',exact:true}).waitFor();
        assert.equal(await button('Email reset link').count(),0);
        await shot('recovery-fallback-'+width);
        unavailable=false;
        for(const [whatsapp,emailEnabled] of [[true,false],[false,true],[false,false]]){
          availability={whatsapp,email:emailEnabled};
          await page.getByRole('tab',{name:'Sign In'}).click();
          await page.getByRole('tab',{name:'Forgot password'}).click();
          if(whatsapp)await button('WhatsApp code').waitFor();
          else if(emailEnabled)await page.locator('#reset-email').waitFor();
          else await page.getByRole('link',{name:'WhatsApp us',exact:true}).waitFor();
          assert.equal(await button('WhatsApp code').count(),Number(whatsapp));
          assert.equal(await button('Email reset link').count(),Number(emailEnabled));
          if(!whatsapp&&!emailEnabled)assert.equal(await page.locator('#reset-email').count(),0);
        }
        availability={whatsapp:true,email:true};
      }
    }
    await page.getByRole('tab',{name:'Sign In'}).click();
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
    await page.getByRole('button',{name:'Search everything'}).click();
    await shot('search-all-'+width);
    await page.keyboard.press('Escape');
    await page.goto(origin+'/student?journey=open');
    await page.getByText('Do this next',{exact:true}).first().waitFor();
    await shot('journey-'+width);
    const header=page.locator('header.fm-header');
    assert.equal(await header.locator('button,a,summary').count(),3);
    await header.getByRole('link',{name:'Fly Masters'}).waitFor();
    await header.getByRole('button',{name:'Search everything'}).waitFor();
    await header.getByRole('link',{name:/Updates, \d+ unread/}).waitFor();
    await page.locator('.fm-tabs a[href*="view=me"]').click();
    await page.getByRole('button',{name:'Sign out'}).waitFor();
    await page.getByText('+12025550119',{exact:true}).waitFor();
    await page.getByText('Your branch: Ameerpet',{exact:true}).waitFor();
    await page.getByText('Ask your counselor to change it',{exact:true}).waitFor();
    await shot('me-'+width);
    await page.context().setOffline(true);
    try {
      await page.getByText(/Reconnect before sending/).waitFor();
      await shot('offline-'+width);
    } finally { await page.context().setOffline(false); }
    await page.goto(origin+'/student/notifications');
    await page.getByText('Update',{exact:true}).first().waitFor();
    await page.getByText(/ at \d\d:\d\d/).first().waitFor();
    await shot('updates-'+width);
    await page.goto(origin+'/student/profile');
    await page.getByText('Save changes',{exact:true}).first().waitFor();
    assert.equal(await page.locator('#phone').isEditable(),false);
    for(const answer of ['IELTS 7','2025','Vizag'])await page.locator('dd').getByText(answer,{exact:true}).or(page.locator('dd').filter({hasText:answer})).first().waitFor();
    await page.getByText('Your branch: Ameerpet',{exact:true}).waitFor();
    await page.getByText('Ask your counselor to change it',{exact:true}).waitFor();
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
        await page.getByPlaceholder('Search universities or programmes',{exact:true}).waitFor();
        await page.getByText('Matched programme: MSc Computing',{exact:true}).waitFor();
        assert.equal(await page.getByText(/^Matched programme:/).count(),1);
        await page.getByTestId('view-university').first().click();
        await page.getByRole('button',{name:'Overview',exact:true}).waitFor();
        await shot('university-'+width);
        for(const label of ['Costs & intake','All programmes']){
          await page.getByRole('button',{name:label,exact:true}).click();
          await shot((label.startsWith('Costs')?'costs':'program')+'-'+width);
        }
        await page.getByRole('button',{name:'← Matches'}).click();
        await page.getByRole('button',{name:'Safe',exact:true}).click();
        assert.equal(await page.getByText('Example College',{exact:true}).count(),0);
        await shot('safe-'+width);
        await page.getByRole('button',{name:'All',exact:true}).click();
      }
      if(route==='shortlists'){
        await page.getByText(/^Suggested by AI/).first().waitFor();
        await page.getByText(/^In your list ·/).first().waitFor();
        assert.equal(await page.getByText(/Start Application|Saved by you/i).count(),0);
      }
      if(route==='documents'){
        const passport=page.getByRole('heading',{name:'Passport',exact:true});
        assert.equal(await passport.count(),1);
        await passport.locator('xpath=../../..').getByText('Accepted',{exact:true}).waitFor();
        assert.equal(await passport.locator('xpath=../../..').locator('input[type=file],button:has-text("Delete"),button:has-text("Replace")').count(),0);
        await page.getByText('3 of 4 required done').waitFor();
        await page.getByText('75% approved or waived').waitFor();
        const card=passport.locator('xpath=../../..');
        assert.deepEqual(await card.locator('time:visible').evaluateAll(nodes=>nodes.map(n=>n.dateTime)),['2026-01-03T00:00:00.000Z','2026-01-04T00:00:00Z']);
        const history=card.locator('details').filter({hasText:'Earlier versions'});
        await history.locator('summary').click();
        assert.deepEqual(await history.getByRole('button').allTextContents(),['old1.pdf','old2.pdf']);
        await history.locator('summary').click();
        for(const [title,label] of [['Test waiver','Not required'],['IELTS','Already with us']]){
          const row=page.getByRole('heading',{name:title,exact:true});
          assert.equal(await row.count(),1);
          await row.locator('xpath=../../..').getByText(label,{exact:true}).waitFor();
        }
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
        assert.equal(await page.getByRole('heading',{name:'Transcripts',exact:true}).count(),1);
        await page.getByText('3 of 4 required done').waitFor();
        rejected=false;
        // Review completed after this screen loaded. The next write gets the V2 API refusal.
        stale=true;
        await page.reload();
        await page.getByRole('button',{name:'Delete',exact:true}).click();
        await page.getByText('Approved documents cannot be changed or deleted.',{exact:true}).first().waitFor();
        await shot('documents-refusal-'+width);
        stale=false;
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
    for(const h of width===360?[667,740]:width===390?[667,844]:[720,800]){
      await page.setViewportSize({width,height:h});
      await shot('chat-'+width+'x'+h);
      assert.ok(await input.evaluate(el=>{
        const rect=el.getBoundingClientRect();
        return rect.bottom<=document.querySelector('nav.fm-tabs').getBoundingClientRect().top &&
          document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2)===el;
      }), 'Covered composer at '+width+'x'+h);
    }
    chatExample=true;
    await page.reload();
    await page.getByText('From our university catalogue',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Call requested'}).waitFor();
    await shot('catalogue-call-'+width);
    chatExample=false;
    empty=true;
    tables.student_leads[0].assigned_counselor_id=null;
    await page.goto(origin+'/student');
    await page.getByText('Finding your counselor',{exact:true}).first().waitFor();
    await shot('waiting-'+width);
    tables.student_leads[0].assigned_counselor_id='staff';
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
    for(const section of ['email','branch','delete']){
      await page.goto(origin+'/student/profile?section='+section);
      await page.locator('.fm-shell main').waitFor();
      await shot('profile-'+section+'-'+width);
    }
    for(const path of ['visa','enrolled','whatsapp-updates']){
      await page.goto(origin+'/student/'+path);
      await page.locator('.fm-shell main').waitFor();
      await shot(path+'-'+width);
    }
    otp=true;
    await page.goto(origin+'/student');
    const phone=page.getByLabel('WhatsApp number with country code');
    await phone.waitFor();
    await shot('verify-'+width);
    await phone.fill(profile.phone);
    await page.getByRole('button',{name:'Send WhatsApp code'}).click();
    await page.getByText('Enter the code',{exact:true}).waitFor();
    await shot('otp-'+width);
    otp=false;
    review=true;
    for(const [key,heading] of [['home_city','Where do you live?'],['qualification','What have you finished?'],['country','Where would you like to study?']]){
      field=key;
      await page.goto(origin+'/student');
      await page.getByText(heading,{exact:true}).first().waitFor();
      await shot(key+'-'+width);
    }
    field='confirm';
    await page.goto(origin+'/student');
    await page.getByRole('button',{name:/Destination Canada Edit/i}).waitFor();
    assert.doesNotMatch(await page.locator('body').innerText(),/home_city|target_degree|completion_year|english_test/);
    await page.getByRole('button',{name:/English test IELTS 7 Edit/i}).waitFor();
    await shot('summary-'+width);
    const edit=page.waitForRequest(req=>req.url().endsWith('/api/case/me/messages'));
    await page.getByRole('button',{name:/Destination Canada Edit/i}).click();
    const body=(await edit).postDataJSON();
    assert.equal(body.message,'Edit country');
    assert.equal(body.expected_field,'confirm');
    assert.equal(body.summary_version,'sample');
    review=false;
    await page.goto(origin+'/student/profile');
    await page.getByRole('button',{name:'Delete my account',exact:true}).click();
    const confirm=page.getByRole('button',{name:'Confirm deletion'});
    assert.ok(await confirm.isDisabled());
    await page.getByLabel('Type DELETE to confirm').fill('DELETE');
    await confirm.click();
    await page.waitForURL('**/auth*');
    await page.locator('#signin-email').waitFor();
    assert.equal(revoked,true);
    await page.getByRole('status').getByText(/^Request received/).waitFor();
    await shot('deletion-receipt-'+width);
    await page.reload();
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
