// Faults found in the full journey in two branches.
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {annualBudget} from "../src/shared/annualBudget.ts";
import {displayRole,describeEvent} from "../src/shared/timelineWords.ts";
import {leaveProblem,countDays} from "../src/shared/leaveWords.ts";
import {refusedPage,visibleGroups} from "../src/portals/admin/admin/adminMenu.ts";
import {validateStep,knownProfile} from "../server/routes/cases.mjs";
const read=path=>readFileSync(new URL("../src/"+path,import.meta.url),"utf8");

test("a budget typed without a currency is shown to staff, and says the currency is missing",()=>{
  assert.equal(annualBudget("20000"),"20000 (currency not given)");
  assert.equal(annualBudget("15,00,000"),"15,00,000 (currency not given)");
  assert.equal(annualBudget("20000 USD"),"20000 USD");
  assert.equal(annualBudget("25"),"Not provided");
});
test("the English test answer must name a test, a score or say there is none",()=>{
  for(const ok of ["IELTS 7","PTE","TOEFL iBT 95","7.5","Not taken","not yet","No","None","Not sure","Other: Cambridge C2","Duolingo 120","Medium of instruction","MOI letter","Planning to take IELTS"])
    assert.ok(validateStep("english_test",ok).value,ok);
  for(const bad of ["Computer Science","Hyderabad"]) assert.match(validateStep("english_test",bad).error,/^Enter /,bad);
});
test("the home city given at sign-up is not asked again",()=>{
  assert.equal(knownProfile({student_self_signup:true},{home_city:"Vizag"}).home_city,"Vizag");
  assert.equal(knownProfile({home_city:"Guntur"},{home_city:"Vizag"}).home_city,"Guntur");
});
test("an Admin is not offered pages that only a Super Admin can save",()=>{
  const see=role=>visibleGroups({role,hrLive:true,developer:false}).flatMap(g=>g.items.map(i=>i.to));
  for(const page of ["/checklist-builder","/statuses"]){
    assert.ok(!see("admin").includes(page)&&refusedPage("admin",page),page);
    assert.ok(see("super_admin").includes(page)&&!refusedPage("super_admin",page),page);
  }
});
test("history uses words, not codes",()=>{
  assert.deepEqual(["ai","system","student","counselor","super_admin"].map(displayRole),["AI advisor","Fly Masters","Student","Counselor","Super Admin"]);
  assert.equal(describeEvent({outcome:"connected",note:"Wants Canada"}),"Connected · Wants Canada");
  // The change line is plain words now, with the name of what changed.
  assert.equal(describeEvent({from:"warm",to:"hot",field:"lead_status"}),"Lead status: Warm → Hot");
});
test("leave that ends before it starts is explained; one day reads '1 day'",()=>{
  assert.equal(leaveProblem("2027-03-10","2027-03-08"),"The last day is before the first day. Check the dates.");
  assert.equal(leaveProblem("2027-03-10","2027-03-10"),"");
  assert.deepEqual([countDays(1),countDays(2),countDays(null)],["1 day","2 days","days not recorded"]);
  assert.match(read("portals/counselor/counselor/AccountPages.tsx"),/leaveProblem\(from,\s*to\)/);
  assert.match(read("portals/telecaller/screens/MyWork.tsx"),/leaveProblem\(/);
});
test("the call form keeps the lead's status after a call is saved",()=>{
  const form=read("portals/telecaller/components/CallForm.tsx");
  assert.match(form,/useState\(lead\.lead_status \|\| "warm"\)/);
  assert.match(form,/lead_status: result === "connected" \? interest : undefined/,"only a real conversation changes the interest");
});
test("the lead page buttons wrap, so the page never slides sideways on a phone",()=>{
  const page=read("portals/telecaller/screens/LeadWorkspace.tsx");
  assert.match(page,/<div className="flex w-full flex-wrap gap-2 sm:ml-auto sm:w-auto">\s*\{phone/);
});
