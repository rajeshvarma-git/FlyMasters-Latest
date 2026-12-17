import test from "node:test";
import assert from "node:assert/strict";
import { leadSourceLabel } from "../src/portals/admin/lib/utils.ts";

test("linking a student account preserves the original lead source", () => {
  for (const user_id of [undefined, "linked"]) {
    for (const [lead_source, label] of Object.entries({
      student_site: "Self sign-up", student_chat: "Self sign-up",
      telecaller_manual: "Created by telecaller", admin_created: "Created by admin",
      whatsapp: "WhatsApp", manual: "manual",
    })) assert.equal(leadSourceLabel({ user_id, lead_source }), label);
    assert.equal(leadSourceLabel({ user_id }), "Unknown source");
  }
});
