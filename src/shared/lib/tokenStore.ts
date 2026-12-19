// Share staff login across same-origin tabs. Server expiry and refresh revocation still apply.
import { isNative } from "./native";

/** The pure rule, testable without a device: which Storage a platform should use. */
export function storageFor(native: boolean, win: { sessionStorage: Storage; localStorage: Storage }): Storage {
  return win.localStorage;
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
    const primary = store();
    // A tab-local legacy session must never resurrect a signed-out account.
    sessionStorage.removeItem(key);
    return primary?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

export function writeToken(key: string, value: string | null): void {
  try {
    if (value === null) {
      sessionStorage.removeItem(key);
      localStorage.removeItem(key);
      return;
    }
    sessionStorage.removeItem(key);
    store()?.setItem(key, value);
  } catch {
    /* private mode / storage disabled */
  }
}
