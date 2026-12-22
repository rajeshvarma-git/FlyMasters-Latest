import {readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const tests=readdirSync('tests').filter(name=>/\.test\.[cm]?[jt]s$/.test(name)).map(name=>'tests/'+name);
if(!tests.length) throw Error('No test files found');
const run=spawnSync(process.execPath,['--import','tsx','--test','--test-concurrency=2',...process.argv.slice(2),...tests],
  {stdio:'inherit',env:{...process.env,NODE_ENV:'test'}});
if(run.error) throw run.error;
process.exitCode=run.status??1;
