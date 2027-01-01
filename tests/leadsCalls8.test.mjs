import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {fixture} from '../scripts/k6/fixture.mjs';
import {StudySummary} from '../src/shared/StudySummary.tsx';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import * as timeline from '../src/shared/LeadTimeline.tsx';

const source=file=>readFileSync('src/'+file+'.tsx','utf8');
const admin=source('portals/admin/admin/Leads');
test('37 walk-in intake on Admin Leads',()=>assert.match(admin,/<AddLead/));
test('36 owner follows row on All leads',()=>assert.doesNotMatch(admin,/owner === "telecaller" \? \(\s*<>\s*Telecaller:/));
test('47 inline phone validation on creation and edits',()=>{
  for(const screen of ['portals/telecaller/screens/Queue','portals/counselor/counselor/MyLeads'])
    assert.match(source(screen),/<LeadFields|<LeadPhone/);
  assert.match(source('portals/telecaller/components/LeadDetails'),/leadError\(body\)/,'the edit form uses the same rule');
});
test('50 degree selection before conversion',()=>{
  assert.doesNotMatch(source('shared/AcademicDetails'),/window.prompt/);
  for(const screen of ['portals/telecaller/screens/LeadWorkspace','portals/counselor/counselor/MyLeads','portals/admin/components/HandoffActions'])
    assert.match(source(screen),/<NextDegree/);
});
test('75 before handover uses call records',()=>assert.match(source('portals/counselor/counselor/MyStudents'),/<LeadTimeline[^>]+callsOnly/));
test('77 destination fallback',()=>assert.match(renderToStaticMarkup(createElement(StudySummary,{lead:{id:'QA',preferred_countries:['Canada']}})),/Canada/));
test('72 call projections collapse without losing independent notes',()=>{
  const events=['call:1','outcome:1','call-note:1','note:2','call:3'].map(source_key=>({source_key}));
  assert.deepEqual(timeline.displayEvents(events),[events[0],events[3],events[4]]);
});
test('76 reassignment message',()=>assert.match(timeline.timelineError(404),/This lead was reassigned/));

test('Step 8 real staff routes',{skip:!process.env.TEST_DATABASE_URL},async t=>fixture(async({teams,call,pool})=>{
  const {queueInboxEvent}=await import('../server/lib/inboxEvents.mjs');
  let sequence=0;
  for(const team of teams){
    const {branch,code,tokens,counselor,lead}=team;
    assert.equal((await pool.query('SELECT is_head_office FROM branches WHERE id=$1',[branch])).rows[0].is_head_office,false);
    const check=(name,fn)=>t.test(code+' '+name,fn);
    const post=(role,path,body)=>call(tokens[role],path,'POST',body);
    await check('60 existing status unchanged',async()=>{
      const body={kind:'application',label:'QA '+code,description:'original'};
      const save=data=>post('super_admin','/api/config/statuses',data);
      assert.equal((await save(body)).status,200);
      const r=await save({...body,description:'duplicate'});
      assert.equal(r.status,409);
      assert.match(r.text,/This status already exists/);
      assert.equal((await save({...body,code:"qa_alternate",label:body.label.toUpperCase()})).status,409);
      assert.equal((await pool.query('SELECT description FROM status_vocabulary WHERE label=$1',[body.label])).rows[0].description,'original');
    });
    for(const role of ['super_admin','admin','branch_head','telecaller']){
      const path=role==='telecaller'?'/api/telecaller/leads':'/api/leads';
      const create=patch=>post(role,path,{branchId:branch,email:randomUUID()+'@example.test',firstName:'QA',phone:String(9000000000+(++sequence)),countries:'UK',...patch});
      await check('49 '+role,async()=>{
        for(const patch of [{phone:' '},{firstName:''},{countries:'Narnia'},{next_follow_up_date:'2001-01-01'}])
          assert.equal((await create(patch)).status,400,JSON.stringify(patch));
      });
      await check('37 '+role,async()=>{
        const r=await create({});
        assert.equal(r.status,200,r.text);
        assert.equal((await pool.query('SELECT branch_id FROM app_records WHERE id=$1',[JSON.parse(r.text).id])).rows[0].branch_id,branch);
      });
    }
    for(const role of ['telecaller','counselor']){
      await pool.query("UPDATE app_records SET data=data||$2 WHERE id=$1",[lead,{assigned_telecaller_id:team[role]}]);
      await check('111 '+role,async()=>{
        for(const date of ['bad','2030-02-30','2001-01-01']){
          const r=await post(role,'/api/'+role+'/leads/'+lead+'/contact',{outcome:'connected',next_follow_up_date:date});
          assert.equal(r.status,400);
          assert.match(r.text,/follow-up/i);
        }
      });
      await check(role+' unchanged overdue date',async()=>{
        const date='2000-03-04';
        await pool.query("UPDATE app_records SET data=data||$2 WHERE id=$1",[lead,{next_follow_up_date:date}]);
        const log=d=>post(role,'/api/'+role+'/leads/'+lead+'/contact',{outcome:'connected',note:'QA overdue',next_follow_up_date:d});
        assert.equal((await log('2000-03-05')).status,400);
        assert.equal((await log(date)).status,200);
        assert.equal((await pool.query("SELECT data->>'next_follow_up_date' d FROM app_records WHERE id=$1",[lead])).rows[0].d,date);
      });
      await check('72 and 75 '+role+' one dated call',async()=>{
        const path='/api/'+role+'/leads/'+lead;
        const invalid=await call(tokens[role],path+'/details','PATCH',{phone:'',preferred_countries:['Canada']});
        assert.equal(invalid.status,400);
        const badCountry=await call(tokens[role],path+'/details','PATCH',{phone:'9000000000',preferred_countries:['Narnia']});
        assert.equal(badCountry.status,400);
        const note='QA '+role;
        const saved=await post(role,path+'/contact',{outcome:'connected',note});
        assert.equal(saved.status,200,saved.text);
        for(const viewer of [role,'admin','branch_head','super_admin']){
          const activity=await call(tokens[viewer],'/api/lead-activity/'+lead);
          assert.equal(activity.status,200,activity.text);
          const events=timeline.displayEvents(JSON.parse(activity.text).events);
          const calls=events.filter(e=>Object.values(e.detail).includes(note));
          assert.equal(calls.length,1);
          assert.equal(calls[0].actor_id,team[role]);
          assert.ok(calls[0].actor_name && Date.parse(calls[0].occurred_at));
        }
      });
      await check('148 '+role,async()=>{
        const user=team[role];
        const send=()=>queueInboxEvent(pool,user,randomUUID(),'QA','/chat',branch);
        const count=async()=>Number((await pool.query("SELECT count(*) FROM alert_queue WHERE user_id=$1 AND entity_type='inbox'",[user])).rows[0].count);
        await pool.query("INSERT INTO staff_availability(user_id,status) VALUES($1,'off_shift')",[user]);
        await send();
        assert.equal(await count(),0);
        await pool.query("DELETE FROM staff_availability WHERE user_id=$1",[user]);
        await pool.query("INSERT INTO alert_settings(scope_type,scope_id,alert_type,quiet_start,quiet_end) VALUES('user',$1,'inbox',(now() at time zone 'Asia/Kolkata')::time-interval '2 minutes',(now() at time zone 'Asia/Kolkata')::time+interval '2 minutes')",[user]);
        await send();
        assert.equal(await count(),0);
        await pool.query("DELETE FROM alert_settings WHERE scope_id=$1",[user]);
        await send();
        assert.equal(await count(),1);
      });
    }
    await check('76 reassigned history',async()=>{
      const denied=await call(tokens.telecaller,'/api/lead-activity/'+lead);
      assert.equal(denied.status,404);
      assert.match(timeline.timelineError(denied.status),/This lead was reassigned/);
    });
    await check('73 before removing a counselor',async()=>{
      await pool.query("INSERT INTO app_records(id,table_name,data,branch_id) VALUES($1,'counselors',$2,$3)",[randomUUID(),{auth_user_id:counselor,first_name:'QA'},branch]);
      for(const role of ['super_admin','admin']){
        const r=await post(role,'/api/counselors/'+counselor+'/remove',{});
        assert.equal(r.status,400,r.text);
        assert.match(r.text,/1 open lead/);
      }
    });
  }
}));
