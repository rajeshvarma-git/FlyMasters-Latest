import { rankedIds } from "../../src/shared/rankedIds.mjs";

export async function readRankedChoices(client, userId) {
  if (!userId) return [];
  const { rows } = await client.query(`
    SELECT f.data->>'university_id' AS university_id, f.data->>'preference_rank' AS preference_rank,
           f.data->>'created_at' AS created_at, u.data->>'name' AS name
    FROM app_records f LEFT JOIN catalog_records u
      ON u.table_name='universities' AND u.id=coalesce((SELECT current_id FROM catalog_resolved_ids WHERE old_id=f.data->>'university_id' LIMIT 1),f.data->>'university_id') AND coalesce(u.data->>'is_active','true')='true'
    WHERE f.table_name='user_favorites' AND f.data->>'user_id'=$1
      AND nullif(f.data->>'university_id','') IS NOT NULL`, [String(userId)]);
  const names = new Map(rows.map(row => [row.university_id, row.name]));
  return rankedIds(rows).map((id, index) => ({
    rank: index + 1, name: names.get(id) || "Unavailable university",
  }));
}

// Called inside a transaction. Only reorder the authenticated student's existing saves.
export async function rankFavorites(client, userId, before, after) {
  if (!Array.isArray(before) || !Array.isArray(after) || !after.length ||
      before.length !== after.length || !after.every(id => typeof id === "string" && id) ||
      new Set(after).size !== after.length) return false;
  await client.query("SELECT pg_advisory_xact_lock(hashtext('favorites:' || $1))", [String(userId)]);
  const { rows } = await client.query(`
    SELECT data FROM app_records WHERE table_name='user_favorites'
    AND data->>'user_id'=$1 ORDER BY id FOR UPDATE`, [String(userId)]);
  const current = rankedIds(rows.map(row => row.data));
  const allowed = new Set(current);
  if (current.length !== before.length || current.some((id,i) => before[i] !== id || !allowed.has(after[i]))) return false;
  await client.query(`
    UPDATE app_records AS r SET data=jsonb_set(r.data,'{preference_rank}',to_jsonb(p.pos)), updated_at=now()
    FROM unnest($2::text[]) WITH ORDINALITY AS p(uni,pos)
    WHERE r.table_name='user_favorites' AND r.data->>'user_id'=$1
      AND r.data->>'university_id'=p.uni`, [String(userId), after]);
  return true;
}
