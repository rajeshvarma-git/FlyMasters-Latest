import React from 'react';

export function FileGuidance({enabled,reason}:{enabled:boolean,reason?:string|null}){
  return <section className={'my-3 rounded-xl p-3 text-sm '+(reason?'bg-rose-50 text-rose-900':'bg-blue-50 text-blue-900')}>
    <strong>{reason?'Needs a fix':enabled?'Ready to upload':'Uploads locked'}</strong>
    {reason&&<p className="break-words">{reason}</p>}
    <p>{enabled?(reason?'Choose a corrected file below.':'Choose a clear file for your counselor to review.'):'Ask your counselor to enable uploads for this document.'}</p>
  </section>;
}
export function Offer({status}:{status:string}){
  if(!['offer_received','offer_accepted','enrolled'].includes(status))return null;
  const pending=status==='offer_received';
  return <section className="rounded-xl bg-emerald-50 p-4 text-emerald-900">
    <h3 className="font-bold">{pending?'You have an offer':'Offer accepted'}</h3>
    <p className="text-sm">{pending?'Review the conditions and deadline with your counselor before deciding.':'Keep your offer letter and check the next steps with your counselor.'}</p>
    <span className="text-xs">Visa tracking · Coming soon</span>
  </section>;
}
