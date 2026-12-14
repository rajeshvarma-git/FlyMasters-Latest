import test from "node:test";
import assert from "node:assert/strict";
import { adminNotificationTarget } from "../src/portals/admin/lib/notificationLink";

test("admin and branch head links use one portal prefix and preserve the selected case", () => {
  for (const path of ["/students/abc", "/leads/123", "/students?view=assign"]) {
    assert.equal(adminNotificationTarget("/admin" + path), path);
    assert.equal(adminNotificationTarget(path), path);
  }
  for (const url of [undefined, "/admin/admin/leads", "//example.test", "/counselor/leads", "/telecaller/queue", "https://example.test"]) {
    assert.equal(adminNotificationTarget(url), "");
  }
});
