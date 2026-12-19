import { useRef, type ReactNode } from "react";
export function MobileMenu({children}:{children:ReactNode}) {
  const dialog=useRef<HTMLDialogElement>(null);
  return <div className="md:hidden">
    <button type="button" aria-haspopup="dialog" className="my-0.5 rounded-lg border bg-white px-2 text-slate-800"
      onClick={()=>dialog.current?.showModal()} aria-label="Open navigation">☰</button>
    <dialog ref={dialog} aria-label="Navigation" className="mobile-menu"
      onClick={event=>{if(event.target===dialog.current || (event.target as Element).closest("a,button")) dialog.current?.close();}}>
      <button type="button" className="w-full bg-slate-900 px-4 text-right text-white">Close ×</button>
      {children}
    </dialog>
  </div>;
}
