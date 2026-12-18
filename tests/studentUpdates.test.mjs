import test from "node:test";
import assert from "node:assert/strict";
import { requireStudentUpdates } from "../server/lib/studentUpdates.mjs";
import { sendWhatsAppText, sendWhatsAppOutreach } from "../server/lib/waSend.mjs";

test("student text and outreach stop before transport unless explicitly enabled", async () => {
  const old = process.env.STUDENT_WHATSAPP_UPDATES;
  try {
    delete process.env.STUDENT_WHATSAPP_UPDATES;
    await assert.rejects(sendWhatsAppText("", "test"), /updates are disabled/);
    await assert.rejects(sendWhatsAppOutreach("", "", "test"), /updates are disabled/);
    process.env.STUDENT_WHATSAPP_UPDATES = "true";
    assert.doesNotThrow(requireStudentUpdates);
  } finally {
    if (old === undefined) delete process.env.STUDENT_WHATSAPP_UPDATES;
    else process.env.STUDENT_WHATSAPP_UPDATES = old;
  }
});
