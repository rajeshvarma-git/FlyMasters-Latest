import { levelSQL, levelFilter, levelOf, searchTerms, feeLabel } from './searchTerms.mjs';
export function catalogReads(pool){
  function catalogFilters({ country = "", university = "", degree = "", course = "" } = {}) {
    const clauses = [];
    const params = [];
    let index = 1;

    const exact = [
      ["country", country],
      ["university_name", university],

      ["course", course],
    ];
    for (const [field, value] of exact) {
      const text = String(value || "").trim();
      if (!text) continue;
      clauses.push(`lower(${field}) = lower($${index})`);
      params.push(text);
      index += 1;
    }

    if (degree) {
      clauses.push(levelFilter('degree',levelOf(degree)));
    }
    const where = clauses.length ? `AND ${clauses.join(" AND ")}` : "";
    return { where, params };
  }

  async function searchUniversityPrograms({
    q = "",
    country = "",
    university = "",
    degree = "",
    course = "",
    limit = 100,
    offset = 0, advisor,
  } = {}) {
    const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 500);
    const safeOffset = Math.max(Number(offset) || 0, 0);
    let { where, params } = catalogFilters({ country, university, degree, course });
    let order="",source="catalog_search";
    if (!advisor && String(q||'').trim()) {
      const terms = searchTerms(q);
      if (terms.level) {
        where += ' AND '+levelFilter('degree',terms.level);
      }
      // Keep separate indexed programme and school predicates for global searches.
      if (!university && terms.words.length) {
        params.push('%'+terms.words.shift()+'%');
        const term='$'+params.length;
        source=`(
          SELECT * FROM catalog_search WHERE program_name ILIKE ${term} OR course ILIKE ${term} OR specialization ILIKE ${term}
          UNION
          SELECT * FROM catalog_search WHERE university_name ILIKE ${term} OR country ILIKE ${term} OR location ILIKE ${term}
        ) hits`;
      }
      for (const word of terms.words) {
        params.push('%'+word+'%');
        const term='$'+params.length;
        where += ` AND (program_name ILIKE ${term} OR course ILIKE ${term} OR specialization ILIKE ${term}
          OR university_name ILIKE ${term} OR country ILIKE ${term} OR location ILIKE ${term})`;
      }
    }
    if(advisor){
      params=[country,advisor.aliases,advisor.terms];
      where="AND is_active AND ($1='' OR lower(country)=lower($1)) AND lower(degree)=ANY($2::text[]) AND EXISTS (SELECT 1 FROM unnest($3::text[]) t WHERE strpos(lower(concat_ws(' ',program_name,course,specialization)),t)>0)";
      order="CASE WHEN strpos(lower(concat_ws(' ',program_name,course,specialization)),($3::text[])[1])>0 THEN 0 ELSE 1 END,";
    }
    const listParams = [...params, safeLimit, safeOffset];
    const limitIndex = params.length + 1;
    const offsetIndex = params.length + 2;

    const onlyCountry=![q,university,degree,course].some(v=>String(v||"").trim());
    const [rowsResult, countResult] = await Promise.all([
      pool.query(
        `SELECT id
         FROM ${source}
         WHERE true
         ${where}
         ORDER BY ${order}lower(course), lower(specialization), lower(program_name),id
         LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
        listParams,
      ),
      advisor ? Promise.resolve({rows:[{count:0}]}) : pool.query(
        onlyCountry ? `SELECT coalesce(sum(n),0)::int AS count FROM catalog_school_totals WHERE true ${where}` :
        `SELECT COUNT(*)::int AS count
         FROM ${source}
         WHERE true
         ${where}`,
        params,
      ),
    ]);
    const ids=rowsResult.rows.map(row=>row.id);
    const details=ids.length ? (await pool.query("SELECT id,data FROM catalog_records WHERE table_name='university_programs' AND id=ANY($1::text[])",[ids])).rows : [];
    const byId=new Map(details.map(row=>[row.id,row]));
    return {
      rows: ids.map(id=>byId.get(id)).filter(Boolean).map((row) => {
        const data = row.data && typeof row.data === "object" ? row.data : {};
        return { ...data, fee: feeLabel(data), id: data.id || row.id };
      }),
      total: Number(countResult.rows[0]?.count || 0),
      limit: safeLimit,
      offset: safeOffset,
    };
  }

  // Schools without program rows can still be recommended at university level.
  const directory = `(SELECT * FROM catalog_school_totals UNION ALL
    SELECT data->>'country',data->>'name',id,coalesce(data->>'city',data->>'location'),0::bigint
    FROM catalog_records WHERE table_name='universities' AND data->>'is_active' IS DISTINCT FROM 'false'
      AND trim(data->>'name')<>'') directory`;

  async function catalogCountries() {
    const result = await pool.query(
      `SELECT
         country AS name,
         COUNT(DISTINCT university_name)::int AS university_count,
         SUM(n)::int AS program_count
       FROM ${directory}
       WHERE coalesce(country, '') <> ''
       GROUP BY country
       ORDER BY lower(country)`,
    );
    return result.rows.map((row) => ({
      name: row.name || "Unknown",
      university_count: Number(row.university_count || 0),
      program_count: Number(row.program_count || 0),
    }));
  }

  async function catalogUniversities(country) {
    const result = await pool.query(
      `SELECT
         university_name AS name,
         coalesce(MAX(university_id) FILTER (WHERE n=0),MAX(university_id)) AS university_id,
         MAX(location) AS location,
         SUM(n)::int AS program_count
       FROM ${directory}
       WHERE lower(country) = lower($1)
       GROUP BY university_name
       ORDER BY lower(university_name)`,
      [country],
    );
    return result.rows.map((row) => ({
      name: row.name || "Unknown",
      university_id: row.university_id || null,
      location: row.location || "",
      program_count: Number(row.program_count || 0),
    }));
  }

  async function catalogDegrees(country, university) {
    const result = await pool.query(
      `SELECT
         ${levelSQL('degree')} AS name,
         COUNT(*)::int AS program_count
       FROM catalog_search
       WHERE lower(country) = lower($1)
         AND lower(university_name) = lower($2)
       GROUP BY 1 ORDER BY 1`,
      [country, university],
    );
    return result.rows.map((row) => ({
      name: row.name || "Other",
      program_count: Number(row.program_count || 0),
    }));
  }
  return {searchUniversityPrograms,catalogCountries,catalogUniversities,catalogDegrees};
}
