// Run with NODE_ENV=test and TEST_DATABASE_URL pointing at local PostgreSQL.
// Reuse only the seeded database. Each level gets a fresh Node process and pools.
import {fork} from 'node:child_process';
import {once} from 'node:events';
import {fixture,serveFixture} from './fixture.mjs';
import paths from './paths.js';
import {warmPools} from '../../server/lib/dbCapacity.mjs';

if(!process.send){
 await fixture(async({teams,pool})=>{
   await pool.query("ANALYZE catalog_programs");
   for(let trial=1;trial<=3;trial++)for(const users of [10,50]){
     const child=fork(new URL(import.meta.url),[],{stdio:['ignore','inherit','inherit','ipc']});
     child.send({teams,users,trial});
     const [code]=await once(child,'exit');
     if(code!==0)throw Error('Cold worker failed');
   }
 },true);
}else{
 const [{teams,users,trial}]=await once(process,'message');
 process.disconnect();
 if(process.env.NODE_ENV!=='test'||new URL(process.env.DATABASE_URL).hostname!=='127.0.0.1')throw Error('Local test only');
 const {pool}=await import('../../server/lib/db.mjs');
 const {getPool}=await import('../../server/student/postgres.ts');
 const started=performance.now();
 await warmPools(pool,getPool());
 const warmMs=Math.round(performance.now()-started);
 await serveFixture(async({call})=>{
   const entries=Object.entries({...paths,super:['super_admin','/api/state?view=dashboard']});
   const samples=[],errors={};
   let firstAdmin;
   await Promise.all(Array.from({length:users},async(_,i)=>{
     for(let j=0;j<2*entries.length;j++){
       const [key,[role,path]]=entries[(i+j)%entries.length];
       const start=performance.now();
       const res=await call(teams[(i+j)%2].tokens[role],path);
       const ms=Math.round(performance.now()-start);
       if(!i&&!j)firstAdmin={ms,status:res.status};
       samples.push({key,ms});
       if(res.status!==200)errors[res.status]=(errors[res.status]||0)+1;
       await new Promise(resolve=>setTimeout(resolve,500));
     }
   }));
   const p95=rows=>rows.map(r=>r.ms).sort((a,b)=>a-b)[Math.ceil(rows.length*.95)-1];
   const times=Object.fromEntries(entries.map(([key])=>[key,p95(samples.filter(r=>r.key===key))]));
   console.log('COLD',JSON.stringify({trial,users,warmMs,firstAdmin,requests:samples.length,p95:p95(samples),errors,times}));
 },teams,pool,getPool,true);
 await Promise.all([pool.end(),getPool().end()]);
}
