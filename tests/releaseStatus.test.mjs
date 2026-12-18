import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {legacyAdminTarget,registry,portals,resolveFeature} from "../src/shared/releaseStatus.ts";
const read=name=>readFileSync(new URL("../src/portals/"+name,import.meta.url),"utf8");
test("release records have unique keys, routes, descriptions and reasons for limitations",()=>{
  assert.equal(new Set(registry.map(f=>f.key)).size,registry.length);
  for(const portal of portals){
    const rows=registry.filter(f=>f.portals.includes(portal));
    assert.ok(rows.length);
    assert.equal(new Set(rows.map(f=>f.route)).size,rows.length,portal);
    for(const f of rows) assert.ok(f.description && f.label && (f.status==="live" || f.reason),f.key);
  }
});
test("each portal screen is classified including nested student and legacy screens",()=>{
  function check(portal,file,prefix=""){
    for(const [,path] of read(file).matchAll(/<Route\s+path="([^"]+)"/g)){
      if(path==="*" || path.endsWith("/*") && file==="student/App.tsx") continue;
      const route=prefix+"/"+path.replace(/^\//,"").replace(/\/\*$/,"");
      assert.ok(registry.some(f=>f.portals.includes(route==="/controls"?"super_admin":portal)&&f.route===route),portal+route);
    }
  }
  for(const p of ["admin","counselor","telecaller","partner","student"]) check(p,p+"/App.tsx");
  const base="student/components/dashboard/";
  check("student",base+"student/StudentLayout.tsx","/student");
  check("admin",base+"sections/AdminSection.tsx","/dashboard/admin");
  for(const [slug,file] of [["chat","ChatMonitoringAdmin"],["marketing","MarketingAutomationAdmin"],["outreach","UniversityOutreachAdmin"]])
    check("admin",base+"admin/"+file+".tsx","/dashboard/admin/"+slug);
});
test("salary never opens with HR, role switches only enable their own live screens",()=>{
  const flags={hr:true,telecallerHr:true,counselorHr:true};
  for(const role of portals.filter(p=>!["student","partner"].includes(p)))
    assert.equal(resolveFeature(role,"/Salary/",flags).status,"coming_soon");
  for(const role of ["telecaller","counselor"]){
    assert.equal(resolveFeature(role,"/leave",{hr:true}).status,"coming_soon");
    assert.equal(resolveFeature(role,"/attendance",flags).status,"live");
  }
});
test("student tab keys are recognized on the first URL update",()=>{
  const source=read("admin/admin/Studentdetail.tsx").split("const TAB_KEYS: Tab[] = ").at(-1);
  const keys=JSON.parse(source.split(";")[0]);
  for(const [,key] of source.matchAll(/\{ key: "([^"]+)", label:/g)) assert.ok(keys.includes(key),key);
  assert.match(source,/const tab = parseTab/);
  assert.match(source,/onClick=\{\(\) => selectTab\(key\)\}/);
});

test("old admin URLs point only to canonical screens",()=>{
  for (const [path,to] of [["admin/document-review","/admin/documents"],["admin/db-test","/admin"],["admin/debug","/admin"],["shortlists","/admin/shortlists"],["admin/unknown","/admin"]])
    assert.equal(legacyAdminTarget("/dashboard/"+path),to);
  assert.ok(registry.filter(f=>f.route.startsWith("/dashboard/")).every(f=>f.status==="retired"));
  assert.doesNotMatch(read("student/pages/Dashboard.tsx"),/DashboardSidebar|DashboardContent/);
});
