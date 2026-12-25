import {UserFacingError} from "./UserFacingError.mjs";
// Serialize with map_document_setup so simultaneous saves see the winner.
export async function checkDocumentName(client, name, countries, { masterId, setup = false } = {}) {
  const args = [name, countries];
  await client.query("SELECT pg_advisory_xact_lock(hashtext(lower(trim($1::text))||document_scope_key($2::text[])))", args);
  const result = await client.query(`
    SELECT 1 FROM document_master d
    WHERE lower(trim(d.name))=lower(trim($1::text))
      AND document_scope_key(d.country_scope)=document_scope_key($2::text[])
      AND ($3::uuid IS NULL OR d.id<>$3)
      AND (NOT $4 OR EXISTS (
        SELECT 1 FROM document_setup_map m JOIN app_records r ON r.id=m.setup_id
        WHERE m.master_id=d.id AND r.data->>'is_active' IS DISTINCT FROM 'false'
      )) LIMIT 1`, [...args, masterId || null, setup]);
  if (result.rowCount) throw Object.assign(new UserFacingError("This document name already exists for these countries."), { status: 409 });
}
