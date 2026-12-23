import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=file=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8');
test('BUG-01 empty student rate',()=>{
 assert.match(source('portals/counselor/counselor/CounselorHome.tsx'),/students.length \? `\$\{rate\}%` : "—"/);
});
