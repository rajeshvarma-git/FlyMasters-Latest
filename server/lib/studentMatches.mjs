const levels = [
  ["bachelors", "bachelor", "bsc", "ba", "btech", "bba", "bachelorofscience", "bachelorofarts"],
  ["masters", "master", "msc", "ma", "mba", "mtech", "ms", "masterofscience", "masterofarts"],
  ["phd", "doctorate", "doctorofphilosophy"], ["diploma"], ["certificate"],
];

export async function courseMatches(db, schools, known) {
  const target = String(known.target_degree || "").toLowerCase().replace(/[ .'’]/g, "");
  const degrees = levels.find(group => group.includes(target));
  const field = String(known.field || "").trim().toLowerCase().replace(/\s+/g, " ");
  const matches = new Map();
  // Skip ambiguous input, including punctuation-sensitive subjects such as C++.
  if (!schools.length || !degrees || !/^[a-z0-9 ]{2,100}$/.test(field) || field === "not sure") return matches;
  const { rows } = await db.query(`
    WITH candidates AS (
      SELECT DISTINCT data->>'university_id' AS school,
        concat_ws(' · ', nullif(trim(data->>'degree'),''), coalesce(nullif(trim(data->>'course'),''), nullif(trim(data->>'program_name'),'')), nullif(trim(data->>'specialization'),'')) AS title
      FROM app_records
      WHERE table_name = 'university_programs'
        AND data->>'university_id' = ANY($1::text[])
        AND coalesce(data->>'is_active','true') = 'true'
        AND regexp_replace(lower(data->>'degree'), '[ .''’]', '', 'g') = ANY($2::text[])
        AND EXISTS (SELECT 1 FROM unnest(ARRAY[data->>'course',data->>'specialization']) AS f(subject)
          WHERE strpos(' ' || regexp_replace(lower(subject), '[^[:alnum:]]+', ' ', 'g') || ' ', $3) > 0)
    )
    SELECT school, (array_agg(title ORDER BY title))[1:2] AS programs FROM candidates GROUP BY school
  `, [schools.map(u => String(u.id)), degrees, ' ' + field + ' ']);
  for (const row of rows) matches.set(row.school, row.programs);
  return matches;
}

export function topSchools(schools, matches) {
  return [...schools].sort((a,b) =>
    Number(matches.has(String(b.id))) - Number(matches.has(String(a.id))) ||
    (Number(a.ranking) || 9999) - (Number(b.ranking) || 9999) ||
    String(a.id).localeCompare(String(b.id))).slice(0,6);
}
