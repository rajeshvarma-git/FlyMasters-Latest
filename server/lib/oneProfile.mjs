const blank = value => value == null || value === "" || (Array.isArray(value) && !value.length);

/**
 * One person has one profile. Staff can save study details before the student signs up, which makes a
 * profile of its own; when the login joins the case there are two, and nothing could be saved any more.
 * The student's own profile stays. It takes over what only the other one knows. The other one is kept
 * for the record, no longer linked to the person. Returns the profile that stays, or null.
 */
export async function oneProfile(client, userId) {
  const { rows } = await client.query(
    `SELECT id,data FROM app_records WHERE table_name='profiles' AND data->>'user_id'=$1
       AND coalesce(data->>'merged_into','')=''
     ORDER BY (data->>'student_self_signup' IS NOT DISTINCT FROM 'true') DESC, created_at DESC, id FOR UPDATE`, [String(userId)]);
  if (!rows.length) return null;
  const [kept, ...others] = rows;
  const filled = {};
  for (const other of others) {
    for (const [key, value] of Object.entries(other.data))
      if (!blank(value) && blank(kept.data[key]) && !Object.hasOwn(filled, key)) filled[key] = value;
    await client.query(`UPDATE app_records SET data=(data-'user_id')||jsonb_build_object('merged_into',$2::text,'merged_user_id',$3::text),
      updated_at=now() WHERE id=$1 AND table_name='profiles'`, [other.id, kept.id, String(userId)]);
  }
  if (Object.keys(filled).length)
    await client.query("UPDATE app_records SET data=data||$2::jsonb,updated_at=now() WHERE id=$1 AND table_name='profiles'", [kept.id, JSON.stringify(filled)]);
  return { ...kept.data, ...filled, id: kept.id };
}
