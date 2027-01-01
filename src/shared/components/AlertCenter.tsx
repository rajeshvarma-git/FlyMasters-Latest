import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AlarmClock, X } from "lucide-react";

/**
 * CRM 2.6.1 — the delivery half of the alert system.
 *
 * The configuration half (what is enabled, which tones, quiet hours, working
 * hours, per-branch and per-role rules) is decided server-side; by the time an
 * alert reaches this component the server has already decided it should be
 * heard. This component only renders and plays it.
 *
 * Sound is synthesised with the Web Audio API rather than shipped as files:
 * no assets to host, nothing to 404, and the tone can differ by priority. The
 * browser blocks audio until the person has interacted with the page at least
 * once, so the first alert of a session may be silent — that is a browser
 * rule, not a bug, and the badge still appears.
 */

type Alert = {
  id: string;
  popup?: boolean;
  alert_type: string;
  entity_id?: string;
  entity_type?: string;
  title: string;
  body: string;
  link: string;
  priority: "low" | "normal" | "high" | "urgent";
  sound: string;
  color: string;
  display_ms: number;
};

const TONE: Record<string, { bar: string; ring: string }> = {
  slate: { bar: "bg-slate-400", ring: "border-slate-200" },
  sky: { bar: "bg-sky-500", ring: "border-sky-200" },
  indigo: { bar: "bg-indigo-500", ring: "border-indigo-200" },
  violet: { bar: "bg-violet-500", ring: "border-violet-200" },
  amber: { bar: "bg-amber-500", ring: "border-amber-200" },
  emerald: { bar: "bg-emerald-500", ring: "border-emerald-200" },
  rose: { bar: "bg-rose-500", ring: "border-rose-200" },
};

/** note pattern per tone name, so "urgent" is audibly different from "chime" */
const PATTERNS: Record<string, number[]> = {
  chime: [880, 1175],
  ping: [1320],
  soft: [660],
  urgent: [988, 740, 988, 740],
};

function playTone(name: string) {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const notes = PATTERNS[name] || PATTERNS.chime;
    notes.forEach((frequency, index) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = frequency;
      const start = ctx.currentTime + index * 0.16;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.15);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.16);
    });
    setTimeout(() => ctx.close().catch(() => undefined), 1200);
  } catch {
    // Audio is a nicety. Never let it break the page.
  }
}

