import test from "node:test";
import assert from "node:assert/strict";
import {generalAdvice} from "../server/lib/studyAdvice.mjs";
test("general help remains available without articles or model connectivity",()=>{
  assert.match(generalAdvice("Process for Germany applications?").reply,/uni-assist/);
  assert.match(generalAdvice("cost breakdown?").reply,/rent/);
  assert.match(generalAdvice("visa process?").reply,/counselor will confirm/);
  assert.equal(generalAdvice("Is my visa approved?"),null);
  assert.equal(generalAdvice("Fly Masters refund policy?"),null);
});
