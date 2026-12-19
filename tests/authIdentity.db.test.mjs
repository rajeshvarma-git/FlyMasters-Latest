import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import {readFileSync} from "node:fs";
import {normalizePhone,validEmail,normalizeEmail} from "../src/shared/identity.mjs";
import {allowedAttempt} from "../server/lib/authAttempts.mjs";
import {personMatch} from "../server/lib/personMatch.mjs";

test("identity canonicalization rejects malformed values",()=>{
  for(const phone of ["9876543210","09876543210","+91 98765 43210"]) assert.equal(normalizePhone(phone),"+919876543210");
  for(const bad of ["hello","123","9abc123","98765432100","+91123"]) assert.equal(normalizePhone(bad),null);
  assert.equal(normalizeEmail(" QA@Example.TEST "),"qa@example.test");
  for(const bad of ["a@b","x@","a @b.in","a..b@example.in","x".repeat(255)+"@test.in"]) assert.equal(validEmail(bad),false);
});

test("Hyderabad and Vizag share one identity namespace and attempt limits",{skip:!process.env.TEST_DATABASE_URL},async()=>{
  const db=new pg.Client({connectionString:process.env.TEST_DATABASE_URL});
  await db.connect();
  try {
    await db.query(`BEGIN; CREATE SCHEMA identity_test; SET LOCAL search_path=identity_test;
      CREATE TABLE auth_users(id text primary key,email text unique,user_metadata jsonb);
      CREATE TABLE app_records(id text,table_name text,branch_id text,data jsonb);
      CREATE TABLE partners(user_id text,phone text);
      INSERT INTO auth_users VALUES ('a','a@example.test','{"phone":"9876543210"}'),('b','b@example.test','{"phone":"09876543210"}');`);
    for (const name of ["017_account_identity","018_auth_attempts"])
      await db.query(readFileSync(new URL("../server/migrations/"+name+".sql",import.meta.url),"utf8"));
    assert.equal((await db.query("SELECT * FROM account_identity_conflicts")).rowCount,2);
    for(const branch of ["Hyderabad","Vizag"]){
      const email=branch.toLowerCase()+"@example.test";
      await db.query("INSERT INTO app_records VALUES ($1,'student_leads',$1,$2)",[branch,{email,phone:"09876543210"}]);
      assert.equal((await personMatch(db,{email})).branch_id,branch);
      await db.query("INSERT INTO auth_users(id,email) VALUES ($1,$2)",[branch,email]);
      for(let i=1;i<=9;i++) assert.equal(await allowedAttempt(db,"signin",email),i<=8);
    }
    assert.ok(await personMatch(db,{phone:"+919876543210"}));
    await db.query("UPDATE auth_users SET normalized_phone='+919000000001' WHERE id='Hyderabad'");
    for(const change of ["normalized_phone='+919000000001'","email=' HYDERABAD@example.test '","normalized_phone='+919876543210'"]){
      await db.query("SAVEPOINT conflict");
      await assert.rejects(db.query("UPDATE auth_users SET "+change+" WHERE id='Vizag'"),{code:"23505"});
      await db.query("ROLLBACK TO conflict");
    }
  } finally { await db.query("ROLLBACK"); await db.end(); }
});
