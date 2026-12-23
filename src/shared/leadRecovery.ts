export function conversionConflict(status:number,message:string) {
  return status===409 && /converted|assignment changed|already a student/i.test(message);
}
export function reloadOnce(storage:Pick<Storage,'getItem'|'setItem'>,path:string) {
  try {
    const key='fm.chunk-reload:'+path;
    if(Number(storage.getItem(key))>Date.now()-60000) return false;
    storage.setItem(key,String(Date.now()));
    return true;
  } catch {return false;}
}
