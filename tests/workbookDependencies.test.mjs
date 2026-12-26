import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import ExcelJS from 'exceljs';
import {Readable} from 'node:stream';
import {parseFile} from '../server/lib/catalog/parser.mjs';
const req=createRequire(import.meta.resolve('exceljs'));
test('catalogue workbook dependencies and roundtrip',async()=>{
 for(const [name,min] of [['uuid',[11,1,1]],['unzipper',[0,12,5]]]){
  const parts=req(name+'/package.json').version.split('.').map(Number);
  const first=parts.findIndex((v,i)=>v!==min[i]);
  assert.ok(first===-1 || parts[first]>min[first],name);
 }
 const book=new ExcelJS.Workbook();
 book.addWorksheet('QA').addRows([['University','Program Name'],['QA School','QA Computing']]);
 const rows=[];
 await parseFile(Readable.from([await book.xlsx.writeBuffer()]),'QA.xlsx',row=>rows.push(row));
 assert.equal(rows[0].raw[1],'QA Computing');
});
