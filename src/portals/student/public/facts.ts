/**
 * The only numbers public pages may show. Each one can be checked in our own catalogue.
 * Placement, success-rate and award claims stay off the site until Fly Masters supplies proof.
 */
export const destinations=['Australia','Canada','France','Germany','Hungary','Ireland','Italy','Nepal','New Zealand','UK','USA'] as const;
const names:Record<string,string>={UK:'United Kingdom',USA:'United States'};
export const destinationName=(country:string)=>names[country]||country;
export const destinationSlug=(country:string)=>destinationName(country).toLowerCase().replaceAll(' ','-');
export const findDestination=(slug='')=>destinations.find(country=>
  destinationSlug(country)===slug.toLowerCase() || country.toLowerCase()===slug.toLowerCase());
export const universitiesIn=(country:string)=>'/universities?country='+encodeURIComponent(country);
export const publicFacts=[
  [String(destinations.length),'Study destinations'],
  ['1,700+','Universities to compare'],
  ['189,000+','Courses in our catalogue'],
  ['2016','The year we started'],
] as const;
