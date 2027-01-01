import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=file=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8');
test('BUG-15 status controls fit the option text',()=>{
 assert.match(source('portals/telecaller/screens/Queue.tsx'),/sm:max-w-40" aria-label="Interest" value=\{status\}/);
 assert.match(source('portals/counselor/counselor/Applications.tsx'),/Application step"\s+className="min-h-10 max-w-full/);
});
