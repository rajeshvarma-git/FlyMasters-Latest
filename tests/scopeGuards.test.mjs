// ACCESS-03B follow-up: routes that act on a person or a lead by id respect the caller's branches.
// The real route handlers run; only the database is replaced. A refused request must write nothing.
process.env.DATABASE_URL = process.env.DATABASE_URL || "postgresql://nobody:nothing@127.0.0.1:1/none";

import test from "node:test";
import assert from "node:assert/strict";
import { branchInScope, allInScope, checkStaffInScope, checkLeadInScope } from "../server/lib/scopeGuards.mjs";
import core from "../server/routes/core.mjs";
import { pool } from "../server/lib/db.mjs";

const A = "aaaaaaaa-0000-0000-0000-000000000001";
const B = "bbbbbbbb-0000-0000-0000-000000000002";
const scoped = (...ids) => ({ allBranches: false, branchIds: ids });
const everything = { allBranches: true, branchIds: [] };

// ---------- the pure rules ----------

test("branchInScope / allInScope: unrestricted passes; limited needs every branch, and an unknown branch fails", () => {
  assert.equal(branchInScope(everything, undefined), true);
  assert.equal(branchInScope(scoped(A), A), true);
  assert.equal(branchInScope(scoped(A), B), false);
  assert.equal(branchInScope(scoped(A), null), false, "a record with no branch cannot be judged");
  assert.equal(allInScope(scoped(A), [A]), true);
  assert.equal(allInScope(scoped(A), [A, B]), false, "one outside branch is enough to refuse");
  assert.equal(allInScope(scoped(A), []), false, "no branch on record is refused, not guessed");
  assert.equal(allInScope(everything, []), true);
});

// ---------- the real route handlers ----------

const route = (path, method) => core.stack.find((l) => l.route?.path === path && l.route.methods[method]).route.stack.at(-1).handle;
const H = {
  counselorTransfer: route("/api/counselors/:id/transfer", "post"),
  telecallerTransfer: route("/api/telecallers/:id/transfer", "post"),
  telecallerRemove: route("/api/telecallers/:id/remove", "post"),
  counselorRemove: route("/api/counselors/:id/remove", "post"),
  bulkAssign: route("/api/leads/bulk-assign", "post"),
  bulkTelecaller: route("/api/leads/bulk-assign-telecaller", "post"),
  leadPatch: route("/api/leads/:id", "patch"),
  leadBranch: route("/api/leads/:id/branch", "post"),
  branchCreate: route("/api/branches", "post"),
  branchUpdate: route("/api/branches/:id", "patch"),
};

