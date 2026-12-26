import {readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import pg from 'pg';
const tests=readdirSync('tests').filter(name=>/\.test\.[cm]?[jt]s$/.test(name)).map(name=>'tests/'+name);
if(!tests.length) throw Error('No test files found');
// Extensions belong to the whole database, not to one test's schema. Two test files that create the
// same one at the same moment make each other fail, so they are created once here.
if(process.env.TEST_DATABASE_URL){
  const client=new pg.Client({connectionString:process.env.TEST_DATABASE_URL});
  await client.connect();
  for(const name of ['pgcrypto','pg_trgm'])await client.query(`CREATE EXTENSION IF NOT EXISTS ${name} WITH SCHEMA public`);
  await client.end();
}
const run=spawnSync(process.execPath,['--import','tsx','--test','--test-concurrency=2',...process.argv.slice(2),...tests],
  {stdio:'inherit',env:{...process.env,NODE_ENV:'test'}});
if(run.error) throw run.error;
process.exitCode=run.status??1;
