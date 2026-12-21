export const bands=['Safe','Good fit','Stretch'];
// Only use an explicit assessment. Destination matches and rankings do not imply admission odds.
export function bandFor(school){
  const value=String(school.fit_band ?? school.match_band ?? '').trim().replace(/_/g,' ').toLowerCase();
  return bands.find(band=>band.toLowerCase()===value) ?? 'Unrated';
}
