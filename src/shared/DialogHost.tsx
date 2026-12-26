import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { answerDialog, currentDialog, hostMounted, subscribeDialogs } from "@shared/dialogs";

const button = "inline-flex items-center justify-center whitespace-nowrap rounded-xl px-4 py-2 text-sm font-medium transition";

/**
 * Shows the question or message a page asked for with showAlert, askConfirm or askText.
 * Put once in a portal layout. Same words as before; only the look is ours.
 * Escape and the Cancel button both mean no. Nothing outside the box can be pressed while it is open.
 */
export function DialogHost() {
  const dialog = useSyncExternalStore(subscribeDialogs, currentDialog, currentDialog);
  const [text, setText] = useState("");
  const safe = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLInputElement>(null);

  useEffect(() => hostMounted(), []);
  useEffect(() => {
    if (!dialog) return;
    const cameFrom = document.activeElement as HTMLElement | null;
    setText("");
    // A typed answer starts in the box. Otherwise the button that changes nothing is ready first.
    (dialog.kind === "prompt" ? box.current : safe.current)?.focus();
    // Afterwards the keyboard goes back to the button that asked.
    return () => { if (cameFrom?.isConnected) cameFrom.focus(); };
  }, [dialog?.id]);

  if (!dialog) return null;
  const asks = dialog.kind !== "alert";
  const no = () => answerDialog(dialog.kind === "prompt" ? null : dialog.kind === "confirm" ? false : true);
  const yes = () => answerDialog(dialog.kind === "prompt" ? text : true);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4"
      role="alertdialog"
      aria-modal="true"
      aria-describedby="shared-dialog-message"
      onKeyDown={event => {
        if (event.key === "Escape") { event.stopPropagation(); no(); return; }
        if (event.key !== "Tab") return;
        // Keep the keyboard inside the box, so nothing behind it can be pressed.
        const stops = [...event.currentTarget.querySelectorAll<HTMLElement>("input, button")];
        const first = stops[0], last = stops[stops.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }}
    >
      <form
        className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl"
        onSubmit={event => { event.preventDefault(); yes(); }}
      >
        <p id="shared-dialog-message" className="whitespace-pre-line break-words text-sm text-slate-700">{dialog.message}</p>
        {dialog.kind === "prompt" && (
          <input
            ref={box}
            aria-labelledby="shared-dialog-message"
            className="mt-3 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
            value={text}
            onChange={event => setText(event.target.value)}
          />
        )}
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          {asks && (
            <button type="button" ref={dialog.kind === "confirm" ? safe : undefined} className={button + " border border-slate-200 bg-white text-navy-900 hover:bg-slate-50"} onClick={no}>Cancel</button>
          )}
          <button type="submit" ref={dialog.kind === "alert" ? safe : undefined} className={button + " bg-navy-900 text-white shadow-card hover:bg-navy-800"}>OK</button>
        </div>
      </form>
    </div>
  );
}
