import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=file=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8');
test('BUG-10 caller and timestamp for both calling roles',()=>{
 for(const file of ['portals/counselor/counselor/MyLeads.tsx','portals/telecaller/screens/LeadWorkspace.tsx']) assert.match(source(file),/<LeadTimeline [^>]+callsOnly/);
 assert.match(source('shared/LeadTimeline.tsx'),/event.actor_name.*when\(event.occurred_at\)/);
});
