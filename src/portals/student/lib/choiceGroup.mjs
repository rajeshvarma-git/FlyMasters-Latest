export function choiceGroup(kind,source,state) {
  if(state==='declined') return 'declined';
  if(state!=='pending'||source==='student') return 'mine';
  if(kind==='saved'&&!source) return 'saved';
  return 'suggested';
}
