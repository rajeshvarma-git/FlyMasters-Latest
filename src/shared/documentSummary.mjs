// One student-facing row per file type. Keep every destination's gate independent.
export function documentSummary(items) {
  const groups = new Map();
  for (const row of items) {
    const key = row.document_type.trim().toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return [...groups.values()].map(rows => {
    const required = rows.filter(r => r.is_required);
    const relevant = required.length ? required : rows;
    const current = relevant.find(r => !['approved','accepted','not_required'].includes(r.status)) || relevant[0];
    return {...current, is_required:required.length>0,
      mandatory_countries:[...new Set(required.map(r=>r.country).filter(Boolean))],
      country:[...new Set(rows.map(r=>r.country).filter(Boolean))].join(', '),
      request_id:rows.find(r=>r.request_id)?.request_id,
      due_date:rows.find(r=>r.request_id)?.due_date,
      request_sent:rows.some(r=>r.request_sent)};
  });
}
