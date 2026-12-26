// Step 9 follow-ups: the same kind of rule, applied to leave, branches and setup.
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {leaveDates} from "../server/lib/leaveDates.mjs";
process.env.HR_ENABLED="true"; process.env.COUNSELOR_HR_ENABLED="true";
const {pool}=await import("../server/lib/db.mjs");
const core=(await import("../server/routes/core.mjs")).default;
const counselor=(await import("../server/routes/counselor.mjs")).default;
const layer=(router,path,method)=>router.stack.find(l=>l.route?.path===path && l.route.methods[method]);
const reply=()=>({code:200,status(c){this.code=c;return this},json(b){this.body=b;return this}});
const everywhere={allBranches:true,branchIds:[]};

test("leave dates are real, in order, and the days are counted by the server",()=>{
  assert.deepEqual(leaveDates({start_date:"2026-12-30",end_date:"2027-01-02",total_days:99}),{start:"2026-12-30",end:"2027-01-02",days:4});
  assert.equal(leaveDates({start_date:"2026-12-30"}).days,1);
  for(const [start_date,end_date] of [["2026-12-30","2026-12-29"],["2026-02-31","2026-03-02"],["","2026-01-01"],["soon","later"]])
    assert.equal(leaveDates({start_date,end_date}),null,start_date+" to "+end_date);
});
test("a decided leave request cannot be decided again or put back to pending",async t=>{
  const handle=layer(core,"/api/leave/:id","patch").route.stack.at(-1).handle, seen=[];
  t.mock.method(pool,"query",async(sql,args)=>{seen.push(String(sql));return {rows:[],rowCount:0}});
  const pending=reply(); await handle({user:{id:"QA",role:"super_admin"},scope:everywhere,params:{id:"1"},body:{status:"pending"}},pending);
  assert.equal(pending.code,400);
  const again=reply(); await handle({user:{id:"QA",role:"super_admin"},scope:everywhere,params:{id:"1"},body:{status:"approved"}},again);
  assert.equal(again.code,409);
  assert.match(seen.find(sql=>sql.startsWith("UPDATE counselor_leave_requests")),/status = 'pending'/);
});
test("only a Super Admin creates a branch, even when Admins can see every branch",async t=>{
  const handle=layer(core,"/api/branches","post").route.stack.at(-1).handle;
  const query=t.mock.method(pool,"query",async()=>({rows:[],rowCount:0}));
  for(const role of ["admin","branch_head"]){
    const res=reply(); await handle({user:{id:"QA",role},scope:everywhere,body:{name:"QA"}},res);
    assert.equal(res.code,403,role);
  }
  assert.equal(query.mock.callCount(),0);
  const res=reply(); await handle({user:{id:"QA",role:"super_admin"},scope:everywhere,body:{}},res);
  assert.equal(res.code,400,"a Super Admin passes the role check");
});
test("company document types cannot be written through the counselor address",()=>{
  assert.equal(layer(counselor,"/api/counselor/checklists","post"),undefined);
  assert.equal(layer(counselor,"/api/counselor/checklists/:id","patch"),undefined);
  assert.ok(layer(counselor,"/api/counselor/checklists","get"));
});
test("restoring access asks first, and the Branches screen matches the server rule",()=>{
  const users=readFileSync(new URL("../src/portals/admin/admin/Users.tsx",import.meta.url),"utf8");
  const restore=users.slice(users.indexOf("const restore = async"));
  // The question is the shared dialog now. It must be waited for, and come before the request.
  const asked=restore.indexOf("await askConfirm(");
  assert.ok(asked>=0&&asked<restore.indexOf("/restore`"));
  const branches=readFileSync(new URL("../src/portals/admin/admin/Branches.tsx",import.meta.url),"utf8");
  assert.doesNotMatch(branches,/stay as they are/);
  assert.match(branches,/canManage = user\?\.role === "super_admin"/);
});
