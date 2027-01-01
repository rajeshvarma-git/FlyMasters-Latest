export type Role =
  | "student"
  | "telecaller"
  | "counselor"
  | "branch_head"
  | "accountant"
  | "admin"
  | "super_admin";

/** A branch as the API returns it. */
export interface Branch {
  id: string;
  name: string;
  code: string;
  city?: string | null;
  state?: string | null;
  area?: string | null;
  address?: string | null;
  phone?: string | null;
  is_active: boolean;
  is_head_office: boolean;
  staff_count?: number;
  lead_count?: number;
}

export interface AppUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  role: Role;
}

export interface AdminUser {
  branch_id?: string | null;
  branch_ids?: string[];
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  phone: string;
  country: string;
  role: Role;
  is_active: boolean;
  created_at: string;
}

export interface Counselor {
  branch_ids?: string[];
  id: string;
  auth_user_id?: string | null;
  email: string;
  first_name: string;
  last_name: string;
  phone: string;
  bio: string;
  specializations: string[];
  is_active: boolean;
  /** Their login is suspended ("access suspended"): never offered as someone to give work to. */
  suspended?: boolean;
  role?: Role;
  created_at: string | null;
}

export interface Telecaller {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  phone: string;
  is_active: boolean;
  created_at: string | null;
  /** A counsellor who may also be given telecaller work. */
  can_telecall?: boolean;
  /** Branches this person works in (sent by the server; empty for older records). */
  branch_ids?: string[];
  role?: string;
}

export interface Lead {
  closed_at?: string | null;
  closed_reason?: string | null;
  last_call_outcome?: string | null;
  next_follow_up_time?: string | null;
  convertedByName?:string;
  activity?:Array<{kind:string;actor_id:string;actor_name:string;occurred_at:string;calling:boolean;detail:{note?:string;outcome?:string}}>;
  caseMessages?:Array<{id:string;message:string;created_at:string;sender_id:string;sender_role?:string;source_id?:string}>;
  pending_counselor?: { counselorId: string; selectedAt: string; selectedBy: string } | null;
  counselor_override?: { counselorId: string; selectedBy: string; outcome: "activated" | "needs_assignment" } | null;
  converted_by_telecaller_id?: string | null;
  converted_by_super_admin_id?: string | null;
  id: string;
  user_id?: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  whatsapp_number?: string;
  whatsapp_verified?: boolean;
  whatsapp_verified_at?: string | null;
  field_of_interest: string;
  academic_score: string;
  preferred_countries: string[];
  assigned_counselor_id: string | null;
  assigned_telecaller_id: string | null;
  assigned_counselor_at?: string | null;
  assigned_telecaller_at?: string | null;
  referred_by_partner_id?: string | null;
  referred_by_name?: string | null;
  referred_by_type?: string | null;
  referral_code_entered?: string | null;
  referral_code_submitted?: string | null;
  referral_status?: string;
  entity_type: string;
  lead_status: string;
  lead_stage: string;
  lead_source: string;
  priority: string;
  notes: string;
  next_follow_up_date: string | null;
  last_contact_date: string | null;
  conversion_date: string | null;
  // Which branch owns this record. A portal signup arrives without one, and branch-scoped staff
  // cannot see a record that belongs to no branch, so the admin screen has to be able to show and
  // change it.
  branch_id?: string | null;
  created_at: string | null;
}

export interface DocumentRow {
  id: string;
  user_id: string;
  document_type: string;
  file_name: string;
  file_path?: string;
  status: string;
  archived: boolean;
  admin_comments?: string;
  reviewed_at?: string | null;
  created_at: string | null;
}

export interface ApplicationRow {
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
  created_at: string | null;
  submitted_at?: string | null;
  started_by?: string | null;
  counselor_id?: string | null;
  student_email?: string | null;
}

export interface ShortlistRow {
  id: string;
  student_id: string;
  counselor_id: string;
  university_name: string;
  course_name: string;
  location: string;
  counselor_notes: string;
  status: string;
  created_at: string | null;
}

export interface ConversationRow {
  id: string;
  student_id: string;
  counselor_id: string;
  last_message_at?: string | null;
}

export interface TelecallerConversationRow {
  id: string;
  student_id: string;
  telecaller_id: string;
  last_message_at?: string | null;
  created_at?: string | null;
}

