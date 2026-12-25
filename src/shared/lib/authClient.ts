import { isNative } from "./native";
// Staying signed in: one access token, refreshed quietly, for every staff portal.
//
// The access token is fifteen minutes long and cannot be revoked, which is the point: its lifetime is
// the window a copied token stays useful. That only works if something replaces it without asking for
// the password again, and that is the refresh token (server/lib/refreshTokens.mjs).
//
// What this file does:
//   * keeps the access token where tokenStore.ts says, and the refresh token where secureStore.ts says
//   * sends a request, and on 401 refreshes ONCE and retries the same request
//   * refreshes single-flight: ten requests failing together cause one refresh, not ten. Ten would
//     also break the session outright, because rotation treats a second use of one refresh token as
//     theft and ends the sign-in.
//   * signs out on the server as well as in the browser, which is what makes sign-out mean something
import { apiBase } from "./apiBase";
import { readToken, writeToken } from "./tokenStore";
import { readSecure, writeSecure } from "./secureStore";

export const TOKEN_KEY = "fm_token";
export const USER_KEY = "fm_user";
export const REFRESH_KEY = "fm_refresh";

/** Kept in memory as well as in storage: a retry must not wait on a native plugin round-trip. */
let refreshInMemory: string | null = null;
const RETRY_KEY = "fm_rotation_id";
let inFlight: Promise<string | null> | null = null;

export const getAccessToken = (): string => readToken(TOKEN_KEY) || "";
export const setAccessToken = (token: string | null): void => writeToken(TOKEN_KEY, token);

export async function getRefreshToken(): Promise<string | null> {
  if (refreshInMemory && typeof window === "undefined") return refreshInMemory;
  refreshInMemory = await readSecure(REFRESH_KEY);
  return refreshInMemory;
}

export function setRefreshToken(token: string | null): void {
  refreshInMemory = token;
  void writeSecure(REFRESH_KEY, token);
}

/** Everything a sign-in or a refresh hands back. `refreshToken` is absent on an older server. */
export type SignInTokens = { tabSeed?: string; token: string; refreshToken?: string | null; expiresIn?: string };

/** Stores a fresh sign-in. Call this with the whole sign-in response, not just the access token. */
export function saveTokens(data: SignInTokens): void {
  if (data.tabSeed && !isNative()) {
    const owner = crypto.randomUUID();
    writeToken("fm_seed_owner", owner);
    try { localStorage.setItem("fm_latest", JSON.stringify({owner, seed:data.tabSeed})); } catch {}
  }
  setAccessToken(data.token || null);
  if (data.refreshToken !== undefined) {
    setRefreshToken(data.refreshToken || null);
    writeToken(RETRY_KEY,null);
  }
}

/** Clears the browser only. Use `signOut` to end the session on the server too. */
export function clearTokens(): void {
  const owner = readToken("fm_seed_owner");
  if (owner && !isNative()) {
    try {
      if (JSON.parse(localStorage.getItem("fm_latest") || "{}").owner === owner)
        localStorage.removeItem("fm_latest");
    } catch {}
    writeToken("fm_seed_owner",null);
  }
  setAccessToken(null);
  setRefreshToken(null);
  writeToken(RETRY_KEY,null);
  writeToken(USER_KEY, null);
}

/**
 * Exchanges the refresh token for a new access token. Returns the new access token, or null when the
 * session is over — expired, signed out, or ended because the token was used twice.
 */
