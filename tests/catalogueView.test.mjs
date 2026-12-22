import test from 'node:test';
import assert from 'node:assert/strict';
import {catalogueView} from '../server/lib/universityInfo.mjs';
test('D8 catalogue-only university shows programs with their fees and intakes',()=>{
 const {info}=catalogueView({name:'Test College'},[{program_name:'Computing',fee_text:'GBP 1000',intakes:['Sep']}]);
 assert.equal(info.basic.name,'Test College');
 assert.equal(info.fees.tuition,'GBP 1000');
 assert.equal(info.intakes[0].period,'Sep');
 assert.equal(info.programs[0].name,'Computing');
});
