import test from "node:test";
import assert from "node:assert/strict";
import {fail} from "../server/lib/operations.mjs";
import {UserFacingError} from "../server/lib/UserFacingError.mjs";
import {whatsappFailure} from "../server/lib/whatsappUtil.mjs";
import {appLog,createLogger} from "../server/lib/log.mjs";

function response(){
  return {status(n){this.statusCode=n;return this},json(body){this.body=body},getHeader(){return "FM-QA"}};
}
test("Unexpected errors keep their status and diagnostic context on the server only",t=>{
  const log=t.mock.method(appLog,"exception",()=>{});
  for (const status of [400,403,409,500,502,503]){
    const error=Object.assign(new Error("QA detail",{cause:new Error("QA cause")}),{status});
    const res=response();
    fail(res,status,"request",error);
    assert.equal(res.statusCode,status);
    assert.equal(res.locals.opsError,error);
    assert.deepEqual(res.body,{error:"Something went wrong. Please retry. Ref FM-QA",requestId:"FM-QA"});
    assert.equal(log.mock.calls.at(-1).arguments[0],error);
  }
});
test("Intentional validation and permission messages remain exact",t=>{
  const log=t.mock.method(appLog,"exception",()=>{});
  for(const status of [400,401,403,404,409,429]){
    const res=response();
    fail(res,status,"request",new UserFacingError("QA validation."));
    assert.equal(res.statusCode,status);
    assert.deepEqual(res.body,{error:"QA validation."});
  }
  assert.equal(log.mock.callCount(),0);
});
test("Super Admin switches handles a failed read with the shared response",async t=>{
  process.env.DATABASE_URL ||= "postgresql://postgres@127.0.0.1:5433/qa";
  const {pool}=await import("../server/lib/db.mjs");
  const {default:router}=await import("../server/routes/superControls.mjs");
  const handler=router.stack.find(l=>l.route?.path==="/api/super/switches" && l.route.methods.get).route.stack.at(-1).handle;
  const failure=new Error("QA unexpected");
  t.mock.method(pool,"query",async()=>{throw failure});
  t.mock.method(appLog,"exception",()=>{});
  const res=response();
  await handler({user:{id:"QA"}},res);
  assert.equal(res.statusCode,500);
  assert.equal(res.locals.opsError,failure);
  assert.doesNotMatch(JSON.stringify(res.body),/QA unexpected/);
});

test("Server diagnostics keep the stack and nested cause with redaction",()=>{
  let output="";
  const log=createLogger({write(line){output+=line}});
  const error=new Error("QA user@example.test",{cause:new Error("QA cause")});
  log.exception(error,"FM-QA");
  const {causes}=JSON.parse(output);
  assert.ok(causes[0].frames.length);
  assert.equal(causes[1].message,"QA cause");
  assert.doesNotMatch(output,/user@example|file:\/\//);
});

for(const [status,message] of [
  [400,"Transfer failed. Nothing was moved."],
  [400,"Could not send the transfer request."],
  [400,"Catalogue operation failed. Check the file and retry."],
  [500,"Coverage could not be saved. Please refresh."],
]){
  test("Safe fallback: "+message,t=>{
    const log=t.mock.method(appLog,"exception",()=>{});
    const error=new Error("QA detail");
    const res=response();
    fail(res,status,"request",error,message);
    assert.equal(res.statusCode,status);
    assert.equal(res.body.error,message);
    assert.equal(res.body.requestId,"FM-QA");
    assert.equal(log.mock.calls[0].arguments[0],error);
    fail(res,409,"request",new UserFacingError("QA conflict"),message);
    assert.equal(res.body.error,"QA conflict");
    assert.equal(log.mock.callCount(),1);
  });
}

test("An accepted WhatsApp call with no message ID is reported as a failure",t=>{
  t.mock.method(appLog,"exception",()=>{});
  assert.equal(whatsappFailure(undefined,200).status,502);
  assert.equal(whatsappFailure({code:131026},400).status,400);
});
