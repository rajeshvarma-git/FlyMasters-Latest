import {test} from "node:test";
import assert from "node:assert/strict";
import {annualBudget} from "../src/shared/annualBudget.ts";

test("annual budget preserves units without guessing a currency for old numeric answers",()=>{
  for(const value of [25, "25", " 25.00 ", null, undefined,""]) assert.equal(annualBudget(value),"Not provided");
  for(const value of ["INR 25 lakh","25 lakhs","₹15,00,000","$25,000","30,000 GBP"]) assert.equal(annualBudget(value),value);
});
