import { useEffect, useState } from "react";

type Toast = { text: string; undo?: () => Promise<void> | void; at: number };
let show: ((next: Toast | null) => void) | null = null;

/** One line at the bottom of the screen. With `undo`, one tap takes the last action back. */
export function toast(text: string, undo?: Toast["undo"]) {
  show?.({ text, undo, at: Date.now() });
}

export function ToastBar() {
  const [now, setNow] = useState<Toast | null>(null);
  useEffect(() => { show = setNow; return () => { show = null; }; }, []);
  useEffect(() => {
    if (!now) return undefined;
    const timer = window.setTimeout(() => setNow(null), now.undo ? 9000 : 4000);
    return () => window.clearTimeout(timer);
  }, [now]);
  return (
    <div role="status" className="pointer-events-none fixed inset-x-3 bottom-20 z-[70] flex justify-center md:bottom-6 md:left-64 md:justify-start">
      {now && (
        <div className="pointer-events-auto flex max-w-full items-center gap-3 rounded-xl bg-navy-950 py-2 pl-4 pr-3 text-sm font-semibold text-white shadow-lg">
          <span className="min-w-0 break-words py-1">{now.text}</span>
          {now.undo && (
            <button type="button" className="min-h-10 shrink-0 rounded-lg px-3 font-bold text-sky-300 hover:bg-white/10"
              onClick={() => { const { undo } = now; setNow(null); void undo?.(); }}>Undo</button>
          )}
        </div>
      )}
    </div>
  );
}
