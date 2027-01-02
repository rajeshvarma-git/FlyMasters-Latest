import { demoGate } from "./lib/demoAccess.mjs";
import demoRoutes from "./routes/demo.mjs";
import { refreshSwitches } from "./lib/switches.mjs";
import { appLog } from "./lib/log.mjs";
import { integrityCheck } from "./lib/integrity.mjs";
import { installOperations, reportFailure, scheduled } from "./lib/operations.mjs";
import { verifyDatabase } from "./lib/opsSafety.mjs";
import { JWT_SECRET } from "./lib/env.mjs";
import { protectHttp } from "./lib/httpProtection.mjs";
import { identityInput } from "./lib/identityInput.mjs";
import { requestTiming } from "./lib/requestTiming.mjs";
/**
 * Fly Masters platform — single API process for every portal.
 *
 * Replaces three separate Express/Node services (admin, counselor, student) that
 * ran against one shared Postgres with three schema bootstraps, three auth
 * implementations and three JWT realms, plus a fourth frontend (telecaller) that
 * had no backend and pointed at the admin service by hostname.
 *
 * Route ownership after the merge:
 *   routes/core.mjs       /api/auth/*, /api/admin-side, /api/telecaller/*, /api/whatsapp/*
 *   routes/counselor.mjs  /api/counselor/*
 *   routes/student.mjs    /__auth, /__session, /__local_db, /__storage
 *   routes/partner.mjs    /api/partner/*   (agents and freelancers)
 *   routes/finance.mjs    /api/finance/*   (accountants)
 *   routes/config.mjs     /api/config/*, /api/alerts/*   (CRM 2.6 and 2.6.1)
 *   routes/comms.mjs      /api/comms/*                   (CRM 2.7)
 */
import "./lib/asyncRoutes.mjs";
import { releaseGate } from "./lib/releaseGate.mjs";
import express from "express";
import path from "path";
import { existsSync } from "fs";

import { ROOT, PORT, IS_PRODUCTION, assertBootConfig } from "./lib/env.mjs";
import { migrate } from "./lib/migrate.mjs";
import { preflight } from "./lib/preflight.mjs";
import { pool } from "./lib/db.mjs";
import {adminCoverage} from "./lib/adminCoverage.mjs";
import { counselorHrEnabled, hrEnabled, telecallerHrEnabled } from "./lib/hrSwitch.mjs";
import catalogRoutes, {drainQueue} from "./routes/catalog.mjs";
import contactDetailsRoutes from "./routes/contactDetails.mjs";
import coreRoutes, { startUnassignedWatcher } from "./routes/core.mjs";
import counselorRoutes from "./routes/counselor.mjs";
import universityInfoRoutes from "./routes/universityInfo.mjs";
import studentRoutes from "./routes/student.mjs";
import partnerRoutes from "./routes/partner.mjs";
import financeRoutes from "./routes/finance.mjs";
import configRoutes from "./routes/config.mjs";
import superControlsRoutes from "./routes/superControls.mjs";
import commsRoutes, { startCommsScheduler } from "./routes/comms.mjs";
import { startReminderScheduler } from "./lib/reminders.mjs";
import caseRoutes, { sweepVerifiedMerges } from "./routes/cases.mjs";
import knowledgeRoutes from "./routes/knowledge.mjs";
import documentSetupRoutes from "./routes/documentSetup.mjs";
import { appliedMigrations, resolveBuildInfo } from "./lib/buildInfo.mjs";

assertBootConfig();

import {prepareCatalogue} from "./lib/catalog/publicSearch.mjs";
import {busyResponse,prepareConnections,databaseBusy} from './lib/dbCapacity.mjs';
import {getPool} from './student/postgres.ts';
const app = express();
let starting = true;
const checkDeadlines = await installOperations(app, pool, process.env, JWT_SECRET, () => !starting);
if (process.env.PERF_LOG === "1") app.use(requestTiming);
app.set("trust proxy", 1);

// One origin now serves every portal, so CORS only matters for the mobile
// (Capacitor) build and any leftover split deployment during cutover.
const ALLOWED_ORIGINS = String(process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);

protectHttp(app, ALLOWED_ORIGINS);
app.use((req, res, next) => {
  if (starting && /^\/(api\/|__)/i.test(req.path)) return busyResponse(res);
  next();
});

app.get("/api/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    // The commit rides along on health because that is the first call every acceptance run makes, so a
    // run records which code it tested. /api/version has the rest.
    res.json({
      ok: true, service: "flymaster-platform", time: new Date().toISOString(),
      commit: resolveBuildInfo(process.env).short,
    });
  } catch (error) {
    res.status(503).json({ ok: false, error: "Database unreachable" });
  }
});

/**
 * What this environment is running (milestone 3.1, "deployed commit visibility").
 *
 * Open deliberately: confirming which commit a host serves is something anyone on the team needs to do
 * without an account, and for a public repository the commit is public anyway. It reports the commit,
 * the branch, the environment name, the schema version and which feature switches are on — no values,
 * no secrets. A null commit means the platform gave none, which is worth knowing rather than hiding.
 *
 * `features` is here because of a real afternoon lost to it: Attendance, Leave and Salary showed in the
 * telecaller portal locally and not on the deployed one, and there was no way to tell from outside
 * whether the server had HR switched off or the portal had failed to ask. Both switches are reported,
 * so the question is now one unauthenticated request.
 */
app.get("/api/version", async (_req, res) => {
  const build = resolveBuildInfo(process.env);
  res.json({
    service: "flymaster-platform",
    ...build,
    migrations: await appliedMigrations(pool),
    features: { hr: hrEnabled(), telecallerHr: telecallerHrEnabled(), counselorHr: counselorHrEnabled() },
    time: new Date().toISOString(),
  });
});

