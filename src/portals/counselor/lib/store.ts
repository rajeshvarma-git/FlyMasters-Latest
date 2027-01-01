import { convertWithDegree } from "@shared/AcademicDetails";
import { useEffect, useState } from "react";
import type { JourneyEvent } from "@shared/applicationJourney";
import { api } from "@counselor/lib/api";

export interface LocalLead {
  closed_at?: string | null;
  next_follow_up_time?: string | null;
  case_message_count?: number;
  id: string;
  user_id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  lead_status: string;
  lead_stage: string;
  lead_source: string;
  priority: string;
  field_of_interest: string;
  academic_score: string;
  preferred_countries: string[];
  notes: string;
  next_follow_up_date: string | null;
  last_contact_date: string | null;
  conversion_date: string | null;
  created_at: string;
  assigned_counselor_id: string | null;
  assigned_telecaller_id?: string | null;
  entity_type: string;
}

export interface LocalConversation {
  id: string;
  student_id: string;
  counselor_id: string;
  last_message_at: string | null;
}

export interface LocalMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  receiver_id: string;
  message: string;
  is_read: boolean;
  created_at: string;
  updated_at?: string;
}

export interface LocalNotification {
  lead_id?: string;
  additional_data?: {student_id?:string; lead_id?: string | null};
  id: string;
  user_id: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
  type?: string;
  category?: string;
  action_url?: string;
}

export interface LocalDocument {
  countries?: string[];
  versions?: Pick<LocalDocument,"id"|"file_name"|"status"|"reviewed_at"|"admin_comments"|"created_at">[];
  id: string;
  user_id: string;
  document_type: string;
  file_name: string;
  file_path?: string;
  file_size?: number;
  mime_type?: string;
  status: string;
  archived: boolean;
  admin_comments?: string;
  reviewed_at?: string | null;
  created_at: string;
}

export interface LocalApplication {
  id: string;
  user_id: string;
  university_name: string;
  course_name: string;
  country: string;
  city: string;
  intake_term: string;
  reply_by?: string | null;
  priority_level: string;
  status: string;
  notes: string;
  counselor_comments: string;
  created_at: string;
  shortlist_id?: string;
  started_by?: string;
  submitted_at?: string | null;
  status_changed_at?: string | null;
}

export interface LocalShortlist {
  id: string;
  student_id: string;
  student_email?: string;
  counselor_id: string;
  university_id?: string;
  university_name: string;
  course_name: string;
  location: string;
  counselor_notes: string;
  created_at: string;
  status?: string;
  source?: string;
  student_consent?: boolean;
  student_decision?: string | null;
  student_decision_at?: string | null;
  application_id?: string | null;
  application_start_requested_at?: string | null;
}

export interface LocalLeave {
  id: string;
  counselor_id: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  reason: string;
  total_days: number;
  status: string;
}

export interface LocalAttendance {
  id: string;
  counselor_id: string;
  date: string;
  clock_in: string | null;
  clock_out: string | null;
  total_hours: number | null;
  status: string;
}

export interface LocalSalary {
  id: string;
  counselor_id: string;
  month: string;
  year: number;
  net_salary: number;
  notes: string;
}

export interface CounselorExtra {
  user_id: string;
  bio: string;
  specializations: string[];
  phone: string;
}

interface AppStore {
  convertedByMe?: {id:string; name:string; at:string}[];
  callingHistory?: import("../../../shared/CallingHistory").CallingEvent[];
  application_events: JourneyEvent[];
  leads: LocalLead[];
  conversations: LocalConversation[];
  messages: LocalMessage[];
  notifications: LocalNotification[];
  documents: LocalDocument[];
  applications: LocalApplication[];
  shortlists: LocalShortlist[];
  leave: LocalLeave[];
  attendance: LocalAttendance[];
  salary: LocalSalary[];
  counselorExtras: CounselorExtra[];
}

const listeners = new Set<() => void>();
let cache: AppStore = {
  application_events: [],
  leads: [],
  conversations: [],
  messages: [],
  notifications: [],
  documents: [],
  applications: [],
  shortlists: [],
  leave: [],
  attendance: [],
  salary: [],
  counselorExtras: [],
};

