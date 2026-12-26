import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from '../scripts/k6/fixture.mjs';
function isolated() {
  try {return process.env.NODE_ENV==='test' && new URL(process.env.TEST_DATABASE_URL).hostname==='127.0.0.1';}
  catch {return false;}
}
test('LAUNCH-A HYD and VZG staff reads, updates, HR and partner boundaries',{skip:!isolated()},()=>fixture(async({teams,call,pool})=>{
  for(const team of teams){
    const coverage=await call(team.tokens.super_admin,'/api/super/admin-coverage');
    assert.equal(coverage.status,200);
    assert.deepEqual(JSON.parse(coverage.text).summary,{scoped:true,total:2,unassigned:0,missingMembership:0});
    await pool.query('DELETE FROM user_branches WHERE user_id=$1',[team.admin]);
    const gap=JSON.parse((await call(team.tokens.super_admin,'/api/super/admin-coverage')).text);
    assert.equal(gap.summary.missingMembership,1);
    await pool.query('INSERT INTO user_branches(user_id,branch_id) VALUES($1,$2)',[team.admin,team.branch]);
    const other=teams.find(t=>t!==team);
    for(const [role,path] of Object.entries({admin:'/api/state',branch_head:'/api/state',counselor:'/api/counselor/state',telecaller:'/api/telecaller/state',accountant:'/api/hr/state',partner:'/api/partner/referrals'})){
      const request=(...args)=>call(team.tokens[role],...args);
      const list=await request(path);
      assert.equal(list.status,200,role+' '+list.text.slice(0,90));
      assert.doesNotMatch(list.text,new RegExp(other.code+'(Caller|Scholar|Doc)'));
      if(role!=='accountant')assert.match(list.text,new RegExp(team.code+(role==='telecaller'?'Caller':'Scholar')));
      if(role==='partner')assert.deepEqual(Object.keys(JSON.parse(list.text).referrals[0]).filter(k=>k!=='stage'),['name']);
      // Search and downloaded reports use the same staff datasets.
      for(const suffix of ['?q='+other.code,'?format=csv']){
        const filtered=await request(path+suffix);
        assert.equal(filtered.status,200);
        assert.doesNotMatch(filtered.text,new RegExp(other.code+'(Caller|Scholar|Doc)'));
      }
      const denied=async(url,method,body)=>{
        const r=await request(url,method,body);
        assert.ok([403,404].includes(r.status),role+' '+url+' '+r.status);
      };
      if(role==='admin'||role==='branch_head'){
        const dashboard=await request('/api/state?view=dashboard');
        assert.equal(dashboard.status,200);
        const compact=JSON.parse(dashboard.text), full=JSON.parse(list.text);
        assert.deepEqual(compact.leads.map(r=>r.id),full.leads.map(r=>r.id));
        for(const key of ['leads','documents','applications','attendance','leave']){
          for(const [i,row] of compact[key].entries()) for(const [field,value] of Object.entries(row))
            assert.deepEqual(value,full[key][i][field],key+'.'+field);
        }
        assert.ok(!dashboard.text.includes(other.code+'Scholar'));
        assert.ok(dashboard.text.length<list.text.length);
      }
      if(role==='accountant'||role==='admin'){
        const hr=await request('/api/hr/state');
        assert.equal(hr.status,200);
        assert.ok(hr.text.includes(team.telecaller));
        assert.ok(!hr.text.includes(other.telecaller));
      }
      await denied('/api/super/admin-coverage');
      await denied('/api/catalog/imports/1/rows?format=csv');
      await denied('/api/case/lead/'+other.studentLead);
      await denied('/api/documents/'+other.doc+'/file');
      await denied('/api/leads/'+other.lead,'PATCH',{lead_status:'cold'});
      if(role==='telecaller')await denied('/api/telecaller/leads/'+other.lead,'PATCH',{lead_status:'cold'});
      if(role==='counselor')await denied('/api/counselor/documents/'+other.doc+'/file');
      if(role==='partner'){
        await denied('/api/case/lead/'+team.studentLead);
        await denied('/api/documents/'+team.doc+'/file');
      }
    }
    // Restore the synthetic owner before checking the next branch.
    await pool.query("UPDATE app_records SET data=data||$2 WHERE id=$1",[team.studentLead,{assigned_counselor_id:null}]);
    const former=await call(team.tokens.counselor,'/api/counselor/documents/'+team.doc+'/file');
    assert.ok([403,404].includes(former.status));
    await pool.query("UPDATE app_records SET data=data||$2 WHERE id=$1",[team.studentLead,{assigned_counselor_id:team.counselor}]);
    const notice=team.code+'-notice';
    await pool.query("INSERT INTO app_records(id,table_name,data,branch_id) VALUES($1,'notifications',$2,$3)",[notice,{id:notice,user_id:team.telecaller,is_read:false},team.branch]);
    const mark=await call(team.tokens.telecaller,'/api/telecaller/notifications/read','POST',{all:true});
    assert.equal(mark.status,200);
    assert.equal((await pool.query("SELECT data FROM app_records WHERE table_name='notifications' AND id=$1",[notice])).rows[0].data.is_read,true);
    const global=await call(team.tokens.super_admin,'/api/state');
    for(const t of teams)assert.match(global.text,new RegExp(t.code+'Scholar'));
    for(let i=0;i<2;i++){
      const feed=JSON.parse((await call(team.tokens.telecaller,'/api/alerts/feed?popup=1')).text);
      assert.equal(feed.alerts.find(a=>a.alert_type==='followup_due')?.popup,i===0,'BUG-17 popup only on first device');
      assert.equal(feed.alerts.filter(a=>a.alert_type==='followup_due').length,1);
    }
  }
}));
