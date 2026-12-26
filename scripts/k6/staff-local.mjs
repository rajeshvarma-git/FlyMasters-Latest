import {fixture} from './fixture.mjs';
import paths from './paths.js';
import {publicUniversities,readFilters} from '../../server/lib/catalog/publicSearch.mjs';
await fixture(async({teams,pool,call})=>{
 await pool.query("update catalog_universities set country='Canada' where country_code='C0';update catalog_programs set level='masters';analyze catalog_programs");
 for(let i=0;i<3;i++){
 const start=performance.now(),page=await publicUniversities(pool,readFilters({country:'Canada',level:'Masters'}));
 console.log('Canada',page.total,performance.now()-start);
 }
 const list=Object.entries({...paths,super:['super_admin','/api/state?view=dashboard']});
 for(const n of [10,50]){
 const stats={},errors=[];
 await Promise.all(Array.from({length:n},async(_,i)=>{
 for(let j=0;j<list.length*2;j++){
 const [key,[role,url]]=list[(i+j)%list.length],start=performance.now();
 const res=await call(teams[(i+j%2)%2].tokens[role],url);
 (stats[key]??=[]).push(performance.now()-start);
 if(res.status!==200)errors.push([key,res.status]);
 await new Promise(r=>setTimeout(r,500));
 }
 }));
 const p95=v=>v.sort((a,b)=>a-b)[Math.ceil(v.length*.95)-1];
 const all=Object.values(stats).flat();
 const rate=errors.length/all.length;
 console.log({users:n,requests:all.length,errors:errors.length,p95:Math.round(p95(all))});
 console.table(Object.fromEntries(Object.entries(stats).map(([name,v])=>[name,Math.round(p95(v))])));
 if(rate>=0.01||p95(all)>=1000)process.exitCode=1;
 }
},true);