export default function AlertCenter({
  fetchJson,
  pollMs = 30000,
  aboveBottomMenu = false,
  line = false,
}: {
  /** the portal's own api helper, so this component carries no auth logic */
  fetchJson: <T>(path: string, options?: { method?: string; body?: unknown }) => Promise<T>;
  pollMs?: number;
  /** The student phone screens have a menu at the bottom. Popups sit above it. */
  aboveBottomMenu?: boolean;
  /** One line in the page in place of cards in the corner. */
  line?: boolean;
}) {
  const navigate = useNavigate();
  const path = useRef("");
  path.current = useLocation().pathname;
  const [queue, setQueue] = useState<Alert[]>([]);
  const [states, setStates] = useState<Record<string, "saving" | "failed">>({});
  const pending = useRef(new Set<string>());
  const version = useRef(0);
  const seen = useRef<Set<string>>(new Set());

  const poll = useCallback(async () => {
    if (document.hidden) return;
    try {
      const request = ++version.current;
      const data = await fetchJson<{ alerts: Alert[] }>("/alerts/feed?popup=1");
      if (request !== version.current) return;
      const active = new Set(data.alerts.map(row => row.id));
      const fresh = data.alerts.filter(row => row.popup && !seen.current.has(row.id)
        // A student has one chat. No popup or sound for the chat they are already reading.
        && !(row.link === "/student/messages" && /\/messages\/?$/.test(path.current)));
      seen.current = new Set([...seen.current,...fresh.map(row=>row.id)].filter(id=>active.has(id)));
      setQueue(current => {
        const pinned = current.filter(row => pending.current.has(row.id));
        const retained = current.filter(row => !pending.current.has(row.id) && active.has(row.id));
        return [...pinned, ...fresh.filter(row => !pending.current.has(row.id)), ...retained].slice(0, 4);
      });
      fresh.filter(row=>row.sound).forEach((row,i)=>window.setTimeout(()=>playTone(row.sound),i*500));
    } catch {
      // A failed poll is not worth a message. The next one will succeed.
    }
  }, [fetchJson]);

  useEffect(() => {
    // StrictMode repeats the mount effect. Cancel its first poll before claiming delivery.
    const initial = setTimeout(poll, 0);
    const timer = setInterval(poll, pollMs);
    const converted = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      version.current++;
      setQueue(rows => rows.filter(row => !(
        (row.entity_type === "student_leads" && row.entity_id === id &&
          ["hot_lead_update","lead_assigned","lead_transferred"].includes(row.alert_type)) ||
        (row.alert_type === "call_due" && row.entity_id?.startsWith(id + ":"))
      )));
      void poll();
    };
    window.addEventListener("fm:converted", converted);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
      window.removeEventListener("fm:converted", converted);
    };
  }, [poll, pollMs]);

  // Non-urgent toasts fade on their own; urgent ones wait to be dismissed, so
  // an overdue follow-up cannot disappear while nobody is looking.
  useEffect(() => {
    const timers = queue
      .filter((alert) => alert.priority !== "urgent" && !states[alert.id])
      .map((alert) =>
        setTimeout(() => setQueue((current) => current.filter((row) => row.id !== alert.id)), alert.display_ms || 6000),
      );
    return () => timers.forEach(clearTimeout);
  }, [queue, states]);

  const act = async (alert: Alert, action: "open" | "read" | "snooze") => {
    const id = alert.id;
    if (pending.current.has(id)) return;
    pending.current.add(id);
    setStates(current => ({ ...current, [id]: "saving" }));
    const snooze = action === "snooze";
    try {
      const result = await fetchJson<{ ok: boolean }>(`/alerts/${id}/${snooze ? "snooze" : "read"}`, {
        method: "POST", body: snooze ? { minutes: 15 } : {},
      });
      if (!result?.ok) throw new Error("Unconfirmed alert update");
    } catch {
      setStates(current => ({ ...current, [id]: "failed" }));
      return;
    } finally {
      pending.current.delete(id);
    }
    version.current++;
    if (snooze) seen.current.delete(id);
    setQueue(current => current.filter(row => row.id !== id));
    setStates(current => {
      const next = { ...current };
      delete next[id];
      return next;
    });
    if (action === "open") navigate(alert.link);
  };

  // One line above the page. It never covers a button, and the next one waits behind it.
  if (line) {
    const alert = queue[0];
    if (!alert) return null;
    const saving = states[alert.id] === "saving";
    return (
      <div role="status" className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-amber-200 bg-amber-50 py-1.5 pl-4 pr-2 text-[15px] text-amber-950">
        <p className="min-w-0 flex-1 basis-48 font-semibold">{alert.title}{alert.body && <span className="font-normal"> {alert.body}</span>}
          {queue.length > 1 && <span className="ml-2 text-[13px] font-normal">and {queue.length - 1} more</span>}</p>
        {states[alert.id] === "failed" && <p role="alert" className="text-[13px] text-rose-700">Could not save. Try again.</p>}
        {alert.link && <button type="button" disabled={saving} onClick={() => act(alert, "open")} className="min-h-10 rounded-lg border border-amber-300 bg-white px-4 font-semibold">Open</button>}
        {alert.priority !== "urgent" && <button type="button" disabled={saving} onClick={() => act(alert, "snooze")} className="min-h-10 px-2 text-[13px] font-semibold">In 15 minutes</button>}
        <button type="button" disabled={saving} onClick={() => act(alert, "read")} className="grid min-h-10 min-w-10 place-items-center" aria-label="Dismiss"><X className="h-4 w-4" /></button>
      </div>
    );
  }
  return (
    <>
      <div className={`pointer-events-none fixed right-4 z-[60] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2 ${aboveBottomMenu ? "bottom-24" : "bottom-4"}`}>
        {queue.map((alert) => {
          const saving = states[alert.id] === "saving";
          const tone = TONE[alert.color] || TONE.sky;
          return (
            <div
              key={alert.id}
              role="status"
              className={`pointer-events-auto flex overflow-hidden rounded-xl border bg-white shadow-lg ${tone.ring}`}
            >
              <span className={`w-1.5 shrink-0 ${tone.bar}`} />
              <div className="flex-1 p-3">
                <div className="flex items-start gap-2">
                  <p className="flex-1 text-sm font-semibold text-navy-900">{alert.title}</p>
                  <button disabled={saving} onClick={() => act(alert, "read")} className="text-slate-400 hover:text-slate-700" aria-label="Dismiss">
                    <X className="h-4 w-4" />
                  </button>
                </div>
                {saving && <p className="text-xs">Saving…</p>}
                {states[alert.id] === "failed" && <p role="alert" className="text-xs text-rose-700">Could not save. Try the action again.</p>}
                {alert.body && <p className="mt-1 text-sm text-slate-600">{alert.body}</p>}
                <div className="mt-2 flex items-center gap-3">
                  {alert.link && (
                    <button disabled={saving} onClick={() => act(alert, "open")} className="text-xs font-medium text-sky-700 hover:underline">Open</button>
                  )}
                  {alert.priority !== "urgent" && (
                    <button disabled={saving} onClick={() => act(alert, "snooze")} className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800">
                      <AlarmClock className="h-3 w-3" /> Snooze 15m
                    </button>
                  )}
                  {alert.priority === "urgent" && (
                    <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-medium text-rose-700">Urgent</span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
