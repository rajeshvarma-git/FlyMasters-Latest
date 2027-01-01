export type LeadDocument = { id: string | null; name: string; state: "good" | "problem" | "waiting" | "missing"; note: string; at: string | null; canOpen: boolean; fileName: string };
export type LeadProfile = { documents: LeadDocument[]; choices: { rank: number; name: string }[]; replies: number; connected: number; /** The last few call and staff notes, as one text. */ notes?: string };
type Lead = { first_name?: string; last_note?: string | null; unread?: number; no_answer_count?: number; last_contact_date?: string | null; preferences?: unknown };
export function mayOpen(name: unknown): boolean;
export function leadSigns(lead: Lead, profile: LeadProfile, missing?: string[]): { good: string[]; back: string[]; interest: "hot" | "warm" | "cold" };
export function nextAdvice(lead: Lead, profile: LeadProfile, missing?: string[]): { title: string; why: string; button?: string; message?: string; open?: "messages" };
