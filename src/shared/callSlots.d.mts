export const CALL_HOURS: string[];
export function callDays(now?: Date): { date: string; times: string[] }[];
export function canCall(date: string, time: string, now?: Date): boolean;
export function plannedCall(lead: { next_follow_up_date?: string | null; next_follow_up_time?: string | null; closed_at?: string | null }, now?: Date): { date: string; time: string } | null;
