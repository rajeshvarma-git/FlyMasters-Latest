export const bands=['Safe','Good fit','Stretch'];
// Only use an explicit assessment. Destination matches and rankings do not imply admission odds.
export function bandFor(school){
  const value=String(school.fit_band ?? school.match_band ?? '').trim().replace(/_/g,' ').toLowerCase();
  return bands.find(band=>band.toLowerCase()===value) ?? 'Unrated';
}

export function suits(row,info,level,intake){
  const levels=[row.degree_level,...(row.programs||info?.programs||[]).map(p=>p.degree_level)];
  const periods=[row.intake,...(row.intakes||info?.intakes||[]).map(i=>i.period||i)];
  const patterns={Bachelors:/bachelor|undergraduate|^ug$/i,Masters:/master|^m[. ]?sc|^mba$/i,PhD:/ph[. ]?d|doctoral/i,Diploma:/diploma/i};
  return (!level||levels.some(l=>l&&patterns[level]?.test(l))) &&
    (!intake||periods.some(i=>String(i||'').toLowerCase().includes(intake.toLowerCase())));
}
