import { strongPassword, passwordMessage } from "@shared/identity.mjs";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { ChevronDown, Users } from "lucide-react";
import { api } from "@admin/lib/api";
import { refreshStore, useAdminStore } from "@admin/lib/store";
import { displayName, isConvertedStudent } from "@admin/lib/utils";
import { changeRoleWithConfirm } from "@admin/lib/roleChangeConfirm";
import { Link } from "react-router-dom";
import { useAuth } from "@admin/context/AuthContext";
import type { AdminUser, Branch, Role } from "@admin/lib/types";
import StaffProfileForm from "@admin/components/StaffProfileForm";
import DeleteButton from "@admin/components/DeleteButton";
import { Badge } from "@admin/components/ui/Badge";
import { Button } from "@admin/components/ui/Button";
import { Card } from "@admin/components/ui/Card";
import { Input, Label, Select, Textarea } from "@admin/components/ui/Field";
import { askConfirm, showAlert } from "@shared/dialogs";

const ROLES: Role[] = ["student", "telecaller", "counselor", "branch_head", "accountant", "admin", "super_admin"];

/**
 * Roles an admin can create, straight from the CRM document.
 * Agents and freelancers are absent on purpose: they never sign in, so they
 * are rows in `partners`, not accounts.
 */
const CREATE_ROLES: Role[] = ["student", "telecaller", "counselor", "branch_head", "accountant"];

/** Roles with editable memberships. Admin restrictions depend on the server setting. */
const BRANCH_SCOPED: Role[] = ["admin", "branch_head", "counselor", "telecaller", "accountant"];

const ROLE_LABEL: Record<string, string> = {
  student: "Student",
  telecaller: "Telecaller",
  counselor: "Counselor",
  branch_head: "Branch Head",
  accountant: "Accountant",
  admin: "Admin",
  super_admin: "Super Admin",
};

const label = (role: string) => ROLE_LABEL[role] || role.replace("_", " ");
const COUNSELOR_COUNTRIES = ["UK", "Canada", "Australia", "USA", "Germany", "Ireland", "New Zealand", "UAE", "Study Abroad"];

function memberships(user: AdminUser) {
  return [...new Set([user.branch_id, ...(user.branch_ids || [])].filter((v): v is string => !!v))];
}

