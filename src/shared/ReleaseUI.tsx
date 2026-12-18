import { useEffect, useState, type ReactNode } from "react";
import { apiBase } from "./lib/apiBase";
import { Link, useLocation } from "react-router-dom";
import { registry, resolveFeature, type Feature, type Portal, type Switches } from "./releaseStatus";

let pending: Promise<Partial<Switches>> | undefined;
function useFeature(portal:Portal, route:string) {
  const [flags,setFlags] = useState<Partial<Switches>>();
  const item = resolveFeature(portal,route,flags);
  useEffect(()=>{
    if (!item?.flag) return;
    pending ??= fetch(apiBase()+"/api/version").then(r=>r.json()).then(data=>data.features || {}).catch(()=>({}));
    let current=true;
    pending.then(value=>{if(current) setFlags(value)});
    return ()=>{current=false};
  },[item?.flag]);
  return item?.flag && !flags ? undefined : item;
}

export function ReleaseBadge({portal,route}:{portal:Portal;route:string}) {
  const item=useFeature(portal,route);
  if (!item || item.status==="live") return null;
  return <span title={item.reason} className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-800">
    {item.status==="beta" ? "Beta" : "Soon"}
  </span>;
}

export function ComingSoon({item}:{item:Feature}) {
  return <section className="mx-auto my-8 max-w-xl rounded-xl border bg-white p-6 text-slate-900">
    <h1 className="text-xl font-semibold">{item.label}</h1>
    <p className="my-3">{item.description}</p>
    <strong>{item.phase==="Phase 2" ? "Planned for Phase 2" : "Currently disabled for this portal"}</strong>
    <p className="mt-2 text-sm">{item.reason}</p>
  </section>;
}

export function ReleaseGate({portal,children,route}:{portal:Portal; children:ReactNode; route?:string}) {
  const location=useLocation();
  const path=route || location.pathname;
  const item=useFeature(portal,path);
  if (!item && resolveFeature(portal,path)?.flag) return <p>Checking availability…</p>;
  return item?.status==="coming_soon" ? <ComingSoon item={item}/> : <>{children}</>;
}

export function PlannedLinks({portal,paths}:{portal:Portal;paths:string[]}) {
  return <nav aria-label="Planned features" className="grid gap-2 p-3 text-sm">
    {registry.filter(f=>f.portals.includes(portal) && paths.includes(f.route)).map(f=>
      <Link key={f.key} to={portal==="student"?"/student"+f.route:f.route}>
        {f.label}<ReleaseBadge portal={portal} route={f.route}/>
      </Link>)}
  </nav>;
}
