# Release 1 observability

Shiva owns delivery and acknowledgement. The on-call developer investigates. Availability target is 99.5% per month. All hosted monitors, notifications and contacts need setup and a staging test before claiming coverage.

## Configure

1. Follow [Shiva's deployment order](environments.md). Use SENTRY_DSN_SERVER for Node, VITE_SENTRY_DSN_WEB for React and VITE_SENTRY_DSN_ANDROID for Capacitor and Android native crashes. Node dev and tests run without hosted reporting. Rebuild clients when changing projects. GitHub Actions uploads hidden source maps by commit with SENTRY_AUTH_TOKEN when available, skips PR uploads and removes maps before Android sync. The public Railway build generates no maps by default.
2. In project security and privacy settings enable server-side data scrubbing, default filters and IP removal. Add sensitive field rules for authorization, cookies, tokens, phone, email, name, OTP, files, profile and chat. Restrict access to operators. Do not enable replay, attachments or request body capture. Verify with synthetic canaries.
3. Add a production issue rule on first occurrence and regression for any error. Add recurring issue notifications for the signals below, including already-open issues. Route email to Shiva and the on-call developer. Allow one notification per issue per five minutes. Escalate persistent faults by WhatsApp with the signal and reference only. No automatic WhatsApp messages are configured.
4. Configure independent HTTPS monitors every minute for /health and /ready. Alert after two consecutive failures and on recovery. Count unavailable readiness minutes against the monthly target. Configure a separate backup heartbeat. Test the routing with synthetic staging failures and record delivery times.

## Signals

| Signal | Trigger | First check |
|---|---|---|
| runtime_error, api_failure, Android runtime failure | New exception or HTTP 5xx | Release and reference |
| error_rate | More than 2% 5xx over a five-minute window | Deployment and dependency health |
| slow_api | More than 5% over three seconds, equivalent to nearest-rank p95 above three seconds | Query timings |
| otp_failure | Failed OTP send request | Meta test configuration, response status |
| upload_failure | Failed storage or upload mutation | Size limits, Postgres and capacity |
| application_failure | Failed application mutation including status changes | Permission and document gate |
| branch_denials | Five or more 403s with a branch denial indication in five minutes | Membership and route policy |
| overdue_deletion, deletion_monitor_failed | At startup and every 24 hours, overdue open request or query failure | Super Admin queue |
| Nightly backup | Job fails or no recent copy | [Backup procedure](backup-recovery.md) |

Counters use fixed, non-overlapping windows in one process. Restarts reset them. Health checks and preflight are excluded. Mutation signals include expected 4xx refusals. Branch detection depends on the error classification and cannot catch unlabelled refusals. Sentry issue alerts require a working DSN. Railway captures JSON stdout independently.

## Data boundary

Pino records server-generated FM references, route templates or fixed endpoint names, status, elapsed milliseconds, validated role, branch ID, keyed user hash, app version and revision. Unknown identities have null fields. Optional PERF_LOG=1 adds query counts, durations and statement hashes. Only authorized operators should access logs. Application calls use a module-scoped Pino logger. It preserves severity and scrubs operational messages. Third-party console calls are untouched and do not create Sentry alerts.

Never send raw URLs, request parameters, headers, cookies, IPs, student or staff names, emails, phone numbers, credentials, OTPs, paths, uploaded filenames, document bytes or conversation text in monitoring events. Server and browser rebuild events with a short allowlist. Both exclude session integrations and filter outbound envelopes to error and transaction events. Server and browser retain scrubbed exception messages, types, code-frame basenames, functions and coordinates. API transactions carry method and route template, status, request reference and scoped tags. The optional user ID is a keyed hash. Sampling is 10% for performance, independent of error capture. WebView handles JS and navigation. MainActivity initializes Sentry Android with native crash handling enabled. The Capacitor bridge uses React without initializing the native SDK again. Android exception values are removed and code frames retained. Validate native crash ingestion on a test device. Only 5xx and network failures get a shared popup. A network-only reference is local to the client. Audit and business data remain in Postgres.

## CSP

### Rollout and ownership

Web HTML defaults to Content-Security-Policy-Report-Only with CSP_ENFORCE unset or 0. Set CSP_ENFORCE=1 only after Claude verifies the reporting path, exercises representative traffic and sees 24 consecutive hours without violations. After Shiva approves the merge, verify the header and POST a synthetic frame-src report before starting the observation window. Confirm a 204 and a csp_violation entry in Railway logs. Filter Pino by that marker. A quiet or broken collector alone cannot establish compatibility. After enforcement retest the same pages. To revert, set 0 and restart. The packaged Android HTML uses a separate enforced meta policy at build time and cannot follow a Railway runtime flag.

The same-origin /api/csp-report endpoint accepts legacy CSP JSON and Reporting API envelopes up to 16 KB. It records only mode, allowlisted directive and a source category. No URL paths, query strings, samples, report bodies or credentials enter the violation message. At most ten reports per envelope and 100 warnings per process per minute. These unauthenticated hints require independent confirmation.

### Resource inventory

| Directive | Sources and purpose |
| --- | --- |
| frame-src | Same origin and blob for PDF review and invoice print. Public country hero, testimonial and video modal use https://www.youtube.com or https://www.youtube-nocookie.com with /embed/ IDs. Watch, shorts and youtu.be links are converted in the public API. No data frames. |
| img-src | Bundled icons, same-origin media, data and blob previews, HTTPS CMS thumbnails, remote logos, img.youtube.com and images.unsplash.com. CMS URLs vary by tenant. |
| font-src and style-src | Local and data fonts, fonts.gstatic.com, local CSS and fonts.googleapis.com. Inline styles support component sizing and positioning. |
| connect-src | Same-origin API, session, storage, uploads, public media and fetch clients. Sentry HTTPS wildcard ingest.us.sentry.io and ingest.sentry.io. Native adds the configured API origin. |
| script-src | Only self for executable Vite modules and lazy chunks. SEOHead supplies inert JSON-LD. Inline handlers and third-party scripts are blocked. |
| worker-src and media-src | Same-origin and blob workers. Same-origin, blob and data media. |
| Navigation | WhatsApp, Zoom, social, external university, scholarship and event links open destinations. They do not require script or frame exceptions. |

### Source locations

Snapshot of src relative paths. Dynamic values inherit the source restrictions above. Includes direct markup, asset references and network call sites.

<details><summary>Frames (4 files)</summary>

- `portals/counselor/counselor/Documents.tsx` L236
- `portals/student/components/VideoTestimonialsSection.tsx` L160
- `portals/student/pages/CountryDetail.tsx` L211, 426
- `shared/lib/frameFiles.ts` L21

</details>

<details><summary>Images (53 files)</summary>

- `portals/admin/admin/CatalogImports.tsx` L140
- `portals/admin/admin/Counselordetail.tsx` L58, 62, 63, 591, 621, 643, 659
- `portals/admin/admin/TelecallerDetail.tsx` L22, 347, 411, 433, 452
- `portals/admin/admin/UniversityInfoEditor.tsx` L34, 39, 205, 274, 286, 381
- `portals/admin/components/WhatsAppThreads.tsx` L119
- `portals/counselor/counselor/AccountPages.tsx` L194
- `portals/counselor/counselor/Documents.tsx` L237
- `portals/counselor/counselor/NotificationBell.tsx` L35
- `portals/counselor/counselor/notificationUtils.ts` L12
- `portals/partner/screens/Commissions.tsx` L45
- `portals/student/components/ChatDemo.tsx` L5, 88
- `portals/student/components/dashboard/student/StudentDashboard.tsx` L57
- `portals/student/components/dashboard/student/StudentDocuments.tsx` L480, 485, 904
- `portals/student/components/dashboard/student/StudentProfileForm.tsx` L199
- `portals/student/components/dashboard/student/UniversityInfoView.tsx` L66, 75, 169
- `portals/student/components/FoundersSection.tsx` L87, 88, 92
- `portals/student/components/Header.tsx` L62
- `portals/student/components/Hero.tsx` L4, 138
- `portals/student/components/PWAInstallPrompt.tsx` L40, 41
- `portals/student/components/SEOHead.tsx` L17
- `portals/student/components/StoreInfo.tsx` L7
- `portals/student/components/StudentGallery.tsx` L86, 91
- `portals/student/components/TestimonialsSection.tsx` L98
- `portals/student/components/travel/AnimatedTravelCategories.tsx` L59
- `portals/student/components/travel/ImageGallery.tsx` L65, 106
- `portals/student/components/travel/RelatedPackages.tsx` L62
- `portals/student/components/travel/ThomasCookPackages.tsx` L121, 122
- `portals/student/components/travel/TravelHeroCarousel.tsx` L19, 26, 33, 40, 47, 109
- `portals/student/components/VideoTestimonialsSection.tsx` L99, 111, 129
- `portals/student/components/YouTubeSection.tsx` L68, 118
- `portals/student/hooks/useOptimizedImage.tsx` L22, 60, 67
- `portals/student/hooks/useSiteBranding.tsx` L14, 35
- `portals/student/integrations/supabase/client.ts` L126, 168, 186, 194, 213, 480, 508, 524, 544, 570, 586, 599, 612, 643, 650, 661, 669, 676, 678, 695, 746
- `portals/student/lib/apiBase.ts` L15
- `portals/student/lib/branchChoiceApi.ts` L17
- `portals/student/lib/caseChatApi.ts` L21
- `portals/student/lib/crmApi.ts` L33
- `portals/student/lib/imageCompression.ts` L68
- `portals/student/lib/notifyCounselorsOfStudentDocument.ts` L19
- `portals/student/lib/shortlistDecisions.ts` L11, 68
- `portals/student/lib/studentInbox.ts` L23, 87, 135, 149
- `portals/student/lib/studentPreviewMock.ts` L369
- `portals/student/lib/universityInfoApi.ts` L19, 28
- `portals/student/lib/whatsappApi.ts` L71
- `portals/student/lib/whatsappUnifiedApi.ts` L42
- `portals/student/pages/Community.tsx` L108
- `portals/student/pages/CountryDetail.tsx` L123, 435
- `portals/student/pages/Experts.tsx` L139
- `portals/student/pages/TestPrep.tsx` L262
- `portals/student/pages/Travel.tsx` L298
- `shared/components/AuthAsset.tsx` L5, 29, 35, 42, 50, 53
- `shared/errorReporting.tsx` L46
- `shared/lib/frameFiles.ts` L8, 11

</details>

<details><summary>Fonts (0 files)</summary>

No direct src references. See the policy above.

</details>

<details><summary>Connections (129 files)</summary>

- `portals/admin/admin/AdminLayout.tsx` L38, 39, 144, 150, 151, 160, 282
- `portals/admin/admin/AlertSettings.tsx` L3, 13, 58, 67
- `portals/admin/admin/Applications.tsx` L7, 55
- `portals/admin/admin/Automation.tsx` L3, 70, 71, 72, 85, 98, 106, 115
- `portals/admin/admin/BranchCoverage.tsx` L4, 11, 29
- `portals/admin/admin/Branches.tsx` L3, 45, 58, 88, 106
- `portals/admin/admin/CaseAccess.tsx` L2, 10, 19
- `portals/admin/admin/CatalogImports.tsx` L2, 3, 4, 14, 17, 38, 47, 64, 146, 166
- `portals/admin/admin/ChangeHistory.tsx` L3, 56, 59
- `portals/admin/admin/ChatSupervision.tsx` L3, 53, 60, 68, 75
- `portals/admin/admin/ChecklistBuilder.tsx` L4, 12, 71, 75, 80, 88, 97, 109, 137, 152
- `portals/admin/admin/Checklists.tsx` L3, 20, 38
- `portals/admin/admin/CommsLog.tsx` L4, 65
- `portals/admin/admin/Counselordetail.tsx` L6, 263, 274, 290
- `portals/admin/admin/DeletionRequests.tsx` L2, 9, 15
- `portals/admin/admin/DocumentMaster.tsx` L3, 63, 76, 97
- `portals/admin/admin/Documents.tsx` L5, 46, 61
- `portals/admin/admin/Escalations.tsx` L4, 44, 52
- `portals/admin/admin/Finance.tsx` L5, 51, 52, 63, 74, 92
- `portals/admin/admin/HR.tsx` L3, 49
- `portals/admin/admin/KnowledgeBase.tsx` L3, 43, 62, 64, 79, 90, 96
- `portals/admin/admin/Leadalerts.tsx` L3, 63, 71, 98, 112, 168, 321, 380, 387, 394, 404, 431, 445, 509, 662, 723, 730, 737, 747, 774, 788, 856, 1010, 1109
- `portals/admin/admin/Leaddetail.tsx` L25, 101, 107, 119, 135, 214, 230
- `portals/admin/admin/Leads.tsx` L5, 39, 67, 94, 229, 263, 291, 318
- `portals/admin/admin/MessageTemplates.tsx` L3, 68, 74, 83, 97, 109, 122, 134
- `portals/admin/admin/Notifications.tsx` L6, 31, 33
- `portals/admin/admin/Partners.tsx` L6, 66, 71, 82, 113
- `portals/admin/admin/ReminderSettings.tsx` L3, 31, 40, 48
- `portals/admin/admin/StatusVocabulary.tsx` L3, 50, 60, 74
- `portals/admin/admin/Studentdetail.tsx` L10, 117, 130, 141, 565, 681, 695, 712, 725, 736, 1225, 1336, 1369, 1383, 1400, 1413, 1424, 1954, 2107, 2147, 2160, 2171, 2385, 2387, 2466
- `portals/admin/admin/SuperControls.tsx` L4, 62, 70, 74, 87, 97, 108
- `portals/admin/admin/TeamStatus.tsx` L4, 70, 83
- `portals/admin/admin/TelecallerDetail.tsx` L5, 168
- `portals/admin/admin/TransferWork.tsx` L3, 54, 64, 86, 87, 131, 138
- `portals/admin/admin/Unassigned.tsx` L3, 26, 111, 138, 191
- `portals/admin/admin/Universities.tsx` L4, 59, 64, 69, 75, 93
- `portals/admin/admin/UniversityInfoEditor.tsx` L3, 107, 143, 146, 206, 211
- `portals/admin/admin/Users.tsx` L4, 89, 152, 184, 200, 213, 227
- `portals/admin/admin/WhatsAppChat.tsx` L7, 67, 78, 235
- `portals/admin/admin/WhatsAppHealth.tsx` L3, 9, 50
- `portals/admin/components/DeleteButton.tsx` L3, 50
- `portals/admin/components/HandoffActions.tsx` L5, 56, 57
- `portals/admin/components/TransferWorkPanel.tsx` L3, 56, 58, 60, 104, 112
- `portals/admin/context/AuthContext.tsx` L4, 43, 62, 73, 83, 87
- `portals/admin/lib/api.ts` L1, 3, 38, 48, 54
- `portals/admin/lib/store.ts` L3, 59, 66, 82, 165
- `portals/admin/lib/types.ts` L10
- `portals/counselor/context/AuthContext.tsx` L4, 64, 66, 68, 80, 105, 116, 126, 131, 142, 151
- `portals/counselor/counselor/AccountPages.tsx` L20, 63
- `portals/counselor/counselor/CounselorChat.tsx` L16, 125, 239
- `portals/counselor/counselor/CounselorLayout.tsx` L33, 185
- `portals/counselor/counselor/MyLeads.tsx` L4, 32, 185
- `portals/counselor/counselor/MyStudents.tsx` L4, 325, 327
- `portals/counselor/counselor/Shortlists.tsx` L7, 113, 123, 134, 152, 421
- `portals/counselor/counselor/StudentChecklist.tsx` L4, 24, 53
- `portals/counselor/counselor/WhatsAppChat.tsx` L5, 140, 150, 183, 188, 204, 214, 248
- `portals/counselor/lib/api.ts` L1, 3, 37, 39, 41, 42, 62, 76, 78, 84, 93, 109
- `portals/counselor/lib/hr.ts` L11, 23, 30, 31
- `portals/counselor/lib/previewMode.ts` L2, 8, 9, 145
- `portals/counselor/lib/previewSetup.ts` L4, 5, 6, 150, 154, 157
- `portals/counselor/lib/store.ts` L4, 205, 223, 228, 234, 243, 249, 254, 259, 271, 276, 281, 286, 291, 296, 321, 328, 332, 346, 351, 358, 368, 373, 378, 382, 387, 398, 410, 418
- `portals/partner/App.tsx` L7, 26
- `portals/partner/lib/api.ts` L2, 3, 5, 6, 15
- `portals/partner/screens/Commissions.tsx` L4, 32, 47
- `portals/partner/screens/Referrals.tsx` L3, 11
- `portals/student/components/dashboard/NotificationBell.tsx` L56
- `portals/student/components/dashboard/sections/DocumentManagementOverview.tsx` L32, 60, 66
- `portals/student/components/dashboard/student/StudentApplications.tsx` L99, 100
- `portals/student/components/dashboard/student/StudentDashboard.tsx` L115, 116, 117, 118, 151, 152
- `portals/student/components/dashboard/student/StudentDocuments.tsx` L205, 368, 474, 521
- `portals/student/components/dashboard/student/StudentPrivateChat.tsx` L153
- `portals/student/components/dashboard/student/StudentProfileForm.tsx` L4, 85, 86, 198, 199, 216
- `portals/student/components/dashboard/student/StudentTelecallerChat.tsx` L25, 272
- `portals/student/components/dashboard/student/StudentUnifiedChat.tsx` L63, 271, 274, 481, 494, 497
- `portals/student/components/dashboard/student/StudentUniversities.tsx` L86, 89
- `portals/student/components/dashboard/student/UniversityInfoView.tsx` L32
- `portals/student/components/dashboard/student/UniversityShortlists.tsx` L100, 101, 102, 103, 104, 124, 205
- `portals/student/components/StoreInfo.tsx` L3, 7, 23, 27
- `portals/student/components/travel/PackageReviews.tsx` L45
- `portals/student/components/ui/carousel.tsx` L19, 24, 59, 69, 70, 74, 75, 79, 80, 83, 84, 100, 104, 105, 108, 112, 113, 114, 117, 119, 125
- `portals/student/components/VoiceInvite.tsx` L10
- `portals/student/hooks/useAuth.tsx` L74, 79, 86, 153, 171, 202, 219, 237, 246, 254, 266, 278
- `portals/student/hooks/useChat.tsx` L87, 111, 197
- `portals/student/integrations/supabase/client.ts` L3, 63, 72, 97, 126, 168, 186, 194, 212, 213, 475, 480, 508, 524, 544, 557, 570, 586, 599, 612, 643, 650, 651, 661, 669, 678, 684, 695, 746
- `portals/student/lib/apiBase.ts` L6, 8, 12, 15
- `portals/student/lib/branchChoiceApi.ts` L1, 17
- `portals/student/lib/caseChatApi.ts` L1, 21
- `portals/student/lib/crmApi.ts` L2, 5, 33
- `portals/student/lib/ensureStudentCounselorLink.ts` L16
- `portals/student/lib/notifyCounselorsOfStudentDocument.ts` L3, 18, 19
- `portals/student/lib/shortlistDecisions.ts` L2, 10, 11, 25, 32, 42, 67, 68, 79
- `portals/student/lib/studentInbox.ts` L89, 101, 122, 123, 162, 163
- `portals/student/lib/studentPreviewMock.ts` L2, 231, 234, 238, 239, 247, 250, 261, 262, 264, 279, 287, 302, 303, 304, 366, 367, 380
- `portals/student/lib/syncChatProfile.ts` L128
- `portals/student/lib/universityInfoApi.ts` L2, 13, 19, 28
- `portals/student/lib/whatsappApi.ts` L1, 71, 99, 104, 111, 117, 122, 127, 135
- `portals/student/lib/whatsappUnifiedApi.ts` L1, 6, 8, 42
- `portals/student/pages/Auth.tsx` L61, 133, 223
- `portals/student/pages/Universities.tsx` L71
- `portals/telecaller/components/NotificationBell.tsx` L5, 160, 181, 182
- `portals/telecaller/components/RequireTelecaller.tsx` L7
- `portals/telecaller/context/AuthContext.tsx` L3, 37, 59, 64, 71
- `portals/telecaller/lib/api.ts` L4, 6, 10, 12, 13, 23, 58, 70, 77
- `portals/telecaller/lib/store.ts` L3, 55, 63, 67, 72, 88
- `portals/telecaller/lib/utils.ts` L88
- `portals/telecaller/screens/Chat.tsx` L5, 75, 93, 94
- `portals/telecaller/screens/Layout.tsx` L14, 42, 51, 52, 123
- `portals/telecaller/screens/LeadWorkspace.tsx` L9, 62, 92, 116, 147
- `portals/telecaller/screens/MyWork.tsx` L5, 29, 75, 127, 213
- `portals/telecaller/screens/Queue.tsx` L127, 195
- `portals/telecaller/screens/WhatsAppChat.tsx` L4, 47, 56, 69, 75, 77, 177, 186
- `shared/components/AlertCenter.tsx` L13, 78, 81, 82, 96, 111, 151
- `shared/components/AuthAsset.tsx` L5, 6, 12
- `shared/components/CaseInbox.tsx` L89
- `shared/components/DocumentSetup.tsx` L1, 53
- `shared/components/StatusBar.tsx` L10
- `shared/components/StudentChecklistPanel.tsx` L55, 59, 77, 78, 88, 92, 94, 96, 98, 104, 122
- `shared/components/TemplatePicker.tsx` L7, 31, 36, 51, 54
- `shared/errorReporting.tsx` L1, 14, 15, 43, 44, 46, 49, 52
- `shared/LeadTimeline.tsx` L2, 3, 24
- `shared/lib/apiBase.ts` L3, 4, 58, 59
- `shared/lib/authClient.ts` L15, 82, 106, 120, 123, 130, 141, 162, 173, 178
- `shared/lib/native.ts` L6, 8
- `shared/lib/secureStore.ts` L18
- `shared/lib/useCaseUnread.ts` L7, 20
- `shared/observability.mjs` L10
- `shared/ReferralLanding.tsx` L39
- `shared/ReleaseUI.tsx` L2, 12
- `shared/StaffSignIn.tsx` L12, 35, 79, 90

</details>

<details><summary>Scripts (20 files)</summary>

- `App.tsx` L19, 20, 21, 22, 23
- `main.tsx` L21, 23
- `portals/admin/admin/AdminLayout.tsx` L219, 292
- `portals/admin/App.tsx` L2, 5, 9, 12, 13, 14, 15, 16, 17, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 55
- `portals/admin/lib/types.ts` L368
- `portals/counselor/App.tsx` L8, 11, 12, 13, 14, 15, 17, 18, 19, 27
- `portals/counselor/lib/api.ts` L66
- `portals/counselor/lib/previewMode.ts` L146
- `portals/counselor/lib/store.ts` L156
- `portals/partner/App.tsx` L9, 10
- `portals/student/App.tsx` L10, 18, 19, 20, 21, 22, 24, 25, 26, 80
- `portals/student/components/dashboard/student/StudentLayout.tsx` L11, 12, 13, 15, 16, 17, 18, 19, 20, 21, 22
- `portals/student/components/SEOHead.tsx` L44
- `portals/student/integrations/supabase/client.ts` L486
- `portals/student/lib/universityBrowser.ts` L12
- `portals/student/pages/Index.tsx` L19, 20, 21, 22, 23, 24, 26, 27, 28, 29, 31, 32, 33
- `portals/telecaller/App.tsx` L7, 10, 11, 12, 13, 14
- `portals/telecaller/lib/types.ts` L97
- `shared/errorReporting.tsx` L15
- `shared/lib/native.ts` L40, 50, 57

</details>


## Step 0 coverage

The shared portal error screen reports portal_crash and displays the same reference. Converted failure paths keep the exception for the existing Sentry scrubber and show generic text. Required reads throw on database failure. read_failed replaces the generic event for those failures, limited to one event per read name per five minutes per process. Restarts clear the counters.

- slow_route fires on the third request over three seconds per route in five minutes. refusal_spike uses a provisional threshold of 30 refusals per route and status in an hour. Review these thresholds with operations.
- message_failed and job_failed use fixed categories and the shared exception scrubber. The warning includes a scrubbed cause. Repeated reporting of the same Error object is suppressed. An integrity query failure includes its rule name. Scheduler wrappers detect overlapping or late ticks while the process runs. A stopped process still requires an external heartbeat. A backup failure and a missing backup require independent verification.
- data_integrity checks every 15 minutes in a read-only transaction with four seconds per query. Only increasing nonzero counts are emitted. A new process establishes a fresh baseline. No identifiers or record contents are sent by these checks.
- Branch checks use linked student work. Missing-date checks count null app_records.created_at columns. Student response mapping requires a separate check. Launch destinations are inferred from active catalogue countries. Course checks flag blank and explicit unknown values. Review aliases and destination scope with QA before treating counts as definitive. The checks do not alter data.

### Remaining audit inventory

A literal search for manual status(500) responses or same-line empty-array catches found these remaining candidate lines after the first migration. Some are deliberate optional fallbacks. Review in the owning feature before changing their behavior.

| Area | Candidate lines |
|---|---|
| Core routes (auth, HR, messaging, reference data, staff, partner, finance) | 51 |
| Case catalogue and FAQ fallbacks | 3 |
| Auth, scope guards and partner helpers | 0, 0, 1 |
| WhatsApp store | 4 |
| Finance, knowledge and partner routes | 8, 5, 4 |
| Super controls and university information | 3, 8 |

This is a pattern count, not a count of distinct faults. It excludes multiline and dynamic response patterns. Validate delivery using a controlled event, recipient acknowledgement and time. Do not mark a dashboard rule as delivered based only on local SDK output.
