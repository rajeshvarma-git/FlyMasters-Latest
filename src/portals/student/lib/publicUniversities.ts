import { apiUrl } from './apiBase';

export type PublicCourse = {
  id: string; name: string; level?: string | null; duration?: string | null; fee_text?: string | null;
  ielts?: string | null; scholarship?: boolean | null; intakes?: string[] | null;
};
export type PublicUniversity = {
  ids: string[]; name: string; country?: string | null; city?: string | null; type?: string | null; website?: string | null;
  rank?: number | null; rank_year?: string | null; programs_total: number; programs: PublicCourse[];
};
export type SearchOptions = { countries: { name: string; n: number }[]; levels: string[]; fields: string[] };
export type SearchPage = {
  rows: PublicUniversity[]; total: number; more: boolean; similar: boolean; currency: string | null; options?: SearchOptions;
};
export type SearchFilters = { q: string; country: string; level: string; field: string; max_fee: string };

async function read<T>(path: string, filters: SearchFilters, extra: [string, string][], signal?: AbortSignal, send: typeof fetch = fetch): Promise<T> {
  const params = new URLSearchParams(extra);
  for (const [key, value] of Object.entries(filters)) if (value.trim()) params.set(key, value.trim());
  const response = await send(apiUrl(path) + '?' + params, { signal }).catch((problem) => {
    if (signal?.aborted) throw problem;
    throw new Error('Universities could not load. Check your internet and try again.');
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || 'Universities could not load. Please try again.');
  return body;
}

export const searchUniversities = (filters: SearchFilters, offset: number, signal?: AbortSignal, send: typeof fetch = fetch) =>
  read<SearchPage>('/api/public/universities', filters, [['offset', String(offset)]], signal, send);
export const universityCourses = (ids: string[], filters: SearchFilters, offset: number) =>
  read<{ rows: PublicCourse[]; more: boolean }>('/api/public/universities/courses', filters, [['offset', String(offset)], ...ids.map((id): [string, string] => ['id', id])]);
