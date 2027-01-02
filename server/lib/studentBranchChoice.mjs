// Compatibility for older app versions. Only signup may choose a branch.
import {activeBranches} from './branchRouting.mjs';
export async function listChoosableBranches(db){
  return (await activeBranches(db)).filter(b=>b.name!=='QA Demo').map(({id,name,city,is_head_office})=>({id,name,area:city||'',isHeadOffice:is_head_office}));
}
export async function chooseBranchForStudent(){
  return {status:403,body:{error:'Ask staff to change your branch.'}};
}
