import http from 'k6/http';
import {sleep} from 'k6';
import {Trend,Rate} from 'k6/metrics';
import paths from './paths.js';

const base=__ENV.FM_BASE;
if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(base)) throw Error('Loopback fixture only');
const teams=JSON.parse(__ENV.FM_FIXTURE);
const names=Object.keys(paths);
const thresholds={}, timings={}, errors={};
for(const name of names){
  timings[name]=new Trend(name+'_ms',true);
  errors[name]=new Rate(name+'_errors');
  thresholds[name+'_ms']=['p(95)<1000'];
  thresholds[name+'_errors']=['rate<0.01'];
}
export const options={vus:50,duration:'5m',thresholds,discardResponseBodies:true};
export default function(){
  const name=names[(__VU+__ITER)%names.length];
  const [role,path]=paths[name];
  const token=teams[__VU%teams.length][role];
  const r=http.get(base+path,{headers:{Authorization:'Bearer '+token},redirects:0});
  timings[name].add(r.timings.duration);
  errors[name].add(r.status!==200);
  if(r.status!==200) console.warn(name, r.status);
  sleep(1);
}
