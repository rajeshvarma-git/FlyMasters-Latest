// One phone number for Fly Masters, kept in one file. Old numbers must not come back.
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync,statSync} from "node:fs";
import {PHONE_DISPLAY,PHONE_LINK,WHATSAPP_DISPLAY,whatsappLink} from "../src/portals/student/lib/contact.ts";
const root=new URL("../",import.meta.url).pathname;
const files=dir=>readdirSync(dir).flatMap(name=>{const path=dir+"/"+name;return statSync(path).isDirectory()?files(path):/\.(tsx?|mjs)$/.test(name)?[path]:[];});
test("call and WhatsApp buttons use the Fly Masters number",()=>{
  assert.equal(PHONE_DISPLAY,"+91 95021 27788");
  assert.equal(WHATSAPP_DISPLAY,"+91 95021 27788");
  assert.equal(PHONE_LINK,"tel:+919502127788");
  assert.match(whatsappLink("Hi"),/^https:\/\/wa\.me\/919502127788\?/);
});
test("no page or server message still has an old number, or its own copy of a call link",()=>{
  for(const path of [...files(root+"src"),...files(root+"server")]){
    const text=readFileSync(path,"utf8"),name=path.slice(root.length);
    assert.doesNotMatch(text,/90104 ?25365|92595 ?97979/,name);
    if(name.startsWith("src/portals/student/")&&!name.endsWith("lib/contact.ts")) assert.doesNotMatch(text,/tel:\+?\d/,name);
  }
});
