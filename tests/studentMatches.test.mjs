import test from "node:test";
import assert from "node:assert/strict";
import { courseMatches, topSchools } from "../server/lib/studentMatches.mjs";

const schools = Array.from({ length: 8 }, (_, i) => ({ id: i+1, ranking: i+1 }));
test("use intended degree and prioritize matches before the six-card limit", async () => {
  const db = { async query(sql, [ids, degrees, phrase]) {
    assert.equal(ids.length, 8);
    assert.ok(degrees.includes("msc") && !degrees.includes("btech"));
    assert.equal(phrase, " computer science ");
    return {rows:[{school:"8", programs:["MSc · Computer Science"]}]};
  }};
  const matches = await courseMatches(db, schools, {qualification:"BTech", target_degree:"Master’s", field:"Computer  Science"});
  assert.deepEqual(topSchools(schools,matches).map(u=>u.id), [8,1,2,3,4,5]);
  assert.equal(matches.get("8")[0],"MSc · Computer Science");
});
test("unknown intent never infers a degree from education history", async () => {
  for (const known of [{qualification:"BTech",field:"Business"}, {target_degree:"Masters",field:"Not sure"}, {target_degree:"Masters",field:"C++"}]) {
    assert.equal((await courseMatches(null, schools, known)).size,0);
  }
});
