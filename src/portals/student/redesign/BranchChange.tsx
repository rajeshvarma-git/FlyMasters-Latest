import React,{useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {fetchBranchOptions,saveBranchChoice,type BranchOption} from '../lib/branchChoiceApi';
import {isStoreReview} from '../lib/studentPreviewMock';

export function BranchChange(){
  const [options,setOptions]=useState<BranchOption[]>([]);
  const [choice,setChoice]=useState('');
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('Loading branches…');
  useEffect(()=>{
    if(isStoreReview()){setMessage('Branch changes are unavailable in the review account.');return;}
    let live=true;
    fetchBranchOptions().then(rows=>{
      if(live){setOptions(rows);setMessage(rows.length?'':'No branches available.')}
    }).catch(()=>{if(live)setMessage('Could not load branches. Please reopen this page.')});
    return ()=>{live=false};
  },[]);
  async function save(){
    if(!choice||busy||isStoreReview())return;
    setBusy(true);
    try{
      const result=await saveBranchChoice(choice);
      setMessage(result.changed>0?'Branch updated to '+result.branch.name+'.':'Your branch was not changed. Ask your counselor for a transfer.');
      setChoice('');
    }catch{setMessage('Could not change branch. Please try again.')}
    finally{setBusy(false)}
  }
  return <section className="mobile-page-content space-y-4">
    <Link className="inline-flex items-center min-h-12" to="/student/profile?view=me">← Me</Link>
    <h1 className="fm-title">Change branch</h1>
    <p>Once a staff member is assigned, ask them to arrange a transfer.</p>
    {options.map(row=><label className="flex items-center gap-3 fm-panel" key={row.id}>
      <input disabled={busy} type="radio" name="branch" value={row.id} checked={row.id===choice} onChange={()=>{setChoice(row.id);setMessage('')}}/>
      {row.name}{row.area?' · '+row.area:''}
    </label>)}
    <p role="status">{message}</p>
    <button disabled={!choice||busy} className="fm-action" onClick={save}>{busy?'Saving…':'Change branch'}</button>
  </section>;
}
