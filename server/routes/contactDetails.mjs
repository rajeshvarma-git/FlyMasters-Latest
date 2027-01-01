// Corrections to people's names and phone numbers by a manager.
// Who may change whom: accessPolicy.mjs ("staff.profile.edit") and the lead's branch.
import express from "express";
import { adminAuth, staffAuth } from "../lib/auth.mjs";
import { pool } from "../lib/db.mjs";
import { allow, checkLeadInScope } from "../lib/scopeGuards.mjs";
import { fail as failRequest } from "../lib/operations.mjs";
import { saveOwnProfile, saveStaffProfile } from "../lib/staffProfile.mjs";
import { saveLeadContact } from "../lib/leadContact.mjs";

const router = express.Router();

async function reply(res, work) {
  try {
    res.json(await work());
  } catch (error) {
    if (error?.status) return res.status(error.status).json({ error: error.message, ...(error.code && { code: error.code }) });
    failRequest(res, 500, "save", error);
  }
}

// Scope is checked inside the save functions, in the same transaction as the write.
router.put("/api/users/:id/profile", adminAuth, (req, res) => reply(res, () => saveStaffProfile(req, req.params.id)));
router.get("/api/me/staff-profile", staffAuth, (req, res) => reply(res, async () => {
  const { rows } = await pool.query("SELECT data FROM app_records WHERE table_name='profiles' AND data->>'user_id'=$1 LIMIT 1", [String(req.user.id)]);
  return { bio: rows[0]?.data.bio || "", languages: rows[0]?.data.languages || [] };
}));
router.put("/api/me/staff-profile", staffAuth, (req, res) => reply(res, () => saveOwnProfile(req)));
router.patch("/api/leads/:id/contact", adminAuth, async (req, res) => {
  if (!(await allow(res, checkLeadInScope(pool, req.scope, req.params.id)))) return;
  await reply(res, () => saveLeadContact(req, req.params.id));
});

export default router;
