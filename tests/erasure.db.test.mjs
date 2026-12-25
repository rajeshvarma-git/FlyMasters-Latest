import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import express from "express";
import {once} from "node:events";
import {randomUUID} from "node:crypto";
const url=process.env.TEST_DATABASE_URL;
test("Deletion by profile and public verified phone, revocation, Super Admin approval and isolated erasure",{skip:!url},async()=>{
 const schema="erase_"+process.pid;
 const admin=new pg.Client({connectionString:url});
 await admin.connect();
 await admin.query("CREATE SCHEMA "+schema);
 Object.assign(process.env,{DATABASE_URL:url+(url.includes("?")?"&":"?")+"options=-c%20search_path%3D"+schema,
   WHATSAPP_API_KEY:"simulation",WHATSAPP_PHONE_NUMBER_ID:"test",RESEND_API_KEY:"simulation",GMAIL_APP_PASSWORD:""});
 const {pool}=await import("../server/lib/db.mjs");
 const {getPool}=await import("../server/student/postgres.ts");
 const {signUser}=await import("../server/lib/auth.mjs");
 const {checkDelivery}=await import("../server/lib/erasure.mjs");
 const emails=[];
 let server,code;
 const real=globalThis.fetch;
 try{
  await (await import("../server/lib/migrate.mjs")).migrate();
  const app=express();app.use(express.json());
  for(const name of ["student","config","cases"]) app.use((await import("../server/routes/"+name+".mjs")).default);
  server=app.listen(0,"127.0.0.1");await once(server,"listening");
  globalThis.fetch=async(input,init)=>{
    if(new URL(input).hostname==="api.resend.com"){
      emails.push(JSON.parse(init.body).to[0]);
      return Response.json({id:"simulated"});
    }
    assert.equal(new URL(input).hostname,"graph.facebook.com");
    code=JSON.parse(init.body).template.components[0].parameters[0].text;
    return Response.json({messages:[{id:"simulated"}]});
  };
  const q=(sql,...args)=>pool.query(sql,args);
  const call=async(path,token,body,expected=200)=>{
    const r=await real("http://127.0.0.1:"+server.address().port+path,{method:body?"POST":"GET",
      headers:{"content-type":"application/json",...(token?{authorization:"Bearer "+token}:{})},body:body?JSON.stringify(body):undefined});
    const data=await r.json();assert.equal(r.status,expected,path+" "+JSON.stringify(data));return data;
  };
  const queue="/api/config/deletion-requests";
  const ids={};
  for(const role of ["super_admin","admin","student","other"]){
    const id=randomUUID(),email=id+"@example.test";
    await q("INSERT INTO auth_users(id,email,password) VALUES($1,$2,'test')",id,email);
    await q("INSERT INTO user_roles(user_id,role) VALUES($1,$2)",id,role==="other"?"student":role);
    ids[role]={id,email,token:signUser({id,email,role})};
  }
  const boss=ids.super_admin.token,staff=ids.admin.token;
  await call(queue,staff,null,403);
  const add=(id,table,data)=>q("INSERT INTO app_records(id,table_name,data) VALUES($1,$2,$3)",id,table,{id,...data});
  await q("INSERT INTO app_storage VALUES('unrelated/file','kept')");
  for(const [index,person] of [ids.student,ids.other].entries()){
    const uid=person.id,lead=randomUUID(),thread=randomUUID(),phone="91912345678"+index;
    const branch=(await q("INSERT INTO branches(name,code) VALUES($1,$2) RETURNING id",index?"Vizag":"Hyderabad",index?"VIZ":"HYD")).rows[0].id;
    await q("INSERT INTO auth_sessions(token,user_id,expires_at) VALUES ($1,$2,now()+interval '1 day'),($3,$2,now()+interval '1 day')",uid,uid,"tab"+uid);
    await q("INSERT INTO auth_refresh_tokens(id,token_hash,user_id,family_id,expires_at) VALUES($1,$1,$1,$1,now()+interval '1 day')",uid);
    await add("review-phone"+uid,"contact_reviews",{phone:"+"+phone});
    await add("review-email"+uid,"contact_reviews",{email:person.email.toUpperCase(),closed_at:new Date()});
    const unrelated=randomUUID();
    await add(unrelated,"contact_reviews",{email:"qa-other@example.test"});
    await add("p"+uid,"profiles",{user_id:uid,first_name:"QA",last_name:"Student",whatsapp_verified:true,whatsapp_number:phone});
    await add(lead,"student_leads",{user_id:uid,first_name:"Private",branch_id:branch});
    await q("UPDATE app_records SET branch_id=$1 WHERE id=$2",branch,lead);
    await add("setup"+uid,"document_checklists",{student_ids:[uid,lead],is_active:true});
    await add(thread,"case_conversations",{student_user_id:uid,lead_id:lead});
    await add(randomUUID(),"case_messages",{conversation_id:thread,body:"Private"});
    await add(randomUUID(),"documents",{user_id:uid,file_path:uid+"/pdf"});
    await add(randomUUID(),"document_versions",{user_id:uid,file_path:"old/"+uid});
    await q("INSERT INTO app_storage(path,data_url) VALUES($1,'x'),($2,'y')",uid+"/pdf","old/"+uid);
    for(const table of ["whatsapp_verifications","notifications","user_favorites","device_tokens"])await add(randomUUID(),table,{user_id:uid});
    await add(randomUUID(),"university_shortlists",{student_id:lead});
    for(const status of ["submitted_to_university","in_progress"])await add(randomUUID(),"applications",{user_id:uid,status,university_name:"Example",intake_term:"Fall 2027",created_at:"2026-12-20",notes:"Private"});
    await q("INSERT INTO student_payments(student_id,amount,notes) VALUES($1,200,'Private')",uid);
    if(!index){
      await call("/__auth",uid,{action:"request_erasure"},403);
      await call("/__auth",uid,{action:"request_erasure",confirm:"DELETE",userId:ids.admin.id},202);
    }else{
      const {challenge}=await call("/__auth",null,{action:"erasure_code",phone});
      assert.ok(code);
      const confirm={action:"erasure_confirm",challenge,phone,code};
      await call("/__auth",null,{...confirm,code:"000000"},400);
      await call("/__auth",null,confirm,202);
      await call("/__auth",null,confirm,400);
    }
    await assert.rejects(checkDelivery(phone,pool),/suppressed/);
    await assert.rejects(checkDelivery(person.email,pool),/suppressed/);
    for(const table of ["auth_sessions","auth_refresh_tokens","erasure_codes"])assert.equal((await q("SELECT 1 FROM "+table+" WHERE user_id=$1",uid)).rowCount,0);
    assert.equal((await q("INSERT INTO notifications(user_id) VALUES ($1)",uid)).rowCount,0);
    await assert.rejects(q("UPDATE user_roles SET is_active=true WHERE user_id=$1",uid),/pending student deletion/);
    const list=await call(queue,boss);
    assert.equal(list[0].name,'QA Student');
    assert.equal(list[0].email,person.email);
    assert.equal(list.length,1);
    const [{id,due_at,requested_at}]=list;
    assert.equal(Date.parse(due_at)-Date.parse(requested_at),30*86400000);
    await q("UPDATE student_erasure SET due_at=now()-interval '1 hour' WHERE id=$1",id);
    assert.equal((await call(queue,boss))[0].overdue,true);
    const approve=queue+"/"+id+"/approve";
    await call(approve,staff,{confirm:"DELETE"},403);
    assert.equal(emails.length,index);
    assert.equal((await call(approve,boss,{confirm:"DELETE"})).confirmed,true);
    assert.equal(emails[index],person.email);
    await call(approve,boss,{confirm:"DELETE"},409);
    assert.deepEqual((await q("SELECT id FROM app_records WHERE table_name='contact_reviews' AND (id LIKE $1 OR id=$2)","%"+uid,unrelated)).rows,[{id:unrelated}]);
    assert.equal(emails.length,index+1);
    await call("/api/case/lead/"+lead,boss,null,404);
    assert.equal((await q("SELECT 1 FROM auth_users WHERE id=$1",uid)).rowCount,0);
    const setup=(await q("SELECT data FROM app_records WHERE id=$1","setup"+uid)).rows[0].data;
    assert.deepEqual(setup.student_ids,[]);
    assert.equal(setup.is_active,false);
    await q("DELETE FROM app_records WHERE id=$1","setup"+uid);
    assert.equal((await q("SELECT 1 FROM app_records WHERE data::text LIKE '%'||$1||'%' OR data::text LIKE '%'||$2||'%' OR data::text LIKE '%'||$3||'%'",uid,lead,thread)).rowCount,0);
    assert.deepEqual((await q("SELECT path FROM app_storage")).rows,[{path:"unrelated/file"}]);
    assert.equal((await q("SELECT 1 FROM student_erasure WHERE id=$1 AND user_id IS NULL AND approved_by=$2",id,ids.super_admin.id)).rowCount,1);
    assert.equal((await q("SELECT 1 FROM retained_applications WHERE university='Example' AND status='submitted_to_university'")).rowCount,index+1);
    assert.equal((await q("SELECT 1 FROM student_payments WHERE notes=$1 AND student_id IS NULL","Deleted student #"+id)).rowCount,1);
  }
 }finally{
  globalThis.fetch=real;server?.close();
  await Promise.all([pool.end(),getPool().end()]);
  await admin.query("DROP SCHEMA "+schema+" CASCADE");await admin.end();
 }
});
