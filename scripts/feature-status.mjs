import {writeFileSync} from "node:fs";
import {registry, portals} from "../src/shared/releaseStatus.ts";

const names = {admin:"Admin",super_admin:"Super Admin",branch_head:"Branch Head",accountant:"Accountant",
  counselor:"Counselor",telecaller:"Telecaller",student:"Student",partner:"Partner"};
const lines = ["# FlyMasters feature status", "",
  "Generated from [releaseStatus.ts](../../src/shared/releaseStatus.ts) with `node --import tsx scripts/feature-status.mjs`.",
  "", "Counts include shared features in each relevant portal, plus shortcuts and individual tabs. Routes are relative to each portal except shared entry points and legacy dashboard paths.",
  "", "Live means implemented in the route audit. Beta identifies restricted or unverified workflows. Neither classification means client acceptance. Phase 2 pages are read-only placeholders. HR is listed as Beta in the release plan and displays Soon when its runtime switch is off. No production switches were queried.",
  "", "| Portal | Live | Beta | Soon |", "|---|---:|---:|---:|"];
const rows = p=>registry.filter(f=>f.portals.includes(p));
for (const p of portals) {
  const counts=["live","beta","coming_soon"].map(status=>rows(p).filter(f=>f.status===status).length);
  lines.push("| "+[names[p],...counts].join(" | ")+" |");
}
for (const p of portals) {
  lines.push("", "## "+names[p],"","| Feature | Route | Status | Phase | What it does | Known issues or restrictions |","|---|---|---|---|---|---|");
  for (const f of rows(p).sort((a,b)=>a.route.localeCompare(b.route,"en")))
    lines.push("| "+[f.label,"`"+f.route+"`",f.status,f.phase,f.description,f.reason || "—"].join(" | ")+" |");
}
writeFileSync(new URL("../docs/delivery/feature-status.md",import.meta.url),lines.join("\n")+"\n");
