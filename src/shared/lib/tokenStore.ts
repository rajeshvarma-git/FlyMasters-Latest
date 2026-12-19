// Keep staff credentials tab-local on web. Server expiry and refresh revocation still apply.
import { isNative } from "./native";

/** The pure rule, testable without a device: which Storage a platform should use. */
export function storageFor(native: boolean, win: { sessionStorage: Storage; localStorage: Storage }): Storage {
  return native ? win.localStorage : win.sessionStorage;
}

const store = (): Storage | null => {
  try {
    return storageFor(isNative(), window);
  } catch {
    return null; // private mode, or storage disabled
  }
};

export function readToken(key: string): string | null {
  try {
    return store()?.getItem(key) ?? null;
  } catch { return null; }
}

export function writeToken(key: string, value: string | null): void {
  try {
    if (value === null) store()?.removeItem(key);
    else store()?.setItem(key, value);
  } catch { /* Storage disabled. */ }
}
