import test from "node:test";
import assert from "node:assert/strict";
import {readApprovals} from "../src/portals/admin/admin/readApprovals.ts";

test("Approvals counts both pending queues after each transfer decision and permanent deletion",async()=>{
  const work=[{count:4},{count:6}], accounts=[{id:"QA"}];
  const get=async path=>{
    if(path==="/config/deletion-requests") return accounts.slice();
    assert.equal(path,"/super/transfer-requests?status=pending");
    return {items:work.slice(),total:work.length};
  };
  assert.equal((await readApprovals(get)).count,3);
  work.pop();
  assert.equal((await readApprovals(get)).count,2);
  work.pop();
  assert.equal((await readApprovals(get)).count,1);
  accounts.pop();
  assert.equal((await readApprovals(get)).count,0);
});

test("Approvals includes transfers beyond the page, and hides incomplete totals on failure",async()=>{
  const work={items:Array(100).fill({count:1}),total:102};
  const queue=await readApprovals(async path=>path.includes("transfer")?work:[{}]);
  assert.equal(queue.count,103);
  for(const kind of ["transfer","deletion"]){
    const partial=await readApprovals(async path=>{
      if(path.includes(kind))throw new Error("QA");
      return path.includes("transfer")?work:[{}];
    });
    assert.equal(partial.count,undefined);
    assert.ok(partial.deletions || partial.transfers);
  }
});
