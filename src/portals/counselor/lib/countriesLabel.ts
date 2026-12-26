/** Short country text for a list row: names up to three countries, then a count. */
export function countriesLabel(countries?: string[] | null) {
  if (!countries?.length) return "All countries";
  return countries.length > 3 ? `${countries.length} countries` : countries.join(", ");
}
