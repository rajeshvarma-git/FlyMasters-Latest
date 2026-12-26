/**
 * One place to tell or ask the person something, in place of the browser's alert, confirm and prompt.
 * A page calls showAlert, askConfirm or askText and waits for the answer. The DialogHost on the page shows it.
 * No React here, so it can be tested alone.
 *
 * If no DialogHost is on the page, the browser's own pop-up is used. If there is nowhere to ask at all,
 * a question is answered "no". A risky action can therefore never go ahead without a yes.
 */
export type DialogKind = "alert" | "confirm" | "prompt";
export type DialogRequest = { id: number; kind: DialogKind; message: string };

type Waiting = DialogRequest & { resolve: (answer: unknown) => void };

let queue: Waiting[] = [];
let hosts = 0;
let nextId = 1;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach(listener => listener());

/** The dialog to show now, or null. The same object is returned until it is answered. */
export function currentDialog(): DialogRequest | null {
  return queue[0] || null;
}

export function subscribeDialogs(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** A DialogHost says it is on the page. Returns the function to call when it leaves. */
export function hostMounted() {
  hosts++;
  return () => { hosts = Math.max(0, hosts - 1); };
}

/** Answers the dialog on screen: true or false for a question, text or null for a typed answer. */
export function answerDialog(answer: boolean | string | null) {
  const first = queue[0];
  if (!first) return;
  queue = queue.slice(1);
  first.resolve(answer);
  changed();
}

function open<T>(kind: DialogKind, message: string): Promise<T> {
  return new Promise<T>(resolve => {
    queue = [...queue, { id: nextId++, kind, message, resolve: resolve as (answer: unknown) => void }];
    changed();
  });
}

const browser = () => (typeof window === "undefined" ? undefined : window);

/** Tells the person something. Resolves when they press OK. */
export async function showAlert(message: string): Promise<void> {
  if (hosts > 0) { await open<boolean>("alert", message); return; }
  browser()?.alert?.(message);
}

/** Asks a yes or no question. True only when the person presses OK. */
export async function askConfirm(message: string): Promise<boolean> {
  if (hosts > 0) return (await open<boolean>("confirm", message)) === true;
  return browser()?.confirm?.(message) === true;
}

/** Asks for a line of text. Null when the person cancels. */
export async function askText(message: string): Promise<string | null> {
  if (hosts > 0) { const answer = await open<string | null>("prompt", message); return typeof answer === "string" ? answer : null; }
  const answer = browser()?.prompt?.(message);
  return typeof answer === "string" ? answer : null;
}

/** For tests only: forget every waiting dialog and every host. */
export function resetDialogsForTest() {
  queue = []; hosts = 0; listeners.clear();
}
