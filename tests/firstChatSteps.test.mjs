// The student's first chat: academic questions, then the required WhatsApp number.

import test from "node:test";
import assert from "node:assert/strict";
import { ACADEMIC_STEPS, getActiveSteps, buildChatContext } from "../src/portals/student/lib/chatContext.ts";
import { validateChatStep } from "../src/portals/student/lib/chatValidation.ts";

const keys = (steps) => steps.map((s) => s.key);

test("a brand-new student is asked academic questions and WhatsApp without a second branch choice", () => {
  const steps = getActiveSteps({});
  assert.deepEqual(keys(steps), ["country", "qualification", "streamOrProgram", "academicScore", "budget", "whatsapp"]);
  assert.ok(steps.at(-1).finalReply, "the last question should hand over to the university results");
});

test("a returning student who already answered is not asked again", () => {
  const ctx = buildChatContext({ email: "a@x.test" }, {
    full_name: "A B", phone: "9876543210", whatsapp_number: "9876543210", branch_choice: "skipped",
    interested_countries: ["UK"], highest_qualification: "BTech", degree_level: "Masters", course_preferences: "Nursing", bachelors_score: "80%", study_budget: "20 lakhs",
  });
  assert.deepEqual(keys(getActiveSteps(ctx)), []);
});

test("someone who answered the academic questions is asked only for WhatsApp", () => {
  const ctx = buildChatContext({ email: "a@x.test" }, {
    interested_countries: ["UK"], highest_qualification: "BTech", degree_level: "Masters", course_preferences: "Nursing", bachelors_score: "80%", study_budget: "20 lakhs",
  });
  assert.deepEqual(keys(getActiveSteps(ctx)), ["whatsapp"]);
});

test("budget leads directly to WhatsApp without inviting a branch change", () => {
  assert.equal(ACADEMIC_STEPS.some(step=>step.key==='branch'),false);
  const reply=ACADEMIC_STEPS.find(step=>step.key==='budget').reply("20 lakhs");
  assert.match(reply,/WhatsApp/);
  assert.doesNotMatch(reply,/branch/i);
});

test("the WhatsApp number is required and must be a real 10-digit mobile number", () => {
  assert.equal(validateChatStep("whatsapp", "").valid, false);
  assert.equal(validateChatStep("whatsapp", "abc").valid, false);
  assert.equal(validateChatStep("whatsapp", "12345").valid, false);
  assert.equal(validateChatStep("whatsapp", "5876543210").valid, false, "Indian mobiles start with 6-9");
  const ok = validateChatStep("whatsapp", "+91 98765 43210");
  assert.equal(ok.valid, true);
  assert.equal(ok.normalized, "9876543210");
});
