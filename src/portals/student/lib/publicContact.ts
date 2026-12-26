import { apiUrl } from './apiBase';

export type ContactResult = { ok: boolean; message: string };
const FIELDS = ['name', 'phone', 'email', 'country', 'level', 'message'] as const;

/** The form's fields, trimmed, under the names the server's contact route reads. */
export function contactFields(data: FormData) {
  const field = (key: string) => String(data.get(key[0].toUpperCase() + key.slice(1)) ?? data.get(key) ?? '').trim();
  return Object.fromEntries(FIELDS.map((key) => [key, field(key)])) as Record<(typeof FIELDS)[number], string>;
}

/** Saves a public enquiry through POST /api/public/contact. Always answers with something to show the visitor. */
export async function sendContact(data: FormData, send: typeof fetch = fetch): Promise<ContactResult> {
  let response: Response;
  try {
    response = await send(apiUrl('/api/public/contact'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(contactFields(data)) });
  } catch {
    return { ok: false, message: 'Your message could not be sent. Check your internet and try again.' };
  }
  const body = await response.json().catch(() => ({}));
  if (response.ok) return { ok: true, message: 'Thank you. Your message has reached our team. We will get back to you within 24 hours.' };
  return { ok: false, message: typeof body?.error === 'string' && body.error ? body.error : 'Your message could not be sent. Please try again, or call or WhatsApp us.' };
}
