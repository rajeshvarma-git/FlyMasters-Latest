import express from 'express';
import pg from 'pg';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';

export async function fixture(work,large=false){
  const url=process.env.TEST_DATABASE_URL;
  if(process.env.NODE_ENV!=='test'||new URL(url).hostname!=='127.0.0.1')throw Error('Isolated loopback test DB required');
  const schema='launch_'+process.pid;
  const root=new pg.Client({connectionString:url});
  await root.connect();
  await root.query('CREATE SCHEMA '+schema);
  process.env.DATABASE_URL=url+(url.includes('?')?'&':'?')+'options=-c%20search_path%3D'+schema;
  Object.assign(process.env,{HR_ENABLED:'true',ADMIN_ALL_BRANCHES:'false',JWT_SECRET:randomUUID()});
  const {pool}=await import('../../server/lib/db.mjs');
  const {getPool}=await import('../../server/student/postgres.ts');

  try{
    await (await import('../../server/lib/migrate.mjs')).migrate();
    const {createAccount}=await import('../../server/lib/accountWrites.mjs');
    const {hashPassword}=await import('../../server/lib/password.mjs');
    const {signUser}=await import('../../server/lib/auth.mjs');
    const passwordHash=hashPassword(randomUUID());
    const teams=[];
    for(const code of ['HYD','VZG']){
      const branch=(await pool.query('INSERT INTO branches(name,code) VALUES($1,$2) RETURNING id',[code==='HYD'?'Hyderabad':'Vizag',code])).rows[0].id;
      const team={code,branch,tokens:{},lead:randomUUID(),studentLead:randomUUID(),doc:randomUUID()};
      teams.push(team);
      for(const role of ['super_admin','admin','branch_head','telecaller','counselor','accountant','partner','student']){
        const id=randomUUID(),email=id+'@example.test';
        await createAccount(pool,{id,email,passwordHash,role,branchIds:['super_admin','partner','student'].includes(role)?[]:[branch]});
        team[role]=id;
        team.tokens[role]=signUser({id,email,role,branch_id:branch},{expiresIn:'30m'});
      }
      await pool.query("INSERT INTO partners(id,user_id,full_name,referral_code,is_active,login_enabled,branch_id) VALUES($1,$4,'Fixture',$2,true,true,$3)",[team.partner,code+'123',branch,team.partner]);
      const token=randomUUID();
      await pool.query("INSERT INTO auth_sessions(token,user_id,expires_at) VALUES($1,$2,now()+interval '30 minutes')",[token,team.student]);
      team.tokens.student=token;
      const add=(table,id,data,partner=null)=>pool.query("INSERT INTO app_records(id,table_name,data,branch_id,referred_by_partner_id) VALUES($1,$2,$3,$4,$5)",[id,table,{id,...data},branch,partner]);
      await add('student_leads',team.lead,{first_name:code+'Caller',entity_type:'lead',lead_status:'hot',assigned_telecaller_id:team.telecaller,next_follow_up_date:(await pool.query("SELECT to_char(now() AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD') d")).rows[0].d});
      await add('student_leads',team.studentLead,{first_name:code+'Scholar',entity_type:'student',lead_status:'converted',user_id:team.student,assigned_counselor_id:team.counselor},team.partner);
      await add('profiles',randomUUID(),{user_id:team.student,first_name:code+'Scholar',whatsapp_verified:true,whatsapp_number:'91900000000'+teams.length});
      await add('documents',team.doc,{user_id:team.student,document_type:'Passport',status:'pending',file_name:code+'Doc.pdf'});
      if(large)await pool.query(`INSERT INTO app_records(id,table_name,data,branch_id)
        SELECT $1::text||i,'student_leads',jsonb_build_object('id',$1::text||i,'first_name','Synthetic '||i,'entity_type','lead','lead_status','new'),$2 FROM generate_series(1,250)i`,[code,branch]);
    }
    if(large){
      console.log('Postgres max connections', (await pool.query('SHOW max_connections')).rows[0].max_connections);
      await pool.query("INSERT INTO catalog_imports(file_name,dataset,uploaded_by,priority,status) VALUES('fixture','test','fixture',1,'applied')");
      await pool.query(`INSERT INTO catalog_universities(id,country_code,country,name,normalized,slug,city,priority)
        SELECT 'u'||i,'C'||(i%11),'Country '||(i%11),'School '||i,'school'||i,'school'||i,'City',1 FROM generate_series(1,2475)i`);
      await pool.query(`INSERT INTO catalog_programs(id,university_id,name,normalized,source_file,source_sheet,source_row,import_id,priority,fingerprint)
        SELECT 'p'||i,'u'||(1+i%2475),'Course '||i,'course'||i,'file','sheet',i,(SELECT id FROM catalog_imports LIMIT 1),1,'hash'||i FROM generate_series(1,189899)i`);
      await pool.query('ANALYZE catalog_universities; ANALYZE app_records');
    }
    await serveFixture(work,teams,pool,getPool,large);
  }finally{

    await Promise.all([pool.end(),getPool().end()]);
    await root.query('DROP SCHEMA '+schema+' CASCADE');
    await root.end();
  }
}

export async function serveFixture(work,teams,pool,getPool,large){
  let server;
  try{
    const app=express();
    if(process.env.PERF_LOG==='1') app.use((await import('../../server/lib/requestTiming.mjs')).requestTiming);
    // Observe the driver code before the HTTP error scrubber removes it.
    if(large) for(const [name,db] of [['staff',pool],['student',getPool()]]){
      const connect=db.connect.bind(db);
      db.connect=function(callback){
        const report=err=>{
          if(err)console.warn('fixture connection failure',name,
            err.code==='53300'?'53300':'other',pool.totalCount,getPool().totalCount);
        };
        if(callback)return connect((err,...args)=>{report(err);callback(err,...args);});
        return connect().catch(err=>{report(err);throw err;});
      };
    }
    (await import('../../server/lib/httpProtection.mjs')).protectHttp(app,[]);
    app.use((await import('../../server/lib/releaseGate.mjs')).releaseGate);
    app.use((await import('../../server/lib/identityInput.mjs')).identityInput);
    app.use((await import('../../server/lib/demoAccess.mjs')).demoGate);
    app.use((await import('../../server/routes/demo.mjs')).default);
    app.use('/api/catalog',(await import('../../server/routes/catalog.mjs')).default);
    for(const name of ['student','cases','core','partner','config','finance','counselor','documentSetup'])
      app.use((await import('../../server/routes/'+name+'.mjs')).default);
    server=app.listen(0,'127.0.0.1');
    await once(server,'listening');
    const base='http://127.0.0.1:'+server.address().port;
    const call=async(token,path,method='GET',body)=>{
      const response=await fetch(base+path,{method,headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body)});
      return {status:response.status,text:await response.text()};
    };
    await work({teams,pool,base,call});
  }finally{
    if(server)server.close();
  }
}
