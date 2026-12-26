import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("no route replaces every record at once", () => {
  const read = path => readFileSync(new URL("../server/student/" + path, import.meta.url), "utf8");
  assert.doesNotMatch(read("httpApi.ts"), /"\/__local_db" && req\.method === "PUT"/);
  assert.doesNotMatch(read("postgres.ts"), /DELETE FROM (auth_users|app_records)"/);
});
