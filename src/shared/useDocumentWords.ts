import {useEffect,useState} from "react";
import {documentStatusLabel} from "./documentStatus.mjs";

type Word = {code:string;label:string};
type Row = {status:string;versions?: {status:string}[]};
const custom = (row:{status:string})=>documentStatusLabel(row.status,true,"custom")==="custom";

// Most queues have only built-in statuses and need no additional request.
export function useDocumentWords(rows:Row[],api:<T>(path:string)=>Promise<T>){
  const needed=rows.some(row=>custom(row)||row.versions?.some(custom));
  const [words,setWords]=useState<Map<string,string>>(new Map());
  useEffect(()=>{
    if(!needed)return;
    let mounted=true;
    void api<{statuses:Word[]}>("/config/statuses?kind=document").then(({statuses})=>{
      if(mounted)setWords(new Map(statuses.map(s=>[s.code,s.label])));
    }).catch(()=>{if(mounted)setWords(new Map())});
    return ()=>{mounted=false};
  },[needed,api]);
  return (status:string)=>documentStatusLabel(status==="pending"?"uploaded":status,true,words.get(status));
}
