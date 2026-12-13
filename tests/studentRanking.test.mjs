import test from "node:test";
import assert from "node:assert/strict";
import { rankFavorites } from "../server/lib/studentRanking.mjs";

test("rank only saved IDs in the student's current order", async () => {
  const writes = [];
  const client = { async query(sql, args) {
    assert.equal(args[0],"student");
    if (sql.includes("UPDATE app_records")) writes.push(args[1]);
    return { rows: ["c","b","a"].map(id => ({data:{university_id:id, preference_rank:id==="c"?1:null}})) };
  }};
  const ids = ["c","a","b"];
  for (const order of [["x","a","b"],["a","a","c"],["a"],null]) {
    assert.equal(await rankFavorites(client,"student",ids,order),false);
  }
  assert.equal(await rankFavorites(client,"student",["a","c","b"],ids),false);
  assert.equal(await rankFavorites(client,"student",ids,["b","c","a"]),true);
  assert.deepEqual(writes,[["b","c","a"]]);
});
