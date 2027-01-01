export type ReportReason = { code: string; label: string; level: "now" | "today"; private?: boolean };
export const REPORT_REASONS: ReportReason[];
export const REPORT_ABOUT: { code: string; label: string }[];
export function reportReason(code: unknown): ReportReason | null;
export function reasonLabel(code: unknown): string;
export function aboutLabel(code: unknown): string;
