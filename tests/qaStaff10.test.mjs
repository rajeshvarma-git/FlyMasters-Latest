import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=file=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8');
test('BUG-10 caller and timestamp for both calling roles',()=>{
 assert.match(source('portals/counselor/counselor/MyLeads.tsx'),/<LeadTimeline [^>]+callsOnly/);
 // The telecaller's lead page has one activity list, and calls are one of its filters.
 assert.match(source('portals/telecaller/components/LeadActivity.tsx'),/\["call", "Calls"\]/);
 assert.match(source('shared/LeadTimeline.tsx'),/event.actor_name.*when\(event.occurred_at\)/);
});
