import { plain } from '../../../src/shared/schoolSearch.mjs';

const groups = {
  Bachelors: 'bachelor bachelors undergraduate undergrad ug ba bsc bs bba bcom btech beng be bca barch bfa llb',
  Masters: 'master masters postgraduate postgrad graduate pg ma ms msc mba meng mtech mca mcom mph mfa llm',
  PhD: 'phd doctorate doctoral dphil',
  Diploma: 'diploma pgdip pgd',
  Certificate: 'certificate cert pgcert',
};
const levels = new Map(Object.entries(groups).flatMap(([level, labels]) =>
  labels.split(' ').map(label => [label,level])));
const compact = value => plain(value).replaceAll(' ','');
export const levelOf = value => levels.get(compact(value)) ||
  levels.get(plain(value).split(' ')[0]) || 'Other';

// Same canonical groups for the staff picker and SQL filter. Imported text stays intact.
export function levelFilter(column, level) {
  // SQL fragments contain only the constants defined above, never input text.
  const key = `regexp_replace(lower(${column}), '[^a-z]', '', 'g')`;
  const aliases = groups[level];
  if (!aliases) return levelSQL(column)+" = 'Other'";
  const prefix = {Bachelors:'^(bachelor|undergraduate)',Masters:'^(master|postgraduate)',PhD:'^doctoral'}[level];
  return `(${key} IN ('${aliases.split(' ').join("','")}')${prefix ? " OR "+key+" ~ '"+prefix+"'" : ''})`;
}

export function levelSQL(column) {
  return 'CASE '+Object.keys(groups).map(label =>
    `WHEN ${levelFilter(column,label)} THEN '${label}'`).join(' ')+" ELSE 'Other' END";
}

export function searchTerms(text) {
  const tokens = plain(text).replace(/united kingdom/g,'uk').replace(/united states( of america)?/g,'usa')
    .replace(/\b(cs|cse)\b/g,'computer science').replace(/\bai\b/g,'artificial intelligence')
    .split(' ').filter(Boolean);
  const words = tokens.filter(w => !['of','at','in','the','for','and'].includes(w));
  const level = words.find(w => levels.has(w) && w !== 'be');
  return {level:levels.get(level), words:(words.length ? words : tokens).filter(w=>w!==level).slice(0,10)};
}

export function feeLabel(row) {
  const text = String(row.fee_text || row.fee || row.fee_amount || '').trim();
  return text && row.fee_currency && /^[0-9.,]+$/.test(text) ? row.fee_currency+' '+text : text;
}
