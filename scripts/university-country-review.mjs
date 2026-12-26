import {pathToFileURL} from 'node:url';
import pg from 'pg';
import {countryCode} from '../server/lib/catalog/parser.mjs';
// Verified campus addresses only. https://acd.iamu.edu/about-us/map-and-directions/
const campuses=new Map([['american college dublin','IE']]);
export function review(rows){
 return rows.flatMap(row=>{
  const name=row.name.toLowerCase().replace(/^[ '"“”‘’]+|[ '"“”‘’]+$/gu,'').replace(/\s+/g,' ');
  const code=countryCode(row.country_code);
  const expected=campuses.get(name)||code;
  if(expected && expected===countryCode(row.country)&&expected===code)return [];
  return [{...row,expected,reason:campuses.has(name)?'Verified campus':'Check country name against code'}];
 });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const url=new URL(process.env.DATABASE_URL);
 if(url.hostname!=='127.0.0.1'||url.search)throw Error('Use a local copy');
 const db=new pg.Client({connectionString:url.href});
 await db.connect();
 try{
  await db.query('BEGIN READ ONLY');
  const {rows}=await db.query('SELECT id,name,city,country,country_code FROM catalog_universities ORDER BY id');
  console.log(JSON.stringify({checked:rows.length,review:review(rows)}));
 }finally{await db.end()}
}