export interface TelecallerMessageRow {
  id: string;
  conversation_id: string;
  sender_id: string;
  receiver_id: string;
  message: string;
  is_read: boolean;
  created_at: string;
  source?: "portal" | "whatsapp";
  whatsapp_message_id?: string;
}

export interface WhatsAppConversationRow {
  id: string;
  lead_id: string;
  user_id?: string;
  phone_number: string;
  assigned_staff_id?: string;
  staff_role?: "counselor" | "telecaller" | "admin" | "";
  last_message_at?: string | null;
  created_at?: string | null;
}

export interface WhatsAppMessageRow {
  id: string;
  conversation_id: string;
  direction: "inbound" | "outbound";
  kind?: "system" | "";
  body: string;
  wa_message_id?: string;
  staff_id?: string;
  is_read: boolean;
  created_at: string;
}

export interface MessageRow {
  id: string;
  conversation_id: string;
  sender_id: string;
  receiver_id: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface LeaveRow {
  id: string;
  counselor_id: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  reason: string;
  total_days: number;
  status: string;
  applied_on?: string;
}

export interface AttendanceRow {
  id: string;
  counselor_id: string;
  date: string;
  clock_in: string | null;
  clock_out: string | null;
  total_hours: number | null;
  status: string;
}

export interface SalaryRow {
  id: string;
  counselor_id: string;
  month: string;
  year: number;
  net_salary: number;
  notes: string;
}

export interface NotificationRow {
  action_url?: string;
  id: string;
  user_id: string;
  title: string;
  message: string;
  is_read?: boolean;
  created_at: string;
}

export interface UniversityRow {
  id: string;
  name: string;
  country: string;
  city: string;
  ranking?: number;
  is_active?: boolean;
  is_tie_up?: boolean;
  website_url?: string;
}

export interface UniversityProgramRow {
  id: string;
  university_id: string;
  university_name: string;
  program_name: string;
  country: string;
  degree: string;
  course: string;
  specialization: string;
  location: string;
  city: string;
  region: string;
  duration: string;
  fee: string;
  language: string;
  program_description: string;
  eligibility: string;
  career: string;
  deadline: string;
  source_file?: string;
  is_active?: boolean;
}

export interface UniversityProgramsPage {
  rows: UniversityProgramRow[];
  total: number;
  limit: number;
  offset: number;
}

export interface CatalogCountryRow {
  name: string;
  university_count: number;
  program_count: number;
}

export interface CatalogUniversityRow {
  name: string;
  /** Catalogue id of the university; what its information is stored against. */
  university_id?: string | null;
  location: string;
  program_count: number;
}

export interface CatalogDegreeRow {
  name: string;
  program_count: number;
}

export interface ChecklistRow {
  id: string;
  document_type: string;
  description: string;
  is_required: boolean;
  is_active: boolean;
  max_file_size_mb: number;
  allowed_file_types: string[];
  display_order: number;
}

export interface ChatSessionRow {
  id: string;
  user_id?: string;
  is_completed?: boolean;
  created_at?: string;
}

export interface ChatMessageRow {
  id: string;
  session_id?: string;
  role?: string;
  content?: string;
  created_at?: string;
}

export interface AdminState {
  temporaryCoverage?: {id:string; branch_name:string; ends_at:string}[];
  assignmentActivity?: { id: string; actor_id: string; actor_role: string; created_at: string;
    entity_id: string; kind: string; from?: string; to?: string; reason?: string }[];
  users: AdminUser[];
  counselors: Counselor[];
  telecallers: Telecaller[];
  leads: Lead[];
  documents: DocumentRow[];
  applications: ApplicationRow[];
  applicationEvents?: import("@shared/applicationJourney").JourneyEvent[];
  shortlists: ShortlistRow[];
  conversations: ConversationRow[];
  messages: MessageRow[];
  telecallerConversations: TelecallerConversationRow[];
  telecallerMessages: TelecallerMessageRow[];
  whatsappConversations: WhatsAppConversationRow[];
  whatsappMessages: WhatsAppMessageRow[];
  leave: LeaveRow[];
  attendance: AttendanceRow[];
  salary: SalaryRow[];
  notifications: NotificationRow[];
  universities: UniversityRow[];
  universityProgramCount: number;
  checklists: ChecklistRow[];
  chatSessions: ChatSessionRow[];
  chatMessages: ChatMessageRow[];
}
