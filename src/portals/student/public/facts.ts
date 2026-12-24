/**
 * Numbers shown on public pages. Keep them here so every page agrees.
 * Catalogue counts come from our own data. Company figures were confirmed by the owner on 24 Dec 2026.
 */
export const destinations=['Australia','Canada','France','Germany','Hungary','Ireland','Italy','Nepal','New Zealand','UK','USA'] as const;
const names:Record<string,string>={UK:'United Kingdom',USA:'United States'};
export const destinationName=(country:string)=>names[country]||country;
export const destinationSlug=(country:string)=>destinationName(country).toLowerCase().replaceAll(' ','-');
export const findDestination=(slug='')=>destinations.find(country=>
  destinationSlug(country)===slug.toLowerCase() || country.toLowerCase()===slug.toLowerCase());
export const universitiesIn=(country:string)=>'/universities?country='+encodeURIComponent(country);
export const publicFacts=[
  ['50,000+','Students guided'],
  ['98%','Success rate'],
  ['1,700+','Universities to compare'],
  [String(destinations.length),'Study destinations'],
] as const;
