import { NextDegree,useNextDegree,convertWithDegree } from "@shared/AcademicDetails";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@admin/context/AuthContext";
import { api } from "@admin/lib/api";
import { refreshStore, useAdminStore } from "@admin/lib/store";
import { counselorChoices } from "@admin/lib/assignmentChoices";
import { canTakeWork } from "@admin/lib/telecallerChoices";
import { counselorLabel, displayName, isConvertedStudent } from "@admin/lib/utils";
import type { Lead } from "@admin/lib/types";
import { Button } from "./ui/Button";
import { Select } from "./ui/Field";
import { askConfirm } from "@shared/dialogs";

export default function HandoffActions({ lead, disabled }: { lead: Lead; disabled?: boolean }) {
  const degree=useNextDegree(lead);
  const store = useAdminStore();
  const navigate = useNavigate();
  const superAdmin = useAuth().user?.role === "super_admin";
  const [caller, setCaller] = useState("");
  const [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const student = isConvertedStudent(lead);
  const pending = lead.pending_counselor;
  const previous = lead.counselor_override;
  const callers = store.telecallers.filter(row => canTakeWork(row) && lead.branch_id && row.branch_ids?.includes(lead.branch_id));
  const selectedCaller = caller || lead.assigned_telecaller_id || "";
  const counselors = counselorChoices(store.counselors, lead.branch_id);
  const loginName = (id: string) => {
    const row = store.users.find(u => u.id === id);
    return row ? displayName(row.first_name, row.last_name, row.email) : "Super Admin";
  };
  const picker = (
    <Select aria-label="Counselor for this student" className="w-60" value={choice} onChange={e => setChoice(e.target.value)}>
      <option value="">Choose counselor</option>
      {counselors.map(row => {
        const login = row.auth_user_id || row.id;
        return <option key={row.id} value={login}>
          {displayName(row.first_name, row.last_name, row.email)}
          {login === (student ? lead.converted_by_telecaller_id : selectedCaller) ? " · Original caller" : ""}
        </option>;
      })}
    </Select>
  );
  async function save(action: "assign" | "plan" | "cancel" | "convert") {
    if (busy || disabled) return;
    const direct = action === "convert";
    if (direct && !(await askConfirm(`Convert this lead without calling or qualification? ${pending ? "The preselected counselor will take over if eligible." : "A counselor must be assigned separately."}`))) return;
    setBusy(true);
    setError("");
    try {
      const expected = { expectedCallerId: lead.assigned_telecaller_id || null, expectedBranchId: lead.branch_id,
        expectedSelection: pending?.selectedAt || null };
      const body = direct ? expected : action === "assign"
        ? { assigned_counselor_id: choice, expectedState: "student", expectedCounselorId: null }
        : { ...expected, pendingCounselorId: action === "cancel" ? null : choice, assigned_telecaller_id: selectedCaller };
      if (direct) await convertWithDegree(lead.id, degree.value, target_degree => api(`/leads/${encodeURIComponent(lead.id)}/convert`, {method:"POST",body:{...expected,target_degree}}));
      else await api(`/leads/${encodeURIComponent(lead.id)}`, {method:"PATCH",body});
      setChoice("");
      setCaller("");
      await refreshStore();
      if (direct) navigate(`/students/${encodeURIComponent(lead.id)}`, { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save the assignment.");
      void refreshStore();
    } finally {
      setBusy(false);
    }
  }
  if (!student && !superAdmin && !pending) return null;
  if (student && lead.assigned_counselor_id && !previous && !lead.converted_by_super_admin_id) return null;
  return (
    <fieldset disabled={busy || disabled} className="mt-4 rounded-xl border border-slate-200 bg-white p-4 text-sm">
      {pending && <p className="mb-2 rounded-lg bg-amber-50 p-3 text-amber-900">
        Super Admin exception · {loginName(pending.selectedBy)} selected {counselorLabel(store.counselors, pending.counselorId)} for counseling after conversion. No counseling access yet.
      </p>}
      {student && <>
        {lead.converted_by_super_admin_id && <p>Direct conversion by {loginName(lead.converted_by_super_admin_id)}.</p>}
        {previous && <p className="mb-2 text-amber-900">Super Admin exception · {loginName(previous.selectedBy)} selected {counselorLabel(store.counselors, previous.counselorId)}.
          {previous.outcome === "activated" ? " Assigned at conversion." : " The selection was ineligible at conversion."}</p>}
        {!lead.assigned_counselor_id && <div className="flex flex-wrap items-center gap-3">
          {picker}
          <Button disabled={!choice} onClick={() => void save("assign")}>Assign counselor</Button>
        </div>}
      </>}
      {!student && superAdmin && <details open={!!pending}>
        <summary className="cursor-pointer font-semibold text-amber-900">Super Admin exceptions</summary>
        {!lead.branch_id ? <p className="mt-2">Choose a branch first.</p> : <>
          <p className="my-2">Optional. Select a caller now and one counselor for activation at conversion. Both may be the same person.</p>
          <div className="flex flex-wrap items-center gap-2">
            <Select className="w-60" aria-label="Caller for exception" value={selectedCaller} onChange={e => setCaller(e.target.value)}>
              <option value="">Choose caller</option>
              {callers.map(row => <option key={row.id} value={row.id}>{displayName(row.first_name, row.last_name, row.email)}{row.can_telecall ? " · Counselor" : ""}</option>)}
            </Select>
            {picker}
            <Button disabled={!choice || !callers.some(row => row.id === selectedCaller)} onClick={() => void save("plan")}>Save preselection</Button>
            {pending && <Button variant="secondary" onClick={() => void save("cancel")}>Remove preselection</Button>}
          </div>
          <div className="mt-4 border-t pt-3">
            <NextDegree {...degree}/>
            <Button variant="secondary" disabled={!degree.value || !!caller || !!choice} onClick={() => void save("convert")}>Convert directly</Button>
            <span className="ml-2 text-xs text-slate-600">Skips calling and qualification. Save any selection first.</span>
          </div>
        </>}
      </details>}
      {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}
    </fieldset>
  );
}
