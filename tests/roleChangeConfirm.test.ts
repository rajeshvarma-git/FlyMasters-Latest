// Step 9: changing a login role always asks first, naming the person, the old role and the new role.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { changeRoleWithConfirm, roleChangeQuestion } from "../src/portals/admin/lib/roleChangeConfirm";

const label = (role: string) => ({ counselor: "Counselor", telecaller: "Telecaller", branch_head: "Branch Head", accountant: "Accountant" }[role] || role);
const person = { name: "Asha Rao", role: "telecaller" };

function recorder(answer: boolean) {
  const asked: string[] = [], saved: string[] = [];
  return { asked, saved, ask: (question: string) => { asked.push(question); return answer; }, save: async (role: string) => { saved.push(role); } };
}

test("the question names the person, the old role and the new role", () => {
  const question = roleChangeQuestion(person.name, "telecaller", "counselor", label);
  for (const part of ["Asha Rao", "Telecaller", "Counselor"]) assert.ok(question.includes(part), part);
  assert.ok(question.indexOf("Telecaller") < question.indexOf("Counselor"), "old role comes before new role");
});

test("Cancel keeps the old role: nothing is saved", async () => {
  for (const role of ["counselor", "branch_head", "accountant"]) {
    const r = recorder(false);
    assert.equal(await changeRoleWithConfirm({ ...person, newRole: role, label, ask: r.ask, save: r.save }), false);
    assert.equal(r.asked.length, 1, "asked once");
    assert.deepEqual(r.saved, []);
  }
});

test("OK saves exactly the chosen role, after asking once", async () => {
  for (const role of ["counselor", "branch_head", "accountant"]) {
    const r = recorder(true);
    assert.equal(await changeRoleWithConfirm({ ...person, newRole: role, label, ask: r.ask, save: r.save }), true);
    assert.equal(r.asked.length, 1);
    assert.deepEqual(r.saved, [role]);
  }
});

test("choosing the role the person already has asks nothing and saves nothing", async () => {
  const r = recorder(true);
  assert.equal(await changeRoleWithConfirm({ ...person, newRole: "telecaller", label, ask: r.ask, save: r.save }), false);
  assert.deepEqual([r.asked.length, r.saved.length], [0, 0]);
});

test("Counselor to Telecaller keeps its extra warning inside the same single question", async () => {
  const r = recorder(false);
  await changeRoleWithConfirm({ name: "Ravi K", role: "counselor", newRole: "telecaller", label, ask: r.ask, save: r.save });
  assert.equal(r.asked.length, 1);
  assert.match(r.asked[0], /removes counselor access/);
  for (const part of ["Ravi K", "Counselor", "Telecaller"]) assert.ok(r.asked[0].includes(part), part);
});

test("the Users screen changes a role only through the confirmation", () => {
  const source = readFileSync(new URL("../src/portals/admin/admin/Users.tsx", import.meta.url), "utf8");
  const setRole = source.slice(source.indexOf("const setRole = async"), source.indexOf("/** Gives a suspended employee"));
  assert.match(setRole, /changeRoleWithConfirm\(/);
  assert.equal(source.split("/role`").length - 1, 1, "one place sends a role change");
  assert.ok(setRole.includes("/role`"), "and it is inside setRole");
});
