import { createFreshLoader } from "../../../shared/freshLoader";
import { useEffect, useState } from "react";
import { api, readStoredUser } from "@admin/lib/api";
import type { AdminState } from "@admin/lib/types";

const empty: AdminState = {
  users: [],
  counselors: [],
  telecallers: [],
  leads: [],
  documents: [],
  applications: [],
  applicationEvents: [],
  shortlists: [],
  conversations: [],
  messages: [],
  telecallerConversations: [],
  telecallerMessages: [],
  whatsappConversations: [],
  whatsappMessages: [],
  leave: [],
  attendance: [],
  salary: [],
  notifications: [],
  universities: [],
  universityProgramCount: 0,
  checklists: [],
  chatSessions: [],
  chatMessages: [],
};

const listeners = new Set<() => void>();
let cache: AdminState = empty;
let lastError = "";

function emit() {
  listeners.forEach((fn) => fn());
}

export function subscribeStore(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function getStore() {
  return cache;
}

export function getStoreError() {
  return lastError;
}

// ---- one request at a time, one poller for the whole portal -------------------------------------
//
// Every component that reads admin data used to start its OWN five-second poller and fire its own
// request on mount, and nothing stopped two identical requests running at once. One screen mounts
// several such components, so it sent several /api/state calls every five seconds. Against a tiny
// local database each returned in milliseconds and nobody noticed. On production each one was slow,
// so a new batch started before the last had finished, they queued for the same database
// connections, every one got slower, and the pile grew: 15+ requests pending at once and a 29-second
// wait for the portal to open (found 21 Nov 2026, on the live app).
//
// Now: at most ONE request in flight - a caller arriving mid-request gets the same promise; ONE
// timer however many components are mounted, counted by subscribers; a mount skips the fetch when
// the data is already fresh; and nothing polls while the tab is hidden.

const POLL_MS = 30000;
let coverageTimer: number | undefined;
let fetchedAt = 0;
let summaryOnly = false;
function onDashboard() {
  return typeof window !== 'undefined' && /^\/admin\/?$/.test(window.location?.pathname || '');
}
let subscribers = 0;
let poller: number | null = null;

async function loadAdminState(): Promise<void> {
  {
    try {
      // Accountants get the finance slice; everyone else gets the full admin
      // state. The server decides what each role may read — this only picks the
      // right door rather than acting as the restriction itself.
      const role = readStoredUser<{ role?: string }>()?.role;
      const summary = role !== 'accountant' && onDashboard();
      const result = await api<AdminState>(role === "accountant" ? "/hr/state" : summary ? "/state?view=dashboard" : "/state");
      if (summary && !onDashboard()) {
        void loader.fresh();
        return;
      }
      summaryOnly = summary;
      cache = result;
      window.clearTimeout(coverageTimer);
      if (cache.temporaryCoverage?.length) {
        const end = Math.min(...cache.temporaryCoverage.map(r=>Date.parse(r.ends_at)));
        coverageTimer=window.setTimeout(()=>{
          cache=empty;
          fetchedAt=0;
          emit();
          void refreshStore();
        },Math.max(0,Math.min(2147483647,end-Date.now())));
      }
      fetchedAt = Date.now();
      lastError = "";
      emit();
    } catch (error) {
      if (cache.temporaryCoverage?.length) cache=empty;
      lastError = error instanceof Error ? error.message : "Could not load admin data";
      emit();
    }
  }
}

const loader = createFreshLoader(loadAdminState);

/** For polls and screens that just opened: joins a request already running, so one is ever in flight. */
export function sharedRefresh(): Promise<void> {
  return loader.shared();
}

/**
 * After the user changed something: the data comes from a request that starts after this call, so the
 * change is in it. (Joining a poll already running returned data from before the save.) Concurrent
 * calls share one follow-up request.
 */
export function refreshStore(): Promise<void> {
  return loader.fresh();
}

/** For tests: how many timers are running and whether a request is in flight. */
export function pollingState() {
  return { subscribers, polling: poller !== null, inFlight: loader.isRunning() };
}

function tick() {
  // A hidden tab has nobody looking at it; it catches up when it is shown again.
  if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
  void sharedRefresh();
}

function startPolling() {
  subscribers += 1;
  if (poller === null) poller = window.setInterval(tick, POLL_MS);
}

function stopPolling() {
  subscribers = Math.max(0, subscribers - 1);
  if (subscribers === 0 && poller !== null) {
    window.clearInterval(poller);
    poller = null;
  }
}

import {pagePhase} from './pagePhase';

export function useAdminStore(pathname?:string) {
  const [data, setData] = useState(getStore);
  const [error, setError] = useState(getStoreError);
  useEffect(() => {
    // Fresh enough already? Then this mount does not need its own request.
    if ((summaryOnly && !onDashboard()) || Date.now() - fetchedAt > POLL_MS) void sharedRefresh();
    const unsub = subscribeStore(() => {
      setData({ ...getStore() });
      setError(getStoreError());
    });
    startPolling();
    return () => {
      unsub();
      stopPolling();
    };
  }, [pathname]);
  return { ...data, error, phase:pagePhase(cache!==empty, summaryOnly, onDashboard(), error) };
}

export async function markAdminNotificationsRead(body: { all?: boolean; ids?: string[] }) {
  try {
    await api("/notifications/read", { method: "POST", body });
    await refreshStore();
  } catch {
    // Keep the server's unread status if the write did not succeed.
  }
}
