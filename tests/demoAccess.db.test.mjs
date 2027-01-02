import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "../scripts/k6/fixture.mjs";

test("the demo opens without a password and can reach nothing real", { skip: !process.env.TEST_DATABASE_URL }, () => fixture(async ({ teams, call, pool }) => {
  const { cleanContacts, maySave, closeDemo } = await import("../server/lib/demoAccess.mjs");
  const { checkDelivery } = await import("../server/lib/erasure.mjs");
  const [team] = teams;
  const send = async (token, path, method = "GET", body) => { const r = await call(token, path, method, body); let data = {}; try { data = JSON.parse(r.text || "{}"); } catch { /* text */ } return { status: r.status, text: r.text, ...data }; };
  const boss = team.tokens.super_admin;

  // Off until the Super Admin makes a link.
  assert.equal((await send("", "/api/demo/open", "POST", { key: "x" })).status, 403);
  assert.equal((await send("", "/api/demo/open", "POST", { key: "" })).status, 403);
  for (const role of ["admin", "branch_head", "counselor", "telecaller", "student"]) assert.ok([401, 403].includes((await send(team.tokens[role], "/api/super/demo", "POST", { on: true, days: 7 })).status), role);
  assert.equal((await send(boss, "/api/super/demo", "POST", { on: true, days: 365 })).status, 400);
  const made = await send(boss, "/api/super/demo", "POST", { on: true, days: 7 });
  assert.equal(made.status, 200, made.text);
  assert.equal((await pool.query("SELECT 1 FROM app_records WHERE data::text LIKE $1", [`%${made.key}%`])).rowCount, 0, "the key itself is not kept");
  assert.equal((await send(boss, "/api/super/demo")).key, undefined, "and is shown once");

  const people = (await send("", "/api/demo/open", "POST", { key: made.key })).people;
  assert.ok(people.every((row) => ["student", "telecaller", "counselor", "branch_head"].includes(row.role)), "no Admin and no Super Admin");
  const enter = async (person, key = made.key) => send("", "/api/demo/enter", "POST", { key, person });
  assert.equal((await enter("super_admin")).status, 403);
  assert.equal((await enter("student", "wrong")).status, 403);
  const token = {};
  for (const person of people) { const got = await enter(person.key); assert.equal(got.status, 200, got.text); token[person.key] = got.token || got.session.access_token; }

  // Work is there, and only made-up people.
  const real = [team.lead, team.studentLead, "HYDCaller", "HYDScholar", "VZGCaller"];
  const leads = (await send(token.telecaller, "/api/telecaller/state")).leads;
  assert.ok(leads.length >= 7);
  assert.ok((await send(token.counselor, "/api/counselor/state")).status === 200);
  for (const [who, path] of [["telecaller", "/api/telecaller/state"], ["counselor", "/api/counselor/state"], ["branch_head", "/api/state"], ["branch_head", "/api/dashboard/urgent"], ["branch_head", "/api/super/transfer-requests?status=all"]]) {
    const { text, status } = await send(token[who], path);
    assert.equal(status, 200, path);
    for (const word of real) assert.equal(text.includes(word), false, `${path} shows ${word}`);
  }
  { const r = await send(token.student, "/api/case/me/helper"); assert.equal(r.status, 200, r.text); }
  assert.equal((await send(token.lead, "/api/case/me/helper")).name, "Tara");
  assert.equal((await send(token.student, "/__local_db?table=demo_access")).text.includes("hash"), false);

  // A call can be saved. A typed phone number never stays a real one.
  const arjun = leads.find((row) => row.first_name === "Arjun").id;
  assert.equal((await send(token.telecaller, `/api/telecaller/leads/${arjun}/note`, "POST", { text: "QA demo note" })).status, 200);
  assert.equal((await send(token.telecaller, `/api/telecaller/leads/${arjun}/details`, "PATCH", { phone: "9876543210", preferred_countries: ["USA"] })).status, 200);
  const saved = (await pool.query("SELECT data FROM app_records WHERE id=$1", [arjun])).rows[0].data;
  assert.match(saved.phone, /^\+?999/);
  assert.deepEqual(cleanContacts({ rows: [{ Phone: "98765 43210", email: "real@gmail.com", note: "98765 43210 is fine" }] }).rows[0].note, "98765 43210 is fine");
  assert.doesNotMatch(JSON.stringify(cleanContacts({ a: [{ whatsapp_number: "+91 98765-43210", email: "real@gmail.com" }] })), /43210|gmail/);
  await assert.rejects(checkDelivery(saved.phone, pool), /Demo/);

  // Everything that reaches outside is switched off.
  for (const [who, method, path] of [["branch_head", "POST", "/api/users"], ["branch_head", "PUT", `/api/users/${team.counselor}/password`], ["branch_head", "POST", "/api/knowledge"], ["branch_head", "POST", `/api/leads/${arjun}/branch`],
    ["branch_head", "PATCH", `/api/branches/${team.branch}`], ["branch_head", "POST", "/api/comms/send"], ["telecaller", "POST", "/api/telecaller/whatsapp/messages"], ["telecaller", "POST", "/api/whatsapp/messages"], ["counselor", "POST", "/api/auth/signout-everywhere"],
    ["student", "POST", "/api/case/me/branch-request"], ["student", "POST", "/api/whatsapp/send-otp"], ["student", "POST", "/__auth"], ["branch_head", "POST", "/api/super/transfer-requests/x/decide"]])
    assert.equal((await send(token[who], path, method, { action: "password" })).status, 403, path);
  for (const path of ["/api/telecaller/whatsapp/messages", "/api/telecaller/leads/../../users"]) assert.equal(maySave(path), path.includes("leads"), path);
  assert.equal((await send(token.telecaller, `/api/telecaller/leads/${team.lead}/note`, "POST", { text: "x" })).status, 403, "a real lead stays closed");

  // Nothing it does lands in a real branch: no lead, no move, no notice.
  const outside = async () => (await pool.query("SELECT count(*)::int AS n FROM app_records WHERE branch_id=$1 OR data::text LIKE $2", [team.branch, `%${team.telecaller}%`])).rows[0].n;
  const before = await outside();
  await send(token.branch_head, "/api/leads", "POST", { first_name: "QA", last_name: "Out", phone: "9876500001", branch_id: team.branch, assigned_telecaller_id: team.telecaller });
  await send(token.branch_head, `/api/leads/${arjun}`, "PATCH", { branch_id: team.branch, assigned_telecaller_id: team.telecaller });
  await send(token.branch_head, "/api/leads/bulk-assign-telecaller", "POST", { leadIds: [arjun], telecallerId: team.telecaller });
  assert.equal((await send(token.telecaller, "/api/transfers", "POST", { leadId: arjun, toId: team.telecaller, reason: "Other", note: "QA demo reason" })).status >= 400, true);
  assert.equal(await outside(), before);
  assert.equal((await send(`x ${token.telecaller}`, "/api/users", "POST", {})).status >= 400, true);

  // Real people are not touched by the gate.
  assert.equal((await send(team.tokens.telecaller, `/api/telecaller/leads/${team.lead}/note`, "POST", { text: "real note" })).status, 200);

  // A new link stops the old one and starts the data again. Closing ends it at once.
  const again = await send(boss, "/api/super/demo", "POST", { on: true, days: 1 });
  assert.equal((await enter("telecaller")).status, 403);
  assert.equal((await send(token.student, "/api/case/me/helper")).status, 401);
  assert.equal((await pool.query("SELECT 1 FROM app_records WHERE table_name='student_leads' AND data->>'last_note'='QA demo note'")).rowCount, 0);
  const late = (await enter("telecaller", again.key)).token;
  await pool.query("UPDATE app_records SET data=data||'{\"expires_at\":\"2020-01-01\"}' WHERE table_name='demo_access'");
  assert.equal((await enter("telecaller", again.key)).status, 403);
  await closeDemo();
  assert.ok([401, 403].includes((await send(late, "/api/telecaller/state")).status));
  assert.equal((await pool.query("SELECT 1 FROM app_records WHERE id=$1", [team.lead])).rowCount, 1);
  assert.equal((await pool.query("SELECT 1 FROM app_records l JOIN branches b ON b.id=l.branch_id WHERE b.code='QADEMO'")).rowCount, 0, "closing takes the made-up people out of the totals");
}));