export async function refreshAccessToken(): Promise<string | null> {
  if (inFlight) return inFlight;
  const previous = getAccessToken();
  const rotate = async () => {
    if (getAccessToken() !== previous) return null;
    const refreshToken = await getRefreshToken();
    if (!refreshToken) return null;
    try {
      const retryId=readToken(RETRY_KEY) || crypto.randomUUID().replaceAll("-","");
      writeToken(RETRY_KEY,retryId);
      const res = await fetch(`${apiBase()}/api/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken, retryId }),
      });
      if (getAccessToken() !== previous) return null;
      if (!res.ok) {
        if(res.status===401 || res.status===403) clearTokens();
        return null;
      }
      const data = (await res.json()) as SignInTokens & { user?: unknown };
      if (!data?.token || getAccessToken()!==previous) return null;
      saveTokens(data);
      if (data.user) writeToken(USER_KEY, JSON.stringify(data.user));
      return data.token;
    } catch {
      // A network failure is not a dead session: keep the tokens and let the caller surface the error.
      return null;
    }
  };
  inFlight = typeof navigator !== "undefined" && navigator.locks
    ? navigator.locks.request("fm-staff-refresh", rotate).then(value=>value) : rotate();
  try {
    return await inFlight;
  } finally {
    inFlight = null;
  }
}

/**
 * Sends a request with the access token and, if the server says 401, refreshes once and sends it
 * again. Anything else is returned untouched, so each portal keeps its own error handling.
 *
 * `init.headers` is expected to be a plain object, which is what all four portals pass.
 */
import { staffRequest } from './staffRequests';

export async function fetchWithRefresh(url: string, init: RequestInit = {}): Promise<Response> {
  return staffRequest(url, init, getAccessToken(), () => sendWithRefresh(url, init));
}

async function sendWithRefresh(url: string, init: RequestInit): Promise<Response> {
  const headers: Record<string, string> = { ...((init.headers as Record<string, string>) || {}) };
  const hadAuth = Boolean(headers.Authorization);
  const temporaryFailure = () => {
    const error = "Could not connect. Try again.";
    if (typeof document !== "undefined" && !document.getElementById("staff-offline")) {
      const notice = document.createElement("div");
      notice.id = "staff-offline";
      notice.setAttribute("role","alert");
      notice.className = "fixed top-2 left-2 z-[9999] rounded bg-slate-900 p-3 text-white";
      notice.textContent = error;
      document.body.append(notice);
      setTimeout(() => notice.remove(), 12000);
    }
    return new Response(JSON.stringify({error}),{status:503,headers:{"Content-Type":"application/json"}});
  };
  let first: Response;
  try { first = await fetch(url, { ...init, headers }); }
  catch (error) {
    if (!hadAuth || init.signal?.aborted || (error as Error)?.name === "AbortError") throw error;
    return temporaryFailure();
  }
  if (first.status !== 401 || !hadAuth) return first;

  const current = getAccessToken();
  if (current && headers.Authorization !== "Bearer "+current) return first;
  const token = await refreshAccessToken();
  if (!token) return current && current === getAccessToken() && await getRefreshToken() ? temporaryFailure() : first;
  return fetch(url, { ...init, headers: { ...headers, Authorization: `Bearer ${token}` } });
}

/**
 * Ends the session on the server, then clears the browser. The access token keeps working for the few
 * minutes it has left — that is the price of a stateless token — but nothing will issue another.
 */
export async function signOut(): Promise<void> {
  const refreshToken = await getRefreshToken();
  if (refreshToken) {
    try {
      await fetch(`${apiBase()}/api/auth/signout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      });
    } catch {
      // Offline: the local session still goes, and the token expires on its own.
    }
  }
  clearTokens();
}

// Only invoked before mounting a web staff portal. A duplicated tab may have
// inherited sessionStorage, so reserve its id before trusting its credentials.
export async function startStaffTab() {
  if (isNative()) return;
  try {
    for (const key of [TOKEN_KEY,USER_KEY,REFRESH_KEY]) localStorage.removeItem(key);
    const locks = navigator.locks;
    if (!locks) return; // Never race another tab for a single-use seed.
    const reserve = (id:string) => new Promise<boolean>((resolve,reject)=>{
      void locks.request("fm-tab-"+id,{ifAvailable:true},async lock=>{
        resolve(Boolean(lock));
        if (lock) await new Promise<void>(release=>window.addEventListener("pagehide",()=>release(),{once:true}));
      }).catch(reject);
    });
    const prior = sessionStorage.getItem("fm_tab");
    if (prior && await reserve(prior)) return;
    const id = crypto.randomUUID();
    if (!await reserve(id)) return;
    for (const key of [TOKEN_KEY,USER_KEY,REFRESH_KEY,RETRY_KEY,"fm_seed_owner"]) sessionStorage.removeItem(key);
    sessionStorage.setItem("fm_tab",id);
    await locks.request("fm-tab-seed",async ()=>{
      const raw = localStorage.getItem("fm_latest");
      if (!raw) return;
      const {seed,owner} = JSON.parse(raw);
      if (!seed || !owner) return;
      const res = await fetch(apiBase()+"/api/auth/refresh",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({refreshToken:seed,newTab:true}),
        signal:AbortSignal.timeout(10000)
      });
      if (!res.ok) {
        if (res.status===401 && localStorage.getItem("fm_latest")===raw) localStorage.removeItem("fm_latest");
        return;
      }
      const data = await res.json();
      if (!data.tabSeed || !data.token || !data.refreshToken || !data.user || localStorage.getItem("fm_latest")!==raw) return;
      localStorage.setItem("fm_latest",JSON.stringify({owner,seed:data.tabSeed}));
      saveTokens({token:data.token,refreshToken:data.refreshToken});
      writeToken(USER_KEY,JSON.stringify(data.user));
    });
  } catch { /* Offline or storage denied: use the normal login page. */ }
}
