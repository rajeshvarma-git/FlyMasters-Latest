/** Country pages for the public site, worked out from the university catalogue when no written guide exists yet. */
export type CatalogueCountry = { name: string; n: number };
export type Destination = { country: string; title: string; universities: number; href: string };

// The catalogue uses short names for these; the site shows the full name.
const TITLES: Record<string, string> = { USA: "United States", UK: "United Kingdom", UAE: "United Arab Emirates" };
const ALSO: Record<string, string> = { "united-states-of-america": "USA", america: "USA", us: "USA", "great-britain": "UK", britain: "UK" };

const slugify = (value: string) => String(value ?? "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/** The address part for a catalogue country: "USA" is /destinations/united-states. */
export const destinationSlug = (country: string) => slugify(TITLES[country] || country);

/** The catalogue country an address means, or null when it is not a country that has universities. */
export function destinationFor(slug: string | undefined, countries: CatalogueCountry[]): Destination | null {
  const wanted = slugify(slug ?? "");
  if (!wanted) return null;
  const found = countries.find((country) => country.n > 0
    && (destinationSlug(country.name) === wanted || slugify(country.name) === wanted || ALSO[wanted] === country.name));
  if (!found) return null;
  return { country: found.name, title: TITLES[found.name] || found.name, universities: found.n, href: "/universities?country=" + encodeURIComponent(found.name) };
}