// The student handler claims only its own /__ paths, so it can run first.
app.use(releaseGate);
app.use(identityInput);
app.use(demoGate);
app.use(demoRoutes);
app.use(studentRoutes);
app.use(partnerRoutes);
app.use(financeRoutes);
// config and comms mount before core so their namespaced paths are not caught
// by core's older catch-all handlers.
app.use(configRoutes);
app.use(superControlsRoutes);
app.use(commsRoutes);
// One student conversation: AI advisor -> telecaller -> counselor.
app.use(caseRoutes);
// Admin-managed university information (draft / publish) and its student view.
app.use(universityInfoRoutes);
app.use(documentSetupRoutes);
app.use(knowledgeRoutes);
app.use("/api/catalog",catalogRoutes);
app.use(contactDetailsRoutes);
app.use(coreRoutes);
app.use(counselorRoutes);

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "API route not found" });
});

// One build, one static root, one SPA fallback — the merged frontend routes
// /admin, /counselor, /telecaller and /student on the client.
const distDir = path.join(ROOT, "dist");
if (existsSync(distDir)) {
  app.use(express.static(distDir, {
    maxAge: IS_PRODUCTION ? "1y" : 0, index: false,
    setHeaders(res,file) {
      if (path.basename(file)==='sw.js') res.set('Cache-Control','no-cache');
    }
  }));
  // /r/<CODE> referral links are client-side routes, so they fall through
  // to the SPA like any other page.
  //
  // The JS/CSS chunks above are safe to cache for a year — Vite hashes their
  // filenames, so a new build means new URLs. index.html is not: it is what
  // *names* those hashed chunks, so if a browser or proxy caches it, a
  // reopened tab can keep loading an old shell that still boots (old code,
  // old routes) while every other tab shows the new deploy — exactly the
  // "why is this tab still showing the old chat screens" confusion. Explicit
  // no-store here means every navigation always gets the current shell.
  app.get(/^(?!\/(api|__)).*/, (_req, res) => {
    res.set("Cache-Control", "no-store");
    res.sendFile(path.join(distDir, "index.html"));
  });
} else if (IS_PRODUCTION) {
  appLog.warn("dist/ is missing — run `npm run build` before starting in production.");
}

app.use((error, _req, res, _next) => {
  res.locals.opsError = error;
  appLog.exception(error, res.getHeader("X-Request-Id"));
  if (!res.headersSent && databaseBusy(error)) return busyResponse(res);
  if (!res.headersSent) res.status(500).json({ error: res.locals.manualTest ? "Manual monitoring test" : "Server error" });
});

async function start() {
  await verifyDatabase(pool,process.env);
  // Super Admin switches (Admin scope, student sign-up and reset options) are in memory before the first request.
  await refreshSwitches(pool).catch((error) => appLog.warn("Switches not loaded yet:", error.message || error));
  await new Promise((resolve) => {
    app.listen(PORT, "0.0.0.0", () => {
      appLog.log(`Fly Masters platform API on port ${PORT}`);
      resolve();
    });
  });

  try {
    const applied = await migrate();
    await prepareConnections(pool,getPool(),{warn:(message)=>appLog.warn(message)});
    starting=false;
    void prepareCatalogue(pool, error => reportFailure("job_failed", {job:"catalogue_index"}, error));
    const coverage = await adminCoverage(pool);
    appLog.log("Admin branch coverage " + JSON.stringify(coverage.summary));
    setInterval(scheduled("integrity",900000,integrityCheck(pool,reportFailure)),900000).unref();
    void checkDeadlines();
    setInterval(scheduled("deletion_deadlines",86400000,checkDeadlines),86400000).unref();
    void drainQueue();
    const {startReminderClock}=await import("./lib/reminderClock.mjs");
    const {resolveCounselorAliases}=await import("./routes/counselor.mjs");
    const clock=startReminderClock({aliasesOf:resolveCounselorAliases,onError:(error)=>reportFailure("job_failed",{job:"staff_reminders"},error)});
    setInterval(scheduled("staff_reminders",clock.every,clock.run),clock.every).unref();
    void clock.run().catch((error)=>reportFailure("job_failed",{job:"staff_reminders"},error));
    appLog.log(applied > 0 ? `Database migrated (${applied} new)` : "Database schema up to date");
  } catch (error) {
    appLog.error("Migration failed:", error.message || error);
    if (IS_PRODUCTION) process.exit(1);
    starting=false;
  }

  try {
    const {sweepCoverage}=await import("./lib/branchCoverage.mjs");
    const sweep=()=>sweepCoverage().catch(error=>reportFailure("job_failed",{job:"coverage"},error));
    setInterval(sweep,60000).unref();
    await sweep();
    await preflight();
  } catch (error) {
    appLog.error("Preflight failed:", error.message || error);
  }

  // Branch changes require an explicit, audited routing decision.

  try {
    await sweepVerifiedMerges();
  } catch (error) {
    appLog.error("Verified-student merge sweep failed:", error.message || error);
  }

  try {
    // Document reminders + stalled-intake nudges (settings on the Automation screen).
    startReminderScheduler();
  } catch (error) {
    appLog.error("Intake nudge scheduler failed:", error.message || error);
  }

  try {
    startUnassignedWatcher();
  } catch (error) {
    appLog.error("Alert watcher failed to start:", error.message || error);
  }

  try {
    startCommsScheduler();
  } catch (error) {
    appLog.error("Communications scheduler failed to start:", error.message || error);
  }
}

start().catch((error) => {
  appLog.error("Platform failed to start:", error.message || error);
  process.exit(1);
});
