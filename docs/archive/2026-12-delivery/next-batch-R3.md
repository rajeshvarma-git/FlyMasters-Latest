# Batch R3 — Release blockers from browser QA + dashboard/notifications

Branch `fix/student-atomic-intake`, `git pull` first. Found by visible browser QA on Railway,
18 Dec 2026, as Counsellor Test1 and Super Admin. Fix each, add a test where it is logic,
report per item.

## Part 1 — Blockers (do first)
1. **Performance.** `/api/counselor/state` took 19 s on first load and 2–6 s on every repeat; the
   client re-calls it every few seconds. Full load shows "Loading counselor portal…" 15–20 s.
   Profile (slow queries, N+1, jsonTable full scans, repeated loads), add indexes/caching, stop the
   tight polling (refresh on focus or ≥30 s). Target first load < 3 s, repeat < 1 s on Railway.
   Check `/api/state` (admin) and `/api/case/inbox` (2.7 s) too. Report before/after timings.
2. **One document system.** Counselor profile shows "Document checklist (0 of 23)" from Documents
   setup (`document_checklists`) while "Checklists & status" runs versioned country checklists
   (`document_master`); the builder's master holds only "Passport", the 24 real documents live only
   in Documents setup. Use ONE document master for both, migrate the 24, de-duplicate names, and
   show ONE list per country with one progress number in Student / Counselor / Admin. The
   submission gate reads that list. Write the design in engineering.md first; keep files/history.
3. **Gate bypass.** Staff can set a checklist item to "Accepted" with no file → 100% → satisfies the
   R2 submission gate. "Accepted" only via review of an uploaded file. "Not required" only with a
   reason, audited, Admin/Super Admin. Remove Accepted/Uploaded/Under review from the manual picker.
4. **Degree not editable.** Existing students show Completed and Next degree "Not provided" and the
   Admin record has no edit, so no course-level checklist can be activated. Counselor and Admin can
   edit completed degree, next degree, intake, score, budget (same atomic save, audited). Block
   convert-to-student while next degree is empty.

## Part 2 — Fixes
5. "Enrolled" badge on students with nothing done (counselor cards and profile) → real stage.
6. Checklists & status page still offers "Enrolled" and the Visa block → hide for Release 1, keep data.
7. Duplicate document names allowed ("Test"×2, "10TH"×2, "vissa"×2) → block same name per country scope.
8. "Request all missing (24)" vs "0 of 23 required approved" → one rule.
9. Activation dropdown shows bare names and non-matching checklists → only matching, "Country · level · vN".
10. Checklist builder course level is free text → dropdown of student degree values.
11. Stale "New lead assigned" banners after reassignment/conversion → resolve those alerts.
12. Admin → Students shows 5; "test 1" (viberd@…) missing though Counsellor Test1 has it → make lists agree.
13. Counselor sees Leave/Attendance/Salary → HR is Phase 2: counselorHr and telecallerHr off by default.
14. Checklist header "UK · AllMasters · All" → fix separators.
15. Admin student tabs need two clicks; `?tab=checklist` deep links do not open the tab.

## Part 3 — Gaps found by D1
16. Admin document review must match counselor safeguards: mandatory rejection reason, single-winner
    review, checklist sync.
17. Branch Head: show Documents setup in the menu (permission already exists, own branch only).
18. Submission gate covers mandatory named-student documents and mandatory individual requests too
    (not only checklist items) — confirm with owner before building; default: yes.

## Part 4 — Planned R3 (client decisions)
19. Student home (Q10): "Recommended for you" first, then stage-based next step: waiting for counselor →
    shortlist; uploads enabled → upload named documents; rejected → re-upload with reason; consent
    requested → give consent; application running → track; offer accepted → done. Never prompt an
    upload while uploads are locked.
20. Staff reminders (Q9) via existing alerts/bell: lead not called within 2 h (existing), document waiting
    for review > 1 day, consent pending > 1 day. One alert per item, resolved when done.
21. Student WhatsApp updates off (Q8): non-OTP WhatsApp to students behind a flag, default off.

## Rules
No features beyond this list. Enforcement unchanged. Do not touch main or deploy. Full PostgreSQL suite
+ typecheck + build. Docs: evidence.md R3 section (with timings), requirements.md lines, both checklists,
admin-features-guide status table. Report each item fixed (file+commit) / open (why), timings, counts,
commit. Mark "ready for visible browser check". Stop after R3.
