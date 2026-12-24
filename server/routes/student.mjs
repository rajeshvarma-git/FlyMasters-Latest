import {fail as failRequest} from "../lib/operations.mjs";
import { appLog } from "../lib/log.mjs";
/**
 * Student portal API.
 *
 * The student app was generated against a generic JSONB state store rather than
 * a REST API: /__local_db, /__auth, /__session, /__storage, plus its own
 * WhatsApp handler. It authenticated with opaque tokens in auth_sessions, which
 * is why a student login was a fourth, separate session realm.
 *
 * Rather than rewrite the student frontend during a consolidation, its handler
 * is mounted here unchanged so the merge is behaviour-preserving. Moving these
 * paths onto the shared JWT session is Phase 1 work, tracked in docs/archive/2026-09-root/ROLLOUT.md.
 *
 * Run under tsx so the original TypeScript modules load without a build step.
 */
import express from "express";
import { studentCaseEvents } from "../lib/stateCache.mjs";

const router = express.Router();

let handler = null;
let isApiPath = () => false;

try {
  const mod = await import("../student/httpApi.ts");
  handler = mod.handleApiRequest;
  isApiPath = mod.isApiPath;
} catch (error) {
  throw new Error("Student API could not load; refusing to start without its access controls.", { cause: error });
}

router.use((req, res, next) => {
  if (!handler) return next();
  // express strips the mount path; rebuild what the raw handler expects
  const pathname = req.originalUrl.split("?")[0];
  if (!isApiPath(pathname)) return next();
  if (req.method === "POST" && (pathname === "/__branch_choice" ||
      (pathname === "/__auth" && req.body?.action === "signup"))) {
    res.once("finish", () => {
      if (res.statusCode < 300) studentCaseEvents.emit("changed");
    });
  }
  handler(req, res).catch((error) => {
    appLog.error("Student API error:", error?.message || error);
    if (!res.headersSent) failRequest(res,500,"request",error);
  });
});

export default router;
