// One order for student saves, server reorder checks and staff views.
export function rankedIds(rows) {
  return [...new Set([...rows].sort((a,b) =>
    (Number(a.preference_rank) || Infinity) - (Number(b.preference_rank) || Infinity)
    || String(a.created_at || '').localeCompare(String(b.created_at || ''))
    || String(a.university_id).localeCompare(String(b.university_id)))
    .map(row => String(row.university_id)))];
}
