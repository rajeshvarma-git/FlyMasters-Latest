import { Component, Suspense, type ReactNode } from "react";
import { useLocation } from "react-router-dom";

export function ScreenLoading() {
  return <div role="status" className="mx-auto min-h-64 w-full max-w-6xl space-y-5 p-5">
    <span className="sr-only">Loading…</span>
    <div className="h-7 w-2/5 rounded bg-slate-200 motion-safe:animate-pulse"/>
    {[1,2,3].map(i=><div key={i} className="h-16 rounded-lg bg-slate-100 motion-safe:animate-pulse"/>)}
  </div>;
}
export function LoadFailure({message,retry}:{message:string;retry?:()=>void}) {
  return <div role="alert" className="my-3 rounded-xl border bg-white p-4 text-slate-900">
    {message} <button type="button" onClick={retry ?? (()=>window.location.reload())}
      className="ml-2 min-h-10 rounded-lg border px-3 font-semibold text-blue-800">Retry</button>
  </div>;
}
class Boundary extends Component<{children:ReactNode}> {
  state = {failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){return this.state.failed ? <LoadFailure message="This page could not load."/> : this.props.children;}
}
export function ScreenState({children}:{children:ReactNode}) {
  const {pathname}=useLocation();
  return <Boundary key={pathname}><Suspense fallback={<ScreenLoading/>}>{children}</Suspense></Boundary>;
}
