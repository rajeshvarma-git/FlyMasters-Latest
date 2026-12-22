import test from 'node:test';
import assert from 'node:assert/strict';
import {options,inventory} from '../scripts/prelaunch-cleanup.mjs';
test('cleanup requires a backup and rejects production and remote targets',()=>{
 const local={DATABASE_URL:'postgres://127.0.0.1/qa'};
 assert.equal(options([],local).apply,false);
 assert.throws(()=>options(['--apply'],local),/backup/);
 assert.throws(()=>options(['--apply','--backup-id','--apply'],local));
 assert.equal(options(['--apply','--backup-id','QA-123'],local).apply,true);
 assert.throws(()=>options([],{...local,NODE_ENV:'production'}));
 assert.throws(()=>options([],{DATABASE_URL:'postgres://db.example.test/db'}));
});

test('preview runs selects only and limits Nepal changes to QA records',async()=>{
 const sql=[];
 const db={query:async q=>{sql.push(q);return {rows:[{id:'QA1'}]}}};
 assert.deepEqual((await inventory(db)).qaStudents,['QA1']);
 assert.ok(sql.every(q=>q.startsWith('SELECT') && q.includes('QA')));
 assert.match(sql[0],/nepal/);
 sql.length=0;
 await inventory(db,true);
 assert.ok(sql.every(q=>q.startsWith('UPDATE') && q.includes('QA')));
});
