const levels = [
  ["bachelors", "bachelor", "bsc", "ba", "btech", "bba", "bachelorofscience", "bachelorofarts"],
  ["masters", "master", "msc", "ma", "mba", "mtech", "ms", "masterofscience", "masterofarts"],
  ["phd", "doctorate", "doctorofphilosophy"], ["diploma"], ["certificate"],
];

export async function courseMatches(db, schools, known, sameCountry = (a, b) => a === b) {
  const target = String(known.target_degree || "").toLowerCase().replace(/[ .'’]/g, "");
  const degrees = levels.find(group => group.includes(target));
  const field = String(known.field || "").trim().toLowerCase().replace(/\s+/g, " ");
  const matches = new Map();
  // Skip ambiguous input, including punctuation-sensitive subjects such as C++.
  if (!schools.length || !degrees || !/^[a-z0-9 ]{2,100}$/.test(field) || field === "not sure") return matches;
  const { rows } = await db.query(`
    WITH candidates AS (
      SELECT DISTINCT data->>'university_id' AS school, nullif(trim(data->>'country'),'') AS country,
        concat_ws(' · ', nullif(trim(data->>'degree'),''), coalesce(nullif(trim(data->>'course'),''), nullif(trim(data->>'program_name'),'')), nullif(trim(data->>'specialization'),'')) AS title
      FROM catalog_records
      WHERE table_name = 'university_programs'
        AND data->>'university_id' = ANY($1::text[])
        AND coalesce(data->>'is_active','true') = 'true'
        AND regexp_replace(lower(data->>'degree'), '[ .''’]', '', 'g') = ANY($2::text[])
        AND EXISTS (SELECT 1 FROM unnest(ARRAY[data->>'course',data->>'specialization',data->>'program_name']) AS f(subject)
          WHERE strpos(' ' || regexp_replace(lower(subject), '[^[:alnum:]]+', ' ', 'g') || ' ', $3) > 0)
    )
    SELECT school, country, (array_agg(title ORDER BY title))[1:2] AS programs FROM candidates GROUP BY school, country ORDER BY school, country
  `, [schools.map(u => String(u.id)), degrees, ' ' + field + ' ']);
  const countries = new Map(schools.map(u => [String(u.id), u.country]));
  for (const row of rows) {
    if (row.country && !sameCountry(row.country, countries.get(row.school))) continue;
    matches.set(row.school, [...new Set([...(matches.get(row.school) || []), ...row.programs])].slice(0, 2));
  }
  return matches;
}

export function topSchools(schools, matches) {
  return [...schools].sort((a,b) =>
    Number(matches.has(String(b.id))) - Number(matches.has(String(a.id))) ||
    (Number(a.ranking) || 9999) - (Number(b.ranking) || 9999) ||
    String(a.id).localeCompare(String(b.id))).slice(0,6);
}
