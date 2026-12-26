import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {fixture} from '../scripts/k6/fixture.mjs';

process.env.STUDENT_WHATSAPP_RESET='true';
test('recovery token lifecycle and subsequent login in both branches',async()=>fixture(async({teams,call,pool})=>{
 const {requestMobileReset,resetPasswordWithToken,signInUser}=await import('../server/student/studentAuth.ts');
 const digest=value=>createHash('sha256').update(value).digest('hex');
 for(const team of teams)for(const role of ['student','admin','counselor','telecaller']){
   const id=team[role],email=id+'@example.test',password='Qa!7'+randomUUID();
   const token=randomUUID(),expired=randomUUID();
   assert.equal((await resetPasswordWithToken(randomUUID(),password)).status,400);
   await pool.query("INSERT INTO auth_password_resets(token_hash,user_id,expires_at) VALUES($1,$2,now()-interval '1 minute'),($3,$2,now()+interval '5 minutes')",[digest(expired),id,digest(token)]);
   assert.equal((await resetPasswordWithToken(expired,password)).status,400);
   assert.ok((await resetPasswordWithToken(token,password)).ok);
   assert.equal((await resetPasswordWithToken(token,password)).status,400);
   if(role==='student'){
     assert.ok((await signInUser(email,password)).session);
     const phone='91900000000'+(teams.indexOf(team)+1);
     await pool.query('UPDATE auth_users SET normalized_phone=$1 WHERE id=$2',['+'+phone,id]);
     const issue=async()=>{
       let code;
       const {challengeId}=await requestMobileReset(phone,async(_,value)=>{code=value});
       assert.ok(code);
       return 'mobile:'+phone+':'+challengeId+':'+code;
     };
     const next='Qa!9'+randomUUID();
     const confirm=value=>resetPasswordWithToken(value,next,'+'+phone);
     const old=await issue();
     await pool.query("UPDATE auth_password_resets SET expires_at=now()-interval '1 second' WHERE token_hash=$1",[digest(old)]);
     assert.equal((await confirm(old)).status,400);
     const current=await issue();
     assert.equal((await confirm(current.slice(0,-6)+'000000')).status,400);
     assert.ok((await confirm(current)).ok);
     assert.equal((await confirm(current)).status,400);
     assert.ok((await signInUser(email,next)).session);
   }
   else {
    const res=await call('', '/api/auth/signin','POST',{email,password});
    assert.equal(res.status,200,role);
    assert.ok(JSON.parse(res.text).token);
   }
 }
}));
