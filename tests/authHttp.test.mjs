import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import {once} from "node:events";
import {protectHttp} from "../server/lib/httpProtection.mjs";
import {identityInput} from "../server/lib/identityInput.mjs";

test("portal requests have security headers, canonical contact fields and a JSON body limit", async () => {
  const app=express();
  protectHttp(app,[], "1kb",{enforce:true});
  app.use(identityInput);
  app.get(/.*/,(_req,res)=>res.type("html").send("<main>fixture</main>"));
  app.post(/.*/, (req,res)=>res.json(req.body));
  const server=app.listen(0,"127.0.0.1");
  try {
    await once(server,"listening");
    for(const route of ["student/universities","student/profile","admin","counselor","telecaller/queue","partner","accountant","privacy","terms","delete-account"]){
      const html=await fetch("http://127.0.0.1:"+server.address().port+"/"+route);
      const policy=html.headers.get("content-security-policy");
      assert.match(policy,/script-src 'self';/);
      assert.match(policy,/connect-src [^;]*ingest.us.sentry.io/);
      assert.match(policy,/img-src [^;]*data: blob:/);
    }
    const post=(path,body)=>fetch("http://127.0.0.1:"+server.address().port+"/api/"+path,{
      method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)
    });
    for(const path of ["users","partners","auth/signup","auth/telecaller-signup","telecaller/leads","leads"]){
      const response=await post(path,{email:" QA@EXAMPLE.test ",phone:"09876543210"});
      assert.equal(response.status,200);
      assert.equal(response.headers.get("x-powered-by"),null);
      assert.equal(response.headers.get("x-frame-options"),"DENY");
      assert.equal(response.headers.get("x-content-type-options"),"nosniff");
      for(const key of ["strict-transport-security","referrer-policy","content-security-policy"])
        assert.ok(response.headers.get(key));
      assert.deepEqual(await response.json(),{email:"qa@example.test",phone:"+919876543210"});
      assert.equal((await post(path,{email:"x@y"})).status,400);
      assert.equal((await post(path,{phone:"hello"})).status,400);
    }
    const large=await post("users",{value:"x".repeat(2048)});
    assert.equal(large.status,413);
    assert.deepEqual(await large.json(),{error:"Request too large."});
  } finally {server.close();}
});
