import { Router } from "express";
import { randomBytes } from "node:crypto";
import { pool } from "../lib/db.mjs";
import { audit, issueSession, superAdminAuth } from "../lib/auth.mjs";
import { resolveAccountIdentity } from "../lib/accountIdentity.mjs";
import { allowedAttempt, clientIp } from "../lib/authAttempts.mjs";
import { fail } from "../lib/operations.mjs";
import { PEOPLE, STUDENT_PREFIX, closeDemo, demoOpen, demoState, keyFits, openDemo } from "../lib/demoAccess.mjs";

/** Super Admin makes and ends the demo link. Everybody else only uses it. */
const router = Router();
const over = (res) => res.status(403).json({ error: "This demo link is not valid any more. Ask Fly Masters for a new one." });

router.get("/api/super/demo", superAdminAuth, async (_req, res) => {
  try { const state = await demoState(true); res.json({ on: demoOpen(state), expires_at: demoOpen(state) ? state.expires_at : null }); }
  catch (error) { fail(res, 500, "load", error); }
});
router.post("/api/super/demo", superAdminAuth, async (req, res) => {
  try {
    if (req.body?.on === false) { await closeDemo(); await audit(req, "demo.close", "demo", "demo", {}); return res.json({ on: false, expires_at: null }); }
    const { key, expires_at } = await openDemo(req.user.id, req.body?.days);
    await audit(req, "demo.open", "demo", "demo", { days: req.body.days, expires_at });
    // The key is shown once. Only its fingerprint is kept.
    return res.json({ on: true, expires_at, key });
  } catch (error) { return fail(res, error.status || 400, "save", error); }
});

router.post("/api/demo/open", async (req, res) => {
  try {
    if (!(await allowedAttempt(pool, "demo", clientIp(req), 60))) return res.status(429).json({ error: "Too many tries. Please wait 15 minutes." });
    const state = await demoState();
    if (!keyFits(state, req.body?.key)) return over(res);
    return res.json({ expires_at: state.expires_at, people: PEOPLE.map(({ key, first, says, role }) => ({ key, first, says, role })) });
  } catch (error) { return fail(res, 500, "load", error); }
});

router.post("/api/demo/enter", async (req, res) => {
  try {
    if (!(await allowedAttempt(pool, "demo-enter", clientIp(req), 60))) return res.status(429).json({ error: "Too many tries. Please wait 15 minutes." });
    const state = await demoState(true), person = PEOPLE.find((row) => row.key === req.body?.person);
    if (!person || !keyFits(state, req.body?.key)) return over(res);
    const id = state.people[person.key];
    // The same check every sign-in makes, and never a role other than the one on the list.
    const access = await resolveAccountIdentity(pool, id);
    if (!access.ok || access.identity.role !== person.role) return over(res);
    const email = access.identity.email;
    await pool.query("INSERT INTO app_records(id,table_name,data) VALUES($1,'demo_visits',$2)", [`demo-visit-${randomBytes(8).toString("hex")}`, { person: person.key, at: new Date().toISOString() }]);
    if (person.role === "student") {
      const token = STUDENT_PREFIX + randomBytes(32).toString("hex");
      await pool.query("INSERT INTO auth_sessions(token,user_id,expires_at) VALUES($1,$2,$3)", [token, id, state.expires_at]);
      return res.json({ role: "student", session: { access_token: token, expires_at: state.expires_at, user: { id, email, user_metadata: { first_name: person.first, last_name: person.last } } } });
    }
    const user = { id, email, role: person.role, firstName: person.first, lastName: person.last, phone: "" };
    return res.json({ ...(await issueSession({ ...user, branch_id: state.branch })), role: person.role, user });
  } catch (error) { return fail(res, 500, "load", error); }
});
export default router;