/** accounts: id -> { branches: [] }.  leads: id -> branchId.  Records every write with its parameters. */
function world({ accounts = {}, leads = {}, leadData = {}, profiles = {}, sqlLeads = {} } = {}) {
  const writes = [];
  const originalQuery = pool.query.bind(pool);
  const originalConnect = pool.connect.bind(pool);
  const answer = (sql, params = []) => {
    const text = String(sql).replace(/\s+/g, " ").trim();
    if (/^(INSERT|UPDATE|DELETE)/.test(text)) { writes.push({ text: text.slice(0, 60), params }); return { rows: /RETURNING/i.test(text) ? [{ id: params[0], data: {} }] : [], rowCount: 1 }; }
    if (/^SELECT id, email, user_metadata, created_at FROM auth_users/.test(text)) {
      return { rows: Object.keys(accounts).map((id) => ({ id, email: `${id}@x.test`, user_metadata: {}, created_at: "2026-01-01" })) };
    }
    if (/^SELECT user_id, role, branch_id, is_active, created_at FROM user_roles/.test(text)) {
      return { rows: Object.entries(accounts).map(([id, a]) => ({ user_id: id, role: a.role || "counselor", branch_id: a.branches?.[0] ?? null, is_active: true, created_at: "2026-01-01" })) };
    }
    if (/^SELECT user_id, branch_id FROM user_branches$/.test(text)) {
      return { rows: Object.entries(accounts).flatMap(([id, a]) => (a.branches || []).map((b) => ({ user_id: id, branch_id: b }))) };
    }
    if (/^SELECT id FROM auth_users WHERE id::text/.test(text)) return { rows: accounts[params[0]] ? [{ id: params[0] }] : [] };
    if (/^SELECT a\.id FROM counselor_users/.test(text)) return { rows: profiles[params[0]] ? [{ id: profiles[params[0]] }] : [] };
    if (/^SELECT \* FROM student_leads WHERE id =/.test(text)) return { rows: sqlLeads[params[0]] ? [sqlLeads[params[0]]] : [] };
    if (/^SELECT role, branch_id, is_active FROM user_roles/.test(text)) {
      const a = accounts[params[0]];
      return { rows: a ? [{ role: a.role, branch_id: a.branches[0], is_active: a.active !== false }] : [] };
    }
    if (/^SELECT id, lower\(email\)/.test(text)) return { rows: accounts[params[0]] ? [{ id: params[0], email: `${params[0]}@x.test` }] : [] };
    if (/^SELECT role, branch_id FROM user_roles/.test(text)) { const a = accounts[params[0]]; return { rows: a ? [{ role: a.role || "counselor", branch_id: a.branches?.[0] ?? null }] : [] }; }
    if (/^SELECT branch_id FROM user_branches WHERE user_id/.test(text)) return { rows: (accounts[params[0]]?.branches || []).map((b) => ({ branch_id: b })) };
    if (/^SELECT branch_id FROM app_records WHERE table_name = 'student_leads' AND id::text/.test(text)) return { rows: params[0] in leads ? [{ branch_id: leads[params[0]] }] : [] };
    if (text.startsWith("SELECT data, branch_id FROM app_records WHERE table_name='student_leads' AND id=$1 FOR UPDATE")) {
      const id = params[0];
      return { rows: id in leads ? [{ data: { id, entity_type: "student", lead_status: "converted", ...leadData[id] }, branch_id: leads[id] }] : [] };
    }
    if (/^SELECT DISTINCT branch_id FROM app_records/.test(text)) return { rows: [] };
    if (/^SELECT id, data, branch_id, created_at FROM app_records WHERE table_name = \$1/.test(text) && params[0] === "student_leads") {
      return { rows: Object.entries(leads).map(([id, branch_id]) => ({ id, data: { id, entity_type: "student", lead_status: "converted", ...(leadData[id] || {}) }, branch_id, created_at: "2026-01-01" })) };
    }
    if (/FROM branches/.test(text)) return { rows: [{ id: A }, { id: B }] };
    return { rows: [], rowCount: 0 };
  };
  pool.query = async (sql, params) => answer(sql, params);
  pool.connect = async () => ({ query: async (sql, params) => (/^(BEGIN|COMMIT|ROLLBACK)/.test(String(sql).trim()) ? { rows: [] } : answer(sql, params)), release() {} });
  return { writes, restore() { pool.query = originalQuery; pool.connect = originalConnect; } };
}

