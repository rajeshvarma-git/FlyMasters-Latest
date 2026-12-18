// Import only from the disposable server launcher before loading server modules.
// Set FM_QA_MAILBOX to the same fresh private directory in both test processes.
// This test double has no network fallback. The server still generates and verifies the OTP.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

const { NODE_ENV, DATABASE_URL, TEST_DATABASE_URL, PORT, FM_QA_MAILBOX: dir } = process.env;
if (NODE_ENV !== "test" || !dir || !DATABASE_URL || DATABASE_URL !== TEST_DATABASE_URL ||
    new URL(DATABASE_URL).hostname !== "127.0.0.1" || PORT !== "58101") {
  throw new Error("Only for a disposable local walkthrough server");
}
mkdirSync(dir, { mode: 0o700 });
Object.assign(process.env, {
  WHATSAPP_API_KEY: "simulation", WHATSAPP_PHONE_NUMBER_ID: "test",
  WHATSAPP_APP_SECRET: "test-secret", WHATSAPP_OUTREACH_TEMPLATE_NAME: "",
});
globalThis.fetch = async (input, init) => {
  const url = new URL(input);
  if (url.hostname !== "graph.facebook.com" || !url.pathname.endsWith("/test/messages"))
    throw new Error("External requests disabled in walkthrough");
  const body = JSON.parse(init.body);
  const code = body.template?.components?.[0]?.parameters?.[0]?.text;
  if (body.type !== "template" || !["919000000014", "919000000015"].includes(body.to) ||
      !/^\d{6}$/.test(code)) throw new Error("Unexpected synthetic delivery");
  writeFileSync(join(dir, body.to), code, { mode: 0o600 });
  return Response.json({ messages: [{ id: "mock-" + randomUUID() }] });
};
writeFileSync(join(dir, "origin"), "http://127.0.0.1:" + PORT, { flag: "wx", mode: 0o600 });
