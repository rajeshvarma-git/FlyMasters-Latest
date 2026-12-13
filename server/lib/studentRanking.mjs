// Called inside a transaction. Only reorder the authenticated student's existing saves.
export async function rankFavorites(client, userId, before, after) {
  if (!Array.isArray(before) || !Array.isArray(after) || !after.length ||
      before.length !== after.length || !after.every(id => typeof id === "string" && id) ||
      new Set(after).size !== after.length) return false;
  const { rows } = await client.query(`
    SELECT data FROM app_records WHERE table_name='user_favorites'
    AND data->>'user_id'=$1 ORDER BY id FOR UPDATE`, [String(userId)]);
  const current = [...new Set(rows.map(r => r.data)
    .sort((a,b) => (Number(a.preference_rank) || Infinity) - (Number(b.preference_rank) || Infinity)
      || String(a.created_at || '').localeCompare(String(b.created_at || ''))
      || String(a.university_id).localeCompare(String(b.university_id)))
    .map(row => String(row.university_id)))];
  const allowed = new Set(current);
  if (current.length !== before.length || current.some((id,i) => before[i] !== id || !allowed.has(after[i]))) return false;
  await client.query(`
    UPDATE app_records AS r SET data=jsonb_set(r.data,'{preference_rank}',to_jsonb(p.pos)), updated_at=now()
    FROM unnest($2::text[]) WITH ORDINALITY AS p(uni,pos)
    WHERE r.table_name='user_favorites' AND r.data->>'user_id'=$1
      AND r.data->>'university_id'=p.uni`, [String(userId), after]);
  return true;
}
