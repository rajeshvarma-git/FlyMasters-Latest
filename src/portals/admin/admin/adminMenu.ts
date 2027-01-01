/**
 * The Admin left menu as data, with the rules that decide what a person sees, which
 * item is the current page and which group is open. No React here, so it can be tested alone.
 *
 * Menu visibility by role: Branch heads get the operational screens for their own
 * branches (the data itself is scoped server-side, this only hides what is irrelevant).
 * Accountants get HR only.
 */
export const ALL = ["admin", "super_admin", "branch_head", "accountant"];
export const OPERATIONS = ["admin", "super_admin", "branch_head"];
export const ADMIN_ONLY = ["admin", "super_admin"];
const SUPER_ONLY = ["super_admin"];

export type MenuItem = {
  /** The existing address. May carry a ?tab for a page with tabs. */
  to: string;
  label: string;
  roles: string[];
  developerOnly?: boolean;
  /** Other addresses that belong to this item, such as an old detail page. */
  also?: string[];
};
export type MenuGroup = { title: string; items: MenuItem[] };

export const dashboard: MenuItem = { to: "/", label: "Dashboard", roles: OPERATIONS };

export const menuGroups: MenuGroup[] = [
  { title: "Leads & students", items: [
    { to: "/leads", label: "Leads & applications", roles: OPERATIONS },
    { to: "/alerts", label: "Assign work", roles: OPERATIONS },
    { to: "/students", label: "Students", roles: OPERATIONS },
    { to: "/documents", label: "Documents to review", roles: OPERATIONS },
  ] },
  { title: "Team", items: [
    { to: "/staff-directory", label: "Staff", roles: OPERATIONS, also: ["/counselors", "/telecallers"] },
    { to: "/users", label: "Users & logins", roles: OPERATIONS },
    { to: "/transfer-work", label: "Transfer work", roles: ADMIN_ONLY },
    { to: "/branch-coverage", label: "Cover absent manager", roles: OPERATIONS },
  ] },
  { title: "Branches & partners", items: [
    { to: "/branches", label: "Branches", roles: ADMIN_ONLY },
    { to: "/partners", label: "Agents & freelancers", roles: OPERATIONS },
  ] },
  { title: "HR", items: [
    { to: "/hr?tab=leave", label: "Leave", roles: ALL },
    { to: "/hr?tab=attendance", label: "Attendance", roles: ALL },
  ] },
  { title: "Chats", items: [
    { to: "/student-chat", label: "Student chats", roles: OPERATIONS },
    { to: "/supervision", label: "Chat supervision", roles: ADMIN_ONLY },
    { to: "/escalations", label: "Student reports", roles: OPERATIONS },
  ] },
  { title: "Messages & AI", items: [
    { to: "/templates", label: "Message templates", roles: ADMIN_ONLY },
    { to: "/automation", label: "Automation", roles: ADMIN_ONLY },
    { to: "/comms-log", label: "Delivery log", roles: OPERATIONS },
    { to: "/knowledge", label: "AI answers", roles: OPERATIONS },
  ] },
  { title: "Setup", items: [
    { to: "/universities", label: "Universities", roles: OPERATIONS },
    { to: "/documents-master", label: "Documents setup", roles: OPERATIONS },
    { to: "/checklist-builder", label: "Country checklists", roles: SUPER_ONLY },
    { to: "/statuses", label: "Status words", roles: SUPER_ONLY },
  ] },
  { title: "System", items: [
    { to: "/notifications", label: "Send announcement", roles: OPERATIONS },
    { to: "/alert-settings", label: "Alert settings", roles: OPERATIONS },
    { to: "/controls", label: "Controls & activity", roles: SUPER_ONLY },
    { to: "/change-history", label: "Change history", roles: OPERATIONS, developerOnly: true },
    { to: "/help", label: "Help", roles: OPERATIONS },
  ] },
];

export type Viewer = { role?: string | null; hrLive: boolean; developer: boolean };

