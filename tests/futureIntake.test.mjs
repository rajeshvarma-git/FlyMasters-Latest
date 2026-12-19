import test from "node:test";
import assert from "node:assert/strict";
import { futureIntake } from "../src/shared/intakeMonth.mjs";
test("only future intake months or Not decided are accepted",()=>{
  const now=new Date("2026-12-19T12:00Z");
  for(const text of ["Jan 2026","December 2026","2027","2027-13","foo 2027"]) assert.equal(futureIntake(text,now),false);
  for(const text of ["Jan 2027","2027-01","Not decided"]) assert.equal(futureIntake(text,now),true);
  assert.equal(futureIntake("Jan 2027",new Date("2026-12-31T18:30Z")),false);
});
