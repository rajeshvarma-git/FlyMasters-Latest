import {writeFileSync} from "node:fs";
import {registry, portals, legacyAdminTarget} from "../src/shared/releaseStatus.ts";

const names = {admin:"Admin",super_admin:"Super Admin",branch_head:"Branch Head",accountant:"Accountant",
  counselor:"Counselor",telecaller:"Telecaller",student:"Student",partner:"Partner"};
const lines = ["# FlyMasters feature status", "",
  "- **live** — Works within current permissions and switches. QA may still be pending.",
  "- **beta** — Works with the listed known issue.",
  "- **coming_soon** — Deferred and blocked. Only staff Salary keeps a Soon menu entry.",
  "- **retired** — Old staff URL redirected to the current portal.", "",
  "| Portal | Live | Beta | Soon | Retired |", "|---|---:|---:|---:|---:|"];
const rows = p=>registry.filter(f=>f.portals.includes(p));
for (const p of portals) {
  const counts=["live","beta","coming_soon","retired"].map(status=>rows(p).filter(f=>f.status===status).length);
  lines.push("| "+[names[p],...counts].join(" | ")+" |");
}
lines.push("", "Counts include tabs and shortcuts. Shared entries count once per applicable role. HR needs its portal switch. Retired paths refer to the old staff dashboard only.");
for (const p of portals) {
  lines.push("", "## "+names[p],"","| Status | Features |","|---|---|");
  for(const status of ["live","beta","coming_soon"]) {
    const items=rows(p).filter(f=>f.status===status).sort((a,b)=>a.label.localeCompare(b.label,"en"));
    if(status==="beta") {
      for(const f of items) lines.push("| beta | "+f.label+" — "+f.reason+" |");
    } else {
      for(let i=0;i<items.length;i+=6)
        lines.push("| "+status+" | "+items.slice(i,i+6).map(f=>items.some(other=>other!==f && other.label===f.label) ? f.label+" (`"+f.route+"`)" : f.label).join(", ")+" |");
    }
  }
}
lines.push("", "## Retired routes", "", "| Old staff URL | Destination |", "|---|---|");
for(const f of registry.filter(f=>f.status==="retired").sort((a,b)=>a.route.localeCompare(b.route,"en")))
  lines.push("| `"+f.route+"` | `"+legacyAdminTarget(f.route)+"` |");
lines.push("", "Regenerate with `node --import tsx scripts/feature-status.mjs` from [the registry](../../src/shared/releaseStatus.ts).");
writeFileSync(new URL("../docs/delivery/feature-status.md",import.meta.url),lines.join("\n")+"\n");
