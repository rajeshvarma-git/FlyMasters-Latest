import {verifyPassword} from "./password";
import type {Pool} from "pg";

export async function storeLogin(db:Pool,email:string,password:string,env:NodeJS.ProcessEnv=process.env){
  const configured=env.STORE_REVIEW_EMAIL?.trim().toLowerCase();
  if(!configured || configured!==email.trim().toLowerCase() || env.STORE_REVIEW_ENABLED!=="1") return null;
  const hash=env.STORE_REVIEW_PASSWORD_HASH||"";
  const ok=/^scrypt:[a-f0-9]{32}:[a-f0-9]{128}$/.test(hash) && typeof password==="string" &&
    verifyPassword(password,hash) && !(await db.query("SELECT 1 FROM auth_users WHERE lower(email)=$1",[configured])).rowCount;
  await db.query("INSERT INTO audit_log(actor_role,action,entity,entity_id,detail) VALUES ('student',$1,'store_review','synthetic','{}')",
    [ok?"store.review.signin":"store.review.denied"]);
  return ok;
}

export async function requestErasure(db:Pool,userId:string){
  const client=await db.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))",["erasure:"+userId]);
    await client.query(`INSERT INTO audit_log(actor_id,actor_role,action,entity,entity_id,detail)
      SELECT $1,'student','student.erasure_requested','auth_users',$1,'{}'
      WHERE NOT EXISTS (SELECT 1 FROM audit_log WHERE entity_id=$1 AND action='student.erasure_requested')`,[userId]);
    await client.query("COMMIT");
  } catch(error) { await client.query("ROLLBACK"); throw error; }
  finally {client.release();}
}
