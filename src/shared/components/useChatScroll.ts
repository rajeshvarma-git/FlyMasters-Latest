import {useLayoutEffect,useRef,useState} from 'react';

export function useChatScroll(key:string|null,last?:string) {
  const box=useRef<HTMLDivElement>(null);
  const follow=useRef(true);
  const [unseen,setUnseen]=useState(false);
  const jump=()=>{
    if(box.current) box.current.scrollTop=box.current.scrollHeight;
    follow.current=true;
    setUnseen(false);
  };
  useLayoutEffect(()=>{follow.current=true;setUnseen(false)},[key]);
  useLayoutEffect(()=>{
    if(!last || !box.current) return;
    if(follow.current) jump();
    else setUnseen(true);
  },[last,key]);
  return {box,unseen,jump,onScroll:()=>{
    const el=box.current;
    if(!el) return;
    follow.current=el.scrollHeight-el.scrollTop-el.clientHeight<48;
    if(follow.current) setUnseen(false);
  }};
}