function emit() {
  listeners.forEach((fn) => fn());
}

export function subscribeStore(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function getStore() {
  return cache;
}

let loadError = "";
export async function refreshStore() {
  try {
    cache = await api<AppStore>("/state");
    loadError = "";
    emit();
  } catch (error) {
    loadError = error instanceof Error ? error.message : "The server did not return counselor records.";
    emit();
  }
}

export async function addLead(input: {
  counselorId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  field?: string;
  countries?: string;
}) {
  await api("/leads", { method: "POST", body: input });
  await refreshStore();
}

export async function updateLead(id: string, update: Partial<LocalLead>) {
  await api(`/leads/${id}`, { method: "PATCH", body: update });
  await refreshStore();
}

/** Log one call on a lead this counselor holds as its telecaller (same handler the Telecaller portal uses). */
export async function saveCallingDetails(id: string, body: Pick<LocalLead, "phone" | "field_of_interest" | "preferred_countries"> & { email?: string }) {
  const { fields } = await api<{ fields: typeof body }>(`/leads/${encodeURIComponent(id)}/details`, { method: "PATCH", body });
  cache = { ...cache, leads: cache.leads.map(row => row.id === id ? { ...row, ...fields } : row) };
  emit();
}

export async function logLeadCall(
  id: string,
  body: { outcome: string; note: string; lead_status: string; next_follow_up_date: string | null; next_follow_up_time?: string | null },
) {
  await api(`/leads/${id}/contact`, { method: "POST", body });
  await refreshStore();
}

export async function reopenLead(id: string) {
  await api(`/leads/${id}/reopen`, { method: "POST" });
  await refreshStore();
}

/** Convert a lead this counsellor holds as its telecaller (admin gave them telecalling work). */
export async function convertLeadAsTelecaller(id: string, degree:string) {
  await convertWithDegree(id, degree, target_degree => api(`/leads/${id}/convert`, { method: "POST", body: { target_degree } }));
  await refreshStore();
}

export async function claimLead(id: string, _counselorId: string) {
  await api(`/leads/${id}/claim`, { method: "POST" });
  await refreshStore();
}

export async function saveCounselorExtra(extra: CounselorExtra) {
  await api("/profile", {
    method: "PUT",
    body: {
      bio: extra.bio,
      specializations: extra.specializations,
      phone: extra.phone,
    },
  });
  await refreshStore();
}

export async function markNotificationsRead(_userId: string) {
  await api("/notifications/read", { method: "POST", body: {all:true} });
  await refreshStore();
}

export async function markNotificationRead(notificationId: string) {
  await api(`/notifications/${notificationId}/read`, { method: "POST" });
  await refreshStore();
}

export async function addLeave(row: Omit<LocalLeave, "id">) {
  await api("/leave", { method: "POST", body: row });
  await refreshStore();
}

export async function addAttendance(row: Omit<LocalAttendance, "id">) {
  await api("/attendance", { method: "POST", body: row });
  await refreshStore();
}

export async function updateAttendance(id: string, update: Partial<LocalAttendance>) {
  await api(`/attendance/${id}`, { method: "PATCH", body: update });
  await refreshStore();
}

export async function fetchStudentChecklist(studentId: string) {
  return api<{
    student_id: string;
    countries: string[];
    degree: string;
    items: Array<{
      document_type: string;
      description: string;
      country?: string; waived?: boolean; is_required: boolean;
      status: string;
      document_id: string | null;
      file_name: string | null;
      admin_comments: string;
      request_id: string | null;
      due_date?: string | null;
      request_sent: boolean;
      request_sent_at: string | null;
    }>;
    country_progress?: string;
    required_total: number;
    required_approved: number;
    not_uploaded: number;
    complete: boolean;
  }>(`/students/${studentId}/checklist`);
}

export async function requestStudentDocuments(studentId: string, documentTypes: string[], dueDate?:string|null) {
  return api<{ ok: boolean; requests: Array<{ id: string; document_type: string }>; skipped?: Array<{ document_type: string; reason: string }> }>(
    `/students/${studentId}/document-requests`,
    { method: "POST", body: { document_types: documentTypes, due_date:dueDate } },
  );
}

export async function fetchCountryDocumentsApproval(studentId: string) {
  return api<{ student_id: string; enabled: boolean }>(`/document-setup/students/${studentId}/country-documents-approval`);
}

export async function setCountryDocumentsApproval(studentId: string, enabled: boolean) {
  return api<{ student_id: string; enabled: boolean }>(`/document-setup/students/${studentId}/country-documents-approval`, {
    method: "PUT",
    body: { enabled },
  });
}

export type DocumentUploadAuthorization = {
  student_id: string;
  enabled: boolean;
  scope: "all" | "selected" | null;
  document_types: string[];
};

export async function fetchDocumentUploadAuthorization(studentId: string) {
  return api<DocumentUploadAuthorization>(`/document-setup/students/${studentId}/document-upload-authorization`);
}

/** `documentTypes` omitted → every applicable document; a list → only those. */
export async function setDocumentUploadAuthorization(studentId: string, enabled: boolean, documentTypes?: string[]) {
  return api<DocumentUploadAuthorization>(`/document-setup/students/${studentId}/document-upload-authorization`, {
    method: "PUT",
    body: { enabled, ...(documentTypes ? { document_types: documentTypes } : {}) },
  });
}

export async function addShortlist(row: Omit<LocalShortlist, "id" | "created_at">) {
  await api("/shortlists", { method: "POST", body: row });
  try {
    await refreshStore();
  } catch (error) {
    loadError = error instanceof Error ? error.message : "The server did not return counselor records.";
    emit();
  }
}

export async function startApplicationFromShortlist(id: string, intakeTerm = "", course = "") {
  await api(`/shortlists/${id}/start-application`, { method: "POST", body: { intake_term: intakeTerm, course_name: course } });
  await refreshStore();
}

export async function setDocumentStatus(id: string, status: string, comments?: string, filePath?: string) {
  await api(`/documents/${id}`, { method: "PATCH", body: { status, comments, file_path: filePath } });
  await refreshStore();
}

export async function fetchDocumentFile(id: string) {
  return api<{ fileName: string; dataUrl: string }>(`/documents/${id}/file`);
}

export async function setApplicationStatus(id: string, status: string, comments?: string, fields: {course_name?: string; intake_term?: string; reply_by?: string | null} = {}) {
  await api(`/applications/${id}`, { method: "PATCH", body: { status, comments, ...fields } });
  await refreshStore();
}

export async function ensureConversation(_counselorId: string, studentId: string) {
  const row = await api<LocalConversation>("/conversations", { method: "POST", body: { studentId } });
  await refreshStore();
  return row;
}

export async function sendLocalMessage(input: {
  conversationId: string;
  senderId: string;
  receiverId: string;
  message: string;
}) {
  await api("/messages", {
    method: "POST",
    body: {
      conversationId: input.conversationId,
      receiverId: input.receiverId,
      message: input.message,
    },
  });
  await refreshStore();
}

export async function editLocalMessage(messageId: string, message: string) {
  await api(`/messages/${messageId}`, {
    method: "PATCH",
    body: { message },
  });
  await refreshStore();
}

export async function markConversationRead(conversationId: string, _receiverId: string) {
  await api(`/conversations/${conversationId}/read`, { method: "POST" });
  await refreshStore();
}

let stopRefreshing: (() => void) | undefined;
function watchState() {
  let active = false;
  const refresh = async () => {
    if (active || document.hidden) return;
    active = true;
    try { await refreshStore(); } finally { active = false; }
  };
  const timer = window.setInterval(refresh, 30000);
  window.addEventListener("focus", refresh);
  return () => { window.clearInterval(timer); window.removeEventListener("focus", refresh); };
}

export function useLocalStore() {
  const [data, setData] = useState(getStore);
  useEffect(() => {
    const unsub = subscribeStore(() => setData({ ...getStore() }));
    stopRefreshing ??= watchState();
    return () => {
      unsub();
      if (!listeners.size) { stopRefreshing?.(); stopRefreshing = undefined; }
    };
  }, []);
  return {...data,loadError};
}
