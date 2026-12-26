import { searchUniversities, type SearchOptions } from './publicUniversities';

/** The countries the contact form offers: every catalogue country that has universities, then "Other". */
export function contactCountries(catalogue: SearchOptions['countries'] | undefined): string[] {
  const names = (catalogue || [])
    .filter((country) => country.n > 0)
    .map((country) => String(country.name || '').trim())
    .filter((name) => name && name.toLowerCase() !== 'other');
  return [...new Set(names), 'Other'];
}

/** Reads the catalogue's countries from the public search. A failed load leaves only "Other", so the form still works. */
export async function loadContactCountries(send: typeof fetch = fetch): Promise<string[]> {
  try {
    const page = await searchUniversities({ q: '', country: '', level: '', field: '', max_fee: '' }, 0, undefined, send);
    return contactCountries(page.options?.countries);
  } catch {
    return contactCountries(undefined);
  }
}
