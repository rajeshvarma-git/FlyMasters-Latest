// Aliases are search hints only. Never rewrite the catalogue or a saved school ID.
const known = new Map([
  ['mit','massachusetts institute of technology'],
  ['ucl','university college london'],
  ['oxford','university of oxford'],
]);
export const plain = value => String(value || '').normalize('NFKC').toLowerCase()
  .replace(/['’]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();

export function schoolMatch(name, location, query, words) {
  const title = plain(name);
  const alias = known.get(plain(query));
  const text = title + ' ' + plain(location);
  const exact = alias && (title === alias || title === alias + ' ' + plain(query));
  const left = exact ? [] : words.filter(word => !text.includes(word) &&
    !(known.has(word) && title === known.get(word)));
  const score = exact ? 4 : title === plain(query) ? 3 :
    words.every(word => title.includes(word)) ? 2 : !left.length ? 1 : 0;
  return {left,score};
}

export function filterSchools(rows, query) {
  if (!query.trim()) return rows;
  const words = plain(query).split(' ').filter(Boolean);
  return rows.map(row => ({row,...schoolMatch(row.name,row.location,query,words)}))
    .filter(hit => !hit.left.length).sort((a,b) => b.score-a.score).map(hit => hit.row);
}
