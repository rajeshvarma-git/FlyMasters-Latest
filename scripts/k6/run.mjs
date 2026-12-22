import {fixture} from './fixture.mjs';
import paths from './paths.js';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
await fixture(async({teams,base,call})=>{
  let failed=false;
  for(const t of teams) for(const [role,path] of Object.values(paths)){
    const r=await call(t.tokens[role],path);
    console.log(t.code,path,r.status,r.text.length);
    if(r.status!==200) failed=true;
  }
  if(failed)throw Error('Preflight failed');
  const child=spawn(process.env.K6_BIN||'k6',['run','--quiet','--no-usage-report','scripts/k6/launch.js'],{
    stdio:'inherit',env:{...process.env,FM_BASE:base,FM_FIXTURE:JSON.stringify(teams.map(t=>t.tokens))}
  });
  process.exitCode=(await once(child,'exit'))[0]??1;
},true);
