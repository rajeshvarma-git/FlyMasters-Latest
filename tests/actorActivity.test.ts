import test from "node:test";
import assert from "node:assert/strict";
import {actorWork,studentChat} from "../src/portals/admin/lib/actorActivity";
import type {Lead} from "../src/portals/admin/lib/types";

test("Dasari fixture keeps Telecaller1 credit after reassignment and counts case messages once",()=>{
 const actor={actor_id:"user-123",actor_name:"Telecaller1",occurred_at:"2026-12-01T10:00:00Z",calling:true,detail:{}};
 const message={id:"old",message:"Hello",sender_id:"student",created_at:actor.occurred_at};
 const lead={id:"case",first_name:"Dasari",assigned_counselor_id:"counsellor2",
  activity:[{...actor,kind:"call"},{...actor,kind:"conversion"}],
  caseMessages:[{...message,id:"copy",source_id:"private_messages:old"},
    {...message,id:"new",message:"Welcome",created_at:"2026-12-02T11:10:00Z"}]} as Lead;
 const work=actorWork([lead],{id:"profile-id",auth_user_id:"user-123"});
 assert.equal(work.handled,1);
 assert.equal(work.calls[0].actor,"Telecaller1");
 assert.equal(work.converted.length,1);
 assert.equal(actorWork([lead],{id:"counsellor2"}).calls.length,0);
 const messages=studentChat(lead,[message]);
 assert.deepEqual(messages.map(m=>m.id),["copy","new"]);
 assert.equal(messages.at(-1)?.created_at,"2026-12-02T11:10:00Z");
});
