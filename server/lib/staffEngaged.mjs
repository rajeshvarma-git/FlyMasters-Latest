const staff = new Set(['admin','super_admin','branch_head','telecaller','counselor']);
export function staffEngaged(messages,readAt,now=Date.now()){
  const recent = stamp => Date.parse(stamp) >= now-5*60_000;
  if(recent(readAt)) return true;
  for(let i=messages.length-1;i>=0;i--){
    const message=messages[i];
    if(staff.has(message.sender_role))
      return recent(message.sent_at||message.created_at) ||
        !messages.slice(i+1).some(m=>m.sender_role==='student');
  }
  return false;
}
