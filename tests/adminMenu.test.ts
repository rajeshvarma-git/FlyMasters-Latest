import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  adminRedirect, activeItem, dashboard, groupOf, groupTotal, hrTab, menuGroups, openAfterMove, showsDashboard, visibleGroups,
} from "../src/portals/admin/admin/adminMenu";

const see = (role: string, extra: Partial<{ hrLive: boolean; developer: boolean }> = {}) => {
  const viewer = { role, hrLive: true, developer: false, ...extra };
  const groups = visibleGroups(viewer);
  // HR used to be one item, /hr. Its two tabs are now two items, so compare by page address.
  const pages = new Set(groups.flatMap((group) => group.items.map((item) => item.to.split("?")[0])));
  if (showsDashboard(viewer)) pages.add("/");
  return { groups, pages: [...pages].sort() };
};

// Consolidated destinations keep the same operational roles.
const branchHead = ["/", "/alerts", "/leads", "/staff-directory", "/students", "/branch-coverage", "/users", "/partners",
  "/hr", "/universities", "/documents-master", "/comms-log", "/student-chat", "/notifications", "/alert-settings", "/help",
  "/knowledge", "/escalations"]; // since 1 Jan 2027: a Branch Head reads reports and adds chat answers
const admin = [...branchHead, "/transfer-work", "/branches", "/templates", "/automation", "/supervision"];
const before: Record<string, string[]> = {
  accountant: ["/hr"], branch_head: branchHead, admin, super_admin: [...admin, "/checklist-builder", "/statuses", "/controls"],
};

test("every role sees what it saw before, plus Documents to review for the roles that page allows", () => {
  for (const [role, pages] of Object.entries(before)) {
    const expected = role === "accountant" ? pages : [...pages, "/documents"];
    assert.deepEqual(see(role).pages, [...expected].sort(), role);
  }
  assert.deepEqual(see("counselor").pages, []);
});

test("HR keeps its release check and Change history stays developer only", () => {
  for (const role of Object.keys(before)) {
    assert.ok(!see(role, { hrLive: false }).pages.includes("/hr"), role + " without HR");
    assert.equal(see(role, { developer: true }).pages.includes("/change-history"), role !== "accountant", role);
    assert.ok(!see(role).pages.includes("/change-history"), role);
  }
});

test("a group with no visible items is hidden, and the accountant has one group", () => {
  assert.deepEqual(see("accountant").groups.map((group) => group.title), ["HR"]);
  assert.deepEqual(see("accountant", { hrLive: false }).groups, []);
  assert.deepEqual(see("branch_head").groups.map((group) => group.title),
    ["Leads & students", "Team", "Branches & partners", "HR", "Chats", "Messages & AI", "Setup", "System"]);
  const titles = (title: string) => see("branch_head").groups.find((group) => group.title === title)!.items.map((item) => item.label);
  assert.deepEqual(titles("Branches & partners"), ["Agents & freelancers"]);
  assert.deepEqual(titles("Chats"), ["Student chats", "Student reports"]);
  assert.deepEqual(titles("Messages & AI"), ["Delivery log", "AI answers"]);
});

test("names, order and addresses are the agreed ones, and no address is used twice", () => {
  const flat = menuGroups.map((group) => group.title + ": " + group.items.map((item) => item.label + " " + item.to).join("; "));
  assert.deepEqual(flat, [
    "Leads & students: Leads & applications /leads; Assign work /alerts; Students /students; Documents to review /documents",
    "Team: Staff /staff-directory; Users & logins /users; Transfer work /transfer-work; Cover absent manager /branch-coverage",
    "Branches & partners: Branches /branches; Agents & freelancers /partners",
    "HR: Leave /hr?tab=leave; Attendance /hr?tab=attendance",
    "Chats: Student chats /student-chat; Chat supervision /supervision; Student reports /escalations",
    "Messages & AI: Message templates /templates; Automation /automation; Delivery log /comms-log; AI answers /knowledge",
    "Setup: Universities /universities; Documents setup /documents-master; Country checklists /checklist-builder; Status words /statuses",
    "System: Send announcement /notifications; Alert settings /alert-settings; Controls & activity /controls; Change history /change-history; Help /help",
  ]);
  const all = menuGroups.flatMap((group) => group.items.map((item) => item.to));
  assert.equal(new Set(all).size, all.length);
  assert.equal(dashboard.to, "/");
});

