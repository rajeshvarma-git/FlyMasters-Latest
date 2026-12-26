import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture} from '../scripts/k6/fixture.mjs';
import {annualBudget} from '../src/shared/annualBudget.ts';
import {notificationUrl} from '../src/portals/counselor/counselor/notificationUtils.ts';
import {inboxActionUrl} from '../src/portals/student/lib/studentInbox.ts';
import * as inbox from '../src/shared/components/CaseInbox.tsx';

test('33 preserve budget answers',()=>assert.equal(annualBudget('Need guidance'),'Need guidance'));
test('35 header labels',()=>{
  assert.equal(inbox.factLabel('target_degree'),'Next degree');
  assert.equal(inbox.factLabel('home_city'),'Home city');
});
test('97 application and chat defaults',()=>{
  assert.equal(inboxActionUrl("application"),"/student/applications");
  assert.equal(inboxActionUrl("message"),"/student/messages");
});
test('97 existing notices and chat links',()=>{
  assert.equal(notificationUrl({title:'New student document',action_url:'/counselor/chat',additional_data:{student_id:'QA'}}),'/documents?student=QA');
  assert.equal(notificationUrl({type:'chat',action_url:'/counselor/chat'}),'/chat');
});

test('Step 7 non-HO', {skip:!process.env.TEST_DATABASE_URL},async t=>fixture(async({teams,pool,call})=>{
  const cases=await import('../server/routes/cases.mjs');
  const comms=(await import('../server/routes/comms.mjs')).default;
  for(const team of teams){
    const {code,branch,student,studentLead,counselor,tokens}=team;
    assert.equal((await pool.query('SELECT is_head_office FROM branches WHERE id=$1',[branch])).rows[0].is_head_office,false);
    const lead={id:studentLead,user_id:student,assigned_counselor_id:counselor,branch_id:branch,entity_type:'student'};
    const check=(name,fn)=>t.test(code+' '+name,fn);
    await cases.notifyStaffAboutStudent(student,lead,{title:'New student document',message:'QA'});
    await check('97 document target',async()=>{
      const result=await pool.query("SELECT data FROM app_records WHERE table_name='notifications' AND data->>'user_id'=$1 AND data->>'title'='New student document'",[counselor]);
      assert.equal(result.rows[0].data.action_url,'/counselor/documents?student='+student);
    });
    await check('97 unassigned document follows branch scope',async()=>{
      const result=await cases.notifyStaffAboutStudent(student,{...lead,assigned_counselor_id:null},{title:'New student document',message:'QA'});
      assert.ok(result.targets.includes(team.admin));
      assert.ok(!result.targets.includes(teams.find(other=>other!==team).admin));
    });
    await check('98 concurrent polls deliver once',async()=>{
      await cases.notifyStaffOfChat({id:randomUUID()},lead,'QA');
      const poll=async()=>JSON.parse((await call(tokens.counselor,'/api/alerts/feed?popup=1')).text).alerts;
      const events=(await Promise.all([poll(),poll(),poll()])).flat().filter(a=>a.popup && a.sound);
      assert.deepEqual(events.map(a=>a.link).sort(),['/chat','/documents?student='+student]);
    });
    await check('98 student events survive concurrent polls without replay',async()=>{
      const {inboxNotification}=await import('../server/lib/inboxEvents.mjs');
      await pool.query("UPDATE app_records SET data=data||$2 WHERE id=$1",[studentLead,{whatsapp_verified:true,whatsapp_number:'919999999999'}]);
      for(const path of ['/student/documents','/student/messages']){
        const event={id:randomUUID(),user_id:student,title:'QA',action_url:path,is_read:false};
        await Promise.all([inboxNotification(event),inboxNotification(event)]);
      }
      const poll=async()=>{
        const r=await call(tokens.student,'/api/alerts/feed?popup=1');
        assert.equal(r.status,200);
        return JSON.parse(r.text).alerts;
      };
      const popups=(await Promise.all([poll(),poll()])).flat().filter(a=>a.popup && a.sound);
      assert.deepEqual(popups.map(a=>a.link).sort(),['/student/documents','/student/messages']);
      assert.ok((await poll()).every(a=>!a.popup));
    });
    await check('98 old popups expire, a snoozed one returns and mute is respected',async()=>{
      const {queueInboxEvent}=await import('../server/lib/inboxEvents.mjs');
      const poll=async()=>JSON.parse((await call(tokens.counselor,'/api/alerts/feed?popup=1')).text).alerts.map(a=>a.entity_id);
      const [old,snoozed,fresh,muted]=Array.from({length:4},()=>randomUUID());
      for(const id of [old,snoozed,fresh]) await queueInboxEvent(pool,counselor,id,'QA','/chat',branch);
      await pool.query("UPDATE alert_queue SET created_at=now()-interval '1 hour',snoozed_to=CASE WHEN entity_id=$2 THEN now()-interval '1 minute' END WHERE entity_id=ANY($1)",[[old,snoozed],snoozed]);
      const seen=await poll();
      assert.deepEqual([old,snoozed,fresh].map(id=>seen.includes(id)),[false,true,true]);
      await pool.query("INSERT INTO staff_availability(user_id,mute_until) VALUES($1,now()+interval '1 hour') ON CONFLICT(user_id) DO UPDATE SET mute_until=excluded.mute_until",[counselor]);
      await queueInboxEvent(pool,counselor,muted,'QA','/chat',branch);
      assert.ok(!(await poll()).includes(muted));
      await pool.query('UPDATE staff_availability SET mute_until=NULL WHERE user_id=$1',[counselor]);
    });
    for(const role of ['super_admin','admin','branch_head','counselor','telecaller']){
      await check('99 '+role,async()=>{
        const path='/api/'+(['telecaller','counselor'].includes(role)?role+'/':'')+'notifications/read';
        const post=body=>call(tokens[role],path,'POST',body);
        const id=randomUUID();
        await pool.query("INSERT INTO app_records(id,table_name,data,branch_id) VALUES($1,'notifications',$2,$3)",[id,{user_id:team[role],is_read:false},branch]);
        assert.equal((await post({})).status,400);
        assert.equal((await post({all:true})).status,200);
        assert.equal((await pool.query('SELECT data FROM app_records WHERE id=$1',[id])).rows[0].data.is_read,true);
      });
    }
    await check('79 staff academics',async()=>{
      await pool.query('UPDATE app_records SET data=data || $2 WHERE id=$1',[studentLead,{preferences:{student_notes:'QA note',passport_number:'PRIVATE',test_scores:[{type:'IELTS',score:'8'}]}}]);
      for(const role of ['admin','counselor']){
        const r=await call(tokens[role],'/api/case/lead/'+studentLead+'/academics');
        assert.equal(r.status,200);
        assert.match(r.text,/QA note/);
        assert.match(r.text,/IELTS: 8/);
        assert.doesNotMatch(r.text,/PRIVATE/);
      }
    });
    await check('63 resolve names',async()=>{
      await pool.query("INSERT INTO app_records(id,table_name,data,branch_id) VALUES($1,'private_conversations',$2,$3)",[randomUUID(),{student_id:student,counselor_id:counselor},branch]);
      const handler=comms.stack.find(l=>l.route?.path==='/api/comms/supervision/conversations').route.stack.at(-1).handle;
      let result;
      await handler({scope:{branchIds:[branch]},query:{kind:'student'}},{json:r=>{result=r;}});
      assert.equal(result.conversations[0].student_name,code+'Scholar');
    });
  }
  await t.test('62 OTP outcomes without content',async()=>{
    const {sendWhatsAppOtpTemplate}=await import('../server/student/whatsapp.ts');
    const original=global.fetch;
    try {
      global.fetch=async()=>Response.json({messages:[{id:'qa'}]});
      await sendWhatsAppOtpTemplate('919999999999','765432');
      global.fetch=async()=>{throw Error('765432');};
      await assert.rejects(sendWhatsAppOtpTemplate('919999999999','765432'));
      const {rows}=await pool.query("SELECT * FROM communication_log WHERE channel='whatsapp' ORDER BY status");
      assert.deepEqual(rows.map(r=>r.status),['failed','sent']);
      assert.doesNotMatch(JSON.stringify(rows),/765432/);
    }finally{global.fetch=original;}
  });
}));
