// BUG-110: the owner tabs on the Admin Leads list keep whole words on a narrow phone. The strip scrolls
// sideways instead of squeezing a tab until its label breaks.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const page = readFileSync(new URL("../src/portals/admin/admin/Leads.tsx", import.meta.url), "utf8");

test("the Leads owner tabs scroll sideways and never break a label", () => {
  const strip = page.match(/<div role="tablist" aria-label="Lead owner" className="([^"]+)"/);
  assert.ok(strip, "the tab strip is marked as a tab list");
  for (const cls of ["overflow-x-auto", "max-w-full", "!flex-nowrap"]) assert.ok(strip[1].split(" ").includes(cls), "strip has " + cls);
  const tabs = [...page.matchAll(/role="tab" aria-selected=\{owner === "(all|telecaller|counselor)"\}[\s\S]*?className=\{`([^$`]+)\$\{/g)];
  assert.deepEqual(tabs.map(t => t[1]), ["all", "telecaller", "counselor"]);
  for (const [, name, cls] of tabs) for (const need of ["shrink-0", "whitespace-nowrap"]) assert.ok(cls.split(" ").includes(need), name + " tab has " + need);
});