test("every menu address is a route that already exists", () => {
  const app = readFileSync(new URL("../src/portals/admin/App.tsx", import.meta.url), "utf8");
  for (const group of menuGroups) for (const item of group.items) {
    const path = item.to.split("?")[0].slice(1);
    assert.ok(app.includes(`<Route path="${path}" `), item.to + " has no route");
  }
});

const everyone = see("super_admin", { developer: true }).groups;
const at = (pathname: string, search = "") => activeItem(everyone, pathname, search);

test("exactly one item stands for the page, and detail pages count as their list", () => {
  const expected: [string, string, string | null][] = [
    ["/", "", "/"], ["/leads", "", "/leads"], ["/leads", "?view=applications", "/leads"], ["/leads/abc-123", "", "/leads"],
    ["/students", "?view=assign", "/alerts"], ["/students/s1", "?tab=documents", "/students"], ["/counselors/c1", "", "/staff-directory"],
    ["/telecallers/t1", "", "/staff-directory"], ["/documents", "", "/documents"], ["/documents-master", "", "/documents-master"],
    ["/alerts", "", "/alerts"], ["/alert-settings", "", "/alert-settings"], ["/branches", "", "/branches"],
    ["/branch-coverage", "", "/branch-coverage"], ["/student-chat", "", "/student-chat"], ["/students/", "", "/students"],
    ["/hr", "", "/hr?tab=leave"], ["/hr", "?tab=leave", "/hr?tab=leave"], ["/hr", "?tab=attendance", "/hr?tab=attendance"],
    ["/hr", "?tab=payroll", "/hr?tab=leave"], ["/change-history", "", "/change-history"],
    ["/shortlists", "", null], ["/finance", "", null], ["/leadsheet", "", null],
  ];
  for (const [pathname, search, to] of expected) assert.equal(at(pathname, search), to, pathname + search);
  // Never two at once: for every address above, at most one item claims it.
  for (const [pathname, search] of expected) {
    const claimed = everyone.flatMap((group) => group.items).filter((item) => activeItem([{ title: "x", items: [item] }], pathname, search, false));
    assert.ok(claimed.length <= 1, pathname + search + " claimed by " + claimed.map((item) => item.to).join(", "));
  }
  assert.equal(hrTab(""), "leave");
  assert.equal(hrTab("?tab=attendance"), "attendance");
});

test("an item the role cannot see is never the current one", () => {
  const head = see("branch_head").groups;
  assert.equal(activeItem(head, "/branches"), null);
  assert.equal(activeItem(see("accountant").groups, "/", "", false), null);
});

test("the page's group opens by itself and closes the others", () => {
  const open = (pathname: string, search = "", previous: string | null = null) => openAfterMove(everyone, at(pathname, search), previous);
  assert.equal(open("/leads/abc-123"), "Leads & students");
  assert.equal(open("/students/s1", "?tab=chat", "System"), "Leads & students");
  assert.equal(open("/telecallers/t1", "", "Setup"), "Team");
  assert.equal(open("/hr", "?tab=attendance"), "HR");
  assert.equal(open("/help", "", "HR"), "System");
  // Dashboard is not in a group, and a page outside the menu changes nothing.
  assert.equal(open("/", "", "Team"), "Team");
  assert.equal(open("/shortlists", "", "Chats"), "Chats");
  assert.equal(open("/shortlists"), null);
  assert.equal(groupOf(everyone, "/knowledge"), "Messages & AI");
});

