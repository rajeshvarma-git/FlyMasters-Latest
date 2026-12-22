export function pagePhase(loaded:boolean, summaryOnly:boolean, dashboard:boolean, error:string) {
  if (error) return 'error';
  return !loaded || (summaryOnly && !dashboard) ? 'loading' : 'ready';
}
