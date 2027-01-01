import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, RotateCw, X, ZoomIn, ZoomOut } from "lucide-react";
import { frameFile } from "@shared/lib/frameFiles";
import { MIN_REASON, reasonLength, reasonProblem } from "../reasonRule.mjs";

/**
 * Looks at a student's file inside the app: zoom, turn, next file, and the decision in the same place.
 * PDF pages are drawn here, so it works the same on a laptop and in the phone app, and nothing is downloaded.
 */
type Opened = { fileName: string; dataUrl: string };
export type ViewerFile = { id: string; title: string; person: string; fileName: string; canReview: boolean; note?: string };
type Reason = { id: string; label: string; body: string };

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];

export default function FileViewer({ files, startId, open, reasons, decide, onClose }: {
  files: ViewerFile[];
  startId: string;
  open: (id: string) => Promise<Opened>;
  /** Ready sentences for a rejection. */
  reasons?: () => Promise<Reason[]>;
  decide?: (id: string, status: "approved" | "rejected", note: string) => Promise<void>;
  onClose: () => void;
}) {
  // The list shrinks after a decision, so the files are kept as they were when the viewer opened.
  const [list] = useState(files);
  const [at, setAt] = useState(Math.max(0, files.findIndex((file) => file.id === startId)));
  const [done, setDone] = useState<Record<string, "approved" | "rejected">>({});
  const [data, setData] = useState<(Opened & { id: string }) | null>(null);
  const [failed, setFailed] = useState("");
  const [zoom, setZoom] = useState(1);
  const [turn, setTurn] = useState(0);
  const [note, setNote] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [ready, setReady] = useState<Reason[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const noteBox = useRef<HTMLTextAreaElement>(null);
  const file = list[at];

  useEffect(() => {
    let live = true;
    setData(null); setFailed(""); setZoom(1); setTurn(0); setRejecting(false); setProblem(""); setNote(file.note || "");
    open(file.id).then((result) => { if (live) setData({ ...result, id: file.id }); })
      .catch((error) => { if (live) setFailed(error instanceof Error ? error.message : "This file could not be opened."); });
    return () => { live = false; };
    // `open` is a new function on every render of the page behind.
  }, [file.id]);
  useEffect(() => { void reasons?.().then(setReady).catch(() => undefined); }, []);

  const go = useCallback((step: number) => setAt((now) => Math.min(list.length - 1, Math.max(0, now + step))), [list.length]);
  const nearer = (step: number) => setZoom((now) => ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, ZOOMS.indexOf(now) + step))]);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const scroll = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButton.current?.focus();
    return () => { document.body.style.overflow = scroll; before?.focus?.(); };
  }, []);
  const keys = (event: KeyboardEvent) => {
    if (event.key === "Escape") { event.stopPropagation(); if (rejecting) setRejecting(false); else onClose(); return; }
    if (event.key === "Tab" && box.current) {
      const all = [...box.current.querySelectorAll<HTMLElement>("button:not(:disabled),a[href],textarea,select,[tabindex='0']")];
      const edge = event.shiftKey ? all[0] : all.at(-1);
      if (document.activeElement === edge || !box.current.contains(document.activeElement)) { event.preventDefault(); (event.shiftKey ? all.at(-1) : all[0])?.focus(); }
      return;
    }
    if (/^(TEXTAREA|SELECT|INPUT)$/.test((event.target as HTMLElement).tagName)) return;
    if (event.key === "ArrowRight") go(1);
    else if (event.key === "ArrowLeft") go(-1);
    else if (event.key === "+" || event.key === "=") nearer(1);
    else if (event.key === "-") nearer(-1);
  };
  // On the window, because a button that turns grey loses the focus and its keys with it.
  const latest = useRef(keys);
  latest.current = keys;
  useEffect(() => {
    const listen = (event: KeyboardEvent) => latest.current(event);
    window.addEventListener("keydown", listen, true);
    return () => window.removeEventListener("keydown", listen, true);
  }, []);

  const save = async (status: "approved" | "rejected") => {
    const wrong = status === "rejected" ? reasonProblem(note, "reason for the student") : "";
    if (wrong) { setProblem(wrong); noteBox.current?.focus(); return; }
    setBusy(true); setProblem("");
    try {
      // An approval carries a note only if the reviewer wrote one now.
      await decide!(file.id, status, status === "rejected" ? note.trim() : "");
      setDone((all) => ({ ...all, [file.id]: status }));
      setRejecting(false);
      if (at < list.length - 1) go(1);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "The review was not saved. Try again.");
    } finally { setBusy(false); }
  };

  const icon = "inline-flex h-11 min-w-11 items-center justify-center rounded-lg px-2 text-sm font-semibold hover:bg-white/15 disabled:opacity-35";
  const main = "inline-flex whitespace-nowrap min-h-11 items-center justify-center rounded-xl px-5 text-sm font-semibold disabled:opacity-50";
  return (
    <div ref={box} role="dialog" aria-modal="true" aria-label={`${file.title}, ${file.person}`}
      className="fixed inset-0 z-[60] flex flex-col bg-slate-900 text-white" style={{ paddingTop: "env(safe-area-inset-top)" }}>
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
        <div className="min-w-0 flex-1 basis-48">
          <p className="truncate font-semibold">{file.title}</p>
          <p className="truncate text-sm text-slate-300">{file.person}, {file.fileName}</p>
        </div>
        <div className="flex items-center">
          <button type="button" className={icon} onClick={() => nearer(-1)} disabled={zoom === ZOOMS[0]} aria-label="Smaller"><ZoomOut className="h-5 w-5" /></button>
          <button type="button" className={icon} onClick={() => setZoom(1)} aria-label="Fit the width">{Math.round(zoom * 100)}%</button>
          <button type="button" className={icon} onClick={() => nearer(1)} disabled={zoom === ZOOMS.at(-1)} aria-label="Bigger"><ZoomIn className="h-5 w-5" /></button>
          <button type="button" className={icon} onClick={() => setTurn((now) => (now + 90) % 360)} aria-label="Turn"><RotateCw className="h-5 w-5" /></button>
          {data && <a className={icon} href={data.dataUrl} download={data.fileName || "document"} aria-label="Download"><Download className="h-5 w-5" /></a>}
          <button ref={closeButton} type="button" className={icon} onClick={onClose} aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-auto bg-slate-700 p-3" tabIndex={0} aria-label="File">
        {failed ? <p role="alert" className="mx-auto mt-16 max-w-sm text-center">{failed}</p>
          : data?.id === file.id ? <Pages key={file.id} dataUrl={data.dataUrl} zoom={zoom} turn={turn} onFail={setFailed} />
            : <p role="status" className="mt-16 text-center">Opening the file…</p>}
      </div>

      <footer className="bg-white px-3 py-3 text-navy-900" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
        {rejecting && (
          <div className="mx-auto mb-3 max-w-3xl space-y-2">
            <label htmlFor="reject-note" className="block text-sm font-semibold">What must the student change?</label>
            {ready.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {ready.map((reason) => (
                  <button key={reason.id} type="button" onClick={() => { setNote(reason.body || reason.label); setProblem(""); noteBox.current?.focus(); }}
                    className="min-h-10 rounded-full border border-slate-300 px-3 text-sm hover:border-sky-600">{reason.label}</button>
                ))}
              </div>
            )}
            <textarea id="reject-note" ref={noteBox} rows={2} maxLength={1000} value={note} onChange={(event) => { setNote(event.target.value); setProblem(""); }}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" placeholder="For example: The photo is not clear. Scan the page again." />
            <p className="text-sm text-slate-600" aria-live="polite">
              {reasonLength(note) < MIN_REASON ? `${MIN_REASON - reasonLength(note)} more letters needed` : "The student will see this."}
            </p>
          </div>
        )}
        {problem && <p role="alert" className="mx-auto mb-2 max-w-3xl text-sm font-semibold text-rose-700">{problem}</p>}
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-2">
          <button type="button" className={main + " border border-slate-300"} disabled={at === 0 || busy} onClick={() => go(-1)}><ChevronLeft className="h-4 w-4" /> Back</button>
          <span className="flex-1 text-center text-sm text-slate-600 sm:flex-none">{at + 1} of {list.length}</span>
          <button type="button" className={main + " border border-slate-300"} disabled={at === list.length - 1 || busy} onClick={() => go(1)}>Next <ChevronRight className="h-4 w-4" /></button>
          <span className="hidden flex-1 sm:block" />
          {done[file.id] ? <p role="status" className="font-semibold">{done[file.id] === "approved" ? "Approved" : "Rejected. The student was told."}</p>
            : decide && file.canReview && <div className="flex w-full gap-2 sm:w-auto max-sm:[&>button]:flex-1">{rejecting
              ? <><button type="button" className={main} onClick={() => { setRejecting(false); setProblem(""); }}>Cancel</button>
                <button type="button" className={main + " bg-rose-600 text-white"} disabled={busy} onClick={() => void save("rejected")}>Send back</button></>
              : <><button type="button" className={main + " border border-rose-300 text-rose-700"} disabled={busy || !data} onClick={() => { setRejecting(true); window.setTimeout(() => noteBox.current?.focus()); }}>Reject</button>
                <button type="button" className={main + " bg-emerald-700 text-white"} disabled={busy || !data} onClick={() => void save("approved")}>Approve</button></>}</div>}
        </div>
      </footer>
    </div>
  );
}

