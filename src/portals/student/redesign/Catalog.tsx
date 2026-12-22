import React from 'react';

export function Results<T>({items,card}:{items:T[],card:(item:T,index:number)=>React.ReactNode}){
  const [limit,setLimit]=React.useState(25);
  return <>
    {items.slice(0,limit).map(card)}
    <div className="col-span-full flex items-center justify-between text-sm">
      <span aria-live="polite">{Math.min(limit,items.length)} of {items.length}</span>
      {limit<items.length && <button className="font-bold text-blue-700 px-3" onClick={()=>setLimit(n=>n+25)}>Load more ↓</button>}
    </div>
  </>;
}

export function Program({name,level,duration,children}:{name:string,level?:string|null,duration?:string|null,children:React.ReactNode}){
  return <details className="fm-panel">
    <summary className="font-bold cursor-pointer text-blue-700">{name}</summary>
    <p className="my-2 text-sm">{[level,duration].filter(Boolean).join(' · ')}</p>
    {children}
  </details>;
}