test("a role with one group sees it open, whatever page it is on", () => {
  const only = see("accountant").groups;
  assert.equal(openAfterMove(only, null, null), "HR");
  assert.equal(openAfterMove(only, activeItem(only, "/hr", "?tab=attendance", false), null), "HR");
  // A remembered group the role can no longer see is dropped.
  assert.equal(openAfterMove(see("branch_head").groups, null, "Nope"), null);
});

test("counts belong to addresses and a closed group shows the total of what the role can see", () => {
  const counts = { "/alerts": 3, "/students": 2, "/documents": 4, "/student-chat": 5, "/hr?tab=leave": 1 };
  const total = (role: string, title: string) => groupTotal(see(role).groups.find((group) => group.title === title)!, counts);
  assert.equal(total("super_admin", "Leads & students"), 9);
  assert.equal(total("super_admin", "Chats"), 5);
  assert.equal(total("accountant", "HR"), 1);
  assert.equal(total("admin", "Team"), 0);
  assert.equal(groupTotal({ title: "x", items: [] }, counts), 0);
});

test("retired Admin addresses redirect to one working destination without redirecting detail pages",()=>{
  for (const [url,target] of [
    ["/students?view=counselors","/staff-directory?role=counselor"],
    ["/counselors","/staff-directory?role=counselor"],
    ["/telecallers","/staff-directory?role=telecaller"],
    ["/team-status","/staff-directory"],
    ["/students?view=assign","/alerts?view=assign"],
    ["/counselors?tab=assign","/alerts?view=assign"],
    ["/unassigned","/alerts?view=assign"],
    ["/deletion-requests","/controls?tab=approvals"],
  ]){
    const old=new URL(url,"https://qa.invalid");
    assert.equal(adminRedirect(old.pathname,old.search),target);
    const current=new URL(target,old);
    assert.equal(adminRedirect(current.pathname,current.search),null);
  }
  for(const path of ["/students/s1","/telecallers/t1","/counselors/c1"]) assert.equal(adminRedirect(path,""),null);
});

// BUG-41: a page that is not in a person's menu shows only a message when opened by its address.
test("a page outside the person's role is refused, in every staff role", async () => {
  const { refusedPage } = await import("../src/portals/admin/admin/adminMenu");
  const refused: Record<string, string[]> = {
    branch_head: ["/branches", "/templates", "/automation", "/statuses", "/checklist-builder", "/supervision", "/transfer-work", "/controls"],
    admin: ["/controls", "/checklist-builder", "/statuses"],
    accountant: ["/leads", "/leads/abc", "/students/s1", "/users", "/branches", "/automation", "/controls", "/documents"],
  };
  for (const [role, pages] of Object.entries(refused))
    for (const page of pages) assert.equal(refusedPage(role, page), true, role + " " + page);
  const allowed: Record<string, string[]> = {
    branch_head: ["/", "/leads", "/leads/abc", "/students/s1", "/users", "/staff-directory", "/counselors/c1", "/documents", "/hr", "/branch-coverage", "/help", "/knowledge", "/escalations", "/shortlists", "/no-such-page"],
    admin: ["/", "/branches", "/templates", "/automation", "/transfer-work", "/leads/abc", "/hr"],
    super_admin: ["/", "/controls", "/branches", "/automation", "/leads", "/hr"],
    accountant: ["/hr", "/no-such-page"],
  };
  for (const [role, pages] of Object.entries(allowed))
    for (const page of pages) assert.equal(refusedPage(role, page), false, role + " " + page);
  // Every page a role has in its menu is a page that role can open.
  for (const role of ["super_admin", "admin", "branch_head", "accountant"])
    for (const group of visibleGroups({ role, hrLive: true, developer: true }))
      for (const item of group.items) assert.equal(refusedPage(role, item.to.split("?")[0], "?" + (item.to.split("?")[1] || "")), false, role + " " + item.to);
});