async function call(handler, { role = "admin", scope, params = {}, body = {} }) {
  const res = { code: 200, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  try {
    await handler({ user: { id: "caller", role }, scope, params, body, headers: {}, ip: "t" }, res);
  } catch (error) {
    res.code = 599; res.body = { thrown: error.message }; // got past the guard and failed later on the empty fake database
  }
  return res;
}
const withWorld = async (setup, fn) => { const w = world(setup); try { return await fn(w); } finally { w.restore(); } };
const refused = (r) => r.code === 403 && r.body?.code;

test("open lead creation and reassignment use the counselor login as caller only", async () => {
  const accounts = { login: { role: "counselor", branches: [A] } };
  const profiles = { profile: "login" };
  const leadData = { lead: { entity_type: "lead", lead_status: "warm", assigned_telecaller_id: "old" } };
  const scope = { ...scoped(A), branchId: A };
  await withWorld({ accounts, profiles, leads: { lead: A }, leadData }, async ({ writes }) => {
    const created = await call(route("/api/leads", "post"), { scope, body: { counselorId: "profile" } });
    assert.equal(created.code, 200, JSON.stringify(created.body));
    const changed = await call(H.leadPatch, { scope, params: { id: "lead" }, body: { assigned_counselor_id: "profile" } });
    assert.equal(changed.code, 200, JSON.stringify(changed.body));
    const saved = writes.filter(w => w.params[1] === "student_leads" && w.text.startsWith("INSERT INTO app_records"));
    assert.equal(saved.length, 2);
    for (const write of saved) {
      const row = JSON.parse(write.params[2]);
      assert.equal(row.assigned_telecaller_id, "login");
      assert.equal(row.assigned_counselor_id, null);
      assert.ok(!row.converted_by_telecaller_id);
    }
  });
});

test("SQL-only caller assignment preserves identity and branch and denies other branches", async () => {
  const id = "77777777-0000-4000-8000-000000000001";
  const accounts = { login: { role: "counselor", branches: [A] } };
  const sqlLeads = { [id]: { id, user_id: "student", branch_id: B, entity_type: "lead", phone: "1234" } };
  await withWorld({ accounts, sqlLeads }, async ({ writes }) => {
    const assign = () => call(H.leadPatch, { scope: scoped(A), params: { id }, body: { counselorId: "login" } });
    assert.equal((await assign()).code, 403);
    assert.deepEqual(writes, []);
    sqlLeads[id].branch_id = A;
    const result = await assign();
    assert.equal(result.code, 200, JSON.stringify(result.body));
    const saved = writes.find(w => w.text.startsWith("INSERT INTO app_records") && w.params[1] === "student_leads");
    assert.equal(saved.params[3], A);
    const row = JSON.parse(saved.params[2]);
    assert.equal(row.user_id, "student");
    assert.equal(row.phone, "1234");
    assert.equal(row.assigned_telecaller_id, "login");
  });
});

test("staff transfer/remove: a person from another branch, or one who also works in another branch, is refused and nothing is written", async () => {
  const accounts = { cA: { branches: [A] }, cA2: { branches: [A] }, cB: { branches: [B] }, cAB: { branches: [A, B] }, tA: { role: "telecaller", branches: [A] }, tB: { role: "telecaller", branches: [B] } };
  await withWorld({ accounts }, async (w) => {
    const me = { scope: scoped(A) };
    assert.ok(refused(await call(H.counselorTransfer, { ...me, params: { id: "cB" }, body: { targetCounselorId: "cA" } })), "source in B");
    assert.ok(refused(await call(H.counselorTransfer, { ...me, params: { id: "cA" }, body: { targetCounselorId: "cB" } })), "target in B");
    assert.ok(refused(await call(H.counselorTransfer, { ...me, params: { id: "cAB" }, body: { targetCounselorId: "cA" } })), "source also belongs to B");
    assert.ok(refused(await call(H.telecallerTransfer, { ...me, params: { id: "tB" }, body: { targetTelecallerId: "tA" } })));
    assert.ok(refused(await call(H.telecallerRemove, { ...me, params: { id: "tB" }, body: {} })));
    assert.ok(refused(await call(H.telecallerRemove, { ...me, params: { id: "tA" }, body: { targetTelecallerId: "tB" } })), "removal target in B");
    assert.ok(refused(await call(H.counselorRemove, { ...me, params: { id: "cB" }, body: {} })));
    assert.deepEqual(w.writes, []);
  });
});

test("staff transfer/remove: people entirely inside the caller's branches get past the check; a branch Admin cannot transfer between branches; the Super Admin can", async () => {
  const accounts = { cA: { branches: [A] }, cA2: { branches: [A] }, cB: { branches: [B] } };
  await withWorld({ accounts }, async () => {
    const ok = await call(H.counselorTransfer, { scope: scoped(A), params: { id: "cA" }, body: { targetCounselorId: "cA2" } });
    assert.equal(ok.code, 200, JSON.stringify(ok.body));
    // The Super Admin is the owner and is never limited by branch (client rule, 26 Nov 2026); a branch Admin
    // still cannot reach a person in another branch.
    const everyone = await call(H.counselorTransfer, { role: "super_admin", scope: everything, params: { id: "cB" }, body: { targetCounselorId: "cA" } });
    assert.notEqual(everyone.body?.code, "CROSS_BRANCH", "the Super Admin must not be blocked by branch");
    assert.equal(everyone.code, 200, JSON.stringify(everyone.body));
    const limited = await call(H.counselorTransfer, { scope: scoped(A), params: { id: "cA" }, body: { targetCounselorId: "cB" } });
    assert.ok(refused(limited), "a branch Admin must not move work into another branch");
  });
});

test("a limited caller with no branches is refused, never given everything", async () => {
  await withWorld({ accounts: { cA: { branches: [A] } } }, async () => {
    assert.ok(refused(await call(H.counselorTransfer, { scope: scoped(), params: { id: "cA" }, body: { targetCounselorId: "cA" } })));
  });
});

test("bulk assign: a counselor/telecaller from another branch is refused; leads outside the caller's branches are skipped, not changed", async () => {
  const accounts = { cA: { branches: [A] }, cB: { branches: [B] }, tA: { role: "telecaller", branches: [A] }, tB: { role: "telecaller", branches: [B] } };
  const leads = { leadA: A, leadB: B };
  await withWorld({ accounts, leads, leadData: { leadA: { entity_type: "lead", lead_status: "new" } } }, async (w) => {
    assert.ok(refused(await call(H.bulkAssign, { scope: scoped(A), body: { ids: ["leadA"], counselorId: "cB" } })));
    assert.ok(refused(await call(H.bulkTelecaller, { scope: scoped(A), body: { ids: ["leadA"], telecallerId: "tB" } })));
    assert.deepEqual(w.writes, []);
    const r = await call(H.bulkTelecaller, { scope: scoped(A), body: { ids: ["leadA", "leadB"], telecallerId: "tA" } });
    assert.equal(r.body?.skippedScope, 1, JSON.stringify(r.body));
    assert.ok(w.writes.length > 0, "the in-scope lead is still assigned");
    assert.ok(!w.writes.some((x) => JSON.stringify(x.params).includes("leadB")), "the Branch B lead is never written");
    w.writes.length = 0;
    const c = await call(H.bulkAssign, { scope: scoped(A), body: { ids: ["leadA", "leadB"], counselorId: "cA" } });
    assert.equal(c.body?.skippedScope, 1, JSON.stringify(c.body));
    assert.ok(!w.writes.some((x) => JSON.stringify(x.params).includes("leadB")));
  });
});

test("lead edits: another branch's lead, or an assignee from another branch, is refused and writes nothing", async () => {
  const accounts = { cA: { branches: [A] }, cB: { branches: [B] } };
  await withWorld({ accounts, leads: { leadA: A, leadB: B } }, async (w) => {
    assert.ok(refused(await call(H.leadPatch, { scope: scoped(A), params: { id: "leadB" }, body: { notes: "x" } })));
    assert.ok(refused(await call(H.leadPatch, { scope: scoped(A), params: { id: "leadA" }, body: { assigned_counselor_id: "cB" } })));
    assert.equal((await call(H.leadPatch, { scope: scoped(A), params: { id: "missing" }, body: { notes: "x" } })).code, 404);
    assert.deepEqual(w.writes, []);
    assert.equal((await call(H.leadPatch, { scope: scoped(A), params: { id: "leadA" }, body: { notes: "x" } })).code, 200, "own branch still works");
  });
});

test("moving a lead between branches is Super Admin only", async () => {
  // Changed 14 Nov 2026, on the owner's instruction. This used to allow a branch Admin to move a lead
  // as long as BOTH ends were inside their own branches. It no longer does: moving a record changes
  // who can see it, and an Admin who covers two branches is still not the person who decides which of
  // them owns the work. The role check now refuses them before any scope question is asked.
  await withWorld({ leads: { leadA: A, leadB: B } }, async (w) => {
    assert.ok(refused(await call(H.leadBranch, { scope: scoped(A), params: { id: "leadB" }, body: { branchId: A } })), "from a foreign branch");
    assert.ok(refused(await call(H.leadBranch, { scope: scoped(A), params: { id: "leadA" }, body: { branchId: B } })), "into a foreign branch");
    assert.ok(
      refused(await call(H.leadBranch, { scope: scoped(A, B), params: { id: "leadA" }, body: { branchId: B } })),
      "an Admin holding both branches is still not allowed to move a record between them",
    );
    assert.deepEqual(w.writes, [], "a refused move wrote something");

    const ok = await call(H.leadBranch, { role: "super_admin", scope: everything, params: { id: "leadA" }, body: { branchId: B } });
    assert.equal(ok.code, 200, JSON.stringify(ok.body));
    assert.ok(w.writes.length > 0);
  });
});

test("branches: only an unrestricted caller creates one; updates only touch the caller's own branches", async () => {
  await withWorld({}, async (w) => {
    assert.ok(refused(await call(H.branchCreate, { scope: scoped(A), body: { name: "New" } })));
    assert.ok(refused(await call(H.branchUpdate, { scope: scoped(A), params: { id: B }, body: { name: "x" } })));
    assert.deepEqual(w.writes, []);
    assert.equal((await call(H.branchUpdate, { scope: scoped(A), params: { id: A }, body: { name: "x" } })).code, 200, "own branch still works");
    assert.equal((await call(H.branchCreate, { role: "super_admin", scope: everything, body: { name: "New" } })).code, 200);
  });
});

test("checkStaffInScope / checkLeadInScope report why", async () => {
  await withWorld({ accounts: { cB: { branches: [B] } }, leads: { leadB: B } }, async () => {
    assert.equal((await checkStaffInScope(pool, scoped(A), "cB")).code, "OUT_OF_SCOPE");
    assert.equal((await checkStaffInScope(pool, scoped(A), "ghost")).code, "NOT_FOUND");
    assert.equal((await checkLeadInScope(pool, scoped(A), "leadB")).code, "OUT_OF_SCOPE");
    assert.equal((await checkLeadInScope(pool, scoped(A), "ghost")).code, "NOT_FOUND");
    assert.equal((await checkLeadInScope(pool, everything, "ghost")).ok, true);
  });
});

// ---------- the allowed paths must really work: success response AND the saved result ----------

const saved = (w, predicate) => w.writes.filter((x) => predicate(x));
const dataOf = (x) => (typeof x.params[2] === "string" ? JSON.parse(x.params[2]) : x.params[2] || {});

test("allowed: a telecaller's open leads are transferred, and the saved lead names the new telecaller", async () => {
  const accounts = { tA: { role: "telecaller", branches: [A] }, tA2: { role: "telecaller", branches: [A] } };
  const leadData = { leadA: { entity_type: "lead", lead_status: "new", assigned_telecaller_id: "tA" } };
  await withWorld({ accounts, leads: { leadA: A }, leadData }, async (w) => {
    const r = await call(H.telecallerTransfer, { scope: scoped(A), params: { id: "tA" }, body: { targetTelecallerId: "tA2" } });
    assert.equal(r.code, 200, JSON.stringify(r.body));
    assert.deepEqual(r.body, { ok: true, count: 1 });
    const lead = saved(w, (x) => /^INSERT INTO app_records/.test(x.text)).map(dataOf).find((d) => d.id === "leadA");
    assert.equal(lead?.assigned_telecaller_id, "tA2", "the lead was saved with the new telecaller");
  });
});

test("allowed: removing a telecaller moves their leads first, then deactivates them", async () => {
  const accounts = { tA: { role: "telecaller", branches: [A] }, tA2: { role: "telecaller", branches: [A] } };
  const leadData = { leadA: { entity_type: "lead", lead_status: "new", assigned_telecaller_id: "tA" } };
  await withWorld({ accounts, leads: { leadA: A }, leadData }, async (w) => {
    const r = await call(H.telecallerRemove, { scope: scoped(A), params: { id: "tA" }, body: { targetTelecallerId: "tA2" } });
    assert.equal(r.code, 200, JSON.stringify(r.body));
    assert.equal(r.body.transferred, 1);
    const lead = saved(w, (x) => /^INSERT INTO app_records/.test(x.text)).map(dataOf).find((d) => d.id === "leadA");
    assert.equal(lead?.assigned_telecaller_id, "tA2");
  });
});

test("allowed: counselor transfer and removal succeed for staff inside the caller's branches", async () => {
  const accounts = { cA: { branches: [A] }, cA2: { branches: [A] } };
  await withWorld({ accounts }, async (w) => {
    const t = await call(H.counselorTransfer, { scope: scoped(A), params: { id: "cA" }, body: { targetCounselorId: "cA2" } });
    assert.equal(t.code, 200, JSON.stringify(t.body));
    assert.equal(t.body.ok, true);
    const rm = await call(H.counselorRemove, { scope: scoped(A), params: { id: "cA" }, body: { targetCounselorId: "cA2" } });
    assert.equal(rm.code, 200, JSON.stringify(rm.body));
    assert.equal(rm.body.ok, true);
    assert.ok(saved(w, (x) => /^DELETE FROM counselor_users/.test(x.text)).length > 0, "the counselor profile was actually removed");
  });
});

test("allowed: an Admin edits a lead in their own branch and the change is saved in that branch", async () => {
  await withWorld({ leads: { leadA: A }, leadData: { leadA: { entity_type: "lead", lead_status: "new" } } }, async (w) => {
    const r = await call(H.leadPatch, { scope: scoped(A), params: { id: "leadA" }, body: { notes: "hello" } });
    assert.equal(r.code, 200, JSON.stringify(r.body));
    assert.equal(r.body.lead.notes, "hello");
    const row = saved(w, (x) => /^INSERT INTO app_records/.test(x.text)).find((x) => dataOf(x).id === "leadA");
    assert.equal(dataOf(row).notes, "hello");
    assert.equal(row.params[3], A, "saved against the lead's own branch");
  });
});

test("allowed: branch update and creation do the work for the people allowed to do them", async () => {
  await withWorld({}, async (w) => {
    const u = await call(H.branchUpdate, { scope: scoped(A), params: { id: A }, body: { name: "Renamed" } });
    assert.equal(u.code, 200, JSON.stringify(u.body));
    assert.equal(u.body.branch.id, A);
    assert.deepEqual(saved(w, (x) => /^UPDATE branches/.test(x.text)).map((x) => x.params), [[A, "Renamed"]]);
    w.writes.length = 0;
    const c = await call(H.branchCreate, { role: "super_admin", scope: everything, body: { name: "New", city: "Hyd" } });
    assert.equal(c.code, 200, JSON.stringify(c.body));
    const insert = saved(w, (x) => /^INSERT INTO branches/.test(x.text));
    assert.equal(insert.length, 1);
    assert.equal(insert[0].params[0], "New");
  });
});

test("allowed: bulk assignment saves exactly the in-scope lead with the new owner", async () => {
  const accounts = { cA: { branches: [A] }, tA: { role: "telecaller", branches: [A] } };
  await withWorld({ accounts, leads: { leadA: A, leadB: B }, leadData: { leadA: { entity_type: "lead", lead_status: "new" }, leadB: { entity_type: "lead", lead_status: "new" } } }, async (w) => {
    const r = await call(H.bulkTelecaller, { scope: scoped(A), body: { ids: ["leadA", "leadB"], telecallerId: "tA" } });
    assert.equal(r.code, 200, JSON.stringify(r.body));
    assert.deepEqual(r.body, { ok: true, count: 1, skippedScope: 1 });
    const writtenLeads = saved(w, (x) => /^INSERT INTO app_records/.test(x.text)).map(dataOf).filter((d) => d.id === "leadA" || d.id === "leadB");
    assert.deepEqual(writtenLeads.map((d) => [d.id, d.assigned_telecaller_id]), [["leadA", "tA"]]);
  });
});

test("allowed: unrestricted callers (Super Admin, or Admin while enforcement is off) are not slowed by lookups", async () => {
  const accounts = { cA: { branches: [A] }, cB: { branches: [B] }, tB: { role: "telecaller", branches: [B] }, tB2: { role: "telecaller", branches: [B] } };
  await withWorld({ accounts, leads: { leadB: B }, leadData: { leadB: { entity_type: "lead", lead_status: "new", assigned_telecaller_id: "tB" } } }, async () => {
    const r = await call(H.telecallerTransfer, { role: "super_admin", scope: everything, params: { id: "tB" }, body: { targetTelecallerId: "tB2" } });
    assert.equal(r.code, 200, JSON.stringify(r.body));
    assert.equal(r.body.count, 1, "a Branch B lead moves for the unrestricted caller");
  });
});

test("converted students cannot receive a new telecaller, individually or in bulk", async () => {
  const accounts = { tA: { role: "telecaller", branches: [A] } };
  await withWorld({ accounts, leads: { leadA: A, leadB: A }, leadData: {
    leadA: { entity_type: "student" }, leadB: { lead_status: "converted" },
  } }, async (w) => {
    const single = await call(H.leadPatch, { scope: scoped(A), params: { id: "leadA" }, body: { assigned_telecaller_id: "tA" } });
    assert.equal(single.code, 409);
    const batch = await call(H.bulkTelecaller, { scope: scoped(A), body: { ids: ["leadA","leadB","leadA"], telecallerId:"tA" } });
    assert.equal(batch.body.skippedConverted, 2);
    assert.equal(batch.body.count, 0);
    assert.deepEqual(w.writes, []);
  });
});