function allowed(item: MenuItem, viewer: Viewer) {
  return item.roles.includes(String(viewer.role)) &&
    (!item.to.startsWith("/hr") || viewer.hrLive) &&
    (!item.developerOnly || viewer.developer);
}

/** Groups this person can use. A group with nothing left in it is not shown. */
export function visibleGroups(viewer: Viewer): MenuGroup[] {
  return menuGroups
    .map((group) => ({ ...group, items: group.items.filter((item) => allowed(item, viewer)) }))
    .filter((group) => group.items.length > 0);
}
export function showsDashboard(viewer: Viewer) {
  return allowed(dashboard, viewer);
}

const HR_TABS = ["leave", "attendance"];
/** The HR tab an address opens. Plain /hr, or an unknown tab, opens Leave. */
export function hrTab(search: string): "leave" | "attendance" {
  const tab = new URLSearchParams(search).get("tab");
  return tab === "attendance" ? "attendance" : "leave";
}

function under(pathname: string, base: string) {
  return pathname === base || pathname.startsWith(base + "/");
}

/** Keep old bookmarks working without changing any detail route. */
export function adminRedirect(path: string, search: string) {
  const params = new URLSearchParams(search);
  const view = params.get("view") || params.get("tab");
  if (path === "/unassigned" || (["/students","/counselors"].includes(path) && view === "assign"))
    return "/alerts?view=assign";
  if (path === "/counselors" || (path === "/students" && view === "counselors")) return "/staff-directory?role=counselor";
  if (path === "/telecallers") return "/staff-directory?role=telecaller";
  if (path === "/team-status") return "/staff-directory" + search;
  if (path === "/deletion-requests") return "/controls?tab=approvals";
  return null;
}

/**
 * The one menu address that stands for the current page, or null when the page is not in the
 * menu. Detail pages count as their list: /leads/123 is /leads. Never more than one.
 */
export function activeItem(groups: MenuGroup[], pathname: string, search = "", withDashboard = true): string | null {
  const path = pathname.replace(/\/+$/, "") || "/";
  const redirect = adminRedirect(path,search);
  if (redirect) return activeItem(groups,redirect.split("?")[0],"",withDashboard);
  if (path === "/") return withDashboard ? dashboard.to : null;
  for (const group of groups) for (const item of group.items) {
    const [base, query] = item.to.split("?");
    if (query) {
      const tab = new URLSearchParams(query).get("tab");
      if (path === base && HR_TABS.includes(String(tab)) && hrTab(search) === tab) return item.to;
      continue;
    }
    if (under(path, base) || item.also?.some((other) => under(path, other))) return item.to;
  }
  return null;
}

/**
 * True when the address belongs to a menu page that this role is not given. Such a page shows only a
 * message, never its form. Pages that are not in the menu at all are left to their own checks.
 */
export function refusedPage(role: string | null | undefined, pathname: string, search = ""): boolean {
  const to = activeItem(menuGroups, pathname, search, false);
  const item = to && menuGroups.flatMap((group) => group.items).find((entry) => entry.to === to);
  return Boolean(item) && !(item as MenuItem).roles.includes(String(role));
}

/** The group that holds an address, by title. */
export function groupOf(groups: MenuGroup[], to: string | null): string | null {
  return groups.find((group) => group.items.some((item) => item.to === to))?.title ?? null;
}

/** Counts are tied to the address, so renaming an item can never lose its count. */
export type Counts = Partial<Record<string, number>>;
export function groupTotal(group: MenuGroup, counts: Counts) {
  return group.items.reduce((sum, item) => sum + (counts[item.to] || 0), 0);
}

/**
 * Which group is open after a move to a new page. The page's own group opens and the others
 * close. A page outside the menu leaves things as they were. One group alone is always open.
 */
export function openAfterMove(groups: MenuGroup[], active: string | null, previous: string | null): string | null {
  const current = groupOf(groups, active);
  if (current) return current;
  if (groups.length === 1) return groups[0].title;
  return previous && groups.some((group) => group.title === previous) ? previous : null;
}
