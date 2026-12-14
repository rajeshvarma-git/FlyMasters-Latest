// The admin Dashboard's "Employees" card: one row per person with the leads and students they hold.
import test from "node:test";
import assert from "node:assert/strict";
import { buildEmployeeRows, unit } from "../src/portals/admin/lib/employeeWorkload";
import { leadsCalledBy, studentsCounseledBy } from "../src/shared/workload";

// A counselor carries two ids: the counselor record id and the login id (auth_user_id).
const dual = { id: "c-row-1", auth_user_id: "login-1", first_name: "Dia", last_name: "Dual", specializations: ["UK", "Canada"] };
const plain = { id: "c-row-2", auth_user_id: "login-2", first_name: "Cara", last_name: "Counsel", specializations: [] };
const counselors = [dual, plain];
const telecallers = [
  // store.telecallers lists the counselor who telecalls too, under their login id.
  { id: "login-1", first_name: "Dia", last_name: "Dual", can_telecall: true, is_active: true },
  { id: "tc-1", first_name: "Tara", last_name: "Caller", is_active: true },
];
const leads = [
  { id: "l1", assigned_telecaller_id: "login-1", lead_status: "warm" },                   // Dia calls it
  { id: "s1", assigned_counselor_id: "c-row-1", entity_type: "student" },                 // Dia counsels it
  { id: "s2", assigned_counselor_id: "login-1", lead_status: "converted" },               // Dia, by login id
  { id: "l2", assigned_telecaller_id: "login-2", lead_status: "hot" },                    // Cara holds an open lead
  { id: "l3", assigned_telecaller_id: "tc-1", lead_status: "warm" },
  { id: "l4", assigned_telecaller_id: "tc-1", lead_status: "cold" },
  { id: "s3", assigned_telecaller_id: "tc-1", lead_status: "converted" },                 // converted, waiting: not Tara's lead
];

test("a counselor who telecalls appears once, with both counts", () => {
  const rows = buildEmployeeRows({ counselors, telecallers, leads });
  const dia = rows.filter((r) => r.name === "Dia Dual");
  assert.equal(dia.length, 1, "the counselor who telecalls was listed twice");
  assert.equal(dia[0].leads, 1);
  assert.equal(dia[0].students, 2);
  assert.equal(dia[0].details, "Counselor · also telecalls · UK, Canada");
  assert.equal(rows.length, 3, "three people, three rows");
});

test("a counselor holding an open lead shows it under leads", () => {
  const cara = buildEmployeeRows({ counselors, telecallers, leads }).find((r) => r.name === "Cara Counsel")!;
  assert.equal(cara.leads, 1);
  assert.equal(cara.students, 0);
  assert.equal(cara.details, "Counselor · also telecalls · General");
});

test("a counselor listed among the telecallers but holding no open lead reads as a plain Counselor", () => {
  const idle = { id: "c-row-5", auth_user_id: "login-5", first_name: "Ida", last_name: "Idle", specializations: ["USA"] };
  const rows = buildEmployeeRows({
    counselors: [idle],
    telecallers: [{ id: "login-5", first_name: "Ida", last_name: "Idle", can_telecall: true, is_active: true }],
    leads: [{ id: "s5", assigned_counselor_id: "login-5", entity_type: "student" }],
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].details, "Counselor · USA");
  assert.equal(rows[0].leads, 0);
  assert.equal(rows[0].students, 1);
});

test("the counts are exactly leadsCalledBy / studentsCounseledBy over every id the person carries", () => {
  const rows = buildEmployeeRows({ counselors, telecallers, leads });
  const check = (name: string, ids: string[]) => {
    const r = rows.find((x) => x.name === name)!;
    assert.equal(r.leads, leadsCalledBy(leads, ids).length, `${name}: leads`);
    assert.equal(r.students, studentsCounseledBy(leads, ids).length, `${name}: students`);
  };
  check("Dia Dual", ["c-row-1", "login-1", "login-1"]);
  check("Cara Counsel", ["c-row-2", "login-2"]);
  check("Tara Caller", ["tc-1"]);
  const tara = rows.find((x) => x.name === "Tara Caller")!;
  assert.equal(tara.details, "Telecaller");
  assert.equal(tara.leads, 2);
  assert.equal(tara.students, 0);
  assert.equal(tara.isCounselor, false, "a telecaller row would show a student count");
  assert.equal(rows.find((x) => x.name === "Cara Counsel")!.isCounselor, true);
  assert.equal(rows.find((x) => x.name === "Dia Dual")!.isCounselor, true);
});

test("a suspended person is hidden unless they still hold work, and then is marked", () => {
  const idle = { id: "c-row-9", auth_user_id: "login-9", first_name: "Idle", last_name: "Gone", specializations: [], suspended: true };
  const busy = { id: "c-row-8", auth_user_id: "login-8", first_name: "Busy", last_name: "Gone", specializations: [], suspended: true };
  const offTc = { id: "tc-9", first_name: "Off", last_name: "Caller", is_active: false };
  const offTcBusy = { id: "tc-8", first_name: "Still", last_name: "Holding", is_active: false };
  const extra = [
    { id: "s9", assigned_counselor_id: "c-row-8", entity_type: "student" },
    { id: "l9", assigned_telecaller_id: "tc-8", lead_status: "warm" },
  ];
  const rows = buildEmployeeRows({
    counselors: [...counselors, idle, busy],
    telecallers: [...telecallers, offTc, offTcBusy],
    leads: [...leads, ...extra],
  });
  const names = rows.map((r) => r.name);
  assert.ok(!names.includes("Idle Gone"), "a suspended counselor with no work is shown");
  assert.ok(!names.includes("Off Caller"), "a suspended telecaller with no work is shown");
  assert.equal(rows.find((r) => r.name === "Busy Gone")?.suspended, true);
  assert.equal(rows.find((r) => r.name === "Still Holding")?.suspended, true);
  assert.equal(rows.find((r) => r.name === "Tara Caller")?.suspended, false);
});

test("rows sort by leads + students, most first, then by name; the words are singular for one", () => {
  const rows = buildEmployeeRows({ counselors, telecallers, leads });
  // Dia 3, Tara 2, Cara 1.
  assert.deepEqual(rows.map((r) => r.name), ["Dia Dual", "Tara Caller", "Cara Counsel"]);

  const tie = buildEmployeeRows({
    counselors: [],
    telecallers: [
      { id: "b", first_name: "Bea", last_name: "", is_active: true },
      { id: "a", first_name: "Abe", last_name: "", is_active: true },
      { id: "z", first_name: "Zed", last_name: "", is_active: true },
    ],
    leads: [{ id: "x", assigned_telecaller_id: "z", lead_status: "warm" }],
  });
  assert.deepEqual(tie.map((r) => r.name), ["Zed", "Abe", "Bea"]);

  assert.equal(unit(1, "lead"), "lead");
  assert.equal(unit(0, "lead"), "leads");
  assert.equal(unit(2, "student"), "students");
});

test("nobody on staff gives an empty list", () => {
  assert.deepEqual(buildEmployeeRows({ counselors: [], telecallers: [], leads }), []);
});
