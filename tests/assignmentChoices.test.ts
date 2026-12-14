import { test } from "node:test";
import assert from "node:assert/strict";
import { caseById, counselorChoices } from "../src/portals/admin/lib/assignmentChoices";
import { telecallerChoices } from "../src/portals/admin/lib/telecallerChoices";
import { leadNeedsAssignment } from "../src/portals/admin/lib/utils";
import type { Lead, Counselor, Telecaller } from "../src/portals/admin/lib/types";

test("the same login appears in both assignment steps despite a different counselor profile ID", () => {
  const open = { id: "case", assigned_telecaller_id: "login", branch_id: "A", entity_type: "lead" };
  const staff = { id: "profile", auth_user_id: "login", branch_ids: ["A"], is_active: true } as Counselor;
  const caller = { ...staff, id: "login", can_telecall: true } as Telecaller;
  assert.deepEqual(telecallerChoices([caller], open), [caller]);
  const waiting = { ...open, entity_type: "student", lead_status: "converted" };
  assert.equal(leadNeedsAssignment(waiting), true);
  const choices = counselorChoices([staff, { ...staff, id: "absent", suspended: true },
    { ...staff, id: "elsewhere", branch_ids: ["B"] }], waiting.branch_id);
  assert.deepEqual(choices, [staff]);
  assert.equal(leadNeedsAssignment({ ...waiting, assigned_counselor_id: staff.auth_user_id }), false);
});

test("case links prefer the exact lead and refuse ambiguous account IDs", () => {
  const rows = [{ id: "one", user_id: "student" }, { id: "two", user_id: "student" }] as Lead[];
  assert.equal(caseById(rows, "student"), null);
  assert.equal(caseById(rows.slice(0, 1), "student"), rows[0]);
  assert.equal(caseById([...rows, { id: "student" } as Lead], "student")?.id, "student");
});
