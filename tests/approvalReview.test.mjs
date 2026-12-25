import test from "node:test";
import assert from "node:assert/strict";
import {fail} from "../server/lib/operations.mjs";
import {appLog} from "../server/lib/log.mjs";
import {UserFacingError,clientMessage} from "../server/lib/UserFacingError.mjs";
import {friendlyWhatsAppError} from "../server/lib/whatsappUtil.mjs";
import {createWhatsAppService} from "../server/lib/whatsappService.mjs";
import {deliveryStatusPatch} from "../server/lib/waDelivery.mjs";

process.env.DATABASE_URL ||= "postgresql://postgres@127.0.0.1:5433/qa";
Object.assign(process.env,{STUDENT_WHATSAPP_UPDATES:"true",WHATSAPP_PHONE_NUMBER_ID:"QA",
  WHATSAPP_ACCESS_TOKEN:"QA",WHATSAPP_OUTREACH_TEMPLATE_NAME:"QA",WHATSAPP_OUTREACH_TEMPLATE_BUTTON:"true"});
const {pool}=await import("../server/lib/db.mjs");
const {deliverToWhatsApp}=await import("../server/routes/cases.mjs");
const {allocateReferralCode}=await import("../server/lib/partners.mjs");
const phone="919000000000";
const raw="QA provider detail";
const failure=code=>({ok:false,status:400,json:async()=>({error:{message:raw,code}})});
const lead={id:"QA",first_name:"QA",phone};
const service=outreachTemplateName=>createWhatsAppService({
  config:{accessToken:"QA",phoneNumberId:"QA",outreachTemplateName},
  jsonTable:async()=>[],jsonUpsert:async(_,row)=>row,reportFailure:()=>{},
});
const send=svc=>svc.sendLeadMessage({lead,text:"QA",staffId:"QA"});

for(const [code,pattern] of [[131026,/not reachable/],[131047,/24 hours/],[999999,/^WhatsApp send failed\.$/]]){
  test("Case and lead message show safe delivery reason "+code,async t=>{
    const log=t.mock.method(appLog,"exception",()=>{});
    t.mock.method(globalThis,"fetch",async()=>failure(code));
    let saved;
    t.mock.method(pool,"query",async(sql,args)=>{
      if(sql.includes("INSERT INTO app_records")){
        assert.equal(args[1],"case_messages");
        saved=JSON.parse(args[2]);
        return {rows:[{id:args[0],data:saved}]};
      }
      return {rows:[],rowCount:0};
    });
    const row={id:"QA",sender_role:"counselor",body:"QA"};
    await deliverToWhatsApp({whatsapp_phone:phone,whatsapp_last_inbound_at:new Date().toISOString()},[row]);
    assert.match(saved.wa_error,pattern);
    assert.equal(row.wa_error,saved.wa_error);
    assert.doesNotMatch(JSON.stringify(saved),/QA provider/);
    await assert.rejects(send(service("")),error=>{
      assert.ok(error instanceof UserFacingError);
      assert.equal(error.code,code);
      assert.equal(error.status,400);
      assert.equal(clientMessage(error),saved.wa_error);
      return true;
    });
    const receipt=deliveryStatusPatch({},{status:"failed",timestamp:123,errors:[{code,message:raw}]});
    assert.equal(receipt.wa_error,saved.wa_error);
    assert.ok(log.mock.calls.some(call=>call.arguments[0].message.includes(raw)));
  });
}

test("Template shape retry and closed-window outreach retain routing codes",async t=>{
  t.mock.method(pool,"query",async()=>({rows:[],rowCount:0}));
  t.mock.method(appLog,"exception",()=>{});
  const codes=[131047,132000,131026];
  const payloads=[];
  t.mock.method(globalThis,"fetch",async(_,options)=>{
    payloads.push(JSON.parse(options.body));
    return failure(codes.shift());
  });
  await assert.rejects(send(service("QA")),{code:131026,status:400,message:/not reachable/});
  assert.deepEqual(payloads.map(p=>p.type),["text","template","template"]);
  assert.deepEqual(payloads.slice(1).map(p=>p.template.components.length),[2,1]);
  assert.match(friendlyWhatsAppError(raw,100),/phone number ID/);
  assert.match(friendlyWhatsAppError(raw,190),/token/);
});
test("Student template keeps the provider code and HTTP status without the response payload",async t=>{
  const {getPool}=await import("../server/student/postgres.ts");
  const {sendWhatsAppOtpTemplate}=await import("../server/student/whatsapp.ts");
  t.mock.method(getPool(),"query",async()=>({rows:[],rowCount:0}));
  t.mock.method(appLog,"exception",()=>{});
  t.mock.method(globalThis,"fetch",async()=>failure(131026));
  await assert.rejects(sendWhatsAppOtpTemplate(phone,"QA"),error=>{
    assert.equal(error.code,131026);
    assert.equal(error.status,400);
    assert.match(clientMessage(error),/not reachable/);
    assert.doesNotMatch(JSON.stringify(error),/QA provider/);
    return true;
  });
});
test("Referral allocation exhaustion is an intentional message",async t=>{
  t.mock.method(pool,"query",async()=>({rows:[{}]}));
  await assert.rejects(allocateReferralCode("QA"),{constructor:UserFacingError,message:"Could not allocate a unique referral code. Try a different name."});
});
