// One shared dialog replaces the browser's alert, confirm and prompt in the Admin and Counselor portals.
// Same words, same actions: a risky action still asks first, and Cancel still sends nothing.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { askConfirm, askText, showAlert, currentDialog, answerDialog, hostMounted, resetDialogsForTest } from "../src/shared/dialogs.ts";
import { DialogHost } from "../src/shared/DialogHost.tsx";
import { changeRoleWithConfirm } from "../src/portals/admin/lib/roleChangeConfirm.ts";

const src = fileURLToPath(new URL("../src/", import.meta.url));
const read = (path: string) => readFileSync(join(src, path), "utf8").replace(/\r\n/g, "\n");
const files = (dir: string): string[] => readdirSync(join(src, dir)).flatMap(name => {
  const path = join(dir, name);
  return statSync(join(src, path)).isDirectory() ? files(path) : /\.(tsx|ts)$/.test(name) && !/\.test\./.test(name) ? [path] : [];
});
const withHost = async (run: () => Promise<void>) => { resetDialogsForTest(); const leave = hostMounted(); try { await run(); } finally { leave(); resetDialogsForTest(); } };

test("confirm: nothing is decided until the person answers; OK is yes, Cancel is no", () => withHost(async () => {
  let settled = "";
  const yes = askConfirm("Delete this?"); void yes.then(v => { settled = String(v); });
  await Promise.resolve();
  assert.equal(settled, "", "still waiting");
  assert.deepEqual({ kind: currentDialog()?.kind, message: currentDialog()?.message }, { kind: "confirm", message: "Delete this?" });
  answerDialog(true); assert.equal(await yes, true);
  const no = askConfirm("Delete this?"); answerDialog(false); assert.equal(await no, false);
  assert.equal(currentDialog(), null);
}));

test("alert resolves on OK; prompt returns the typed text, and null on Cancel", () => withHost(async () => {
  const told = showAlert("Password updated."); assert.equal(currentDialog()?.kind, "alert"); answerDialog(true); assert.equal(await told, undefined);
  const typed = askText("Why does this document need correction?"); assert.equal(currentDialog()?.kind, "prompt"); answerDialog("Blurred scan"); assert.equal(await typed, "Blurred scan");
  const empty = askText("Why?"); answerDialog(""); assert.equal(await empty, "", "OK with an empty box is an empty answer, as in the browser");
  const none = askText("Why?"); answerDialog(null); assert.equal(await none, null);
}));

test("two questions are shown one at a time, in order", () => withHost(async () => {
  const first = askConfirm("First?"), second = askConfirm("Second?");
  assert.equal(currentDialog()?.message, "First?"); answerDialog(true);
  assert.equal(currentDialog()?.message, "Second?"); answerDialog(false);
  assert.deepEqual([await first, await second], [true, false]);
}));

test("with no dialog on the page the browser's own pop-up is used, so a risky action can never skip the question", async () => {
  resetDialogsForTest();
  const g = globalThis as any, old = g.window, asked: string[] = [];
  g.window = { confirm: (q: string) => { asked.push("confirm:" + q); return false; }, alert: (q: string) => { asked.push("alert:" + q); }, prompt: (q: string) => { asked.push("prompt:" + q); return "typed"; } };
  try {
    assert.equal(await askConfirm("Erase?"), false);
    await showAlert("Done");
    assert.equal(await askText("Why?"), "typed");
    assert.deepEqual(asked, ["confirm:Erase?", "alert:Done", "prompt:Why?"]);
    g.window = undefined;
    assert.equal(await askConfirm("Erase?"), false, "nowhere to ask means no");
  } finally { g.window = old; }
});

test("the dialog shows the same words in our own style, with Cancel only where the browser had one", () => withHost(async () => {
  const html = () => renderToStaticMarkup(React.createElement(DialogHost));
  assert.equal(html(), "", "nothing on the page until something asks");
  const q = askConfirm("Turn ON: Staff sign in with WhatsApp?\n\nEvery staff login will need a code.");
  let page = html();
  assert.match(page, /role="alertdialog"/); assert.match(page, /aria-modal="true"/);
  assert.match(page, /Turn ON: Staff sign in with WhatsApp\?\n\nEvery staff login will need a code\./);
  assert.match(page, /whitespace-pre-line/, "line breaks in the message are kept");
  assert.match(page, />Cancel<\/button>/); assert.match(page, />OK<\/button>/); assert.doesNotMatch(page, /<input/);
  answerDialog(false); await q;
  const a = showAlert("Could not open this file."); page = html();
  assert.match(page, /Could not open this file\./); assert.doesNotMatch(page, />Cancel</); assert.match(page, />OK<\/button>/);
  answerDialog(true); await a;
  const p = askText("Why is this document not required?"); page = html();
  assert.match(page, /<input/); assert.match(page, />Cancel<\/button>/);
  answerDialog(null); await p;
}));

test("a role change waits for the answer; Cancel sends nothing", async () => {
  const sent: string[] = [];
  const run = (answer: boolean) => changeRoleWithConfirm({ name: "QA Person", role: "counselor", newRole: "telecaller", label: r => r, ask: async () => answer, save: async r => { sent.push(r); } });
  assert.equal(await run(false), false); assert.deepEqual(sent, []);
  assert.equal(await run(true), true); assert.deepEqual(sent, ["telecaller"]);
});

const staffFiles = [...files("portals/admin"), ...files("portals/counselor"), "shared/components/StudentChecklistPanel.tsx"];

test("no browser pop-up is left in the Admin and Counselor portals", () => {
  const left: string[] = [];
  for (const file of staffFiles) read(file).split("\n").forEach((line, i) => {
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
    if (/\bwindow\.(alert|confirm|prompt)\(|(^|[^.\w])(alert|confirm|prompt)\(/.test(line)) left.push(`${file}:${i + 1}`);
  });
  assert.deepEqual(left, []);
});

test("every question is waited for before anything is done", () => {
  const loose: string[] = [];
  let questions = 0;
  for (const file of staffFiles) read(file).split("\n").forEach((line, i) => {
    if (/^\s*import /.test(line)) return;
    for (const call of line.matchAll(/\b(askConfirm|askText)\(/g)) {
      questions++;
      const before = line.slice(0, call.index);
      const gated = /await\s*$/.test(before) || /ask:\s*(question\s*=>\s*)?$/.test(before);
      if (!gated) loose.push(`${file}:${i + 1}`);
    }
  });
  assert.deepEqual(loose, []);
  assert.ok(questions >= 19, "all the questions were moved over, found " + questions);
});

test("both portals put the dialog on the page", () => {
  for (const file of ["portals/admin/admin/AdminLayout.tsx", "portals/counselor/counselor/CounselorLayout.tsx"]) assert.match(read(file), /<DialogHost \/>/, file);
});
