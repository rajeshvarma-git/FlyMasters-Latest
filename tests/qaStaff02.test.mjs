import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=file=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8');
test('BUG-02 mobile telecaller name',()=>{
 assert.match(source('portals/telecaller/screens/Layout.tsx'),/md:hidden[^>]*>\{displayName\(user/);
});