function BranchPicker({ branches, ids, change, role, enforced }: {
  branches: Branch[]; ids: string[]; change: (ids: string[]) => void; role: Role; enforced: boolean | null;
}) {
  const active = branches.filter(b => b.is_active);
  return <fieldset className="col-span-full space-y-3 rounded-xl border bg-slate-50 p-4">
    <legend className="font-semibold">Branches for {label(role)}</legend>
    {role === "admin" && enforced !== true && <p role="alert" className="text-sm text-amber-900">
      {enforced === false ? "Admin access is global. These memberships will only restrict access when branch enforcement is enabled." : "Checking Admin access settings…"}
    </p>}
    {!active.length && <p>No active branches available.</p>}
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {active.map(b => <label key={b.id} className="flex items-center gap-2 rounded-lg border bg-white p-3 text-sm">
        <input type="checkbox" checked={ids.includes(b.id)}
          onChange={e => change(e.target.checked ? [...ids,b.id] : ids.filter(id => id !== b.id))}/>
        {b.name} · {b.code}
      </label>)}
    </div>
    <label className="block text-sm">Primary branch
      <Select value={ids[0] || ""} disabled={!ids.length}
        onChange={e => change([e.target.value,...ids.filter(id => id !== e.target.value)])}>
        {!ids.length && <option value="">Select branches first</option>}
        {active.filter(b => ids.includes(b.id)).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
      </Select>
    </label>
  </fieldset>;
}

export default function UsersPage() {
  const store = useAdminStore();
  const { user: currentUser } = useAuth();
  const isSuperAdmin = currentUser?.role === "super_admin";
  type Coverage = {
    summary:{scoped:boolean;total:number;unassigned:number;missingMembership:number};
    admins:Array<{id:string;email:string;branches:string[];memberships:number;is_active:boolean}>;
  };
  const [coverage,setCoverage] = useState<Coverage | null>(null);
  const [coverageError,setCoverageError] = useState(false);
  useEffect(()=>{
    if (!isSuperAdmin) return;
    let active=true;
    setCoverage(null);
    setCoverageError(false);
    void api<Coverage>("/super/admin-coverage")
      .then(result=>{if(active)setCoverage(result);})
      .catch(()=>{if(active)setCoverageError(true);});
    return ()=>{active=false;};
  },[isSuperAdmin,store.users]);
  const canManage = isSuperAdmin || currentUser?.role === "admin";
  const ordinary = (r: Role) => ["student","telecaller","counselor","accountant"].includes(r);
  const editableRoles = isSuperAdmin ? ROLES : ROLES.filter(ordinary);
  const createRoles = isSuperAdmin ? [...CREATE_ROLES, "admin" as Role] : CREATE_ROLES.filter(ordinary);
  const [enforced, setEnforced] = useState<boolean | null>(null);
  const [edit, setEdit] = useState<{user: AdminUser; ids: string[]; reason: string} | null>(null);
  const [feedback, setFeedback] = useState("");
  const [profileId, setProfileId] = useState<string | null>(null);
  // Same rule as the server: Super Admin edits every employee; Admin and Branch Head edit ordinary
  // employees who work only in branches they manage.
  const myBranches = memberships(store.users.find(row => row.id === currentUser?.id) || ({} as AdminUser));
  const canEditProfile = (person: AdminUser) => BRANCH_SCOPED.concat("super_admin").includes(person.role) && (isSuperAdmin
    || (ordinary(person.role) && (currentUser?.role === "admin" || (currentUser?.role === "branch_head"
      && memberships(person).length > 0 && memberships(person).every(id => myBranches.includes(id))))));

  const [query, setQuery] = useState("");
  const [branches, setBranches] = useState<Branch[]>([]);
  const [selectedBranches, setSelectedBranches] = useState<string[]>([]);

  useEffect(() => {
    void api<{ branches: Branch[]; adminScopeEnforced: boolean }>("/branches")
      .then(data => { setBranches(data.branches); setEnforced(data.adminScopeEnforced); })
      .catch(() => setFeedback("Could not load branch permissions. Refresh before making changes."));
  }, []);

  const [roleFilter, setRoleFilter] = useState("all");
  const cases = useMemo(() => {
    const byUser = new Map<string, typeof store.leads>();
    for (const row of store.leads) {
      const key = row.user_id || row.id;
      const list = byUser.get(key) || [];
      list.push(row);
      byUser.set(key, list);
    }
    return byUser;
  }, [store.leads]);
  const uncoveredAdmins = isSuperAdmin && enforced !== null ? store.users.filter(user =>
    user.role === "admin" && user.is_active !== false && !memberships(user).some(id => branches.some(b => b.id === id && b.is_active))
  ) : [];
  const [busy, setBusy] = useState(false);
  const [createRole, setCreateRole] = useState<Role | "">("");
  const [counselorCountries, setCounselorCountries] = useState<string[]>([]);
  const [counselorBio, setCounselorBio] = useState("");

  const users = useMemo(() => {
    const q = query.trim().toLowerCase();
    return store.users
      .filter((user) => user.id === edit?.user.id || user.id === profileId || roleFilter === "all" || user.role === roleFilter)
      .filter((user) => user.id === edit?.user.id || user.id === profileId || `${user.first_name} ${user.last_name} ${user.email}`.toLowerCase().includes(q));
  }, [store.users, query, roleFilter, edit?.user.id, profileId]);

  const toggleCounselorCountry = (country: string) => {
    setCounselorCountries((current) =>
      current.includes(country) ? current.filter((item) => item !== country) : [...current, country],
    );
  };

  const resetCreateForm = (form: HTMLFormElement) => {
    form.reset();
    setCreateRole("");
    setCounselorCountries([]);
    setCounselorBio("");
    setSelectedBranches([]);
  };

  const createUser = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formEl = e.currentTarget;
    const data = new FormData(e.currentTarget);
    const role = String(data.get("role"));
    if (!role) {
      await showAlert("Choose a role first.");
      return;
    }
    if (role === "counselor" && counselorCountries.length === 0) {
      await showAlert("Choose at least one country specialization for the counselor.");
      return;
    }
    // A branch-scoped account with no branch can see nothing at all, so this is
    // blocked here as well as on the server.
    if (BRANCH_SCOPED.includes(role as Role) && selectedBranches.length === 0) {
      await showAlert(`Choose at least one branch for this ${label(role)}.`);
      return;
    }
    setBusy(true);
    try {
      if (!strongPassword(data.get("password"),String(data.get("email") || ""))) throw new Error(passwordMessage);
      await api("/users", {
        method: "POST",
        body: {
          firstName: String(data.get("firstName")),
          lastName: String(data.get("lastName")),
          email: String(data.get("email")),
          password: String(data.get("password")),
          phone: String(data.get("phone") || ""),
          role,
          branchIds: selectedBranches,
          ...(role === "counselor"
            ? {
                specializations: counselorCountries.join(", "),
                bio: counselorBio.trim(),
              }
            : {}),
        },
      });
      resetCreateForm(formEl);
      await refreshStore();
    } catch (error) {
      await showAlert(error instanceof Error ? error.message : "Could not create user");
    } finally {
      setBusy(false);
    }
  };

  const saveBranches = async () => {
    if (!edit || busy) return;
    setBusy(true);
    setFeedback("");
    try {
      await api(`/users/${encodeURIComponent(edit.user.id)}/branches`, { method: "PUT", body: {
        branchIds: edit.ids, expectedBranchIds: memberships(edit.user), expectedRole: edit.user.role, reason: edit.reason.trim(),
      }});
      setEdit(null);
      setFeedback("Branch access saved.");
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Could not update branches.");
    } finally {
      await refreshStore().catch(() => setFeedback("Refresh the Users page to verify current access."));
      setBusy(false);
    }
  };
  const setRole = async (id: string, role: string) => {
    const person = store.users.find(row => row.id === id);
    if (!person) return;
    try {
      // Always confirm, naming the person and both roles. Cancel sends nothing, so the old role stays.
      await changeRoleWithConfirm({
        name: displayName(person.first_name, person.last_name, person.email), role: person.role, newRole: role, label,
        ask: question => askConfirm(question),
        save: newRole => api(`/users/${id}/role`, { method: "PUT", body: { role: newRole } }),
      });
    } catch (error) {
      await showAlert(error instanceof Error ? error.message : "Could not update role");
    } finally {
      // Always re-sync, so a rejected change snaps the dropdown back.
      await refreshStore();
    }
  };

  /** Gives a suspended employee their access back. The server re-enables their role row. */
  const restore = async (id: string) => {
    const person = store.users.find(row => row.id === id);
    if (!person || !(await askConfirm(`Restore access for ${displayName(person.first_name, person.last_name, person.email)}? They can sign in again as ${label(person.role)}.`))) return;
    setBusy(true);
    try {
      await api(`/users/${id}/restore`, { method: "POST" });
      await refreshStore();
    } catch (error) {
      await showAlert(error instanceof Error ? error.message : "Could not restore access");
    } finally {
      setBusy(false);
    }
  };

  const [resetId,setResetId]=useState<string | null>(null);
  const [resetting,setResetting]=useState(false);
  const resetPassword = async (id: string, password: string) => {
    if (resetting) return;
    if (!password) return;
    if (!strongPassword(password,store.users.find(u => u.id===id)?.email)) { await showAlert(passwordMessage); return; }
    try {
      setResetting(true);
      await api(`/users/${id}/password`, { method: "PUT", body: { password } });
      setResetId(null);
      await showAlert("Password updated.");
    } catch (error) {
      await showAlert(error instanceof Error ? error.message : "Could not update password");
    } finally { setResetting(false); }
  };

  return (
    <div>
      <div className="mb-6 flex items-center gap-3">
        <Users className="h-6 w-6 text-sky-500" />
        <div>
          <h1 className="text-2xl font-bold">Users &amp; logins</h1>
          <p className="mt-1 text-sm text-slate-600">Counselors can call leads with their existing login. <Link className="font-semibold text-sky-700 underline" to="/alerts">Assign calling work</Link></p>
        </div>
      </div>

      {isSuperAdmin && <details className="mb-4 rounded-xl border p-4">
        <summary className="cursor-pointer font-semibold">Admin branch access {coverage && (' · '+coverage.summary.unassigned+' without a branch')}</summary>
        {coverage ? <>
          <p>{coverage.summary.scoped ? 'Assigned branches only' : 'Global Admin access'} · {coverage.summary.total} Admins · {coverage.summary.missingMembership} without explicit memberships</p>
          <ul>{coverage.admins.map(a=><li key={a.id} className="border-t py-2">
            {a.email} {a.is_active===false && '(disabled)'} — {a.branches.join(', ') || 'No branch'} {a.branches.length>0 && !a.memberships && '(home only)'}
          </li>)}</ul>
        </> : coverageError ? 'Coverage unavailable. Refresh before changing access.' : 'Checking assignments…'}
      </details>}
      {canManage && <Card className="mb-4 p-5">
        <p className="font-semibold">Create user</p>
        <p className="mt-1 text-sm text-slate-500">
          Choose the login role and its branches. Counselor accounts also need a specialization.
        </p>
        <form autoComplete="off" className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" onSubmit={(e) => void createUser(e)}>
          <div><Label>First name</Label><Input name="firstName" required /></div>
          <div><Label>Last name</Label><Input name="lastName" required /></div>
          <div><Label>Email</Label><Input name="email" type="email" autoComplete="off" required /></div>
          <div><Label>Password</Label><Input name="password" type="password" autoComplete="new-password" minLength={8} required /></div>
          <div><Label>Phone</Label><Input name="phone" /></div>
          <div>
            <Label>Role</Label>
            <Select
              name="role"
              required
              value={createRole}
              onChange={(e) => { setCreateRole(e.target.value as Role); setSelectedBranches([]); }}
            >
              <option value="" disabled>Choose a role</option>
              {createRoles.map((role) => (
                <option key={role} value={role}>{label(role)}</option>
              ))}
            </Select>
          </div>

          {createRole && BRANCH_SCOPED.includes(createRole) && <BranchPicker branches={branches} ids={selectedBranches}
            change={setSelectedBranches} role={createRole} enforced={enforced} />}

          {createRole === "counselor" && (
            <div className="col-span-full rounded-xl border border-sky-200 bg-sky-50/60 p-4">
              <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-navy-900">
                <ChevronDown className="h-4 w-4 text-sky-600" />
                Counselor profile details
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                <div>
                  <Label>Country specializations</Label>
                  <p className="mb-2 text-xs text-slate-500">
                    Used when assigning students by preferred country. Pick at least one.
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {COUNSELOR_COUNTRIES.map((country) => {
                      const checked = counselorCountries.includes(country);
                      return (
                        <label
                          key={country}
                          className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition ${
                            checked
                              ? "border-sky-400 bg-white font-medium text-sky-900"
                              : "border-slate-200 bg-white text-slate-700 hover:border-sky-200"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleCounselorCountry(country)}
                            className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                          />
                          {country}
                        </label>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <Label>Bio (optional)</Label>
                  <Textarea
                    value={counselorBio}
                    onChange={(e) => setCounselorBio(e.target.value)}
                    placeholder="Short intro shown on the counselor profile — experience, languages, focus areas..."
                  />
                </div>
              </div>
            </div>
          )}

          <div className="col-span-full flex items-end">
            <Button type="submit" disabled={busy || !!edit}>
              {busy && !edit ? "Creating..." : "Create user"}
            </Button>
          </div>
        </form>
      </Card>}

      <div className="mb-4 flex flex-wrap gap-3">
        <Input className="max-w-sm" placeholder="Search users..." value={query} onChange={(e) => setQuery(e.target.value)} />
        <Select className="w-44" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
          <option value="all">All roles</option>
          {ROLES.map((role) => <option key={role} value={role}>{label(role)}</option>)}
        </Select>
      </div>

      {enforced === false && <p className="mb-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Admin branch enforcement is off. Admins can access every branch regardless of the saved membership list.</p>}
      {uncoveredAdmins.length > 0 && (
        <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm">
          <strong>Review Admin coverage</strong>
          <p>These active Admin accounts have no active branch assigned. Review them before enabling branch restrictions.</p>
          <ul className="mt-2 flex flex-wrap gap-3">{uncoveredAdmins.map(user =>
            <li key={user.id}><button type="button" className="underline" onClick={() => {setQuery(user.email); setRoleFilter("admin");}}>{user.email}</button></li>
          )}</ul>
        </div>
      )}
      {feedback && !edit && <p className="mb-3 text-sm font-medium" role="status">{feedback}</p>}
      <div className="grid gap-3">
        {users.map((user) => (
          <Card key={user.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="font-medium">{displayName(user.first_name, user.last_name, user.email)}</p>
              <p className="text-xs text-slate-500">{user.email} · {user.phone || "No phone"}</p>
              {user.role === "super_admin" && <p className="text-sm">All branches</p>}
              {BRANCH_SCOPED.includes(user.role) && <p className="text-sm text-slate-600">
                {user.role === "admin" && enforced === false && <strong>Global access · </strong>}
                {memberships(user).map(id => {
                  const b = branches.find(item => item.id === id);
                  return (b ? b.name + (b.is_active ? "" : " (inactive)") : "Outside available branches") + (id === user.branch_id ? " (primary)" : "");
                }).join(", ") || "No assigned branches"}
              </p>}
              {user.role === "student" && cases.get(user.id)?.map(row => {
                const student = isConvertedStudent(row);
                return <Link key={row.id} className="mt-1 block text-sm font-semibold text-sky-700 underline"
                  to={`/${student ? "students" : "leads"}/${encodeURIComponent(row.id)}`}>
                  {student ? "Manage student" : "Manage lead"} · {row.first_name} {row.last_name}
                </Link>;
              })}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge value={user.role} />
              {/* A suspended employee cannot sign in, and until now nothing here said so: the list read
                  profiles.is_active while suspension writes user_roles.is_active. An admin had no way
                  to tell an active account from a disabled one. */}
              {user.is_active === false && <Badge value="deactivated" />}
              {user.is_active === false && user.id !== currentUser?.id && (
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => void restore(user.id)}>
                  Restore access
                </Button>
              )}
              {isSuperAdmin && BRANCH_SCOPED.includes(user.role) &&
                <Link className="text-sm font-medium text-sky-700 underline" to={`/controls?account=${encodeURIComponent(user.id)}`}>Branch history</Link>}
              {canManage && user.id !== currentUser?.id && BRANCH_SCOPED.includes(user.role) && (isSuperAdmin || ordinary(user.role))
                && branches.some(b => b.is_active) && (isSuperAdmin || memberships(user).every(id => branches.some(b => b.id === id))) &&
                <Button variant="secondary" size="sm" disabled={busy || !!edit} onClick={() => {
                  setFeedback("");
                  setEdit({ user, ids: memberships(user).filter(id => branches.some(b => b.is_active && b.id === id)), reason: "" });
                }}>Manage branches</Button>}
              {!canManage || user.id === currentUser?.id || (!isSuperAdmin && !ordinary(user.role)) ? null : (
                <Select disabled={!!edit} aria-label={`Login role for ${user.email}`} className="w-36" value={user.role} onChange={(e) => void setRole(user.id, e.target.value)}>
                  {editableRoles.map((role) => <option key={role} value={role}>{label(role)}</option>)}
                </Select>
              )}
              {canEditProfile(user) && <Button size="sm" variant="secondary" aria-expanded={profileId === user.id}
                onClick={() => setProfileId(profileId === user.id ? null : user.id)}>Edit profile</Button>}
              {canManage && (isSuperAdmin || ordinary(user.role)) && <Button size="sm" variant="secondary" disabled={resetting} onClick={() => setResetId(user.id)}>Reset password</Button>}
              {canManage && resetId===user.id && (isSuperAdmin || ordinary(user.role)) && (
                <form key={user.id} autoComplete="off" className="flex flex-wrap items-center gap-2" onSubmit={e=>{
                  e.preventDefault();
                  void resetPassword(user.id,String(new FormData(e.currentTarget).get("newPassword")||""));
                }}>
                  <Input autoFocus aria-label="New password" placeholder="New password (8+ characters)" type="password" name="newPassword" autoComplete="new-password" minLength={8} required />
                  <Button type="submit" disabled={resetting}>Save password</Button>
                  <Button type="button" disabled={resetting} variant="secondary" onClick={()=>setResetId(null)}>Cancel</Button>
                </form>
              )}
              {String(user.role) !== "partner" && user.id !== currentUser?.id && (
                <DeleteButton
                  kind={user.role === "student" ? "student" : "staff"}
                  targetRole={user.role}
                  id={user.id}
                  name={displayName(user.first_name, user.last_name, user.email)}
                  onDeleted={() => void refreshStore()}
                />
              )}
            </div>
            {profileId === user.id && <StaffProfileForm user={user}
              counselor={user.role === "counselor" ? store.counselors.find(row => row.auth_user_id === user.id || row.id === user.id) : undefined}
              onClose={message => { setProfileId(null); if (message) setFeedback(message); }} />}
            {edit?.user.id === user.id && <form className="w-full space-y-3" onSubmit={e => { e.preventDefault(); void saveBranches(); }}>
              {feedback && <p role="alert" className="mb-2 text-sm text-red-700">{feedback}</p>}
              <fieldset disabled={busy} className="space-y-3">
                <BranchPicker branches={branches} ids={edit.ids} role={edit.user.role} enforced={enforced}
                  change={ids => setEdit({...edit, ids})}/>
                {memberships(edit.user).some(id => !edit.ids.includes(id)) &&
                  <p className="text-sm text-amber-900">This change removes branch memberships. Existing cases stay assigned. Review active work before saving.</p>}
                <label className="block text-sm">Reason for change
                  <Textarea required maxLength={500} value={edit.reason} onChange={e => setEdit({...edit, reason:e.target.value})}/>
                </label>
                <div className="flex gap-2">
                  <Button type="submit" disabled={!edit.ids.length || !edit.reason.trim() || busy || (edit.ids[0] === edit.user.branch_id && edit.ids.length === memberships(edit.user).length && edit.ids.every(id => memberships(edit.user).includes(id)))}>Save branches</Button>
                  <Button type="button" variant="secondary" onClick={() => {setEdit(null);setFeedback("");}}>Cancel</Button>
                </div>
              </fieldset>
            </form>}
          </Card>
        ))}
      </div>
    </div>
  );
}
