import test from "node:test";
import assert from "node:assert/strict";
import { releaseGate } from "../server/lib/releaseGate.mjs";
test("Phase 2 routes refuse requests before handlers, leaving attendance and leave available",()=>{
  const result=(path,body={})=>releaseGate({path,body,method:"POST"},{status:code=>({json:()=>code})},()=>200);
  for(const route of ["finance/payments","partner/commissions/1/invoice","salary","alerts/availability","outreach/config"])
    assert.equal(result("/api/"+route),403);
  assert.equal(result("/api/students/1/status",{visa_status:"pending"}),403);
  assert.equal(result("/api/students/1/status",{application_status:"enrolled"}),403);
  for(const path of ["/api/partners","/api/partners/1","/api/counselor/attendance","/api/counselor/leave","/api/hr/state"]) assert.equal(result(path),200);
});
