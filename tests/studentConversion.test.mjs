import test from "node:test";
import assert from "node:assert/strict";
import { convertOwnedLead } from "../server/lib/studentConversion.mjs";
import { conversionDetails } from "../src/shared/conversion.mjs";

const lead = { id:"11111111-1111-4111-8111-111111111111", assigned_telecaller_id:"caller",
  branch_id:"branch", preferences:{target_degree:"Masters"}, preferred_countries:["UK"], field_of_interest:"Business", whatsapp_number:"+44 7700 900123" };
function db(data) {
  const writes = [];
  return {writes, async query(sql, args) {
    if (sql.includes("FOR UPDATE")) return { rows:[{data,branch_id:data.branch_id}] };
    writes.push(args);
    return {rowCount:1};
  }};
}
test("conversion preserves the international number, records the caller and waits for assignment", async () => {
  const client = db(lead);
  const {updated} = await convertOwnedLead(client,lead);
  assert.equal(updated.phone,"+447700900123");
  assert.equal(updated.converted_by_telecaller_id,"caller");
  assert.equal(updated.assigned_counselor_id,null);
  assert.equal(updated.status,"unassigned");
  // Lead update, alert close, then lead notice close (HIST8).
  assert.equal(client.writes.length,4);
  assert.deepEqual(client.writes[2], [lead.id]);
  assert.deepEqual(client.writes[3], [lead.id, null]);
  const retry = db(updated);
  assert.equal((await convertOwnedLead(retry,lead)).already,true);
  assert.equal(retry.writes.length,0);
});
test("stale owner, branch and missing qualification block writes", async () => {
  for (const [change,status] of [[{branch_id:"other"},403],[{assigned_telecaller_id:"other"},403],
    [{field_of_interest:"Not sure"},400],[{preferred_countries:[" "]},400],[{whatsapp_number:"123"},400]]) {
    const client=db({...lead,...change});
    assert.equal((await convertOwnedLead(client,lead)).status,status);
    assert.equal(client.writes.length,0);
  }
  assert.deepEqual(conversionDetails({}).missing,["preferred countries","field of interest","phone number"]);
});

test("missing next degree blocks both ordinary and direct conversions without writes",async()=>{
  for(const directActor of [null,"super"]){
    const client=db({...lead,preferences:{}});
    const result=await convertOwnedLead(client,lead,{directActor});
    assert.match(result.error,/Next degree/);
    assert.equal(client.writes.length,0);
  }
});

test('BUG-09 unbranched conversion uses the sole staff membership and persists both mirrors',async()=>{
 const unassigned={...lead,branch_id:null};
 const client=db(unassigned);
 const query=client.query;
 client.query=async(sql,args)=>sql.includes('user_branches')?{rows:[{branch_id:'QA-HYD'}]}:query.call(client,sql,args);
 const result=await convertOwnedLead(client,unassigned);
 assert.equal(result.updated.branch_id,'QA-HYD');
 assert.equal(client.writes[0].at(-1),'QA-HYD');
 assert.equal(client.writes[1][2],'QA-HYD');
});
