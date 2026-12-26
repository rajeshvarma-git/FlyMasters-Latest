import { apiUrl } from '@student/lib/apiBase';

/** The student's single conversation with Fly Masters — server/routes/cases.mjs. */

const SESSION_KEY = 'flymasters.student.session.v2';

function studentToken(): string {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return '';
    const parsed = JSON.parse(raw);
    if (parsed?.expires_at && Date.parse(parsed.expires_at) <= Date.now()) return '';
    return String(parsed?.access_token || '');
  } catch {
    return '';
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const token = studentToken();
  const res = await fetch(apiUrl(`/api${path}`), {
    cache: 'no-store',
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers || {}),
    },
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status===401 && token && token===studentToken()) {
      const {supabase}=await import('@student/integrations/supabase/client');
      if(token===studentToken())void supabase.auth.getSession();
    }
    const ref=res.headers.get('X-Request-Id') || payload.requestId;
    const message=(payload as {error?:string}).error || 'Request failed';
    throw new Error(message+(ref ? ' Ref '+ref : ''));
  }
  return payload as T;
}

export type CaseSenderRole = 'student' | 'ai' | 'telecaller' | 'counselor' | 'admin' | 'system';

export interface CaseMessage {
  id: string;
  kind: 'text' | 'system' | 'recommendations';
  sender_role: CaseSenderRole;
  sender_id: string | null;
  sender_name: string | null;
  body: string;
  data: { universities?: unknown[]; country?: string } | null;
  channel: 'app' | 'whatsapp';
  /** 'faq' when the AI answered from the FAQ/policy articles */
  client_message_id?: string;
  source: string | null;
  sources: string[];
  review_status: 'pending' | 'approved' | 'corrected' | null;
  reviewed_by_name: string | null;
  created_at: string;
}

export interface CaseOwner {
  role: 'ai' | 'telecaller' | 'counselor';
  id: string | null;
  name: string;
}

export function studentAlerts<T>(path:string, options?:{method?:string;body?:unknown}) {
  return call<T>(path,{method:options?.method, body:JSON.stringify(options?.body)});
}

export function getMyCase() {
  return call<{ conversation_id: string; owner: CaseOwner; summary_version: string | null; intake_field: string | null; intake_complete: boolean; messages: CaseMessage[] }>('/case/me');
}

export function sendCaseMessage(message: string, clientMessageId?: string, expectedField?: string | null, summaryVersion?: string | null) {
  return call<{ owner: CaseOwner; summary_version: string | null; intake_field: string | null; intake_complete: boolean; messages: CaseMessage[] }>('/case/me/messages', {
    method: 'POST',
    body: JSON.stringify({ message, summary_version: summaryVersion, expected_field: expectedField, ...(clientMessageId ? { client_message_id: clientMessageId } : {}) }),
  });
}

export function getMyCaseUnread() {
  return call<{ unread: number }>('/case/me/unread');
}

/** One university the AI matched to the student's profile (same list as in the chat). */
export interface RecommendedUniversity {
  id: string;
  name: string;
  location: string;
  programs: string[];
  tuitionFee: string;
  duration: string;
  deadline: string;
  languageReq: string;
  postStudyVisa: string;
  ranking: string;
  website?: string;
  imageUrl?: string | null;
  saved: boolean;
}

export interface MyRecommendations {
  known: { country: string; qualification: string; field: string; score: string; budget: string };
  /** Profile answers the AI still needs before it can match (e.g. "budget"). */
  missing: string[];
  chat_started: boolean;
  intake_complete: boolean;
  universities: RecommendedUniversity[];
}

export function getMyRecommendations() {
  return call<MyRecommendations>('/case/me/recommendations');
}
