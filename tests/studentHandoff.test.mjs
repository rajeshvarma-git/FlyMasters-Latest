import test from "node:test";
import assert from "node:assert/strict";
import { callerDetails, saveCallerDetails } from "../server/lib/callerDetails.mjs";
import { studentForTargeting, documentAppliesToStudent } from "../server/lib/documentTargeting.mjs";
import { buildChatContext } from "../src/portals/student/lib/chatContext.ts";
import { pool } from "../server/lib/db.mjs";

const details = { phone: "+91 9876543210", preferred_countries: [" UK ", "Canada", "UK"], field_of_interest: " Computing " };
test("BTech graduate seeking Masters receives the correct checklist", () => {
  const target = studentForTargeting({qualification_level:"Bachelors",preferences:{target_degree:"Masters"}});
  assert.equal(documentAppliesToStudent({degree_types:["Masters"]}, target), true);
  assert.equal(documentAppliesToStudent({degree_types:["Bachelors"]}, target), false);
  const legacy = studentForTargeting({qualification_level:"Bachelors", preferences:{degree_level:"Masters"}});
  assert.equal(documentAppliesToStudent({degree_types:["Masters"]}, legacy), false);
  assert.equal(documentAppliesToStudent({degree_types:["All"]}, legacy), true);
});
test("profile context never uses planned degree or residence as past study or destination", () => {
  const ctx = buildChatContext({}, {degree_level:"Masters", country:"India", bachelors_degree:"BTech"});
  assert.equal(ctx.qualification,"Bachelor's");
  assert.equal(ctx.country,undefined);
  assert.equal(ctx.streamOrProgram,undefined);
});
test("caller details reject assignment, verification and conversion changes", () => {
  for (const key of ["assigned_counselor_id","lead_status","user_id","whatsapp_verified","branch_id","preferences"]) {
    assert.throws(() => callerDetails({...details,[key]:"changed"}), {status:400});
  }
  assert.throws(() => callerDetails({...details,phone:"bad"}), {status:400});
  assert.deepEqual(callerDetails(details).preferred_countries,["UK","Canada"]);
});
const owned = {id:"l", user_id:"u", branch_id:"b", assigned_telecaller_id:"c"};
function simulate(t, changes={}, fail=false) {
  const writes = [], calls = [];
  t.mock.method(pool,"connect",async () => ({
    async query(sql,params) {
      calls.push(sql.trim().split(/\s+/)[0]);
      if (sql.includes("FROM auth_users") || sql.includes("fm_mobile")) return {rows:[],rowCount:0};
      if (sql.includes("FOR UPDATE")) return {rows:[
        {table_name:"student_leads",id:"l",branch_id:"b",data:{...owned,preferences:{target_degree:"Masters"},...changes}},
        {table_name:"profiles",id:"p",data:{}},
      ]};
      if (sql.startsWith("UPDATE app_records")) writes.push(JSON.parse(params[1]));
      if (fail && sql.startsWith("UPDATE student_leads")) throw new Error("mirror unavailable");
    }, release() {calls.push("release");}
  }));
  return {writes,calls};
}
test("reassignment during edit prevents stale writes",async t=>{
  const {writes}=simulate(t,{assigned_telecaller_id:"other"});
  await assert.rejects(saveCallerDetails(owned,details),{status:409});
  assert.equal(writes.length,0);
});
test("caller edits preserve intent and do not change verified identity",async t=>{
  const {writes,calls}=simulate(t);
  await saveCallerDetails(owned,details);
  assert.equal(writes[0].preferences.target_degree,"Masters");
  assert.equal(writes[1].course_preferences,"Computing");
  assert.deepEqual(writes[1].interested_countries,["UK","Canada"]);
  assert.equal(writes[1].whatsapp_number,undefined);
  assert.deepEqual(calls.slice(-2),["COMMIT","release"]);
});
test("a failed legacy mirror rolls back both updates",async t=>{
  const {calls}=simulate(t,{},true);
  await assert.rejects(saveCallerDetails(owned,details),/mirror unavailable/);
  assert.deepEqual(calls.slice(-2),["ROLLBACK","release"]);
});

test("a submitted referral is distinct from a verified partner and a failed lookup", async () => {
  const { withReferral } = await import("../server/routes/core.mjs");
  const lead = { id:"L", referral_code_submitted:"TEST", referred_by_name:"Stale" };
  assert.equal(withReferral(lead, null).referral_status, "unavailable");
  const pending = withReferral(lead, new Map());
  assert.equal(pending.referred_by_name, undefined);
  assert.equal(pending.referral_code_submitted, "TEST");
  const confirmed = withReferral(lead, new Map([["L", { referred_by_partner_id:"P", name:"Agency", type:"agent", referral_code_entered:"TEST" }]]));
  assert.equal(confirmed.referred_by_name, "Agency");
  assert.equal(confirmed.referred_by_partner_id, "P");
});