/** The file itself. A PDF is drawn page by page, only when the page comes near the screen. */
function Pages({ dataUrl, zoom, turn, onFail }: { dataUrl: string; zoom: number; turn: number; onFail: (message: string) => void }) {
  const [image, setImage] = useState("");
  const [pdf, setPdf] = useState<import("@shared/lib/pdf").PdfFile | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const holder = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = holder.current;
    if (!element) return;
    const measure = () => setWidth(element.clientWidth);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(element);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    let live = true;
    let release = () => {};
    try {
      const file = frameFile(dataUrl);
      release = file.release;
      if (!file.pdf) setImage(file.url);
      else void import("@shared/lib/pdf").then(({ openPdf }) => openPdf(dataUrl)).then((opened) => {
        if (!live) return void opened.destroy();
        release = () => { file.release(); void opened.destroy(); };
        setPdf(opened);
      }).catch(() => { if (live) onFail("This PDF could not be opened. It may be damaged or have a password. Ask the student for a new file."); });
    } catch { onFail("This kind of file cannot be shown here. Use Download."); }
    return () => { live = false; release(); };
  }, [dataUrl]);

  const room = Math.min(width, 900) * zoom;
  const sideways = turn % 180 !== 0;
  return (
    <div ref={holder} className="mx-auto min-h-full w-full">
      {image && (
        <div className="mx-auto" style={size ? { width: room, height: sideways ? room * size.w / size.h : room * size.h / size.w, position: "relative" } : undefined}>
          <img src={image} alt="The student's file" onLoad={(event) => setSize({ w: event.currentTarget.naturalWidth, h: event.currentTarget.naturalHeight })}
            onError={() => onFail("This picture could not be opened. Ask the student for a new file.")}
            style={size ? { position: "absolute", left: "50%", top: "50%", maxWidth: "none", width: sideways ? room * size.w / size.h : room, transform: `translate(-50%,-50%) rotate(${turn}deg)` } : { maxWidth: "100%" }} />
        </div>
      )}
      {pdf && width > 0 && Array.from({ length: pdf.pages }, (_, i) => <Page key={i} pdf={pdf} number={i + 1} width={room} turn={turn} />)}
    </div>
  );
}

function Page({ pdf, number, width, turn }: { pdf: import("@shared/lib/pdf").PdfFile; number: number; width: number; turn: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(number === 1);
  const [ratio, setRatio] = useState(1.414);
  useEffect(() => {
    if (near || !canvas.current) return;
    const watch = new IntersectionObserver((entries) => { if (entries.some((entry) => entry.isIntersecting)) setNear(true); }, { rootMargin: "800px" });
    watch.observe(canvas.current);
    return () => watch.disconnect();
  }, [near]);
  useEffect(() => {
    if (!near || !canvas.current) return;
    return pdf.draw(number, canvas.current, width, turn, setRatio);
  }, [near, number, width, turn, pdf]);
  return <canvas ref={canvas} role="img" aria-label={`Page ${number} of ${pdf.pages}`} className="mx-auto mb-3 block bg-white" style={{ width, height: width * ratio, maxWidth: "none" }} />;
}
